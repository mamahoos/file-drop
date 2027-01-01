const TOKEN_KEY = "fus_token";

let memoryToken: string | null = null;

export function getSessionToken(): string | null {
  if (memoryToken) {
    return memoryToken;
  }
  if (typeof sessionStorage === "undefined") {
    return null;
  }
  memoryToken = sessionStorage.getItem(TOKEN_KEY);
  return memoryToken;
}

export function setSessionToken(token: string): void {
  memoryToken = token;
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearSession(): void {
  memoryToken = null;
  sessionStorage.removeItem(TOKEN_KEY);
}
