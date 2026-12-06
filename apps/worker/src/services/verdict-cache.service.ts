import type { Verdict } from "@tripwire/types";
import { pgService, VerdictCache } from "postgres-lib";

export const verdictCacheService = () => {
  const getRepository = () => pgService.createServiceLib(VerdictCache);

  const get = async (key: string): Promise<Verdict | null> => {
    const entry = await getRepository().findOne({ where: { key } });
    return entry?.verdict ?? null;
  };

  const put = async (key: string, verdict: Verdict): Promise<void> => {
    await getRepository().upsert({ key, verdict }, { conflictPaths: ["key"], skipUpdateIfNoValuesChanged: true });
  };

  const pruneOlderThan = async (days: number): Promise<void> => {
    await getRepository().query(`delete from verdict_cache where "createdAt" < now() - make_interval(days => $1)`, [days]);
  };

  return { get, put, pruneOlderThan };
};
