import { describe, expect, it } from "vitest";
import type { Me } from "@/api/types";
import { refuseReason } from "./refuse";

const user: Me = {
  id: 1,
  username: "sam",
  role: "user",
  allow_uploads: true,
  max_file_size_bytes: 100,
  effective_mime_types: "text/plain",
  allowed_mime_types: "text/plain",
  uploaded_bytes: 0,
  upload_count: 0,
  upload_quota_bytes: 1000,
  upload_quota_count: 2,
};

function file(name: string, type: string, size: number): File {
  return new File(["x".repeat(size)], name, { type });
}

describe("refuseReason", () => {
  it("fail-closes when the MIME list is empty", () => {
    const me = { ...user, effective_mime_types: "", allowed_mime_types: "" };
    expect(refuseReason(me, file("a.txt", "text/plain", 1))).toMatch(/fail closed/i);
  });

  it("allows staff to bypass MIME", () => {
    const me = {
      ...user,
      role: "developer",
      effective_mime_types: "text/plain",
    };
    expect(refuseReason(me, file("a.bin", "application/octet-stream", 1))).toBe("");
  });
});
