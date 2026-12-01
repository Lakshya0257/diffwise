import type {
  DataSource,
  DeepPartial,
  DeleteResult,
  EntityManager,
  EntityTarget,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  InsertResult,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
} from "typeorm";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";
import type { UpsertOptions } from "typeorm/repository/UpsertOptions";

type Criteria<T> = string | string[] | number | number[] | FindOptionsWhere<T>;

export class TableOperations<T extends ObjectLiteral> {
  private static instances: Map<string, TableOperations<ObjectLiteral>> = new Map();

  private readonly repository: Repository<T>;

  private constructor(dataSource: DataSource, entity: EntityTarget<T>) {
    if (!dataSource.isInitialized) {
      throw new Error("DataSource is not initialized");
    }
    this.repository = dataSource.getRepository<T>(entity);
  }

  static getInstance<E extends ObjectLiteral>(dataSource: DataSource, entity: EntityTarget<E>): TableOperations<E> {
    const entityName = dataSource.getRepository(entity).metadata.name;
    if (!this.instances.has(entityName)) {
      this.instances.set(entityName, new TableOperations<E>(dataSource, entity) as unknown as TableOperations<ObjectLiteral>);
    }
    return this.instances.get(entityName) as unknown as TableOperations<E>;
  }

  get repo(): Repository<T> {
    return this.repository;
  }

  withManager(manager: EntityManager): Repository<T> {
    return manager.getRepository<T>(this.repository.target);
  }

  async create(data: DeepPartial<T>): Promise<T> {
    return this.repository.save(this.repository.create(data));
  }

  async createMany(data: DeepPartial<T>[]): Promise<T[]> {
    return this.repository.save(this.repository.create(data));
  }

  async findById(id: string): Promise<T | null> {
    return this.repository.findOneBy({ id } as unknown as FindOptionsWhere<T>);
  }

  async findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.repository.findOne(options);
  }

  async find(options: FindManyOptions<T> = {}): Promise<T[]> {
    return this.repository.find(options);
  }

  async update(criteria: Criteria<T>, data: QueryDeepPartialEntity<T>): Promise<void> {
    await this.repository.update(criteria, data);
  }

  async updateById(id: string, data: QueryDeepPartialEntity<T>): Promise<T | null> {
    await this.repository.update(id, data);
    return this.findById(id);
  }

  async upsert(
    entityOrEntities: QueryDeepPartialEntity<T> | QueryDeepPartialEntity<T>[],
    conflictPathsOrOptions: string[] | UpsertOptions<T>,
  ): Promise<InsertResult> {
    return this.repository.upsert(entityOrEntities, conflictPathsOrOptions);
  }

  async delete(criteria: Criteria<T>): Promise<DeleteResult> {
    return this.repository.delete(criteria);
  }

  async count(options: FindManyOptions<T> = {}): Promise<number> {
    return this.repository.count(options);
  }

  async query<R = T>(sql: string, parameters: unknown[] = []): Promise<R[]> {
    return this.repository.query(sql, parameters);
  }

  createQueryBuilder(alias?: string): SelectQueryBuilder<T> {
    return this.repository.createQueryBuilder(alias);
  }
}

export const createTableOperations = <T extends ObjectLiteral>(
  dataSource: DataSource,
  entity: EntityTarget<T>,
): TableOperations<T> => TableOperations.getInstance<T>(dataSource, entity);

export default {
  createTableOperations,
  TableOperations,
};
