import { describe, expect, it } from "vitest";
import { asciiBar, meterRatio } from "./ascii-meter";

describe("asciiBar", () => {
  it("fills empty, half, and full cells", () => {
    expect(asciiBar(0, 8)).toBe("░░░░░░░░");
    expect(asciiBar(1, 8)).toBe("████████");
    expect(asciiBar(0.5, 8)).toBe("████░░░░");
  });

  it("clamps junk ratios", () => {
    expect(asciiBar(-2, 4)).toBe("░░░░");
    expect(asciiBar(9, 4)).toBe("████");
    expect(asciiBar(Number.NaN, 4)).toBe("░░░░");
  });
});

describe("meterRatio", () => {
  it("is null when there is no cap", () => {
    expect(meterRatio(12, null)).toBeNull();
    expect(meterRatio(12, 0)).toBeNull();
  });

  it("computes used over cap", () => {
    expect(meterRatio(25, 100)).toBe(0.25);
    expect(meterRatio(200, 100)).toBe(1);
  });
});
