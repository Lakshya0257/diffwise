import "reflect-metadata";
import { config } from "postgres-lib";
import { DataSource } from "typeorm";
import { logger } from "utils";
import { apiConfig } from "./index";

const dataSource = new DataSource({
  type: "postgres",
  url: apiConfig.database.url,
  synchronize: apiConfig.database.synchronize,
  logging: false,
  useUTC: true,
  uuidExtension: "pgcrypto",
  poolSize: apiConfig.database.poolSize,
  extra: { keepAlive: true, keepAliveInitialDelayMillis: 5000 },
});

export const configureDatabase = async (): Promise<DataSource> => {
  const connected = await config.connectPostgreSQL(dataSource);
  logger.info({ synchronize: apiConfig.database.synchronize }, "database connection initialized");
  return connected;
};

export default dataSource;
