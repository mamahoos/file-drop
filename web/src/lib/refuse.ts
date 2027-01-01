import type { Me } from "@/api/types";
import { fmtBytes, parseChips } from "./format";

function isStaff(me: Me): boolean {
  return me.role === "superuser" || me.role === "developer";
}

function mimeOk(me: Me, fileType: string): boolean {
  if (isStaff(me)) {
    return true;
  }
  const types = parseChips(me.effective_mime_types || me.allowed_mime_types);
  if (!types.length) {
    return false;
  }
  const guessed = fileType.toLowerCase();
  return types.some((rule) => {
    const r = rule.toLowerCase();
    if (r.endsWith("/*")) {
      return guessed.startsWith(r.slice(0, -1));
    }
    return guessed === r;
  });
}

export function refuseReason(me: Me, file: File | null): string {
  if (!file) {
    return "Nothing to upload. Drop a single file.";
  }
  if (file.size === 0) {
    return "Empty files are not stored.";
  }
  if (me.allow_uploads === false) {
    return "Uploads are currently disabled.";
  }
  if (me.max_file_size_bytes != null && file.size > me.max_file_size_bytes) {
    return `This file exceeds the ${fmtBytes(me.max_file_size_bytes)} size cap.`;
  }
  if (!mimeOk(me, file.type)) {
    return parseChips(me.effective_mime_types).length
      ? "That type is not on your allowlist."
      : "No MIME types are allowed (fail closed).";
  }
  if (
    me.upload_quota_bytes != null &&
    me.uploaded_bytes + file.size > me.upload_quota_bytes
  ) {
    return "This file would exceed your byte quota.";
  }
  if (me.upload_quota_count != null && me.upload_count >= me.upload_quota_count) {
    return "File-count quota is already used.";
  }
  return "";
}
