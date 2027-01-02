import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { ScreenChrome } from "@/components/shell/ScreenChrome";
import { reduceStaff, staffFromSearch, type StaffEvent } from "@/fsm/staff";
import { isDeveloper } from "@/lib/staff";
import { CreateAdminPage } from "./CreateAdminPage";
import { InvitesPage } from "./InvitesPage";
import { OpsPage } from "./OpsPage";
import { PeoplePage } from "./PeoplePage";
import { SettingsPage } from "./SettingsPage";

export function StaffPage() {
  const { me } = useAuth();
  const [params, setParams] = useSearchParams();
  const raw = staffFromSearch(params.get("view"));
  const blockedSettings = raw.type === "settings" && !isDeveloper(me);
  const blockedCreate = raw.type === "create-admin" && !isDeveloper(me);
  const state =
    blockedSettings || blockedCreate ? { type: "hub" as const } : raw;

  useEffect(() => {
    if (blockedSettings || blockedCreate) {
      setParams({});
    }
  }, [blockedSettings, blockedCreate, setParams]);

  function send(event: StaffEvent) {
    const next = reduceStaff(state, event);
    if (next.type === "hub") {
      setParams({});
      return;
    }
    setParams({ view: next.type });
  }

  const leaveHub = () => send({ type: "BACK" });

  if (state.type === "people") {
    return <PeoplePage onHub={leaveHub} />;
  }
  if (state.type === "invites") {
    return <InvitesPage onHub={leaveHub} />;
  }
  if (state.type === "ops") {
    return <OpsPage onHub={leaveHub} />;
  }
  if (state.type === "settings") {
    return <SettingsPage onHub={leaveHub} />;
  }
  if (state.type === "create-admin") {
    return <CreateAdminPage onHub={leaveHub} />;
  }

  const tiles = [
    { panel: "people" as const, label: "People", lede: "Quotas and disable" },
    { panel: "invites" as const, label: "Invites", lede: "Mint and revoke" },
    { panel: "ops" as const, label: "Ops", lede: "Health and audit" },
  ];

  return (
    <ScreenChrome kicker="staff" title="Staff" lede="One panel at a time.">
      <div className="hub-grid">
        {tiles.map((tile) => (
          <button
            key={tile.panel}
            type="button"
            className="hub-tile"
            onClick={() => send({ type: "OPEN", panel: tile.panel })}
          >
            <strong>{tile.label}</strong>
            <span>{tile.lede}</span>
          </button>
        ))}
        {isDeveloper(me) ? (
          <>
            <button
              type="button"
              className="hub-tile"
              onClick={() => send({ type: "OPEN", panel: "create-admin" })}
            >
              <strong>New admin</strong>
              <span>One-time staff invite</span>
            </button>
            <button
              type="button"
              className="hub-tile"
              onClick={() => send({ type: "OPEN", panel: "settings" })}
            >
              <strong>Settings</strong>
              <span>MIME and upload gate</span>
            </button>
          </>
        ) : null}
      </div>
    </ScreenChrome>
  );
}
