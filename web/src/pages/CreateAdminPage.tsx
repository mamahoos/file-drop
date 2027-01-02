import { type FormEvent, useState } from "react";
import { api } from "@/api/client";
import type { InviteRecord } from "@/api/types";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reduceCreateAdmin } from "@/fsm/create-admin";
import { useMachine } from "@/fsm/use-machine";
import { mbToBytes } from "@/lib/format";

export function CreateAdminPage({ onHub }: { onHub?: () => void }) {
  const [state, send] = useMachine(reduceCreateAdmin, { type: "intent" as const });
  const [hours, setHours] = useState("72");
  const [quotaMb, setQuotaMb] = useState("");
  const [copied, setCopied] = useState(false);

  async function mint(nextHours: number, nextQuota: string) {
    send({ type: "MINT", hours: nextHours, quotaMb: nextQuota });
    try {
      const minted = await api<InviteRecord>("/api/admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "superuser",
          expires_hours: nextHours,
          upload_quota_bytes: mbToBytes(nextQuota),
        }),
      });
      send({ type: "MINTED", path: minted.invite_path });
    } catch (err) {
      send({
        type: "FAIL",
        message: err instanceof Error ? err.message : "Could not mint invite",
      });
    }
  }

  function onSeat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(hours);
    const safeHours = Number.isFinite(parsed) && parsed >= 1 ? parsed : 72;
    void mint(safeHours, quotaMb);
  }

  if (state.type === "intent") {
    return (
      <ScreenChrome
        kicker="owner"
        title="New admin"
        lede="You mint a one-time link. They pick the username. They join as superuser — Staff, not god-mode."
        onBack={onHub}
        backLabel="Staff"
      >
        <ol className="wizard-steps" aria-label="Steps">
          <li className="on">Why</li>
          <li>Seat</li>
          <li>Link</li>
        </ol>
        <Button type="button" className="login-submit" onClick={() => send({ type: "NEXT" })}>
          Continue
        </Button>
      </ScreenChrome>
    );
  }

  if (state.type === "seat" || state.type === "minting") {
    const busy = state.type === "minting";
    return (
      <ScreenChrome
        kicker="seat"
        title="How long it lasts"
        lede="Role is locked to superuser. Empty quota means unlimited."
        onBack={() => send({ type: "BACK" })}
      >
        <ol className="wizard-steps" aria-label="Steps">
          <li>Why</li>
          <li className="on">Seat</li>
          <li>Link</li>
        </ol>
        <form className="login-form" onSubmit={onSeat}>
          <label className="field">
            <span>Link lifetime (hours)</span>
            <input
              type="number"
              min={1}
              max={720}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
              disabled={busy}
              required
            />
          </label>
          <label className="field">
            <span>Upload quota (MB, optional)</span>
            <input
              type="number"
              min={0}
              value={quotaMb}
              onChange={(event) => setQuotaMb(event.target.value)}
              placeholder="unlimited"
              disabled={busy}
            />
          </label>
          <Button type="submit" className="login-submit" disabled={busy}>
            {busy ? "Minting…" : "Mint admin invite"}
          </Button>
        </form>
      </ScreenChrome>
    );
  }

  if (state.type === "fail") {
    return (
      <ScreenChrome
        kicker="failed"
        title="Invite did not mint"
        lede={state.message}
        onBack={() => send({ type: "BACK" })}
      >
        <div className="row-actions">
          <Button
            type="button"
            className="login-submit"
            onClick={() => void mint(state.hours, state.quotaMb)}
          >
            Retry
          </Button>
        </div>
      </ScreenChrome>
    );
  }

  const href =
    typeof window === "undefined"
      ? state.path
      : new URL(state.path, window.location.origin).toString();

  return (
    <ScreenChrome
      kicker="one-time"
      title="Send this link"
      lede={`Valid about ${state.hours} hours. They choose their own username and password.`}
      onBack={onHub}
      backLabel="Staff"
    >
      <ol className="wizard-steps" aria-label="Steps">
        <li>Why</li>
        <li>Seat</li>
        <li className="on">Link</li>
      </ol>
      <p className="invite-link">{href}</p>
      <Button
        type="button"
        className="login-submit"
        onClick={() => {
          void navigator.clipboard.writeText(href).then(() => setCopied(true));
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => send({ type: "RESET" })}>
        Mint another
      </Button>
    </ScreenChrome>
  );
}
