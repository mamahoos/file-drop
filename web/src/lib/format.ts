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

export function parseChips(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
