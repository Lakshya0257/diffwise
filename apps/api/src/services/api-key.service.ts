import { ApiKey, pgService } from "postgres-lib";
import { randomToken, safeEqualHex, sha256Hex } from "utils";
import { randomBytes } from "node:crypto";

const KEY_PATTERN = /^tw_([0-9a-f]{12})_([A-Za-z0-9_-]{24,})$/;

export interface IssuedApiKey {
  id: string;
  key: string;
}

export const apiKeyService = () => {
  const getRepository = () => pgService.createServiceLib(ApiKey);

  const issueApiKey = async (accountId: string): Promise<IssuedApiKey> => {
    const prefix = randomBytes(6).toString("hex");
    const secret = randomToken(32);
    const created = await getRepository().create({ accountId, prefix, keyHash: sha256Hex(secret) });
    return { id: created.id, key: `tw_${prefix}_${secret}` };
  };

  const getActiveApiKey = async (rawKey: string): Promise<ApiKey | null> => {
    const match = KEY_PATTERN.exec(rawKey.trim());
    if (!match) return null;
    const [, prefix, secret] = match as unknown as [string, string, string];
    const apiKey = await getRepository().findOne({ where: { prefix } });
    if (!apiKey || apiKey.revokedAt) return null;
    return safeEqualHex(apiKey.keyHash, sha256Hex(secret)) ? apiKey : null;
  };

  const markApiKeyUsed = async (id: string): Promise<void> => {
    await getRepository().update(id, { lastUsedAt: new Date() });
  };

  return { issueApiKey, getActiveApiKey, markApiKeyUsed };
};
