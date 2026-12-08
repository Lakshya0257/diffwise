import "reflect-metadata";
import { config } from "postgres-lib";
import dataSource from "@/config/database";
import { accountService } from "@/services/account.service";

const readName = (): string => {
  const index = process.argv.indexOf("--name");
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (!value) throw new Error('Usage: account:create --name "Account name"');
  return value;
};

const run = async (): Promise<void> => {
  const name = readName();
  await config.connectPostgreSQL(dataSource);
  const { account, apiKey } = await accountService().createAccountWithKey(name);
  process.stdout.write(`${JSON.stringify({ accountId: account.id, apiKey: apiKey.key }, null, 2)}\n`);
  await config.disconnectDatabase();
};

run().catch(async (error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  await config.disconnectDatabase();
  process.exit(1);
});
