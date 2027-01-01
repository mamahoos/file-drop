import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiList } from "./client";
import { clearSession, setSessionToken } from "./session";

describe("api client", () => {
  afterEach(() => {
    clearSession();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("attaches Bearer when a session token exists", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
    setSessionToken("jwt-test");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await api("/api/auth/me");

    const headers = new Headers(fetchMock.mock.calls[0]?.[1].headers);
    expect(headers.get("Authorization")).toBe("Bearer jwt-test");
  });

  it("omits Authorization when there is no token", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await api("/api/auth/login", { method: "POST" });

    const headers = new Headers(fetchMock.mock.calls[0]?.[1].headers);
    expect(headers.has("Authorization")).toBe(false);
  });

  it("reads X-Total-Count from list responses", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "X-Total-Count": "12" }),
      json: async () => [{ id: 1 }],
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiList("/api/files")).resolves.toEqual({
      items: [{ id: 1 }],
      total: 12,
    });
  });
});
