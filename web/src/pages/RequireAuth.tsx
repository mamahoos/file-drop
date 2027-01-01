import { Navigate, Outlet } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { AppShell } from "@/components/shell/AppShell";
import { isDeveloper, isStaff } from "@/lib/staff";
import { LoginForm } from "./LoginForm";

export function RequireAuth() {
  const { me, boot, refresh } = useAuth();
  if (boot) {
    return <p className="lede">Loading session…</p>;
  }
  if (!me) {
    return <LoginForm onSignedIn={() => void refresh()} />;
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export function RequireStaff() {
  const { me } = useAuth();
  if (!isStaff(me)) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

export function RequireDeveloper() {
  const { me } = useAuth();
  if (!isDeveloper(me)) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
