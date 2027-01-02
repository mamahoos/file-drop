import { type FormEvent, useId, useState } from "react";
import { api } from "@/api/client";
import { setSessionToken } from "@/api/session";
import type { TokenResponse } from "@/api/types";
import { PasswordField } from "@/components/login/PasswordField";
import { TextField } from "@/components/login/TextField";
import { Button } from "@/components/ui/button";

type LoginFormProps = {
  onSignedIn: () => void;
};

export function LoginForm({ onSignedIn }: LoginFormProps) {
  const errorId = useId();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const username = String(data.get("username") ?? "");
    const password = String(data.get("password") ?? "");
    setPending(true);
    setError("");
    try {
      const token = await api<TokenResponse>("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      setSessionToken(token.access_token);
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="login-stage">
      <section className="login-panel stage-in" aria-labelledby="login-heading">
        <header className="login-copy">
          <p className="login-kicker">File Drop</p>
          <h1 id="login-heading">Sign in</h1>
          <p className="lede">
            Invite-only. Use the account an admin created for you.
          </p>
        </header>
        <form className="login-form" onSubmit={onSubmit}>
          <TextField
            id="login-username"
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
            id="login-password"
            name="password"
            label="Password"
            required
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
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </section>
    </div>
  );
}
