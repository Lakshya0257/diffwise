import "reflect-metadata";
import { config } from "postgres-lib";
import { DataSource } from "typeorm";
import { workerConfig } from "./index";

const dataSource = new DataSource({
  type: "postgres",
  url: workerConfig.database.url,
  synchronize: false,
  logging: false,
  useUTC: true,
  uuidExtension: "pgcrypto",
  poolSize: workerConfig.database.poolSize,
  extra: { keepAlive: true, keepAliveInitialDelayMillis: 5000 },
});

export const configureDatabase = async (): Promise<DataSource> => config.connectPostgreSQL(dataSource);

export default dataSource;
