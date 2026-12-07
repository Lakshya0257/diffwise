import { Account, pgService } from "postgres-lib";
import { apiKeyService, type IssuedApiKey } from "./api-key.service";

export const accountService = () => {
  const getRepository = () => pgService.createServiceLib(Account);

  const createAccountWithKey = async (name: string): Promise<{ account: Account; apiKey: IssuedApiKey }> => {
    const account = await getRepository().create({ name });
    const apiKey = await apiKeyService().issueApiKey(account.id);
    return { account, apiKey };
  };

  return { createAccountWithKey };
};
