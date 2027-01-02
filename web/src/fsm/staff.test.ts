import { describe, expect, it } from "vitest";
import { reduceStaff, staffFromSearch } from "./staff";

describe("reduceStaff", () => {
  it("opens one panel and BACK returns to hub", () => {
    const open = reduceStaff({ type: "hub" }, { type: "OPEN", panel: "invites" });
    expect(open).toEqual({ type: "invites" });
    expect(reduceStaff(open, { type: "BACK" })).toEqual({ type: "hub" });
  });

  it("BACK is a no-op on hub", () => {
    expect(reduceStaff({ type: "hub" }, { type: "BACK" }).type).toBe("hub");
  });
});

describe("staffFromSearch", () => {
  it("maps known views and ignores junk", () => {
    expect(staffFromSearch("ops")).toEqual({ type: "ops" });
    expect(staffFromSearch("create-admin")).toEqual({ type: "create-admin" });
    expect(staffFromSearch("nope")).toEqual({ type: "hub" });
  });
});
