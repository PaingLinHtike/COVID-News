import { createContext, useContext, useState, type PropsWithChildren } from 'react';

export type ProfilePreview = {
  name: string;
  email: string;
  phone: string;
  region: string;
  language: string;
  photoUri: string | null;
  verified: boolean;
};

const initialProfile: ProfilePreview = {
  name: 'Sarah Mitchell', email: 'sarah.mitchell@example.com', phone: '',
  region: 'Global', language: 'English', photoUri: null, verified: true,
};

// Session-only frontend preview. This is not an authentication or account store.
const ProfileContext = createContext<{
  profile: ProfilePreview;
  saveProfile: (profile: ProfilePreview) => void;
} | null>(null);

export function ProfilePreviewProvider({ children }: PropsWithChildren) {
  const [profile, saveProfile] = useState(initialProfile);
  return <ProfileContext.Provider value={{ profile, saveProfile }}>{children}</ProfileContext.Provider>;
}

export function useProfilePreview() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error('ProfilePreviewProvider is required');
  return context;
}

export function profileInitials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'SM';
}
