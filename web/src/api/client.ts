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
      if (payload && typeof payload === "object" && "detail" in payload) {
        const raw = (payload as { detail: unknown }).detail;
        if (typeof raw === "string" && raw) {
          detail = raw;
        } else if (Array.isArray(raw)) {
          detail =
            raw
              .map((item) =>
                item && typeof item === "object" && "msg" in item
                  ? String((item as { msg: unknown }).msg)
                  : String(item),
              )
              .filter(Boolean)
              .join("; ") || detail;
        }
      }
    } catch {
      /* empty body */
    }
    return new ApiError(response.status, detail);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getSessionToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(path, { ...init, headers });
  if (response.status === 204) {
    return undefined as T;
  }
  if (!response.ok) {
    throw await ApiError.from(response);
  }
  return response.json() as Promise<T>;
}
