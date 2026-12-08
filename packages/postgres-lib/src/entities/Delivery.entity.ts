import type { WebhookPayload } from "@diffwise/types";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ChangeEvent } from "./ChangeEvent.entity";

export type DeliveryStatus = "pending" | "succeeded" | "failed";

@Entity("deliveries")
@Index("deliveries_due_idx", ["nextAttemptAt"], { where: `"status" = 'pending'` })
export class Delivery {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  eventId!: string;

  @ManyToOne(() => ChangeEvent, { onDelete: "CASCADE" })
  @JoinColumn({ name: "eventId" })
  event?: ChangeEvent;

  @Column({ type: "uuid" })
  monitorId!: string;

  @Column({ type: "text" })
  url!: string;

  @Column({ type: "jsonb" })
  payload!: WebhookPayload;

  @Column({ type: "varchar", length: 16, default: "pending" })
  status!: DeliveryStatus;

  @Column({ type: "integer", default: 0 })
  attempts!: number;

  @Column({ type: "timestamptz", default: () => "now()" })
  nextAttemptAt!: Date;

  @Column({ type: "timestamptz", nullable: true })
  leaseUntil!: Date | null;

  @Column({ type: "integer", nullable: true })
  lastStatus!: number | null;

  @Column({ type: "text", nullable: true })
  lastError!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @Column({ type: "timestamptz", nullable: true })
  deliveredAt!: Date | null;
}
