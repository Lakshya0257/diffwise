import { DataSource } from "typeorm";
import * as entities from "../entities";

let globalDataSource: DataSource | null = null;

const connectPostgreSQL = async (dataSource: DataSource): Promise<DataSource> => {
  if (globalDataSource && globalDataSource.isInitialized) {
    return globalDataSource;
  }
  dataSource.setOptions({ entities: Object.values(entities) });
  await dataSource.initialize();
  globalDataSource = dataSource;
  return dataSource;
};

const isDatabaseConnected = (): boolean => !!(globalDataSource && globalDataSource.isInitialized);

const disconnectDatabase = async (): Promise<void> => {
  if (globalDataSource && globalDataSource.isInitialized) {
    await globalDataSource.destroy();
    globalDataSource = null;
  }
};

const getDataSource = (): DataSource => {
  if (!globalDataSource || !globalDataSource.isInitialized) {
    throw new Error("Database not connected. Call connectPostgreSQL() first.");
  }
  return globalDataSource;
};

export default {
  connectPostgreSQL,
  isDatabaseConnected,
  disconnectDatabase,
  getDataSource,
};
