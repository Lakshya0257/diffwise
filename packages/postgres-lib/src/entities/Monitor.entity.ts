import type { GoalSpec, MonitorStatus } from "@tripwire/types";
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { Account } from "./Account.entity";
import { Page } from "./Page.entity";

@Entity("monitors")
@Index("monitors_account_idx", ["accountId", "createdAt"])
@Index("monitors_page_active_idx", ["pageId"], { where: `"status" = 'active'` })
export class Monitor {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  accountId!: string;

  @ManyToOne(() => Account, { onDelete: "CASCADE" })
  @JoinColumn({ name: "accountId" })
  account?: Account;

  @Column({ type: "uuid" })
  pageId!: string;

  @ManyToOne(() => Page)
  @JoinColumn({ name: "pageId" })
  page?: Page;

  @Column({ type: "text" })
  goal!: string;

  @Column({ type: "jsonb" })
  goalSpec!: GoalSpec;

  @Column({ type: "varchar", length: 64 })
  goalHash!: string;

  @Column({ type: "text", nullable: true })
  webhookUrl!: string | null;

  @Column({ type: "varchar", length: 128, select: false })
  webhookSecret!: string;

  @Column({ type: "integer", nullable: true })
  maxIntervalSec!: number | null;

  @Column({ type: "varchar", length: 16, default: "active" })
  status!: MonitorStatus;

  @CreateDateColumn({ type: "timestamptz", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}
