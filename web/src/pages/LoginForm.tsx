import { type FormEvent, useState } from "react";
import { api } from "@/api/client";
import { setSessionToken } from "@/api/session";
import type { TokenResponse } from "@/api/types";
import { Button } from "@/components/ui/button";

type LoginFormProps = {
  onSignedIn: () => void;
};

export function LoginForm({ onSignedIn }: LoginFormProps) {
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
    <section className="hatch-card">
      <h1>Sign in</h1>
      <p className="lede">Accounts are invite-only. Ask an admin for a link.</p>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>Username</span>
          <input name="username" required autoComplete="username" />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="min-h-11" disabled={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </section>
  );
}
