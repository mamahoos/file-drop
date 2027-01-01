import { type FormEvent, useEffect, useState } from "react";
import { api } from "@/api/client";
import { MimePicker } from "@/components/mime/MimePicker";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reduceSettings } from "@/fsm/panels";
import { useMachine } from "@/fsm/use-machine";

type Settings = {
  mime_allowlist?: string;
  mime_allowlist_source?: string;
  allow_uploads?: boolean;
  allow_uploads_source?: string;
  max_file_size_bytes?: number;
  max_file_size_bytes_source?: string;
};

export function SettingsPage({ onHub }: { onHub?: () => void }) {
  const [panel, send] = useMachine(reduceSettings, { type: "mime" as const });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [busy, setBusy] = useState(false);
  const [mime, setMime] = useState("");

  async function load() {
    const next = await api<Settings>("/api/admin/settings");
    setSettings(next);
    setMime(next.mime_allowlist ?? "");
  }

  useEffect(() => {
    void load().catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Could not load settings");
    });
  }, []);

  async function saveMime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/settings/mime_allowlist", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          value: String(data.get("mime_allowlist") || ""),
        }),
      });
      setFlash("Global allowlist saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveGate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const allow = data.get("allow_uploads") === "on";
    const mb = Number(data.get("max_mb") || 100);
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/settings/allow_uploads", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: allow ? "true" : "false" }),
      });
      await api("/api/admin/settings/max_file_size_bytes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: String(Math.round(mb * 1048576)) }),
      });
      setFlash("Upload gate saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  const maxMb = Math.max(
    1,
    Math.round((Number(settings?.max_file_size_bytes) || 104857600) / 1048576),
  );

  return (
    <ScreenChrome
      kicker="god mode"
      title={panel.type === "mime" ? "MIME allowlist" : "Upload gate"}
      onBack={onHub}
      backLabel="Staff"
      lede={
        panel.type === "mime"
          ? "Users with an empty personal list inherit this. Empty global is fail-closed."
          : "The off switch stops everyone, including you."
      }
    >
      <div className="row-actions">
        <Button
          type="button"
          variant={panel.type === "mime" ? "default" : "outline"}
          className="min-h-11"
          onClick={() => send({ type: "SHOW", panel: "mime" })}
        >
          MIME
        </Button>
        <Button
          type="button"
          variant={panel.type === "gate" ? "default" : "outline"}
          className="min-h-11"
          onClick={() => send({ type: "SHOW", panel: "gate" })}
        >
          Gate
        </Button>
      </div>
      {flash ? <p className="ok">{flash}</p> : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {panel.type === "mime" ? (
        <form className="login-form" onSubmit={(event) => void saveMime(event)}>
          <MimePicker name="mime_allowlist" value={mime} onChange={setMime} />
          <p className="lede">
            Source: {settings?.mime_allowlist_source ?? "default"}.
          </p>
          <Button type="submit" className="login-submit" disabled={busy}>
            Save allowlist
          </Button>
        </form>
      ) : (
        <form className="login-form" onSubmit={(event) => void saveGate(event)}>
          <label className="toggle">
            <input
              type="checkbox"
              name="allow_uploads"
              defaultChecked={settings?.allow_uploads !== false}
              key={String(settings?.allow_uploads)}
            />
            uploads on
          </label>
          <label className="field">
            <span>Max file size (MB)</span>
            <input
              name="max_mb"
              type="number"
              min={1}
              max={1024}
              defaultValue={maxMb}
              key={maxMb}
            />
          </label>
          <Button type="submit" className="login-submit" disabled={busy}>
            Save gate
          </Button>
        </form>
      )}
    </ScreenChrome>
  );
}
