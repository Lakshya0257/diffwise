import { type FormEvent, useState } from "react";
import { type Connection, createClient } from "@/api/client";

interface Props {
  onConnect: (connection: Connection) => void;
}

export const ConnectPanel = ({ onConnect }: Props) => {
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
      await createClient(connection).funnel(1);
      onConnect(connection);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not connect");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="connect">
      <form className="connect-card" onSubmit={submit}>
        <div className="brand brand-large">
          <Logo />
          <span>Tripwire</span>
        </div>
        <p className="connect-lede">Semantic change monitoring for AI agents. Connect with an API key to manage monitors and watch changes arrive.</p>
        <label className="field">
          <span>API URL</span>
          <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="Same origin through the dev proxy" autoComplete="off" />
        </label>
        <label className="field">
          <span>API key</span>
          <input
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="tw_…"
            type="password"
            autoComplete="off"
            required
          />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="button primary wide" disabled={busy || apiKey.trim().length === 0}>
          {busy ? "Connecting…" : "Connect"}
        </button>
        <p className="hint">
          Create a key with <code>pnpm --filter api account:create --name "You"</code>
        </p>
      </form>
    </div>
  );
};

export const Logo = () => (
  <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="var(--surface-3)" />
    <path d="M6 20h6l3-9 4 13 3-7h4" stroke="var(--accent)" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
