import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("hatch shell", () => {
  it("exposes hatch CSS tokens", () => {
    const css = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "index.css"),
      "utf8",
    );
    expect(css).toContain("--ink: #070a08");
    expect(css).toContain("--patina: #4ade80");
    expect(css).toContain("--gold: #d6b85a");
    expect(css).toContain(".ascii-meter.is-warn");
    expect(css).toContain("--color-primary: var(--primary)");
    expect(css).toContain("Recursive");
    expect(css).toContain("hatch-caret");
    expect(css).not.toContain("Inter");
    expect(css).not.toContain("Geist");
    expect(css).not.toContain("#2563EB");
    expect(css).not.toContain("#2563eb");
  });
});
