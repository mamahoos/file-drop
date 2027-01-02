import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

describe("staff UI pieces", () => {
  it("HubTile keeps a labeled button and decorative icon", () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "HubTile.tsx"),
      "utf8",
    );
    expect(src).toContain('type="button"');
    expect(src).toContain('aria-hidden="true"');
    expect(src).toContain("hub-icon");
  });

  it("WizardSteps marks the current step", () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "WizardSteps.tsx"),
      "utf8",
    );
    expect(src).toContain('aria-current={index === current ? "step"');
    expect(src).toContain("wizard-steps");
  });
});
