import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/api/client";
import { clearSession, getSessionToken } from "@/api/session";
import type { FileUploadResponse, Me } from "@/api/types";
import { Button } from "@/components/ui/button";
import { fmtBytes, parseChips } from "@/lib/format";
import { refuseReason } from "@/lib/refuse";
import { LoginForm } from "./LoginForm";

type LastLink = {
  token: string;
  filename: string;
  hasPassword: boolean;
  maxDownloads: number | null;
};

function isStaff(me: Me): boolean {
  return me.role === "superuser" || me.role === "developer";
}

export function DropPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [boot, setBoot] = useState(true);
  const [notice, setNotice] = useState("");
  const [noticeOk, setNoticeOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ttl, setTtl] = useState("86400");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [linkPassword, setLinkPassword] = useState("");
  const [last, setLast] = useState<LastLink | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadMe = useCallback(async () => {
    if (!getSessionToken()) {
      setMe(null);
      setBoot(false);
      return;
    }
    try {
      setMe(await api<Me>("/api/auth/me"));
    } catch {
      clearSession();
      setMe(null);
    } finally {
      setBoot(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  async function sendFile(file: File) {
    if (!me || busy) {
      return;
    }
    const reason = refuseReason(me, file);
    if (reason) {
      setNotice(reason);
      setNoticeOk(false);
      return;
    }
    const body = new FormData();
    body.append("file", file);
    if (ttl) {
      body.append(
        "expires_at",
        new Date(Date.now() + Number(ttl) * 1000).toISOString(),
      );
    }
    if (maxDownloads) {
      body.append("max_downloads", maxDownloads);
    }
    if (linkPassword) {
      body.append("link_password", linkPassword);
    }
    setBusy(true);
    setNotice(`Sending ${file.name}…`);
    setNoticeOk(true);
    try {
      const result = await api<FileUploadResponse>("/api/files", {
        method: "POST",
        body,
      });
      setLast({
        token: result.download_link.token,
        filename: result.file.filename,
        hasPassword: result.download_link.has_password,
        maxDownloads: result.download_link.max_downloads,
      });
      setNotice("Link minted. Copy the gate path.");
      setNoticeOk(true);
      setMe(await api<Me>("/api/auth/me"));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Upload failed");
      setNoticeOk(false);
    } finally {
      setBusy(false);
    }
  }

  function takeFiles(list: FileList | null) {
    const file = list?.[0];
    if (file) {
      void sendFile(file);
    }
  }

  if (boot) {
    return <p className="lede">Loading session…</p>;
  }
  if (!me) {
    return <LoginForm onSignedIn={() => void loadMe()} />;
  }

  const types = parseChips(me.effective_mime_types || me.allowed_mime_types);

  return (
    <div className="drop-layout">
      <section className="hatch-card">
        <h1>Drop a file</h1>
        <p className="lede">
          {fmtBytes(me.uploaded_bytes)} used · {fmtBytes(me.upload_quota_bytes)} ·{" "}
          {me.upload_count}
          {me.upload_quota_count != null ? ` / ${me.upload_quota_count}` : ""} files
        </p>
        <div
          className={`drop-hatch${busy ? " busy" : ""}`}
          role="button"
          tabIndex={0}
          aria-label="Choose a file to upload"
          aria-busy={busy}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            takeFiles(event.dataTransfer.files);
          }}
        >
          <p>
            {busy
              ? "Sending to origin…"
              : "Drop or click. One file at a time."}
          </p>
          <input
            ref={inputRef}
            type="file"
            hidden
            onChange={(event) => {
              takeFiles(event.target.files);
              event.currentTarget.value = "";
            }}
          />
        </div>
        <div className="stack">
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
          <label className="field">
            <span>Link password (optional, write-once)</span>
            <input
              type="password"
              autoComplete="new-password"
              value={linkPassword}
              onChange={(event) => setLinkPassword(event.target.value)}
            />
          </label>
          {notice ? (
            <p className={noticeOk ? "ok" : "error"} role="status">
              {notice}
            </p>
          ) : null}
        </div>
      </section>
      <section className="hatch-card">
        <h2>Types you may send</h2>
        <p className="lede">
          {me.allow_uploads === false
            ? "Uploads are off for everyone, including staff."
            : `Max size ${fmtBytes(me.max_file_size_bytes)}. Staff bypass MIME.`}
        </p>
        <div className="chip-row">
          {types.length
            ? types.map((type) => (
                <span className="chip" key={type}>
                  {type}
                </span>
              ))
            : <span className="chip">{isStaff(me) ? "staff bypass" : "fail closed"}</span>}
        </div>
        {last ? (
          <div className="result">
            <h2>{last.filename}</h2>
            <p>
              <code>{`/d/${last.token}`}</code>
            </p>
            <Button
              type="button"
              className="min-h-11"
              onClick={() => void navigator.clipboard.writeText(`/d/${last.token}`)}
            >
              Copy link
            </Button>
            <p className="lede">
              {last.hasPassword ? "passworded · " : ""}
              {last.maxDownloads != null
                ? `${last.maxDownloads} downloads max`
                : "unlimited downloads"}
            </p>
          </div>
        ) : (
          <p className="lede">No file this session yet.</p>
        )}
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            clearSession();
            setMe(null);
          }}
        >
          Sign out
        </Button>
      </section>
    </div>
  );
}
