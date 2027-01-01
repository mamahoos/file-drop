export type DropLink = {
  fileId: number;
  token: string;
  filename: string;
  hasPassword: boolean;
  maxDownloads: number | null;
};

export type DropState =
  | { type: "hatch" }
  | { type: "options" }
  | { type: "sending"; name: string }
  | { type: "done"; link: DropLink }
  | { type: "blocked"; reason: string };

export type DropEvent =
  | { type: "OPEN_OPTIONS" }
  | { type: "CLOSE_OPTIONS" }
  | { type: "SEND"; name: string }
  | { type: "OK"; link: DropLink }
  | { type: "FAIL"; reason: string }
  | { type: "RESET" };

export function reduceDrop(state: DropState, event: DropEvent): DropState {
  switch (event.type) {
    case "OPEN_OPTIONS":
      return state.type === "hatch" || state.type === "blocked"
        ? { type: "options" }
        : state;
    case "CLOSE_OPTIONS":
      return state.type === "options" ? { type: "hatch" } : state;
    case "SEND":
      return state.type === "hatch" ||
        state.type === "options" ||
        state.type === "blocked"
        ? { type: "sending", name: event.name }
        : state;
    case "OK":
      return state.type === "sending" ? { type: "done", link: event.link } : state;
    case "FAIL":
      return state.type === "sending" ||
        state.type === "hatch" ||
        state.type === "options"
        ? { type: "blocked", reason: event.reason }
        : state;
    case "RESET":
      return state.type === "done" || state.type === "blocked"
        ? { type: "hatch" }
        : state;
    default:
      return state;
  }
}
