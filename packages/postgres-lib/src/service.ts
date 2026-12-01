import type { EntityTarget, ObjectLiteral } from "typeorm";
import config from "./config";
import operations, { type TableOperations } from "./operations";

const createServiceLib = <T extends ObjectLiteral>(entity: EntityTarget<T>): TableOperations<T> =>
  operations.createTableOperations<T>(config.getDataSource(), entity);

export default {
  createServiceLib,
};
