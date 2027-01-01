import { type FormEvent, useEffect, useState } from "react";
import { api, apiList } from "@/api/client";
import { downloadAuthorized } from "@/api/download";
import type { InviteRecord } from "@/api/types";
import { MimePicker } from "@/components/mime/MimePicker";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reduceInvites } from "@/fsm/panels";
import { useMachine } from "@/fsm/use-machine";
import { fmtBytes, mbToBytes, parseChips, relativeTime } from "@/lib/format";

const PAGE = 50;
const FILTERS = ["open", "used", "revoked", "expired", "all"] as const;

export function InvitesPage({ onHub }: { onHub?: () => void }) {
  const [state, send] = useMachine(reduceInvites, { type: "list" as const });
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("open");
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [hours, setHours] = useState("72");
  const [busy, setBusy] = useState(false);
  const [mime, setMime] = useState("image/*,application/pdf,text/plain");

  async function load(reset: boolean) {
    const skip = reset ? 0 : invites.length;
    const page = await apiList<InviteRecord>(
      `/api/admin/invites?skip=${skip}&limit=${PAGE}`,
    );
    setTotal(page.total);
    setInvites(reset ? page.items : [...invites, ...page.items]);
  }

  useEffect(() => {
    let cancelled = false;
    apiList<InviteRecord>(`/api/admin/invites?skip=0&limit=${PAGE}`)
      .then((page) => {
        if (!cancelled) {
          setInvites(page.items);
          setTotal(page.total);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load invites");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = invites.filter((invite) =>
    filter === "all" ? true : invite.status === filter,
  );

  async function onMint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const expiresAt = String(data.get("expires_at") || "");
    setBusy(true);
    setFlash("");
    try {
      const minted = await api<InviteRecord>("/api/admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: String(data.get("role") || "user"),
          allowed_mime_types:
            String(data.get("allowed_mime_types") || "") || null,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          expires_hours: expiresAt ? null : hours ? Number(hours) : 72,
          upload_quota_bytes: mbToBytes(String(data.get("quota_mb") ?? "")),
          upload_quota_count: String(data.get("upload_quota_count") || "")
            ? Number(data.get("upload_quota_count"))
            : null,
        }),
      });
      setInvites((current) => [minted, ...current]);
      setTotal((n) => n + 1);
      setFlash(`Minted ${minted.invite_path}`);
      event.currentTarget.reset();
      setHours("72");
      setMime("image/*,application/pdf,text/plain");
      send({ type: "BACK" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mint failed");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: number) {
    const updated = await api<InviteRecord>(
      `/api/admin/invites/${id}/revoke`,
      { method: "POST" },
    );
    setInvites((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  if (state.type === "mint") {
    return (
      <ScreenChrome
        kicker="mint"
        title="New invite"
        lede="The recipient sees role, quota, and MIME before they pick a username."
        onBack={() => send({ type: "BACK" })}
      >
        <form className="login-form" onSubmit={(event) => void onMint(event)}>
          <label className="field">
            <span>Role</span>
            <select name="role" defaultValue="user">
              <option value="user">user — upload own files</option>
              <option value="superuser">superuser — manage people</option>
            </select>
          </label>
          <label className="field">
            <span>Quota (MB)</span>
            <input
              name="quota_mb"
              type="number"
              min={0}
              step={1}
              placeholder="unlimited"
            />
          </label>
          <label className="field">
            <span>File count cap</span>
            <input
              name="upload_quota_count"
              type="number"
              min={1}
              placeholder="unlimited"
            />
          </label>
          <MimePicker
            name="allowed_mime_types"
            value={mime}
            onChange={setMime}
            hint="Empty inherits the global allowlist after they sign up."
          />
          <fieldset className="field">
            <legend>Expires</legend>
            <div className="chip-row">
              {(["24", "72", "168"] as const).map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={hours === value ? "default" : "outline"}
                  size="sm"
                  className="min-h-11"
                  onClick={() => setHours(value)}
                >
                  {value === "24" ? "1d" : value === "72" ? "3d" : "7d"}
                </Button>
              ))}
            </div>
            <input
              name="expires_hours"
              type="hidden"
              value={hours}
              readOnly
            />
          </fieldset>
          <label className="field">
            <span>Or pick a time</span>
            <input type="datetime-local" name="expires_at" />
          </label>
          <Button type="submit" className="login-submit" disabled={busy}>
            {busy ? "Minting…" : "Mint invite"}
          </Button>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </ScreenChrome>
    );
  }

  return (
    <ScreenChrome
      kicker="issued"
      title="Invites"
      onBack={onHub}
      backLabel="Staff"
    >
      <Button className="min-h-11" onClick={() => send({ type: "MINT" })}>
        New invite
      </Button>
        <div className="row-actions">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() =>
              void downloadAuthorized(
                "/api/admin/invites/export?format=csv",
                "invites.csv",
              )
            }
          >
            Download CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() =>
              void downloadAuthorized(
                "/api/admin/invites/export?format=json",
                "invites.json",
              )
            }
          >
            Download JSON
          </Button>
        </div>
        <div className="chip-row" role="tablist" aria-label="Invite status">
          {FILTERS.map((item) => (
            <Button
              key={item}
              type="button"
              variant={filter === item ? "default" : "outline"}
              size="sm"
              className="min-h-11"
              onClick={() => setFilter(item)}
            >
              {item}
            </Button>
          ))}
        </div>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {visible.length === 0 ? (
          <p className="lede">Nothing in this filter.</p>
        ) : (
          <ul className="file-list">
            {visible.map((invite) => (
              <li key={invite.id} className="file-row">
                <div className="file-head">
                  <div>
                    <p className="login-kicker">{invite.role}</p>
                    <h2>
                      {invite.status === "open" ? "Live invite" : invite.status}
                    </h2>
                  </div>
                  <span className={`chip status-${invite.status}`}>
                    {invite.status}
                  </span>
                </div>
                <p>
                  <code>{invite.invite_path}</code>
                </p>
                <p className="lede">
                  {fmtBytes(invite.upload_quota_bytes)} ·{" "}
                  {invite.upload_quota_count ?? "∞"} files · expires{" "}
                  {relativeTime(invite.expires_at)}
                </p>
                <div className="chip-row">
                  {parseChips(invite.allowed_mime_types).length ? (
                    parseChips(invite.allowed_mime_types).map((type) => (
                      <span className="chip" key={type}>
                        {type}
                      </span>
                    ))
                  ) : (
                    <span className="chip">inherit global types</span>
                  )}
                </div>
                {invite.used_by_username ? (
                  <p className="lede">
                    Used by {invite.used_by_username}{" "}
                    {relativeTime(invite.used_at)}
                  </p>
                ) : null}
                <div className="row-actions">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() =>
                      void navigator.clipboard.writeText(invite.invite_path)
                    }
                  >
                    Copy
                  </Button>
                  {invite.status === "open" ? (
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11"
                      onClick={() => void revoke(invite.id)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        {invites.length < total ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => void load(false)}
          >
            Load more
          </Button>
        ) : null}
      {flash ? <p className="ok">{flash}</p> : null}
    </ScreenChrome>
  );
}
