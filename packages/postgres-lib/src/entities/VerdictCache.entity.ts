import type { Verdict } from "@tripwire/types";
import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";

@Entity("verdict_cache")
export class VerdictCache {
  @PrimaryColumn({ type: "varchar", length: 64 })
  key!: string;

  @Column({ type: "jsonb" })
  verdict!: Verdict;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
