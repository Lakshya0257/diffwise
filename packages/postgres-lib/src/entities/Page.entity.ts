import type { Block, ChangeObservation, NoiseState } from "@diffwise/types";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

export type PageStatus = "active" | "failed";

@Entity("pages")
@Index("pages_due_idx", ["nextCheckAt"], { where: `"status" = 'active' AND "monitorCount" > 0` })
export class Page {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Index({ unique: true })
  @Column({ type: "text" })
  url!: string;

  @Column({ type: "varchar", length: 255 })
  host!: string;

  @Column({ type: "varchar", length: 16, default: "active" })
  status!: PageStatus;

  @Column({ type: "integer", default: 0 })
  monitorCount!: number;

  @Column({ type: "integer", nullable: true })
  maxIntervalSec!: number | null;

  @Column({ type: "timestamptz", default: () => "now()" })
  nextCheckAt!: Date;

  @Column({ type: "timestamptz", nullable: true })
  leaseUntil!: Date | null;

  @Column({ type: "text", nullable: true })
  etag!: string | null;

  @Column({ type: "text", nullable: true })
  lastModified!: string | null;

  @Column({ type: "varchar", length: 64, nullable: true })
  fingerprint!: string | null;

  @Column({ type: "jsonb", nullable: true })
  blocks!: Block[] | null;

  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  noise!: NoiseState;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  observations!: ChangeObservation[];

  @Column({ type: "double precision", nullable: true })
  changeRate!: number | null;

  @Column({ type: "integer", default: 0 })
  consecutiveFailures!: number;

  @Column({ type: "timestamptz", nullable: true })
  lastCheckedAt!: Date | null;

  @Column({ type: "timestamptz", nullable: true })
  lastChangedAt!: Date | null;

  @Column({ type: "text", nullable: true })
  lastError!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
