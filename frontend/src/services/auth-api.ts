import { api } from './api';
import { ApiError, isRecord } from './http-client';

export type AuthUser = { id: number; name: string; email: string; email_verified_at: string | null };

export function parseUser(value: unknown): AuthUser {
  if (!isRecord(value) || typeof value.id !== 'number' || typeof value.name !== 'string' || typeof value.email !== 'string') {
    throw new ApiError('The server returned an invalid account. Please retry.');
  }
  return { id: value.id, name: value.name, email: value.email, email_verified_at: typeof value.email_verified_at === 'string' ? value.email_verified_at : null };
}

export async function authenticate(mode: 'login' | 'register', fields: Record<string, unknown>) {
  const value = await api.request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(fields) });
  if (!isRecord(value) || typeof value.token !== 'string' || !value.token) throw new ApiError('The server did not return a session. Please retry.');
  return { token: value.token, user: parseUser(value.user) };
}

export async function currentUser() {
  const value = await api.request('/auth/me');
  return parseUser(isRecord(value) ? value.user : null);
}
