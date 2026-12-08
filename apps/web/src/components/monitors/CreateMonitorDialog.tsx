import type { CreatedMonitorView } from "@tripwire/types";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { TripwireClient } from "@/api/client";
import { Icon } from "../ui/Icon";

interface Props {
  client: TripwireClient;
  open: boolean;
  onClose: () => void;
  onCreated: (monitor: CreatedMonitorView) => void;
}

const INTERVALS = [
  { value: "", label: "Adaptive" },
  { value: "300", label: "5 minutes" },
  { value: "900", label: "15 minutes" },
  { value: "3600", label: "1 hour" },
  { value: "21600", label: "6 hours" },
  { value: "86400", label: "1 day" },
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

  const close = () => {
    setUrl("");
    setGoal("");
    setWebhookUrl("");
    setMaxInterval("");
    setError(null);
    setCreated(null);
    setCopied(false);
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
        ...(maxInterval ? { maxIntervalSec: Number(maxInterval) } : {}),
      });
      setCreated(monitor);
      onCreated(monitor);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the monitor");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.webhookSecret);
    setCopied(true);
  };

  return (
    <dialog ref={dialogRef} className="dialog" onClose={close} onCancel={close} aria-labelledby="create-monitor-title">
      <header className="dialog-header">
        <h2 id="create-monitor-title">{created ? "Monitor created" : "New monitor"}</h2>
        <button type="button" className="icon-button" onClick={close} aria-label="Close">
          <Icon name="close" />
        </button>
      </header>
      {created ? (
        <div className="dialog-body">
          <p className="dim">
            The first check records a baseline and fetches the page a second time to learn which regions change on their own. Alerts start
            with the next real change.
          </p>
          {created.mode === "targeted" && (
            <div className="spec-group">
              <span className="spec-label">Prefilter keywords</span>
              <div className="tokens">
                {created.spec.keywords.slice(0, 24).map((value) => (
                  <code key={value}>{value}</code>
                ))}
                {created.spec.keywords.length > 24 && <span className="dim">+{created.spec.keywords.length - 24}</span>}
              </div>
            </div>
          )}
          <div className="secret">
            <div>
              <span className="field-label">Webhook signing secret</span>
              <code>{created.webhookSecret}</code>
            </div>
            <button type="button" className="button button-small" onClick={copy}>
              <Icon name={copied ? "check" : "copy"} size={14} />
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="field-hint">Shown once. Verify the tripwire-signature header on each delivery with it.</p>
          <footer className="dialog-footer">
            <button type="button" className="button button-primary" onClick={close}>
              Done
            </button>
          </footer>
        </div>
      ) : (
        <form className="dialog-body" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Page URL</span>
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/pricing" type="url" required spellCheck={false} />
          </label>
          <label className="field">
            <span className="field-label">Goal</span>
            <textarea
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="Price changes, new plan limits or removed features"
              rows={3}
              minLength={3}
              maxLength={1000}
              required
            />
            <span className="field-hint">Plain language. It is compiled into keywords, patterns and a rubric for the judge.</span>
          </label>
          <div className="field-row">
            <label className="field">
              <span className="field-label">Webhook URL</span>
              <input value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="Optional" type="url" spellCheck={false} />
            </label>
            <label className="field field-narrow">
              <span className="field-label">Check at least every</span>
              <select value={maxInterval} onChange={(event) => setMaxInterval(event.target.value)}>
                {INTERVALS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <footer className="dialog-footer">
            <button type="button" className="button button-quiet" onClick={close}>
              Cancel
            </button>
            <button className="button button-primary" disabled={busy}>
              {busy ? "Compiling goal" : "Create monitor"}
            </button>
          </footer>
        </form>
      )}
    </dialog>
  );
};
