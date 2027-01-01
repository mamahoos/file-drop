import { describe, expect, it } from "vitest";
import { reduceInvites, reduceOps, reducePeople, reduceSettings } from "./panels";

describe("panel machines", () => {
  it("people edit is exclusive", () => {
    const edit = reducePeople({ type: "list" }, { type: "EDIT", userId: 4 });
    expect(edit).toEqual({ type: "edit", userId: 4 });
    expect(reducePeople(edit, { type: "BACK" }).type).toBe("list");
  });

  it("invites mint hides the list", () => {
    expect(reduceInvites({ type: "list" }, { type: "MINT" }).type).toBe("mint");
    expect(reduceInvites({ type: "mint" }, { type: "BACK" }).type).toBe("list");
  });

  it("ops and settings swap exclusive panels", () => {
    expect(
      reduceOps({ type: "overview" }, { type: "SHOW", panel: "audit" }).type,
    ).toBe("audit");
    expect(
      reduceSettings({ type: "mime" }, { type: "SHOW", panel: "gate" }).type,
    ).toBe("gate");
  });
});
