import type { EventChanges, Importance, RelevanceStage } from "@tripwire/types";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Monitor } from "./Monitor.entity";

@Entity("change_events")
@Index("change_events_monitor_idx", ["monitorId", "detectedAt", "id"])
@Index("change_events_account_idx", ["accountId", "detectedAt", "id"])
export class ChangeEvent {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  monitorId!: string;

  @ManyToOne(() => Monitor, { onDelete: "CASCADE" })
  @JoinColumn({ name: "monitorId" })
  monitor?: Monitor;

  @Column({ type: "uuid" })
  accountId!: string;

  @Column({ type: "uuid" })
  pageId!: string;

  @Column({ type: "text" })
  url!: string;

  @Column({ type: "text" })
  summary!: string;

  @Column({ type: "varchar", length: 8 })
  importance!: Importance;

  @Column({ type: "real" })
  confidence!: number;

  @Column({ type: "varchar", length: 16 })
  stage!: RelevanceStage;

  @Column({ type: "jsonb" })
  changes!: EventChanges;

  @CreateDateColumn({ type: "timestamptz", precision: 3 })
  detectedAt!: Date;
}
