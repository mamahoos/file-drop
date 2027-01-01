export const MIME_PRESETS = [
  "image/*",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "video/mp4",
  "application/pdf",
  "application/zip",
  "text/plain",
] as const;

const FORBIDDEN = new Set([
  "application/octet-stream",
  "application/*",
  "*/*",
  "text/html",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "application/xhtml+xml",
  "image/svg+xml",
  "application/x-msdownload",
  "application/x-dosexec",
]);

const TOKEN = /^[a-z0-9][a-z0-9.+-]{0,62}$/;
const MAX_RULES = 32;

export function parseMimeRule(raw: string): string | null {
  const part = raw.trim().toLowerCase();
  if (!part || part.includes(",") || FORBIDDEN.has(part)) {
    return null;
  }
  const slash = part.indexOf("/");
  if (slash <= 0 || slash !== part.lastIndexOf("/") || part.length > 64) {
    return null;
  }
  const main = part.slice(0, slash);
  const sub = part.slice(slash + 1);
  if (!main || !sub || main === "*") {
    return null;
  }
  if (sub === "*" && main === "application") {
    return null;
  }
  if (!TOKEN.test(main)) {
    return null;
  }
  if (sub !== "*" && !TOKEN.test(sub)) {
    return null;
  }
  return part;
}

export function normalizeMimeAllowlist(
  raw: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const parts = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (parts.length > MAX_RULES) {
    return { ok: false, error: "Too many MIME rules." };
  }
  const cleaned: string[] = [];
  for (const part of parts) {
    const rule = parseMimeRule(part);
    if (!rule) {
      return { ok: false, error: `Rejected MIME rule: ${part}` };
    }
    if (!cleaned.includes(rule)) {
      cleaned.push(rule);
    }
  }
  return { ok: true, value: cleaned.join(",") };
}

export function toggleMimeRule(list: string[], rule: string): string[] {
  const parsed = parseMimeRule(rule);
  if (!parsed) {
    return list;
  }
  if (list.includes(parsed)) {
    return list.filter((item) => item !== parsed);
  }
  if (list.length >= MAX_RULES) {
    return list;
  }
  return [...list, parsed];
}

export function addMimeRule(
  list: string[],
  raw: string,
): { ok: true; value: string[] } | { ok: false; error: string } {
  const rule = parseMimeRule(raw);
  if (!rule) {
    return { ok: false, error: "That MIME type is not allowed." };
  }
  if (list.includes(rule)) {
    return { ok: true, value: list };
  }
  if (list.length >= MAX_RULES) {
    return { ok: false, error: "Too many MIME rules." };
  }
  return { ok: true, value: [...list, rule] };
}

export function mimeShort(rule: string): string {
  const value = rule.trim().toLowerCase();
  if (value.endsWith("/*")) {
    const type = value.slice(0, -2);
    if (type === "image") {
      return "images";
    }
    if (type === "video") {
      return "video";
    }
    if (type === "audio") {
      return "audio";
    }
    if (type === "text") {
      return "text";
    }
    return type;
  }
  const slash = value.lastIndexOf("/");
  return slash === -1 ? value : value.slice(slash + 1);
}

export function serializeMime(list: string[]): string {
  return list.join(",");
}

export function parseMimeList(raw: string | null | undefined): string[] {
  const result = normalizeMimeAllowlist(raw ?? "");
  return result.ok && result.value ? result.value.split(",") : [];
}
