import { describe, expect, it } from "vitest";
import { sparkArea, sparkPath } from "./spark";

describe("sparkPath", () => {
  it("returns empty for no points", () => {
    expect(sparkPath([])).toBe("");
  });

  it("moves to a single point", () => {
    expect(sparkPath([3], 100, 40)).toMatch(/^M /);
  });

  it("draws a smooth cubic through several points", () => {
    const d = sparkPath([0, 2, 1, 4], 100, 40);
    expect(d.startsWith("M ")).toBe(true);
    expect(d).toContain(" C ");
  });
});

describe("sparkArea", () => {
  it("closes the path against the baseline", () => {
    const d = sparkArea([1, 3, 2], 100, 40);
    expect(d.endsWith(" Z")).toBe(true);
    expect(d).toContain(" C ");
  });
});
