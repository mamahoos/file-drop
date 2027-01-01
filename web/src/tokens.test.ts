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
    expect(css).toContain("--ink: #16141a");
    expect(css).toContain("--patina: #3d9b8f");
  });
});
