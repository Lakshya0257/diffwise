import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity("funnel_stats")
export class FunnelStat {
  @PrimaryColumn({ type: "date" })
  day!: string;

  @PrimaryColumn({ type: "varchar", length: 64 })
  metric!: string;

  @PrimaryColumn({ type: "varchar", length: 36, default: "" })
  pageId!: string;

  @PrimaryColumn({ type: "varchar", length: 36, default: "" })
  monitorId!: string;

  @Column({ type: "bigint", default: 0 })
  value!: string;
}
