import { ApiError } from "./client";
import { getSessionToken } from "./session";

export async function downloadAuthorized(
  path: string,
  filename: string,
): Promise<void> {
  const headers = new Headers();
  const token = getSessionToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const response = await fetch(path, { headers });
  if (!response.ok) {
    throw await ApiError.from(response);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
