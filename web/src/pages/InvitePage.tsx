import { type FormEvent, useEffect, useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "@/api/client";
import { setSessionToken } from "@/api/session";
import type { InvitePublic, TokenResponse } from "@/api/types";
import { PasswordField } from "@/components/login/PasswordField";
import { TextField } from "@/components/login/TextField";
import { Button } from "@/components/ui/button";
import { fmtBytes, parseChips } from "@/lib/format";

export function InvitePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const errorId = useId();
  const [preview, setPreview] = useState<InvitePublic | null>(null);
  const [missing, setMissing] = useState(false);
  const [boot, setBoot] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api<InvitePublic>(
          `/api/auth/invite/${encodeURIComponent(token)}`,
        );
        if (!cancelled) {
          setPreview(data);
          setMissing(false);
        }
      } catch {
        if (!cancelled) {
          setPreview(null);
          setMissing(true);
        }
      } finally {
        if (!cancelled) {
          setBoot(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");
    setPending(true);
    setError("");
    try {
      await api("/api/auth/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, username, password }),
      });
      const session = await api<TokenResponse>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      setSessionToken(session.access_token);
      void navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setPending(false);
    }
  }

  if (boot) {
    return (
      <div className="login-stage">
        <p className="lede">Loading invite…</p>
      </div>
    );
  }

  if (missing || !preview) {
    return (
      <div className="login-stage is-dead">
        <section className="login-panel" aria-labelledby="invite-heading">
          <header className="login-copy">
            <p className="login-kicker">File Drop</p>
            <h1 id="invite-heading">Invite missing</h1>
            <p className="lede">This link is not in the catalog.</p>
          </header>
          <p>
            <Link className="login-alt" to="/">
              Sign in
            </Link>
          </p>
        </section>
      </div>
    );
  }

  const types = parseChips(preview.allowed_mime_types);
  const quotaCount =
    preview.upload_quota_count == null
      ? "unlimited files"
      : `${preview.upload_quota_count} files`;

  return (
    <div className={preview.valid ? "login-stage" : "login-stage is-dead"}>
      <section className="login-panel" aria-labelledby="invite-heading">
        <header className="login-copy">
          <p className="login-kicker">Invite</p>
          <h1 id="invite-heading">{preview.valid ? "Join" : "Invite closed"}</h1>
          <p className="lede">
            Role {preview.role}. Quota {fmtBytes(preview.upload_quota_bytes)} ·{" "}
            {quotaCount}.
          </p>
        </header>
        <div className="chip-row" aria-label="Allowed types">
          {types.length ? (
            types.map((type) => (
              <span className="chip" key={type}>
                {type}
              </span>
            ))
          ) : (
            <span className="chip">inherit global types</span>
          )}
        </div>
        {preview.valid ? (
          <form className="login-form" onSubmit={onSubmit}>
            <TextField
              id="invite-username"
              name="username"
              label="Username"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              describedBy={error ? errorId : undefined}
              aria-invalid={error ? true : undefined}
            />
            <PasswordField
              id="invite-password"
              name="password"
              label="Password (8+)"
              required
              minLength={8}
              autoComplete="new-password"
              describedBy={error ? errorId : undefined}
              aria-invalid={error ? true : undefined}
            />
            {error ? (
              <p id={errorId} className="error" role="alert">
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              size="lg"
              className="login-submit"
              disabled={pending}
            >
              {pending ? "Creating account…" : "Create account"}
            </Button>
          </form>
        ) : (
          <p className="error" role="status">
            Used, revoked, or expired.
          </p>
        )}
        <p>
          <Link className="login-alt" to="/">
            Sign in
          </Link>
        </p>
      </section>
    </div>
  );
}
