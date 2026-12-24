import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { trackFirestoreOp } from './quotaTracker';

export interface FavoriteTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration: number;
  artworkUrl?: string | null;
  streamUrl: string;
  source: 'Audius' | 'Apple Music Preview' | 'Custom Link' | 'Local Audio' | 'Lyra Synth';
  isFullTrack: boolean;
  externalUrl?: string;
  addedAt: number;
}

const STORAGE_PREFIX = 'summitpath_favorites_playlist_';

export function sanitizeSongId(rawId: string): string {
  const sanitized = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  return sanitized || `song_${Date.now()}`;
}

function getStorageKey(uid?: string): string {
  return `${STORAGE_PREFIX}${uid || 'local'}`;
}

export function getLocalFavorites(uid?: string): FavoriteTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return [];
}

function saveLocalFavorites(uid: string | undefined, tracks: FavoriteTrack[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(tracks));
    window.dispatchEvent(
      new CustomEvent('summitpath-favorites-changed', {
        detail: { uid: uid || 'local', tracks },
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function isSongFavorited(songId: string, uid?: string): boolean {
  const safeId = sanitizeSongId(songId);
  const current = getLocalFavorites(uid);
  return current.some((t) => t.id === safeId || t.id === songId);
}

export async function toggleFavoriteTrack(
  track: {
    id: string;
    title: string;
    artist?: string;
    genre?: string;
    duration?: number;
    artworkUrl?: string | null;
    streamUrl: string;
    source?: string;
    isFullTrack?: boolean;
    externalUrl?: string;
  },
  uid?: string
): Promise<boolean> {
  const safeId = sanitizeSongId(track.id);
  const current = getLocalFavorites(uid);
  const existingIdx = current.findIndex((t) => t.id === safeId || t.id === track.id);

  if (existingIdx >= 0) {
    // Remove from favorites
    const updated = current.filter((_, idx) => idx !== existingIdx);
    saveLocalFavorites(uid, updated);

    // Sync to Firestore if authenticated
    if (uid && uid !== 'guest') {
      try {
        const songRef = doc(db, 'users', uid, 'favoriteSongs', safeId);
        await deleteDoc(songRef);
        trackFirestoreOp('deletes', 1);
      } catch (err) {
        console.warn('Could not sync favorite removal to cloud:', err);
      }
    }
    return false;
  } else {
    // Add to favorites
    const newTrack: FavoriteTrack = {
      id: safeId,
      title: String(track.title || 'Untitled Track').slice(0, 160),
      artist: String(track.artist || 'Artist').slice(0, 100),
      genre: String(track.genre || 'Music').slice(0, 80),
      duration: Number(track.duration) || 0,
      artworkUrl: track.artworkUrl ? String(track.artworkUrl).slice(0, 1000) : null,
      streamUrl: String(track.streamUrl).slice(0, 2500),
      source: (track.source as any) || 'Audius',
      isFullTrack: track.isFullTrack !== false,
      externalUrl: track.externalUrl ? String(track.externalUrl).slice(0, 1000) : undefined,
      addedAt: Date.now(),
    };

    const updated = [newTrack, ...current];
    saveLocalFavorites(uid, updated);

    // Sync to Firestore if authenticated
    if (uid && uid !== 'guest') {
      try {
        const songRef = doc(db, 'users', uid, 'favoriteSongs', safeId);
        const payload: Record<string, unknown> = {
          id: safeId,
          uid,
          title: newTrack.title,
          artist: newTrack.artist,
          genre: newTrack.genre,
          duration: newTrack.duration,
          streamUrl: newTrack.streamUrl,
          source: newTrack.source,
          isFullTrack: newTrack.isFullTrack,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (newTrack.artworkUrl) payload.artworkUrl = newTrack.artworkUrl;
        if (newTrack.externalUrl) payload.externalUrl = newTrack.externalUrl;
        await setDoc(songRef, payload);
        trackFirestoreOp('writes', 2);
      } catch (err) {
        console.warn('Could not sync favorite to cloud:', err);
      }
    }
    return true;
  }
}

export async function removeFavoriteTrack(songId: string, uid?: string): Promise<void> {
  const safeId = sanitizeSongId(songId);
  const current = getLocalFavorites(uid);
  const updated = current.filter((t) => t.id !== safeId && t.id !== songId);
  saveLocalFavorites(uid, updated);

  if (uid && uid !== 'guest') {
    try {
      const songRef = doc(db, 'users', uid, 'favoriteSongs', safeId);
      await deleteDoc(songRef);
      trackFirestoreOp('deletes', 1);
    } catch (err) {
      console.warn('Could not remove favorite in cloud:', err);
    }
  }
}

export async function clearAllFavorites(uid?: string): Promise<void> {
  const current = getLocalFavorites(uid);
  saveLocalFavorites(uid, []);

  if (uid && uid !== 'guest') {
    try {
      await Promise.all(
        current.map((t) => deleteDoc(doc(db, 'users', uid, 'favoriteSongs', t.id)))
      );
      if (current.length > 0) {
        trackFirestoreOp('deletes', current.length);
      }
    } catch (err) {
      console.warn('Could not clear cloud favorites:', err);
    }
  }
}

const syncedFavoriteUids = new Set<string>();

/**
 * Subscribes to favorites changes with local broadcast + one-time session cloud sync
 */
export function subscribeFavorites(
  uid: string | undefined,
  callback: (tracks: FavoriteTrack[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  // 1. Initial local state
  callback(getLocalFavorites(uid));

  // 2. Window event listener for instant local sync across tabs/components
  const handleLocalChange = (e: Event) => {
    const custom = e as CustomEvent<{ uid: string; tracks: FavoriteTrack[] }>;
    if (!custom.detail || custom.detail.uid === (uid || 'local')) {
      callback(getLocalFavorites(uid));
    }
  };
  window.addEventListener('summitpath-favorites-changed', handleLocalChange);

  // 3. One-time cloud fetch per session if authenticated (avoids redundant onSnapshot reads)
  let cancelled = false;
  if (uid && uid !== 'guest' && !syncedFavoriteUids.has(uid)) {
    syncedFavoriteUids.add(uid);
    const colRef = collection(db, 'users', uid, 'favoriteSongs');
    getDocs(query(colRef, where('uid', '==', uid)))
      .then((snap) => {
        trackFirestoreOp(snap.metadata.fromCache ? 'cacheHits' : 'reads', Math.max(1, snap.size));
        if (cancelled || snap.empty) return;
        const cloudTracks: FavoriteTrack[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            title: d.title,
            artist: d.artist || 'Artist',
            genre: d.genre || 'Music',
            duration: d.duration || 0,
            artworkUrl: d.artworkUrl || null,
            streamUrl: d.streamUrl,
            source: d.source || 'Audius',
            isFullTrack: d.isFullTrack !== false,
            externalUrl: d.externalUrl,
            addedAt: d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now(),
          };
        });
        const local = getLocalFavorites(uid);
        const mergedMap = new Map<string, FavoriteTrack>();
        cloudTracks.forEach((t) => mergedMap.set(t.id, t));
        local.forEach((t) => {
          if (!mergedMap.has(t.id)) mergedMap.set(t.id, t);
        });
        const merged = Array.from(mergedMap.values());
        saveLocalFavorites(uid, merged);
        callback(merged);
      })
      .catch((err) => {
        syncedFavoriteUids.delete(uid);
        console.warn('Firestore favoriteSongs sync notice:', err?.message || err);
      });
  }

  return () => {
    cancelled = true;
    window.removeEventListener('summitpath-favorites-changed', handleLocalChange);
  };
}
