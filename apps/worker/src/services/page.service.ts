import { Page, pgService } from "postgres-lib";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";
import { rowsOf } from "@/utils/query-rows";

export const pageService = () => {
  const getRepository = () => pgService.createServiceLib(Page);

  const claimDuePages = async (limit: number, leaseSec: number): Promise<Page[]> => {
    const result = await getRepository().query(
      `with due as (
         select id from pages
         where status = 'active' and "monitorCount" > 0 and "nextCheckAt" <= now()
           and ("leaseUntil" is null or "leaseUntil" < now())
         order by "nextCheckAt"
         limit $1
         for update skip locked
       ), claimed as (
         update pages set "leaseUntil" = now() + make_interval(secs => $2)
         from due where pages.id = due.id
         returning pages.*
       )
       select * from claimed`,
      [limit, leaseSec],
    );
    return rowsOf<Page>(result);
  };

  const completeCheck = async (id: string, patch: QueryDeepPartialEntity<Page>): Promise<void> => {
    await getRepository().update(id, { ...patch, leaseUntil: null });
  };

  return { claimDuePages, completeCheck };
};
