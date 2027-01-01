import { describe, expect, it } from "vitest";
import {
  addMimeRule,
  mimeShort,
  normalizeMimeAllowlist,
  parseMimeRule,
  toggleMimeRule,
} from "./mime";

describe("mimeShort", () => {
  it("uses the subtype, or type for wildcards", () => {
    expect(mimeShort("image/*")).toBe("images");
    expect(mimeShort("application/pdf")).toBe("pdf");
    expect(mimeShort("text/plain")).toBe("plain");
  });
});

describe("parseMimeRule", () => {
  it("accepts type/subtype and image/*", () => {
    expect(parseMimeRule(" IMAGE/PNG ")).toBe("image/png");
    expect(parseMimeRule("image/*")).toBe("image/*");
  });

  it("rejects junk and executable-adjacent types", () => {
    expect(parseMimeRule("not-a-mime")).toBeNull();
    expect(parseMimeRule("text/plain; charset=utf-8")).toBeNull();
    expect(parseMimeRule("application/octet-stream")).toBeNull();
    expect(parseMimeRule("text/html")).toBeNull();
    expect(parseMimeRule("application/javascript")).toBeNull();
    expect(parseMimeRule("image/svg+xml")).toBeNull();
    expect(parseMimeRule("application/*")).toBeNull();
    expect(parseMimeRule("*/*")).toBeNull();
  });
});

describe("normalizeMimeAllowlist", () => {
  it("dedupes and serializes", () => {
    expect(normalizeMimeAllowlist("image/png, IMAGE/PNG, text/plain")).toEqual({
      ok: true,
      value: "image/png,text/plain",
    });
    expect(normalizeMimeAllowlist("")).toEqual({ ok: true, value: "" });
  });

  it("fails closed on a bad token", () => {
    const result = normalizeMimeAllowlist("text/plain,text/html");
    expect(result.ok).toBe(false);
  });
});

describe("toggle and custom add", () => {
  it("toggles a catalog tile", () => {
    expect(toggleMimeRule(["text/plain"], "image/png")).toEqual([
      "text/plain",
      "image/png",
    ]);
    expect(toggleMimeRule(["text/plain", "image/png"], "image/png")).toEqual([
      "text/plain",
    ]);
  });

  it("adds a valid custom rule as its own tile", () => {
    expect(addMimeRule(["text/plain"], "application/pdf")).toEqual({
      ok: true,
      value: ["text/plain", "application/pdf"],
    });
  });

  it("does not add a rejected custom rule", () => {
    const result = addMimeRule(["text/plain"], "text/html");
    expect(result.ok).toBe(false);
  });
});
