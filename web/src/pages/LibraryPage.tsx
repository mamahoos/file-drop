import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api, apiList } from "@/api/client";
import type { DownloadLink, StoredFile } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { PasswordField } from "@/components/login/PasswordField";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { Button } from "@/components/ui/button";
import { reduceLibrary } from "@/fsm/library";
import { useMachine } from "@/fsm/use-machine";
import { fmtBytes, relativeTime } from "@/lib/format";
import { linkStatus } from "@/lib/links";
import { mimeShort } from "@/lib/mime";
import { isStaff } from "@/lib/staff";

const PAGE = 50;

export function LibraryPage() {
  const { me } = useAuth();
  const [params, setParams] = useSearchParams();
  const [state, send] = useMachine(reduceLibrary, { type: "loading" as const });
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [total, setTotal] = useState(0);
  const [links, setLinks] = useState<DownloadLink[]>([]);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [ttl, setTtl] = useState("86400");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const search = new URLSearchParams();
        search.set("skip", "0");
        search.set("limit", String(PAGE));
        if (showAll) {
          search.set("all", "1");
        }
        const page = await apiList<StoredFile>(`/api/files?${search}`);
        if (cancelled) {
          return;
        }
        setFiles(page.items);
        setTotal(page.total);
        send({ type: "LOADED", empty: page.items.length === 0 });
      } catch (err) {
        if (!cancelled) {
          send({
            type: "FAIL",
            message: err instanceof Error ? err.message : "Could not load library",
          });
        }
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [showAll]);

  useEffect(() => {
    const fileId = Number(params.get("file") || 0);
    if (fileId && (state.type === "list" || state.type === "empty")) {
      send({ type: "OPEN_LINKS", fileId });
    }
  }, [params, state.type, send]);

  const openId = state.type === "links" ? state.fileId : null;

  useEffect(() => {
    if (!openId) {
      setLinks([]);
      return;
    }
    let cancelled = false;
    void api<DownloadLink[]>(`/api/files/${openId}/links`)
      .then((items) => {
        if (!cancelled) {
          setLinks(items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLinks([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [openId]);

  const filtered = files.filter((file) => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return true;
    }
    return (
      file.filename.toLowerCase().includes(q) ||
      (file.mime_type || "").toLowerCase().includes(q) ||
      (file.uploader_username || "").toLowerCase().includes(q)
    );
  });

  async function confirmDelete() {
    if (state.type !== "confirmDelete") {
      return;
    }
    const id = state.fileId;
    await api(`/api/files/${id}`, { method: "DELETE" });
    const next = files.filter((file) => file.id !== id);
    setFiles(next);
    setTotal((n) => Math.max(0, n - 1));
    send({ type: "LOADED", empty: next.length === 0 });
    setParams({});
  }

  async function onMint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!openId || busy) {
      return;
    }
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const created = await api<DownloadLink>(`/api/files/${openId}/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expires_at: ttl
            ? new Date(Date.now() + Number(ttl) * 1000).toISOString()
            : null,
          max_downloads: maxDownloads ? Number(maxDownloads) : null,
          link_password: String(data.get("link_password") || "") || null,
        }),
      });
      setLinks((current) => [created, ...current]);
      event.currentTarget.reset();
      setMaxDownloads("");
    } finally {
      setBusy(false);
    }
  }

  if (state.type === "loading") {
    return (
      <ScreenChrome kicker="library" title="Library" lede="Loading files…">
        <p className="lede" aria-busy="true">
          Fetching your origin catalog.
        </p>
      </ScreenChrome>
    );
  }
  if (state.type === "error") {
    return (
      <ScreenChrome className="library-empty" kicker="library" title="Could not load">
        <p className="error" role="alert">
          {state.message}
        </p>
        <Button className="min-h-11" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </ScreenChrome>
    );
  }
  if (state.type === "empty") {
    return (
      <ScreenChrome
        className="library-empty"
        kicker="own files"
        title="Nothing here yet"
        lede="Drops you send land in this catalog. One file at a time."
      >
        <Button asChild className="min-h-11">
          <Link to="/">Go to Drop</Link>
        </Button>
      </ScreenChrome>
    );
  }
  if (state.type === "confirmDelete") {
    const file = files.find((item) => item.id === state.fileId);
    return (
      <ScreenChrome
        kicker="delete"
        title={file?.filename ?? "Delete file"}
        lede="The object is removed. Existing gates stop."
        onBack={() => send({ type: "BACK" })}
      >
        <Button variant="destructive" className="min-h-11" onClick={() => void confirmDelete()}>
          Confirm delete
        </Button>
      </ScreenChrome>
    );
  }
  if (state.type === "links") {
    const file = files.find((item) => item.id === state.fileId);
    return (
      <ScreenChrome
        kicker="links"
        title={file?.filename ?? "File"}
        lede={
          file
            ? `${fmtBytes(file.size_bytes)} · ${mimeShort(file.mime_type || "file")} · ${relativeTime(file.created_at)}`
            : "Password is write-once. Revoke stops new downloads."
        }
        onBack={() => {
          send({ type: "BACK" });
          setParams({});
        }}
      >
        <form className="login-form" onSubmit={(event) => void onMint(event)}>
          <fieldset className="field">
            <legend>Expiry</legend>
            <div className="chip-row">
              {(
                [
                  ["3600", "1h"],
                  ["86400", "1d"],
                  ["604800", "7d"],
                  ["", "never"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={label}
                  type="button"
                  variant={ttl === value ? "default" : "outline"}
                  size="sm"
                  className="min-h-11"
                  onClick={() => setTtl(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
          <label className="field">
            <span>Max downloads</span>
            <input
              type="number"
              min={1}
              placeholder="unlimited"
              value={maxDownloads}
              onChange={(event) => setMaxDownloads(event.target.value)}
            />
          </label>
          <PasswordField
            id="link-password"
            name="link_password"
            label="Password (optional)"
            autoComplete="new-password"
          />
          <Button type="submit" className="login-submit" disabled={busy}>
            {busy ? "Minting…" : "Mint link"}
          </Button>
        </form>
        {links.length === 0 ? (
          <p className="lede">No links yet. Mint one above.</p>
        ) : (
          <ul className="file-list">
            {links.map((link) => {
              const status = linkStatus(link);
              const path = `/d/${link.token}`;
              return (
                <li key={link.id} className="file-row">
                  <div className="file-head">
                    <code>{path}</code>
                    <span className="chip">{status}</span>
                  </div>
                  <p className="lede">
                    {link.download_count}
                    {link.max_downloads != null ? ` / ${link.max_downloads}` : ""}{" "}
                    downloads · expires {relativeTime(link.expires_at)}
                  </p>
                  <div className="row-actions">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={() => void navigator.clipboard.writeText(path)}
                    >
                      Copy
                    </Button>
                    {status === "open" ? (
                      <Button
                        type="button"
                        variant="destructive"
                        className="min-h-11"
                        onClick={() =>
                          void api(`/api/links/${link.id}/revoke`, {
                            method: "POST",
                          }).then(() =>
                            setLinks((current) =>
                              current.map((item) =>
                                item.id === link.id
                                  ? { ...item, is_active: false }
                                  : item,
                              ),
                            ),
                          )
                        }
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => send({ type: "ASK_DELETE", fileId: state.fileId })}
        >
          Delete file
        </Button>
      </ScreenChrome>
    );
  }

  const usedBytes = files.reduce((sum, file) => sum + file.size_bytes, 0);

  return (
    <ScreenChrome
      kicker="own files"
      title="Library"
      lede={`${total} file${total === 1 ? "" : "s"} · ${fmtBytes(usedBytes)}${
        showAll ? " · everyone on this origin" : ""
      }`}
    >
      <p className="filter-row">
        <label className="sr-only" htmlFor="library-q">
          Filter files
        </label>
        <input
          id="library-q"
          type="search"
          value={query}
          placeholder="Filter by name or type"
          onChange={(event) => setQuery(event.target.value)}
        />
        {isStaff(me) ? (
          <Button
            type="button"
            variant={showAll ? "default" : "outline"}
            className="min-h-11"
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll ? "Everyone" : "Mine"}
          </Button>
        ) : null}
      </p>
      {filtered.length === 0 ? (
        <p className="lede">No files match that filter.</p>
      ) : (
        <ul className="file-list">
          {filtered.map((file) => (
            <li key={file.id}>
              <button
                type="button"
                className="library-row"
                onClick={() => {
                  send({ type: "OPEN_LINKS", fileId: file.id });
                  setParams({ file: String(file.id) });
                }}
              >
                <strong>{file.filename}</strong>
                <span>
                  {mimeShort(file.mime_type || "file")} · {fmtBytes(file.size_bytes)} ·{" "}
                  {relativeTime(file.created_at)}
                  {showAll && file.uploader_username
                    ? ` · ${file.uploader_username}`
                    : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length < total ? (
        <p className="lede">{files.length} of {total}</p>
      ) : null}
    </ScreenChrome>
  );
}
