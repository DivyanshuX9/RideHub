'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/components/auth/auth-context';
import API from '@/lib/api';
import type {
  SavedLocation,
  SavedLocationCreate,
  SavedLocationUpdate,
  UserProfile,
} from '@/types/profile';

export const GUEST_PROFILE_STORAGE_KEY = 'ridehub_guest_profile_v1';
export const MAX_SAVED_LOCATIONS = 25;

interface GuestProfileStore {
  display_name: string | null;
  saved_locations: SavedLocation[];
}

export interface ProfileContextType {
  profile: UserProfile | null;
  displayName: string;
  savedLocations: SavedLocation[];
  primaryLocation: SavedLocation | null;
  loading: boolean;
  profileReady: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<UserProfile>;
  addSavedLocation: (input: SavedLocationCreate) => Promise<SavedLocation>;
  updateSavedLocation: (id: string, input: SavedLocationUpdate) => Promise<SavedLocation>;
  deleteSavedLocation: (id: string) => Promise<void>;
}

export type ProfileContextValue = ProfileContextType;

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

function sanitizeText(value: string): string {
  return value.replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
}

function sortLocations(locations: SavedLocation[]): SavedLocation[] {
  return [...locations].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    const updatedA = a.updated_at ? Date.parse(a.updated_at) : 0;
    const updatedB = b.updated_at ? Date.parse(b.updated_at) : 0;
    if (updatedA !== updatedB) return updatedB - updatedA;
    const createdA = a.created_at ? Date.parse(a.created_at) : 0;
    const createdB = b.created_at ? Date.parse(b.created_at) : 0;
    return createdA - createdB;
  });
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail.trim();
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (first && typeof first === 'object' && 'msg' in first && typeof (first as { msg?: unknown }).msg === 'string') {
        return (first as { msg: string }).msg.replace(/^Value error,\s*/i, '').trim();
      }
    }
  }
  return fallback;
}

function readGuestStore(): GuestProfileStore {
  if (typeof window === 'undefined') {
    return { display_name: null, saved_locations: [] };
  }
  try {
    const raw = window.localStorage.getItem(GUEST_PROFILE_STORAGE_KEY);
    if (!raw) return { display_name: null, saved_locations: [] };
    const parsed = JSON.parse(raw) as Partial<GuestProfileStore>;
    const displayName =
      typeof parsed.display_name === 'string' && parsed.display_name.trim()
        ? sanitizeText(parsed.display_name).slice(0, 60)
        : null;
    const rawLocations = Array.isArray(parsed.saved_locations) ? parsed.saved_locations : [];
    const validLocations: SavedLocation[] = rawLocations.filter(
      (loc): loc is SavedLocation =>
        Boolean(loc) &&
        typeof loc.id === 'string' &&
        typeof loc.label === 'string' &&
        typeof loc.address === 'string' &&
        typeof loc.lat === 'number' &&
        Number.isFinite(loc.lat) &&
        typeof loc.lon === 'number' &&
        Number.isFinite(loc.lon)
    ).map((loc) => ({
      ...loc,
      user_id: 'guest',
      is_primary: Boolean(loc.is_primary),
    }));
    // Enforce single primary invariant if corrupted
    let seenPrimary = false;
    const normalized = validLocations.map((loc) => {
      if (loc.is_primary) {
        if (!seenPrimary) {
          seenPrimary = true;
          return loc;
        }
        return { ...loc, is_primary: false };
      }
      return loc;
    });
    return {
      display_name: displayName,
      saved_locations: sortLocations(normalized).slice(0, MAX_SAVED_LOCATIONS),
    };
  } catch {
    return { display_name: null, saved_locations: [] };
  }
}

function writeGuestStore(store: GuestProfileStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_PROFILE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

function buildGuestProfile(store: GuestProfileStore): UserProfile {
  return {
    id: 'guest',
    username: 'guest',
    display_name: store.display_name,
    created_at: null,
    saved_locations: sortLocations(store.saved_locations),
  };
}

function createGuestLocationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `guest_loc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isGuest, hydrated } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [readySessionKey, setReadySessionKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const epochRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);

  const userId = user?.id ?? null;
  const sessionToken = user?.sessionToken ?? '';
  const username = user?.username ?? '';
  const sessionKey = hydrated
    ? `${userId ?? 'anon'}|${isGuest ? '1' : '0'}|${sessionToken}`
    : 'unhydrated';
  const profileReady = hydrated && readySessionKey === sessionKey;

  const loadAuthenticatedProfile = useCallback(
    async (
      token: string,
      expectedUserId: string,
      expectedUsername: string,
      targetSessionKey: string
    ) => {
      const epoch = ++epochRef.current;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const res = await fetch(`${API}/profile`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (epochRef.current !== epoch || controller.signal.aborted) return;

        if (res.status === 401) {
          setProfile(null);
          setError('Session expired. Please sign in again.');
          return;
        }

        if (!res.ok) {
          const errBody = await res.json().catch(() => null);
          setError(extractErrorMessage(errBody, 'Failed to load profile.'));
          return;
        }

        const data = (await res.json()) as UserProfile;
        if (epochRef.current !== epoch || controller.signal.aborted) return;

        setProfile({
          id: data.id || expectedUserId,
          username: data.username || expectedUsername,
          display_name: data.display_name ?? null,
          created_at: data.created_at ?? null,
          saved_locations: sortLocations(Array.isArray(data.saved_locations) ? data.saved_locations : []),
        });
      } catch (e: unknown) {
        const isAbort = e instanceof DOMException && e.name === 'AbortError';
        if (!isAbort && epochRef.current === epoch) {
          setError('Unable to reach RideHub server to load profile.');
        }
      } finally {
        if (epochRef.current === epoch) {
          setLoading(false);
          setReadySessionKey(targetSessionKey);
        }
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!hydrated) {
      epochRef.current += 1;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      setProfile(null);
      setLoading(false);
      setReadySessionKey(null);
      setError(null);
      return;
    }

    if (!userId) {
      epochRef.current += 1;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      setProfile(null);
      setLoading(false);
      setReadySessionKey(sessionKey);
      setError(null);
      return;
    }

    if (isGuest || userId === 'guest') {
      epochRef.current += 1;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      const store = readGuestStore();
      setProfile(buildGuestProfile(store));
      setLoading(false);
      setReadySessionKey(sessionKey);
      setError(null);
      return;
    }

    if (!sessionToken) {
      epochRef.current += 1;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
      setProfile({
        id: userId,
        username,
        display_name: null,
        created_at: null,
        saved_locations: [],
      });
      setLoading(false);
      setReadySessionKey(sessionKey);
      setError(null);
      return;
    }

    void loadAuthenticatedProfile(sessionToken, userId, username, sessionKey);

    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
    };
  }, [hydrated, userId, sessionToken, username, isGuest, sessionKey, loadAuthenticatedProfile]);

  const refreshProfile = useCallback(async () => {
    if (!hydrated || !userId) {
      setProfile(null);
      setLoading(false);
      setReadySessionKey(hydrated ? sessionKey : null);
      return;
    }
    if (isGuest || userId === 'guest') {
      const store = readGuestStore();
      setProfile(buildGuestProfile(store));
      setReadySessionKey(sessionKey);
      setError(null);
      return;
    }
    if (!sessionToken) {
      setReadySessionKey(sessionKey);
      return;
    }
    await loadAuthenticatedProfile(sessionToken, userId, username, sessionKey);
  }, [hydrated, userId, isGuest, sessionToken, username, sessionKey, loadAuthenticatedProfile]);

  const updateDisplayName = useCallback(
    async (rawDisplayName: string): Promise<UserProfile> => {
      const cleanName = sanitizeText(rawDisplayName);
      if (cleanName.length < 1 || cleanName.length > 60) {
        throw new Error('Display name must be between 1 and 60 characters.');
      }
      if (!hydrated || !userId) {
        throw new Error('You must be signed in to update your profile.');
      }

      if (isGuest || userId === 'guest') {
        const currentStore = readGuestStore();
        const nextStore: GuestProfileStore = {
          ...currentStore,
          display_name: cleanName,
        };
        writeGuestStore(nextStore);
        const nextProfile = buildGuestProfile(nextStore);
        setProfile(nextProfile);
        setError(null);
        return nextProfile;
      }

      const opEpoch = epochRef.current;
      const res = await fetch(`${API}/profile`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ display_name: cleanName }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(extractErrorMessage(errBody, 'Failed to update display name.'));
      }

      const updated = (await res.json()) as UserProfile;
      const normalized: UserProfile = {
        ...updated,
        saved_locations: sortLocations(
          Array.isArray(updated.saved_locations)
            ? updated.saved_locations
            : profile?.saved_locations ?? []
        ),
      };
      if (opEpoch !== epochRef.current) {
        return normalized;
      }
      setProfile(normalized);
      setError(null);
      return normalized;
    },
    [hydrated, userId, isGuest, sessionToken, profile]
  );

  const addSavedLocation = useCallback(
    async (input: SavedLocationCreate): Promise<SavedLocation> => {
      const label = sanitizeText(input.label);
      const address = sanitizeText(input.address);
      if (label.length < 1 || label.length > 50) {
        throw new Error('Label must be between 1 and 50 characters.');
      }
      if (address.length < 1 || address.length > 300) {
        throw new Error('Address must be between 1 and 300 characters.');
      }
      if (
        !Number.isFinite(input.lat) ||
        input.lat < -90 ||
        input.lat > 90 ||
        !Number.isFinite(input.lon) ||
        input.lon < -180 ||
        input.lon > 180
      ) {
        throw new Error('Coordinates must be valid latitude and longitude values.');
      }
      if (!hydrated || !userId) {
        throw new Error('You must be signed in to save locations.');
      }

      const isPrimary = Boolean(input.is_primary);

      if (isGuest || userId === 'guest') {
        const currentStore = readGuestStore();
        if (currentStore.saved_locations.length >= MAX_SAVED_LOCATIONS) {
          throw new Error(`Maximum of ${MAX_SAVED_LOCATIONS} saved locations allowed.`);
        }
        const now = new Date().toISOString();
        const newLoc: SavedLocation = {
          id: createGuestLocationId(),
          user_id: 'guest',
          label,
          address,
          lat: input.lat,
          lon: input.lon,
          is_primary: isPrimary,
          created_at: now,
          updated_at: now,
        };
        const updatedLocations = sortLocations([
          ...currentStore.saved_locations.map((loc) =>
            isPrimary ? { ...loc, is_primary: false } : loc
          ),
          newLoc,
        ]);
        const nextStore: GuestProfileStore = {
          ...currentStore,
          saved_locations: updatedLocations,
        };
        writeGuestStore(nextStore);
        setProfile(buildGuestProfile(nextStore));
        setError(null);
        return newLoc;
      }

      const opEpoch = epochRef.current;
      const res = await fetch(`${API}/profile/locations`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          label,
          address,
          lat: input.lat,
          lon: input.lon,
          is_primary: isPrimary,
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(extractErrorMessage(errBody, 'Failed to save location.'));
      }

      const created = (await res.json()) as SavedLocation;
      if (opEpoch !== epochRef.current) {
        return created;
      }
      setProfile((prev) => {
        const baseLocations = prev?.saved_locations ?? [];
        const nextLocations = sortLocations([
          ...baseLocations.map((loc) =>
            created.is_primary ? { ...loc, is_primary: false } : loc
          ),
          created,
        ]);
        if (!prev) {
          return {
            id: userId,
            username,
            display_name: null,
            created_at: null,
            saved_locations: nextLocations,
          };
        }
        return { ...prev, saved_locations: nextLocations };
      });
      setError(null);
      return created;
    },
    [hydrated, userId, isGuest, sessionToken, username]
  );

  const updateSavedLocation = useCallback(
    async (id: string, input: SavedLocationUpdate): Promise<SavedLocation> => {
      if (!hydrated || !userId) {
        throw new Error('You must be signed in to update saved locations.');
      }

      const payload: SavedLocationUpdate = {};
      if (input.label !== undefined) {
        const label = sanitizeText(input.label);
        if (label.length < 1 || label.length > 50) {
          throw new Error('Label must be between 1 and 50 characters.');
        }
        payload.label = label;
      }
      if (input.address !== undefined) {
        const address = sanitizeText(input.address);
        if (address.length < 1 || address.length > 300) {
          throw new Error('Address must be between 1 and 300 characters.');
        }
        payload.address = address;
      }
      if (input.lat !== undefined || input.lon !== undefined) {
        if (
          input.lat === undefined ||
          input.lon === undefined ||
          !Number.isFinite(input.lat) ||
          input.lat < -90 ||
          input.lat > 90 ||
          !Number.isFinite(input.lon) ||
          input.lon < -180 ||
          input.lon > 180
        ) {
          throw new Error('Both latitude and longitude must be valid coordinates.');
        }
        payload.lat = input.lat;
        payload.lon = input.lon;
      }
      if (input.is_primary !== undefined) {
        payload.is_primary = Boolean(input.is_primary);
      }

      if (isGuest || userId === 'guest') {
        const currentStore = readGuestStore();
        const existing = currentStore.saved_locations.find((loc) => loc.id === id);
        if (!existing) {
          throw new Error('Saved location not found.');
        }
        const now = new Date().toISOString();
        const updatedLoc: SavedLocation = {
          ...existing,
          ...payload,
          updated_at: now,
        };
        const updatedLocations = sortLocations(
          currentStore.saved_locations.map((loc) => {
            if (loc.id === id) return updatedLoc;
            if (updatedLoc.is_primary && loc.is_primary) {
              return { ...loc, is_primary: false };
            }
            return loc;
          })
        );
        const nextStore: GuestProfileStore = {
          ...currentStore,
          saved_locations: updatedLocations,
        };
        writeGuestStore(nextStore);
        setProfile(buildGuestProfile(nextStore));
        setError(null);
        return updatedLoc;
      }

      const opEpoch = epochRef.current;
      const res = await fetch(`${API}/profile/locations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(extractErrorMessage(errBody, 'Failed to update saved location.'));
      }

      const updated = (await res.json()) as SavedLocation;
      if (opEpoch !== epochRef.current) {
        return updated;
      }
      setProfile((prev) => {
        if (!prev) return prev;
        const nextLocations = sortLocations(
          prev.saved_locations.map((loc) => {
            if (loc.id === updated.id) return updated;
            if (updated.is_primary && loc.is_primary) {
              return { ...loc, is_primary: false };
            }
            return loc;
          })
        );
        return { ...prev, saved_locations: nextLocations };
      });
      setError(null);
      return updated;
    },
    [hydrated, userId, isGuest, sessionToken]
  );

  const deleteSavedLocation = useCallback(
    async (id: string): Promise<void> => {
      if (!hydrated || !userId) {
        throw new Error('You must be signed in to delete saved locations.');
      }

      if (isGuest || userId === 'guest') {
        const currentStore = readGuestStore();
        const nextLocations = currentStore.saved_locations.filter((loc) => loc.id !== id);
        const nextStore: GuestProfileStore = {
          ...currentStore,
          saved_locations: nextLocations,
        };
        writeGuestStore(nextStore);
        setProfile(buildGuestProfile(nextStore));
        setError(null);
        return;
      }

      const opEpoch = epochRef.current;
      const res = await fetch(`${API}/profile/locations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(extractErrorMessage(errBody, 'Failed to delete saved location.'));
      }

      if (opEpoch !== epochRef.current) {
        return;
      }
      setProfile((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          saved_locations: prev.saved_locations.filter((loc) => loc.id !== id),
        };
      });
      setError(null);
    },
    [hydrated, userId, isGuest, sessionToken]
  );

  const savedLocations = useMemo(
    () => profile?.saved_locations ?? [],
    [profile]
  );

  const primaryLocation = useMemo(
    () => savedLocations.find((loc) => loc.is_primary) ?? savedLocations[0] ?? null,
    [savedLocations]
  );

  const displayName = useMemo(() => {
    const raw = profile?.display_name?.trim();
    if (raw) return raw;
    if (isGuest) return 'Guest User';
    return user?.username || 'Guest';
  }, [profile?.display_name, isGuest, user?.username]);

  const value = useMemo<ProfileContextType>(
    () => ({
      profile,
      displayName,
      savedLocations,
      primaryLocation,
      loading,
      profileReady,
      error,
      refreshProfile,
      updateDisplayName,
      addSavedLocation,
      updateSavedLocation,
      deleteSavedLocation,
    }),
    [
      profile,
      displayName,
      savedLocations,
      primaryLocation,
      loading,
      profileReady,
      error,
      refreshProfile,
      updateDisplayName,
      addSavedLocation,
      updateSavedLocation,
      deleteSavedLocation,
    ]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export const useProfile = (): ProfileContextType => {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile must be used within ProfileProvider');
  }
  return ctx;
};
