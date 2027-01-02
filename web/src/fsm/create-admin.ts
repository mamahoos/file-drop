export type CreateAdminState =
  | { type: "intent" }
  | { type: "seat" }
  | { type: "minting"; hours: number; quotaMb: string }
  | { type: "link"; path: string; hours: number }
  | { type: "fail"; hours: number; quotaMb: string; message: string };

export type CreateAdminEvent =
  | { type: "NEXT" }
  | { type: "BACK" }
  | { type: "MINT"; hours: number; quotaMb: string }
  | { type: "MINTED"; path: string }
  | { type: "FAIL"; message: string }
  | { type: "RETRY" }
  | { type: "RESET" };

export function reduceCreateAdmin(
  state: CreateAdminState,
  event: CreateAdminEvent,
): CreateAdminState {
  switch (event.type) {
    case "NEXT":
      return state.type === "intent" ? { type: "seat" } : state;
    case "BACK":
      if (state.type === "seat" || state.type === "fail") {
        return { type: "intent" };
      }
      if (state.type === "link") {
        return { type: "intent" };
      }
      return state;
    case "MINT":
      if (state.type !== "seat" && state.type !== "fail") {
        return state;
      }
      return {
        type: "minting",
        hours: event.hours,
        quotaMb: event.quotaMb,
      };
    case "MINTED":
      if (state.type !== "minting") {
        return state;
      }
      return { type: "link", path: event.path, hours: state.hours };
    case "FAIL":
      if (state.type !== "minting") {
        return state;
      }
      return {
        type: "fail",
        hours: state.hours,
        quotaMb: state.quotaMb,
        message: event.message,
      };
    case "RETRY":
      if (state.type !== "fail") {
        return state;
      }
      return {
        type: "minting",
        hours: state.hours,
        quotaMb: state.quotaMb,
      };
    case "RESET":
      return { type: "intent" };
    default:
      return state;
  }
}
