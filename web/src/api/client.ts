import { getSessionToken } from "./session";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }

  static async from(response: Response): Promise<ApiError> {
    let detail = response.statusText || "Request failed";
    try {
      const payload: unknown = await response.json();
      detail = detailFromBody(payload, detail);
    } catch {
      /* empty body */
    }
    return new ApiError(response.status, detail);
  }
}

async function authorizedFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getSessionToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(path, { ...init, headers });
}

function detailFromBody(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object" && "detail" in payload) {
    const raw = (payload as { detail: unknown }).detail;
    if (typeof raw === "string" && raw) {
      return raw;
    }
    if (Array.isArray(raw)) {
      return (
        raw
          .map((item) =>
            item && typeof item === "object" && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : String(item),
          )
          .filter(Boolean)
          .join("; ") || fallback
      );
    }
  }
  return fallback;
}

export function apiUpload<T>(
  path: string,
  body: FormData,
  onProgress?: (event: { loaded: number; total: number; pct: number }) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    const token = getSessionToken();
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }
    xhr.upload.onprogress = (event) => {
      if (!onProgress) {
        return;
      }
      const total = event.lengthComputable ? event.total : 0;
      const loaded = event.loaded;
      const pct =
        total > 0 ? Math.max(0, Math.min(100, Math.round((100 * loaded) / total))) : 0;
      onProgress({ loaded, total, pct });
    };
    xhr.onload = () => {
      let payload: unknown = {};
      try {
        payload = JSON.parse(xhr.responseText || "{}") as unknown;
      } catch {
        payload = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload as T);
        return;
      }
      reject(
        new ApiError(
          xhr.status,
          detailFromBody(payload, xhr.statusText || "Upload failed"),
        ),
      );
    };
    xhr.onerror = () => reject(new Error("Network error while sending the file."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(body);
  });
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authorizedFetch(path, init);
  if (response.status === 204) {
    return undefined as T;
  }
  if (!response.ok) {
    throw await ApiError.from(response);
  }
  return response.json() as Promise<T>;
}

export async function apiList<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ items: T[]; total: number }> {
  const response = await authorizedFetch(path, init);
  if (!response.ok) {
    throw await ApiError.from(response);
  }
  const items = (await response.json()) as T[];
  const raw = response.headers.get("X-Total-Count");
  const parsed = raw == null || raw === "" ? Number.NaN : Number(raw);
  return {
    items,
    total: Number.isFinite(parsed) ? parsed : items.length,
  };
}
