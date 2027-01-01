export type LibraryState =
  | { type: "loading" }
  | { type: "empty" }
  | { type: "list" }
  | { type: "links"; fileId: number }
  | { type: "confirmDelete"; fileId: number }
  | { type: "error"; message: string };

export type LibraryEvent =
  | { type: "LOADED"; empty: boolean }
  | { type: "FAIL"; message: string }
  | { type: "OPEN_LINKS"; fileId: number }
  | { type: "ASK_DELETE"; fileId: number }
  | { type: "BACK" };

export function reduceLibrary(
  state: LibraryState,
  event: LibraryEvent,
): LibraryState {
  switch (event.type) {
    case "LOADED":
      return event.empty ? { type: "empty" } : { type: "list" };
    case "FAIL":
      return { type: "error", message: event.message };
    case "OPEN_LINKS":
      return state.type === "list" ||
        state.type === "empty" ||
        state.type === "links" ||
        state.type === "loading"
        ? { type: "links", fileId: event.fileId }
        : state;
    case "ASK_DELETE":
      return state.type === "list" || state.type === "links"
        ? { type: "confirmDelete", fileId: event.fileId }
        : state;
    case "BACK":
      return state.type === "links" || state.type === "confirmDelete"
        ? { type: "list" }
        : state;
    default:
      return state;
  }
}
