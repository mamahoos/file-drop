import { afterEach, describe, expect, it, vi } from "vitest";
import { relativeTime } from "./format";

describe("relativeTime", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says never when empty", () => {
    expect(relativeTime(null)).toBe("never");
  });

  it("uses minutes for near timestamps", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T12:00:00.000Z"));
    expect(relativeTime("2027-01-01T11:30:00.000Z")).toBe("30m ago");
    expect(relativeTime("2027-01-01T13:00:00.000Z")).toBe("in 60m");
  });
});
