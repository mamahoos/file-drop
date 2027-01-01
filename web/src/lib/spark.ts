export type Point = [number, number];

function points(values: number[], width: number, height: number, pad: number): Point[] {
  const n = values.length;
  if (n === 0) {
    return [];
  }
  const max = Math.max(...values, 1);
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  return values.map((value, index) => {
    const x = pad + (n === 1 ? innerW / 2 : (index * innerW) / (n - 1));
    const y = pad + innerH - (Math.max(0, value) / max) * innerH;
    return [x, y];
  });
}

function fmt(n: number): string {
  return n.toFixed(2);
}

export function sparkPath(
  values: number[],
  width = 320,
  height = 88,
  pad = 4,
): string {
  const pts = points(values, width, height, pad);
  if (pts.length === 0) {
    return "";
  }
  const start = pts[0];
  if (!start) {
    return "";
  }
  if (pts.length === 1) {
    return `M ${fmt(start[0])} ${fmt(start[1])}`;
  }
  const tension = 0.18;
  let d = `M ${fmt(start[0])} ${fmt(start[1])}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (!p0 || !p1 || !p2) {
      continue;
    }
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) * tension;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension;
    d += ` C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`;
  }
  return d;
}

export function sparkArea(
  values: number[],
  width = 320,
  height = 88,
  pad = 4,
): string {
  const line = sparkPath(values, width, height, pad);
  if (!line) {
    return "";
  }
  const pts = points(values, width, height, pad);
  const last = pts[pts.length - 1];
  const first = pts[0];
  if (!last || !first) {
    return "";
  }
  const base = height - pad;
  return `${line} L ${fmt(last[0])} ${fmt(base)} L ${fmt(first[0])} ${fmt(base)} Z`;
}
