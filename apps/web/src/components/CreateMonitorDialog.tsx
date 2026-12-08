import type { CreatedMonitorView } from "@tripwire/types";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { TripwireClient } from "@/api/client";

interface Props {
  client: TripwireClient;
  open: boolean;
  onClose: () => void;
  onCreated: (monitor: CreatedMonitorView) => void;
}

const EXAMPLES = [
  { url: "https://www.anthropic.com/pricing", goal: "Price or plan limit changes" },
  { url: "https://news.ycombinator.com/jobs", goal: "New jobs for backend or infrastructure engineers" },
  { url: "https://github.com/nodejs/node/releases", goal: "New major or security releases" },
];

export const CreateMonitorDialog = ({ client, open, onClose, onCreated }: Props) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  const [goal, setGoal] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [maxInterval, setMaxInterval] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreatedMonitorView | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const reset = () => {
    setUrl("");
    setGoal("");
    setWebhookUrl("");
    setMaxInterval("");
    setError(null);
    setCreated(null);
    setCopied(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const monitor = await client.createMonitor({
        url: url.trim(),
        goal: goal.trim(),
        ...(webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {}),
        ...(maxInterval ? { maxIntervalSec: Number(maxInterval) * 60 } : {}),
      });
      setCreated(monitor);
      onCreated(monitor);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create monitor");
    } finally {
      setBusy(false);
    }
  };

  const copySecret = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.webhookSecret);
    setCopied(true);
  };

  return (
    <dialog ref={dialogRef} className="dialog" onClose={close} onCancel={close}>
      {created ? (
        <div className="dialog-body">
          <h2>Monitor created</h2>
          <p className="muted">
            The first check records a baseline and learns which parts of the page change on their own. Alerts start from the next real change.
          </p>
          <div className="secret">
            <span className="field-label">Webhook signing secret, shown once</span>
            <code>{created.webhookSecret}</code>
            <button type="button" className="button" onClick={copySecret}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="dialog-actions">
            <button type="button" className="button primary" onClick={close}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form className="dialog-body" onSubmit={submit}>
          <h2>New monitor</h2>
          <label className="field">
            <span>Page URL</span>
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/pricing" type="url" required />
          </label>
          <label className="field">
            <span>What should trigger an alert?</span>
            <textarea value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Price changes or new plan limits" rows={3} minLength={3} maxLength={1000} required />
          </label>
          <div className="examples">
            {EXAMPLES.map((example) => (
              <button
                key={example.url}
                type="button"
                className="chip"
                onClick={() => {
                  setUrl(example.url);
                  setGoal(example.goal);
                }}
              >
                {example.goal}
              </button>
            ))}
          </div>
          <div className="field-row">
            <label className="field">
              <span>Webhook URL (optional)</span>
              <input value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="https://agent.example.com/hooks" type="url" />
            </label>
            <label className="field narrow">
              <span>Check at least every</span>
              <select value={maxInterval} onChange={(event) => setMaxInterval(event.target.value)}>
                <option value="">Adaptive</option>
                <option value="5">5 min</option>
                <option value="15">15 min</option>
                <option value="60">1 hour</option>
                <option value="360">6 hours</option>
                <option value="1440">1 day</option>
              </select>
            </label>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="dialog-actions">
            <button type="button" className="button ghost" onClick={close}>
              Cancel
            </button>
            <button className="button primary" disabled={busy}>
              {busy ? "Compiling goal…" : "Create monitor"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
};
