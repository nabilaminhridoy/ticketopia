/** Production: NEXT_PUBLIC_API_URL=https://api.<domain>. Unset (local): same-origin /api. */
export function apiUrl(path: string): string {
  const base = process.env.NEXT_PUBLIC_API_URL;
  return base ? base + path.replace(/^\/api/, "") : path;
}

export function apiFetch(path: string, init?: RequestInit) {
  return fetch(apiUrl(path), { ...init, credentials: "include" });
}
