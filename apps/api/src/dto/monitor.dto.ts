import { IsIn, IsInt, IsOptional, IsString, IsUrl, Length, Max, Min } from "class-validator";

const URL_OPTIONS: Parameters<typeof IsUrl>[0] = { protocols: ["http", "https"], require_protocol: true, require_tld: false };

export class CreateMonitorDto {
  @IsUrl(URL_OPTIONS, { message: "url must be an http or https URL" })
  @Length(1, 2048)
  url!: string;

  @IsString()
  @Length(3, 1000)
  goal!: string;

  @IsOptional()
  @IsUrl(URL_OPTIONS, { message: "webhookUrl must be an http or https URL" })
  @Length(1, 2048)
  webhookUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(7 * 24 * 60 * 60)
  maxIntervalSec?: number;
}

export class UpdateMonitorDto {
  @IsIn(["active", "paused"])
  status!: "active" | "paused";
}
