import { describe, expect, it } from "vitest";
import { reduceDrop, type DropLink, type DropState } from "./drop";

const link: DropLink = {
  fileId: 1,
  token: "abc",
  filename: "a.txt",
  hasPassword: false,
  maxDownloads: null,
};

describe("reduceDrop", () => {
  it("opens options only from hatch or blocked", () => {
    expect(reduceDrop({ type: "hatch" }, { type: "OPEN_OPTIONS" }).type).toBe(
      "options",
    );
    expect(
      reduceDrop({ type: "sending", name: "a" }, { type: "OPEN_OPTIONS" }).type,
    ).toBe("sending");
  });

  it("accepts OK only while sending", () => {
    const done = reduceDrop(
      { type: "sending", name: "a.txt" },
      { type: "OK", link },
    );
    expect(done).toEqual({ type: "done", link });
    expect(reduceDrop({ type: "hatch" }, { type: "OK", link }).type).toBe("hatch");
  });

  it("blocks from hatch without going through sending", () => {
    expect(
      reduceDrop({ type: "hatch" }, { type: "FAIL", reason: "too big" }),
    ).toEqual({ type: "blocked", reason: "too big" });
  });

  it("resets done and blocked back to hatch", () => {
    expect(reduceDrop({ type: "done", link }, { type: "RESET" }).type).toBe(
      "hatch",
    );
    const blocked: DropState = { type: "blocked", reason: "nope" };
    expect(reduceDrop(blocked, { type: "RESET" }).type).toBe("hatch");
    expect(reduceDrop({ type: "hatch" }, { type: "RESET" }).type).toBe("hatch");
  });
});
