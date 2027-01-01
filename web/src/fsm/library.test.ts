import { describe, expect, it } from "vitest";
import { reduceLibrary } from "./library";

describe("reduceLibrary", () => {
  it("does not open links from error", () => {
    expect(
      reduceLibrary(
        { type: "error", message: "x" },
        { type: "OPEN_LINKS", fileId: 3 },
      ).type,
    ).toBe("error");
  });

  it("opens links from list and returns with BACK", () => {
    const open = reduceLibrary({ type: "list" }, { type: "OPEN_LINKS", fileId: 9 });
    expect(open).toEqual({ type: "links", fileId: 9 });
    expect(reduceLibrary(open, { type: "BACK" }).type).toBe("list");
  });

  it("confirms delete from the list or the links panel", () => {
    expect(
      reduceLibrary({ type: "list" }, { type: "ASK_DELETE", fileId: 2 }),
    ).toEqual({ type: "confirmDelete", fileId: 2 });
    expect(
      reduceLibrary(
        { type: "links", fileId: 2 },
        { type: "ASK_DELETE", fileId: 2 },
      ),
    ).toEqual({ type: "confirmDelete", fileId: 2 });
  });
});
