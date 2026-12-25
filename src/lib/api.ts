import { authFetch } from './firebase.ts';
import type { UserRole } from '../shared/types.ts';

let previewRole: UserRole | null = null;

export function setPreviewRole(role: UserRole | null) {
  previewRole = role;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (previewRole) {
    headers.set('X-Preview-Role', previewRole);
  }
  const res = await authFetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
