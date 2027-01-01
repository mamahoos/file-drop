export function fmtBytes(n: number | null | undefined): string {
  if (n == null) {
    return "unlimited";
  }
  if (n < 1024) {
    return `${n} B`;
  }
  if (n < 1048576) {
    return `${(n / 1024).toFixed(1)} KB`;
  }
  if (n < 1073741824) {
    return `${(n / 1048576).toFixed(1)} MB`;
  }
  return `${(n / 1073741824).toFixed(2)} GB`;
}

export function mbToBytes(mb: string): number | null {
  if (mb.trim() === "") {
    return null;
  }
  const n = Number(mb);
  if (!Number.isFinite(n)) {
    return null;
  }
  return Math.round(n * 1048576);
}

export function bytesToMb(n: number | null | undefined): string {
  if (n == null) {
    return "";
  }
  return String(Math.round(n / 1048576));
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) {
    return "never";
  }
  const stamp = new Date(iso).getTime();
  if (Number.isNaN(stamp)) {
    return "—";
  }
  const diff = stamp - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  if (mins < 90) {
    return diff < 0 ? `${mins}m ago` : `in ${mins}m`;
  }
  const hours = Math.round(mins / 60);
  if (hours < 48) {
    return diff < 0 ? `${hours}h ago` : `in ${hours}h`;
  }
  const days = Math.round(hours / 24);
  return diff < 0 ? `${days}d ago` : `in ${days}d`;
}

export function parseChips(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
