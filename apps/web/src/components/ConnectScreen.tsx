import { type FormEvent, useState } from "react";
import { type Connection, createClient } from "@/api/client";
import { BrandMark } from "./ui/Icon";

interface Props {
  onConnect: (connection: Connection) => void;
}

export const ConnectScreen = ({ onConnect }: Props) => {
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const connection = { baseUrl: baseUrl.trim(), apiKey: apiKey.trim() };
    setBusy(true);
    setError(null);
    try {
      await createClient(connection).funnel(7);
      onConnect(connection);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not connect");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="connect">
      <form className="connect-form" onSubmit={submit}>
        <div className="connect-brand">
          <BrandMark size={24} />
          <span>Tripwire</span>
        </div>
        <h1>Sign in to your workspace</h1>
        <label className="field">
          <span className="field-label">API endpoint</span>
          <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Same origin" autoComplete="off" spellCheck={false} />
        </label>
        <label className="field">
          <span className="field-label">API key</span>
          <input
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="tw_"
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary button-block" disabled={busy || apiKey.trim().length === 0}>
          {busy ? "Connecting" : "Continue"}
        </button>
        <p className="connect-note">
          Issue a key with <code>pnpm --filter api account:create --name "…"</code>
        </p>
      </form>
    </div>
  );
};
