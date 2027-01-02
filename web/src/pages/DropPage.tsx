import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Link } from "react-router";
import { apiList, apiUpload } from "@/api/client";
import type { FileUploadResponse, StoredFile } from "@/api/types";
import { useAuth } from "@/auth/AuthProvider";
import { PasswordField } from "@/components/login/PasswordField";
import { AsciiMeter } from "@/components/meter/AsciiMeter";
import { Button } from "@/components/ui/button";
import { reduceDrop } from "@/fsm/drop";
import { useMachine } from "@/fsm/use-machine";
import { meterRatio, meterTone } from "@/lib/ascii-meter";
import { fmtBytes, parseChips, relativeTime } from "@/lib/format";
import { mimeShort } from "@/lib/mime";
import { refuseReason } from "@/lib/refuse";
import { isStaff } from "@/lib/staff";

const TTL = [
  ["3600", "1h"],
  ["86400", "1d"],
  ["604800", "7d"],
  ["", "never"],
] as const;

export function DropPage() {
  const { me, refresh } = useAuth();
  const [state, send] = useMachine(reduceDrop, { type: "hatch" as const });
  const [ttl, setTtl] = useState("86400");
  const [maxDownloads, setMaxDownloads] = useState("");
  const [linkPassword, setLinkPassword] = useState("");
  const [progress, setProgress] = useState({ pct: 0, loaded: 0, total: 0 });
  const [recent, setRecent] = useState<StoredFile[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void apiList<StoredFile>("/api/files?skip=0&limit=3")
      .then((page) => {
        if (!cancelled) {
          setRecent(page.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRecent([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [state.type]);

  if (!me) {
    return null;
  }

  async function sendFile(file: File) {
    if (!me || state.type === "sending") {
      return;
    }
    const reason = refuseReason(me, file);
    if (reason) {
      send({ type: "FAIL", reason });
      return;
    }
    send({ type: "SEND", name: file.name });
    setProgress({ pct: 0, loaded: 0, total: file.size });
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
    try {
      const result = await apiUpload<FileUploadResponse>(
        "/api/files",
        body,
        (event) => setProgress(event),
      );
      send({
        type: "OK",
        link: {
          fileId: result.file.id,
          token: result.download_link.token,
          filename: result.file.filename,
          hasPassword: result.download_link.has_password,
          maxDownloads: result.download_link.max_downloads,
        },
      });
      await refresh();
    } catch (err) {
      send({
        type: "FAIL",
        reason: err instanceof Error ? err.message : "Upload failed",
      });
    }
  }

  function takeFiles(list: FileList | null) {
    const file = list?.[0];
    if (file) {
      void sendFile(file);
    }
  }

  const types = parseChips(me.effective_mime_types || me.allowed_mime_types);
  const quotaRatio = meterRatio(me.uploaded_bytes, me.upload_quota_bytes);
  const quota = `${fmtBytes(me.uploaded_bytes)} used · ${fmtBytes(me.upload_quota_bytes)}`;

  if (state.type === "sending") {
    const known = progress.total > 0;
    return (
      <section className="drop-stage">
        <div className="drop-hatch" aria-busy="true">
          <p className="login-kicker">sending</p>
          <p className="hatch-line">{state.name}</p>
          <AsciiMeter
            label="upload"
            ratio={known ? progress.pct / 100 : null}
            tone={meterTone(known ? progress.pct / 100 : null)}
            indeterminate={!known || progress.pct === 0}
            detail={
              known
                ? `${fmtBytes(progress.loaded)} / ${fmtBytes(progress.total)} · ${progress.pct}%`
                : "negotiating origin…"
            }
          />
        </div>
      </section>
    );
  }

  if (state.type === "blocked") {
    return (
      <section className="drop-stage">
        <div className="drop-hatch">
          <p className="login-kicker">hatch</p>
          <p className="hatch-line">Cannot send</p>
          <p className="error" role="alert">
            {state.reason}
          </p>
        </div>
        <footer className="drop-foot">
          <Button className="min-h-11" onClick={() => send({ type: "RESET" })}>
            Back to hatch
          </Button>
        </footer>
      </section>
    );
  }

  if (state.type === "done") {
    const path = `/d/${state.link.token}`;
    return (
      <section className="drop-stage">
        <div className="drop-hatch">
          <p className="login-kicker">minted</p>
          <p className="hatch-line">{state.link.filename}</p>
          <p>
            <code>{path}</code>
          </p>
          <p className="lede">
            {state.link.hasPassword ? "passworded · " : ""}
            {state.link.maxDownloads != null
              ? `${state.link.maxDownloads} downloads max`
              : "unlimited downloads"}
          </p>
        </div>
        <footer className="drop-foot">
          <Button
            className="min-h-11"
            onClick={() => void navigator.clipboard.writeText(path)}
          >
            Copy link
          </Button>
          <Button variant="outline" className="min-h-11" asChild>
            <a href={path}>Open gate</a>
          </Button>
          <Button variant="ghost" className="min-h-11" asChild>
            <Link to={`/library?file=${state.link.fileId}`}>Library</Link>
          </Button>
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => send({ type: "RESET" })}
          >
            Drop another
          </Button>
        </footer>
      </section>
    );
  }

  if (state.type === "options") {
    return (
      <section className="library">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11"
          onClick={() => send({ type: "CLOSE_OPTIONS" })}
        >
          Back
        </Button>
        <header className="login-copy">
          <p className="login-kicker">link</p>
          <h1>Link options</h1>
          <p className="lede">Then drop one file. Password is write-once.</p>
        </header>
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
          <span>Link password (optional)</span>
          <input
            type="password"
            autoComplete="new-password"
            value={linkPassword}
            onChange={(event) => setLinkPassword(event.target.value)}
          />
        </label>
        <Button className="login-submit" onClick={() => inputRef.current?.click()}>
          Choose file
        </Button>
        <input
          ref={inputRef}
          type="file"
          hidden
          onChange={(event) => {
            takeFiles(event.target.files);
            event.currentTarget.value = "";
          }}
        />
      </section>
    );
  }

  const ttlHint =
    ttl === "3600"
      ? "expires in 1 hour"
      : ttl === "86400"
        ? "expires in 1 day"
        : ttl === "604800"
          ? "expires in 7 days"
          : "never expires";
  const hitsHint = maxDownloads
    ? `${maxDownloads} download${maxDownloads === "1" ? "" : "s"} max`
    : "unlimited downloads";
  const typeChips = types.slice(0, 8);

  return (
    <section className="drop-workspace stage-in">
      <div
        className="drop-hatch"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          takeFiles(event.dataTransfer.files);
        }}
      >
        <Upload aria-hidden="true" size={28} />
        <p className="hatch-line">Drop a file</p>
        <p className="drop-hint">One at a time. Drag in, or use the button.</p>
        <Button
          type="button"
          className="min-h-11"
          onClick={(event) => {
            event.stopPropagation();
            inputRef.current?.click();
          }}
        >
          Choose file
        </Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        hidden
        onChange={(event) => {
          takeFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
      <aside className="drop-rail" aria-label="Upload context">
        <section className="drop-card">
          <h2>Storage</h2>
          {quotaRatio != null ? (
            <AsciiMeter
              label="quota"
              ratio={quotaRatio}
              tone={meterTone(quotaRatio, me.allow_uploads === false)}
              detail={quota}
            />
          ) : (
            <p className="lede">{quota}</p>
          )}
          <p className="lede">
            {me.upload_count}
            {me.upload_quota_count != null ? ` / ${me.upload_quota_count}` : ""}{" "}
            files · {fmtBytes(me.max_file_size_bytes)} each
            {me.allow_uploads === false ? " · uploads off" : ""}
          </p>
        </section>
        <section className="drop-card">
          <h2>This link</h2>
          <p className="lede">
            {ttlHint}
            {linkPassword ? " · passworded" : ""} · {hitsHint}
          </p>
          <div className="chip-row" role="group" aria-label="Link lifetime">
            {TTL.map(([value, label]) => (
              <Button
                key={label}
                type="button"
                variant={ttl === value ? "default" : "outline"}
                size="sm"
                className="min-h-11"
                aria-pressed={ttl === value}
                onClick={() => setTtl(value)}
              >
                {label}
              </Button>
            ))}
          </div>
          <label className="field">
            <span>Max downloads</span>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="unlimited"
              value={maxDownloads}
              onChange={(event) => setMaxDownloads(event.target.value)}
            />
          </label>
          <PasswordField
            id="drop-link-password"
            label="Link password"
            autoComplete="new-password"
            value={linkPassword}
            onChange={(event) => setLinkPassword(event.target.value)}
          />
        </section>
        <section className="drop-card">
          <h2>Allowed types</h2>
          {typeChips.length ? (
            <div className="chip-row">
              {typeChips.map((type) => (
                <span key={type} className="chip" title={type}>
                  {mimeShort(type)}
                </span>
              ))}
              {types.length > typeChips.length ? (
                <span className="chip">+{types.length - typeChips.length}</span>
              ) : null}
            </div>
          ) : (
            <p className="lede">
              {isStaff(me) ? "Staff can send any sniffed type." : "Fail closed."}
            </p>
          )}
        </section>
        <section className="drop-card">
          <h2>Recent</h2>
          {recent.length === 0 ? (
            <p className="lede">Nothing in the library yet.</p>
          ) : (
            recent.map((file) => (
              <Link
                key={file.id}
                className="recent-row"
                to={`/library?file=${file.id}`}
              >
                <strong>{file.filename}</strong>
                <span>
                  {fmtBytes(file.size_bytes)} · {relativeTime(file.created_at)}
                </span>
              </Link>
            ))
          )}
        </section>
      </aside>
    </section>
  );
}
