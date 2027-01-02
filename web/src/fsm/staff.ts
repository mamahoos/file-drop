export type StaffPanel =
  | "people"
  | "invites"
  | "ops"
  | "settings"
  | "create-admin";

export type StaffState = { type: "hub" } | { type: StaffPanel };

export type StaffEvent =
  | { type: "OPEN"; panel: StaffPanel }
  | { type: "BACK" };

export function reduceStaff(state: StaffState, event: StaffEvent): StaffState {
  switch (event.type) {
    case "OPEN":
      return { type: event.panel };
    case "BACK":
      return state.type === "hub" ? state : { type: "hub" };
    default:
      return state;
  }
}

export function staffFromSearch(view: string | null): StaffState {
  if (
    view === "people" ||
    view === "invites" ||
    view === "ops" ||
    view === "settings" ||
    view === "create-admin"
  ) {
    return { type: view };
  }
  return { type: "hub" };
}
