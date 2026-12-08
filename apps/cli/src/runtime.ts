import { type GlobalOptions, type CliSettings, loadSettings } from "./config";
import { LocalBackend } from "./local/backend";
import { SqliteStore } from "./store/sqlite.store";

export interface Runtime {
  settings: CliSettings;
  store: SqliteStore;
  backend: LocalBackend;
  options: GlobalOptions;
}

export const openRuntime = (options: GlobalOptions): Runtime => {
  const settings = loadSettings(options);
  const store = new SqliteStore(settings.dbPath);
  return { settings, store, backend: new LocalBackend(store, settings), options };
};

const UNITS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400 };

export const parseDuration = (value: string | undefined): number | undefined => {
  if (!value) return undefined;
  const match = /^(\d+)\s*([smhd]?)$/i.exec(value.trim());
  if (!match) throw new Error(`Cannot read duration "${value}". Use values like 90s, 5m, 1h or 1d.`);
  return Number(match[1]) * (UNITS[(match[2] || "s").toLowerCase()] ?? 1);
};
