import type { ChangeEventView, CursorPage } from "@tripwire/types";
import { ChangeEvent, pgService } from "postgres-lib";
import { toChangeEventView } from "@/mappers/event.mapper";
import { type Cursor, encodeCursor } from "@/utils/pagination";

export const eventService = () => {
  const getRepository = () => pgService.createServiceLib(ChangeEvent);

  const listForMonitor = async (
    accountId: string,
    monitorId: string,
    limit: number,
    cursor: Cursor | null,
  ): Promise<CursorPage<ChangeEventView>> => {
    const query = getRepository()
      .createQueryBuilder("event")
      .where("event.accountId = :accountId", { accountId })
      .andWhere("event.monitorId = :monitorId", { monitorId })
      .orderBy("event.detectedAt", "DESC")
      .addOrderBy("event.id", "DESC")
      .take(limit + 1);
    if (cursor) query.andWhere("(event.detectedAt, event.id) < (:at, :id)", { at: cursor.at, id: cursor.id });
    const rows = await query.getMany();
    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    return {
      items: items.map(toChangeEventView),
      nextCursor: rows.length > limit && last ? encodeCursor(last.detectedAt, last.id) : null,
    };
  };

  const listSince = async (
    accountId: string,
    limit: number,
    after: Cursor | null,
    rawAfter: string | null,
  ): Promise<CursorPage<ChangeEventView>> => {
    const query = getRepository()
      .createQueryBuilder("event")
      .where("event.accountId = :accountId", { accountId })
      .orderBy("event.detectedAt", "ASC")
      .addOrderBy("event.id", "ASC")
      .take(limit);
    if (after) query.andWhere("(event.detectedAt, event.id) > (:at, :id)", { at: after.at, id: after.id });
    const items = await query.getMany();
    const last = items[items.length - 1];
    return {
      items: items.map(toChangeEventView),
      nextCursor: last ? encodeCursor(last.detectedAt, last.id) : rawAfter,
    };
  };

  return { listForMonitor, listSince };
};
