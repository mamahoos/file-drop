import { describe, expect, it } from "vitest";
import { reduceCreateAdmin, type CreateAdminState } from "./create-admin";

describe("reduceCreateAdmin", () => {
  it("walks intent → seat → minting → link", () => {
    let state: CreateAdminState = { type: "intent" };
    state = reduceCreateAdmin(state, { type: "NEXT" });
    expect(state).toEqual({ type: "seat" });
    state = reduceCreateAdmin(state, { type: "MINT", hours: 72, quotaMb: "" });
    expect(state).toEqual({ type: "minting", hours: 72, quotaMb: "" });
    state = reduceCreateAdmin(state, { type: "MINTED", path: "/invite/abc" });
    expect(state).toEqual({ type: "link", path: "/invite/abc", hours: 72 });
  });

  it("FAIL from minting keeps the seat so RETRY can remint", () => {
    let state: CreateAdminState = {
      type: "minting",
      hours: 24,
      quotaMb: "512",
    };
    state = reduceCreateAdmin(state, { type: "FAIL", message: "down" });
    expect(state).toEqual({
      type: "fail",
      hours: 24,
      quotaMb: "512",
      message: "down",
    });
    state = reduceCreateAdmin(state, { type: "RETRY" });
    expect(state).toEqual({ type: "minting", hours: 24, quotaMb: "512" });
  });

  it("BACK from seat or fail returns to intent", () => {
    expect(
      reduceCreateAdmin({ type: "seat" }, { type: "BACK" }).type,
    ).toBe("intent");
    expect(
      reduceCreateAdmin(
        { type: "fail", hours: 72, quotaMb: "", message: "x" },
        { type: "BACK" },
      ).type,
    ).toBe("intent");
  });
});
