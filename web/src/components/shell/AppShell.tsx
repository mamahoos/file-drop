import type { ReactNode } from "react";
import { FolderOpen, LogOut, Shield, Upload } from "lucide-react";
import { NavLink } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { isStaff } from "@/lib/staff";

export function AppShell({ children }: { children: ReactNode }) {
  const { me, signOut } = useAuth();
  if (!me) {
    return children;
  }

  const tabs = [
    { to: "/", label: "Drop", end: true, icon: Upload },
    { to: "/library", label: "Library", end: false, icon: FolderOpen },
  ];
  if (isStaff(me)) {
    tabs.push({ to: "/staff", label: "Staff", end: false, icon: Shield });
  }

  return (
    <div className="app-shell">
      <header className="app-top">
        <p className="app-brand">
          File Drop
          <span>
            {me.username} · {me.role}
          </span>
        </p>
        <nav className="app-tabs" aria-label="Primary">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                isActive ? "app-tab on" : "app-tab"
              }
            >
              <tab.icon size={16} aria-hidden="true" />
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <Button type="button" variant="ghost" className="min-h-11 sign-out" onClick={signOut}>
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </Button>
      </header>
      <div className="app-main">{children}</div>
      <nav className="bottom-nav" aria-label="Primary">
        {tabs.slice(0, 5).map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              isActive ? "bottom-tab on" : "bottom-tab"
            }
          >
            <tab.icon size={16} aria-hidden="true" />
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
