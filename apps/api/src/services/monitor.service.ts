import { compileGoal } from "ai-caller";
import type { CursorPage, MonitorView } from "@diffwise/types";
import { assertPublicHost, normalizeUrl } from "crawler-lib";
import { ChangeEvent, Monitor, pgService } from "postgres-lib";
import { Not } from "typeorm";
import { BlockedDestinationError, InvalidUrlError, logger, randomToken, sha256Hex } from "utils";
import { apiConfig } from "@/config";
import dataSource from "@/config/database";
import type { CreateMonitorDto } from "@/dto/monitor.dto";
import { type MonitorActivity, toCreatedMonitorView, toMonitorView } from "@/mappers/monitor.mapper";
import { type Cursor, encodeCursor } from "@/utils/pagination";
import { ServiceError } from "@/utils/service-error";
import { pageService } from "./page.service";

const resolveUrl = async (raw: string, field: string): Promise<URL> => {
  try {
    const url = normalizeUrl(raw);
    await assertPublicHost(url.hostname, apiConfig.allowPrivateNetworks);
    return url;
  } catch (error) {
    if (error instanceof InvalidUrlError) throw new ServiceError(`${field}: ${error.message}`, 400);
    if (error instanceof BlockedDestinationError) throw new ServiceError(`${field}: ${error.message}`, 400);
    throw error;
  }
};

export const monitorService = () => {
  const getRepository = () => pgService.createServiceLib(Monitor);
  const pages = pageService();

  const getActivity = async (ids: string[]): Promise<Map<string, MonitorActivity>> => {
    if (ids.length === 0) return new Map();
    const rows = await pgService
      .createServiceLib(ChangeEvent)
      .createQueryBuilder("event")
      .select("event.monitorId", "monitorId")
      .addSelect("count(*)::int", "eventCount")
      .addSelect("max(event.detectedAt)", "lastEventAt")
      .where("event.monitorId in (:...ids)", { ids })
      .groupBy("event.monitorId")
      .getRawMany<{ monitorId: string; eventCount: number; lastEventAt: Date | null }>();
    return new Map(rows.map((row) => [row.monitorId, { eventCount: Number(row.eventCount), lastEventAt: row.lastEventAt }]));
  };

  const getMonitorView = async (accountId: string, id: string): Promise<MonitorView | null> => {
    const monitor = await getMonitor(accountId, id);
    if (!monitor) return null;
    return toMonitorView(monitor, (await getActivity([monitor.id])).get(monitor.id));
  };

  const getMonitor = async (accountId: string, id: string): Promise<Monitor | null> =>
    getRepository().findOne({ where: { id, accountId, status: Not("deleted") }, relations: { page: true } });

  const createMonitor = async (accountId: string, input: CreateMonitorDto) => {
    const activeCount = await getRepository().count({ where: { accountId, status: Not("deleted") } });
    if (activeCount >= apiConfig.limits.maxMonitorsPerAccount) {
      throw new ServiceError(`Monitor limit of ${apiConfig.limits.maxMonitorsPerAccount} reached`, 403);
    }

    const url = await resolveUrl(input.url, "url");
    const webhookUrl = input.webhookUrl ? (await resolveUrl(input.webhookUrl, "webhookUrl")).toString() : null;
    const goal = input.goal.trim();
    const compiled = await compileGoal(goal, url.toString(), apiConfig.llm.goalCompilerModel, apiConfig.llm.enabled).catch(
      async (error: unknown) => {
        logger.warn({ err: error }, "goal compilation failed, using heuristic spec");
        return compileGoal(goal, url.toString(), apiConfig.llm.goalCompilerModel, false);
      },
    );
    const webhookSecret = `whsec_${randomToken(24)}`;
    const maxIntervalSec = input.maxIntervalSec ? Math.max(input.maxIntervalSec, apiConfig.limits.minMonitorIntervalSec) : null;

    const monitorId = await dataSource.transaction(async (manager) => {
      const pageId = await pages.attachMonitor(manager, url.toString(), url.hostname);
      const repository = manager.getRepository(Monitor);
      const saved = await repository.save(
        repository.create({
          accountId,
          pageId,
          goal,
          goalSpec: compiled.spec,
          goalHash: sha256Hex(JSON.stringify({ goal, spec: compiled.spec })),
          webhookUrl,
          webhookSecret,
          maxIntervalSec,
          status: "active",
        }),
      );
      await pages.refreshMaxInterval(manager, pageId);
      return saved.id;
    });

    const monitor = await getMonitor(accountId, monitorId);
    if (!monitor) throw new Error("Created monitor could not be loaded");
    return toCreatedMonitorView(monitor, webhookSecret);
  };

  const listMonitors = async (accountId: string, limit: number, cursor: Cursor | null): Promise<CursorPage<MonitorView>> => {
    const query = getRepository()
      .createQueryBuilder("monitor")
      .leftJoinAndSelect("monitor.page", "page")
      .where("monitor.accountId = :accountId", { accountId })
      .andWhere("monitor.status <> 'deleted'")
      .orderBy("monitor.createdAt", "DESC")
      .addOrderBy("monitor.id", "DESC")
      .take(limit + 1);
    if (cursor) {
      query.andWhere("(monitor.createdAt, monitor.id) < (:at, :id)", { at: cursor.at, id: cursor.id });
    }
    const rows = await query.getMany();
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    const activity = await getActivity(items.map((item) => item.id));
    return {
      items: items.map((item) => toMonitorView(item, activity.get(item.id))),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  };

  const transition = async (accountId: string, id: string, status: "active" | "paused" | "deleted"): Promise<boolean> =>
    dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Monitor);
      const monitor = await repository.findOne({
        where: { id, accountId, status: Not("deleted") },
        lock: { mode: "pessimistic_write" },
      });
      if (!monitor) return false;
      if (monitor.status === status) return true;
      const delta = (status === "active" ? 1 : 0) - (monitor.status === "active" ? 1 : 0);
      await repository.update(monitor.id, { status });
      await pages.adjustActiveMonitors(manager, monitor.pageId, delta);
      await pages.refreshMaxInterval(manager, monitor.pageId);
      return true;
    });

  const updateStatus = async (accountId: string, id: string, status: "active" | "paused"): Promise<MonitorView | null> => {
    const updated = await transition(accountId, id, status);
    if (!updated) return null;
    return getMonitorView(accountId, id);
  };

  const deleteMonitor = async (accountId: string, id: string): Promise<boolean> => transition(accountId, id, "deleted");

  return { getMonitor, getMonitorView, createMonitor, listMonitors, updateStatus, deleteMonitor };
};
