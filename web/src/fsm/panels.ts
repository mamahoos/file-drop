export type PeopleState = { type: "list" } | { type: "edit"; userId: number };
export type PeopleEvent =
  | { type: "EDIT"; userId: number }
  | { type: "BACK" };

export function reducePeople(state: PeopleState, event: PeopleEvent): PeopleState {
  if (event.type === "EDIT") {
    return { type: "edit", userId: event.userId };
  }
  if (event.type === "BACK" && state.type === "edit") {
    return { type: "list" };
  }
  return state;
}

export type InvitesState = { type: "list" } | { type: "mint" };
export type InvitesEvent = { type: "MINT" } | { type: "BACK" };

export function reduceInvites(
  state: InvitesState,
  event: InvitesEvent,
): InvitesState {
  if (event.type === "MINT") {
    return { type: "mint" };
  }
  if (event.type === "BACK" && state.type === "mint") {
    return { type: "list" };
  }
  return state;
}

export type OpsState = { type: "overview" } | { type: "audit" } | { type: "files" };
export type OpsEvent =
  | { type: "SHOW"; panel: "overview" | "audit" | "files" };

export function reduceOps(_state: OpsState, event: OpsEvent): OpsState {
  return { type: event.panel };
}

export type SettingsState = { type: "mime" } | { type: "gate" };
export type SettingsEvent = { type: "SHOW"; panel: "mime" | "gate" };

export function reduceSettings(
  _state: SettingsState,
  event: SettingsEvent,
): SettingsState {
  return { type: event.panel };
}
