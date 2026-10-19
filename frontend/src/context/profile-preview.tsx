import { api } from '@/services/api';
import { parseUser } from '@/services/auth-api';
import { isRecord } from '@/services/http-client';
import { useAuth } from './auth';
import { usePreferences } from './preferences';

export type ProfilePreview = {
  name: string; email: string; phone: string; region: string;
  language: string; photoUri: string | null; verified: boolean;
};

export function useProfilePreview() {
  const { user, updateUser } = useAuth();
  const { preferences, update } = usePreferences();
  const profile: ProfilePreview = { ...preferences.profile, name: user?.name ?? '', email: user?.email ?? '', verified: !!user?.email_verified_at };
  async function saveProfile(next: ProfilePreview) {
    const value = await api.request('/auth/profile', { method: 'PATCH', body: JSON.stringify({ name: next.name, email: next.email }) });
    updateUser(parseUser(isRecord(value) ? value.user : null));
    await update((previous) => ({ ...previous, profile: { phone: next.phone, region: next.region, language: next.language, photoUri: next.photoUri } }));
  }
  return { profile, saveProfile };
}

export function profileInitials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
}

