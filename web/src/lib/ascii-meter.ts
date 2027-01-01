const PARTIAL = ["░", "▏", "▎", "▍", "▌", "▋", "▊", "▉", "█"] as const;

export function asciiBar(ratio: number, width = 16): string {
  const cells = Math.max(1, Math.floor(width));
  const t = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const scaled = t * cells;
  const full = Math.min(cells, Math.floor(scaled));
  const frac = scaled - full;
  const out: string[] = [];
  for (let i = 0; i < cells; i += 1) {
    if (i < full) {
      out.push("█");
    } else if (i === full && frac > 0) {
      const glyph = PARTIAL[Math.min(8, Math.max(1, Math.round(frac * 8)))] ?? "█";
      out.push(glyph);
    } else {
      out.push("░");
    }
  }
  return out.join("");
}

export function meterRatio(
  used: number | null | undefined,
  cap: number | null | undefined,
): number | null {
  if (cap == null || cap <= 0) {
    return null;
  }
  const value = used ?? 0;
  if (!Number.isFinite(value) || !Number.isFinite(cap)) {
    return null;
  }
  return Math.min(1, Math.max(0, value / cap));
}

export type MeterTone = "ok" | "warn" | "danger";

export function meterTone(
  ratio: number | null | undefined,
  blocked = false,
): MeterTone {
  if (blocked) {
    return "danger";
  }
  if (ratio == null || !Number.isFinite(ratio)) {
    return "ok";
  }
  if (ratio >= 1) {
    return "danger";
  }
  if (ratio >= 0.8) {
    return "warn";
  }
  return "ok";
}
