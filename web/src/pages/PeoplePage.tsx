import { type FormEvent, useEffect, useState } from "react";
import { api, apiList } from "@/api/client";
import { downloadAuthorized } from "@/api/download";
import type { UserRecord } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { MimePicker } from "@/components/mime/MimePicker";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reducePeople } from "@/fsm/panels";
import { useMachine } from "@/fsm/use-machine";
import { bytesToMb, fmtBytes, mbToBytes } from "@/lib/format";

const PAGE = 50;

export function PeoplePage({ onHub }: { onHub?: () => void }) {
  const { me } = useAuth();
  const [state, send] = useMachine(reducePeople, { type: "list" as const });
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [mime, setMime] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiList<UserRecord>(`/api/admin/users?skip=0&limit=${PAGE}`)
      .then((page) => {
        if (!cancelled) {
          setUsers(page.items);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load people");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const list = users.filter((user) => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return user.username.toLowerCase().includes(q) || user.role.includes(q);
  });

  const editing =
    state.type === "edit"
      ? users.find((user) => user.id === state.userId)
      : undefined;

  async function saveUser(event: FormEvent<HTMLFormElement>, user: UserRecord) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const updated = await api<UserRecord>(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        is_active: user.id === me?.id ? true : data.get("is_active") === "on",
        upload_quota_bytes: mbToBytes(String(data.get("quota_mb") ?? "")),
        upload_quota_count: String(data.get("upload_quota_count") || "")
          ? Number(data.get("upload_quota_count"))
          : null,
        allowed_mime_types: String(data.get("allowed_mime_types") || "") || null,
        reset_usage: data.get("reset_usage") === "on",
      }),
    });
    setUsers((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
    setFlash(`Saved ${updated.username}.`);
    send({ type: "BACK" });
  }

  if (state.type === "edit" && editing) {
    const self = editing.id === me?.id;
    const locked = editing.role === "developer" && me?.role !== "developer";
    return (
      <ScreenChrome
        kicker={editing.role}
        title={editing.username}
        onBack={() => send({ type: "BACK" })}
      >
        {locked ? (
          <p className="lede">Superusers cannot edit god-mode accounts.</p>
        ) : (
          <form className="login-form" onSubmit={(event) => void saveUser(event, editing)}>
            {self ? (
              <span className="chip">signed in</span>
            ) : (
              <label className="toggle">
                <input
                  type="checkbox"
                  name="is_active"
                  defaultChecked={editing.is_active}
                />
                active
              </label>
            )}
            <p className="lede">
              {fmtBytes(editing.uploaded_bytes)} of{" "}
              {fmtBytes(editing.upload_quota_bytes)}
            </p>
            <label className="toggle">
              <input type="checkbox" name="reset_usage" />
              reset used bytes and file count
            </label>
            <label className="field">
              <span>Quota (MB, empty = unlimited)</span>
              <input
                name="quota_mb"
                type="number"
                min={0}
                defaultValue={bytesToMb(editing.upload_quota_bytes)}
                placeholder="unlimited"
              />
            </label>
            <label className="field">
              <span>File count cap</span>
              <input
                name="upload_quota_count"
                type="number"
                min={1}
                defaultValue={editing.upload_quota_count ?? ""}
                placeholder="unlimited"
              />
            </label>
            <MimePicker
              name="allowed_mime_types"
              value={mime}
              onChange={setMime}
              hint="Empty inherits the global allowlist. Tap to toggle."
            />
            <Button type="submit" className="login-submit">
              Save access
            </Button>
          </form>
        )}
      </ScreenChrome>
    );
  }

  return (
    <ScreenChrome
      kicker="access"
      title="People"
      lede="Tap a person to edit quotas. Accounts are never deleted."
      onBack={onHub}
      backLabel="Staff"
    >
      <div className="row-actions">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized("/api/admin/users/export?format=csv", "people.csv")
          }
        >
          CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() =>
            void downloadAuthorized("/api/admin/users/export?format=json", "people.json")
          }
        >
          JSON
        </Button>
      </div>
      <p className="filter-row">
        <label className="sr-only" htmlFor="people-q">
          Filter people
        </label>
        <input
          id="people-q"
          type="search"
          placeholder="Filter by name or role"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {flash ? <p className="ok">{flash}</p> : null}
      <ul className="file-list">
        {list.map((user) => (
          <li key={user.id} className="file-row">
            <div className="file-head">
              <div>
                <p className="login-kicker">{user.role}</p>
                <h2>{user.username}</h2>
              </div>
              <span className="chip">{user.is_active ? "active" : "disabled"}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setMime(user.allowed_mime_types ?? "");
                send({ type: "EDIT", userId: user.id });
              }}
            >
              Edit
            </Button>
          </li>
        ))}
      </ul>
    </ScreenChrome>
  );
}
