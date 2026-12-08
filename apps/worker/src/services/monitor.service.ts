import { Monitor, pgService } from "postgres-lib";

export const monitorService = () => {
  const getRepository = () => pgService.createServiceLib(Monitor);

  const getWebhookTarget = async (monitorId: string): Promise<Pick<Monitor, "id" | "status" | "webhookSecret"> | null> =>
    getRepository()
      .createQueryBuilder("monitor")
      .select(["monitor.id", "monitor.status"])
      .addSelect("monitor.webhookSecret")
      .where("monitor.id = :monitorId", { monitorId })
      .getOne();

  return { getWebhookTarget };
};
