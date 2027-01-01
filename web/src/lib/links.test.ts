import { describe, expect, it } from "vitest";
import { linkStatus } from "./links";

const open = {
  is_active: true,
  expires_at: null,
  max_downloads: null,
  download_count: 0,
};

describe("linkStatus", () => {
  it("marks inactive links revoked", () => {
    expect(linkStatus({ ...open, is_active: false })).toBe("revoked");
  });

  it("marks past expiry as expired", () => {
    expect(
      linkStatus({ ...open, expires_at: "2000-01-01T00:00:00.000Z" }),
    ).toBe("expired");
  });

  it("marks download cap as exhausted", () => {
    expect(
      linkStatus({ ...open, max_downloads: 2, download_count: 2 }),
    ).toBe("exhausted");
  });

  it("keeps live gates open", () => {
    expect(linkStatus(open)).toBe("open");
  });
});
