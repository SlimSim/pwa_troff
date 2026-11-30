import { nDB } from '../assets/internal/db.js';
import { TROFF_TROFF_DATA_ID_AND_FILE_NAME } from '../constants/constants.js';
import log from './log.js';
import { getFirestore, getStorageHandle } from './firebase-getter.js';
import { normalizeMarkerTime } from './marker-actions.js';
import { showToast } from './notification.js';
import { safeDecodeURIComponent, toSongKey } from './utils.js';
import { extractAlbumArt } from './album-art.js';
import type {
  TroffData,
  TroffMarker,
  TroffHistoryList,
  TroffDataIdObject,
} from '../types/troff.d.js';

const CACHE_NAME = 'songCache-v1.0';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse a URL hash in the format `#serverId&fileName`.
 * Returns `null` if the hash is missing, malformed, or empty.
 *
 * Examples:
 *   `#123&my-song.mp3` → `{ serverId: 123, fileName: 'my-song.mp3' }`
 *   `#abc&test.mp3` → `null` (serverId must be numeric)
 */
export function parseHash(hash: string): { serverId: number; fileName: string } | null {
  if (!hash || !hash.startsWith('#')) {
    return null;
  }
  const hashNoHashtag = hash.substring(1);
  const ampersandIndex = hashNoHashtag.indexOf('&');
  if (ampersandIndex === -1) {
    return null;
  }
  const serverIdStr = hashNoHashtag.substring(0, ampersandIndex);
  const fileName = safeDecodeURIComponent(hashNoHashtag.substring(ampersandIndex + 1));
  const serverId = Number(serverIdStr);
  if (!Number.isFinite(serverId) || !fileName) {
    return null;
  }
  return { serverId, fileName };
}

/**
 * Download a song from the server using a hash in the format `#serverId&fileName`.
 *
 * Flow:
 * 1. Parse the hash
 * 2. Check if the song already exists in local storage (skip if it does)
 * 3. Fetch TroffData from Firestore (via Firebase SDK loaded from CDN)
 * 4. Save download link history to nDB
 * 5. Parse markers and save to nDB
 * 6. Download audio file and cache it for offline playback
 *
 * @param hash      URL hash in `#serverId&fileName` format.
 * @param callbacks Optional callbacks for progress reporting.
 * @returns The file name on success, `null` if an error occurs.
 *          User-visible errors for a missing/mismatched song are shown
 *          via toast notifications (`showToast`), not `alert()`.
 */
export async function downloadSongFromHash(
  hash: string,
  callbacks?: {
    /** Called with (loadedBytes, totalBytes) during audio download. */
    onProgress?: (loaded: number, total: number) => void;
    /** Called once the server metadata (markers/history) is fetched and
     *  validated and the audio download is about to start — the earliest
     *  point where the caller can tell that a download really is happening,
     *  e.g. to close the song list. Not called when the fetch fails. */
    onStarted?: () => void;
  }
): Promise<string | null> {
  const parsed = parseHash(hash);
  if (!parsed) {
    alert(
      'Invalid download link. A valid link looks like:\n' +
        '  https://troff.app/#123&filename.mp3'
    );
    return null;
  }
  const { serverId, fileName: rawFileName } = parsed;
  const fileName = toSongKey(rawFileName);

  // If the song already exists in local storage, no need to download
  const existingData = nDB.get(fileName);
  if (existingData) {
    log.d(`Song "${fileName}" already exists in local storage`);
    return fileName;
  }

  log.i(`Downloading song "${fileName}" from server (id: ${serverId})`);

  // Fetch TroffData from Firestore
  let troffData: TroffData;
  try {
    const { db, doc, getDoc } = await getFirestore();
    const troffDocRef = doc(db, 'TroffData', String(serverId));
    const snapshot = await getDoc(troffDocRef);
    if (!snapshot.exists()) {
      log.e(`Song "${fileName}" (id: ${serverId}) not found on the server`);
      showToast(
        `Could not find the song "${fileName}" on the server. ` +
          'The link may be wrong, or the song has been removed.',
        'error',
        5000
      );
      return null;
    }
    troffData = snapshot.data() as TroffData;
  } catch (error) {
    log.e('Error fetching troff data:', error);
    if (error instanceof Error && error.message.startsWith('No Firebase config')) {
      alert(error.message);
    } else {
      alert(
        'Could not download the song due to a network error.\n\n' +
          'Please check your internet connection and try again.'
      );
    }
    return null;
  }

  // Both the hash (serverId) AND the filename in the URL must match the
  // server record — otherwise refuse to download anything (no fetch,
  // no nDB write, no cache).
  if (toSongKey(troffData.fileName || '') !== fileName) {
    log.e(
      `Filename mismatch for server id ${serverId}: ` +
        `URL has "${fileName}" but server has "${troffData.fileName}"`
    );
    showToast(
      `Could not find the song "${fileName}" on the server. ` +
        'The link may be wrong, or the song has been removed.',
      'error',
      5000
    );
    return null;
  }

  // Save download link history
  saveDownloadLinkHistory(serverId, fileName, troffData);

  // Parse markers from the JSON string
  const markers = JSON.parse(troffData.markerJsonString || '{}');
  markers.serverId = serverId;
  markers.fileUrl = troffData.fileUrl;

  // Clamp every marker time to [0, song duration] so imported markers never land
  // outside the song. Without a parsed duration only the lower bound is clamped.
  const parsedDuration = Number(markers.fileData?.duration);
  const maxTime = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : Infinity;
  if (Array.isArray(markers.markers)) {
    markers.markers = markers.markers.map((marker: TroffMarker) => ({
      ...marker,
      time: normalizeMarkerTime(marker.time, maxTime),
    }));
  }

  // Metadata and markers are in — the audio download starts here.
  callbacks?.onStarted?.();

  // Download the audio file and save marker data in parallel
  try {
    await Promise.all([
      fetchAndCacheFile(troffData.fileUrl, troffData.fileName, callbacks?.onProgress),
      nDB.set(troffData.fileName, markers),
    ]);

    // Extract album art from the downloaded audio file's ID3 tags.
    // The album art was stripped from markerJsonString before upload to
    // stay under Firestore's 1 MiB document limit, so we recover it
    // from the audio file itself.
    await extractAlbumArt(troffData.fileName);
  } catch (error) {
    log.e('Error saving song to cache:', error);
    const status = (error as Error & { status?: number }).status;
    if (status === 404) {
      alert(
        `The song "${fileName}" could not be found on the server. ` +
          'It may have been removed. Please check the link and try again.'
      );
    } else {
      alert(
        `Failed to save "${fileName}" for offline playback.\n\n` +
          'This could be a temporary issue. Please try again.'
      );
    }
    return null;
  }

  log.i(`Successfully downloaded "${fileName}"`);
  return fileName;
}

/**
 * Result of a quiet fetch: either the parsed server payload, or an error the
 * CALLER decides when/where to surface (`useAlert` picks alert vs toast).
 */
export type ServerTroffDataResult =
  | {
      ok: true;
      data: {
        markers: TroffMarker[];
        states: string[];
        info: string;
        serverId: number;
        fileUrl: string;
        duration: number;
      };
    }
  | { ok: false; message: string; useAlert: boolean };

/**
 * Fetch TroffData from Firestore for a given serverId/fileName pair, without
 * any UI of its own — no toast, no alert, only `log.e`. Errors are returned as
 * `{ ok:false, message, useAlert }` so the caller can defer them (e.g. until
 * the user has picked import/merge in the dialog).
 */
export async function fetchServerTroffDataResult(
  serverId: string | number,
  fileName: string
): Promise<ServerTroffDataResult> {
  try {
    const { db, doc, getDoc } = await getFirestore();
    const troffDocRef = doc(db, 'TroffData', String(serverId));
    const snapshot = await getDoc(troffDocRef);
    if (!snapshot.exists()) {
      log.e(`Server song data (id: ${serverId}) not found on the server`);
      return {
        ok: false,
        useAlert: false,
        message: 'Could not find the song data on the server. The link may be outdated.',
      };
    }
    const troffData = snapshot.data() as TroffData;
    if (toSongKey(troffData.fileName || '') !== toSongKey(fileName)) {
      log.e(
        `Filename mismatch for server id ${serverId}: ` +
          `URL has "${fileName}" but server has "${troffData.fileName}"`
      );
      return {
        ok: false,
        useAlert: false,
        message:
          `Could not find the song "${fileName}" on the server. ` +
          'The link may be wrong, or the song has been removed.',
      };
    }
    const markerObject = JSON.parse(troffData.markerJsonString || '{}');
    const parsedDuration = Number(markerObject.fileData?.duration);
    return {
      ok: true,
      data: {
        markers: markerObject.markers || [],
        states: markerObject.aStates || [],
        info: markerObject.info || '',
        serverId: Number(serverId),
        fileUrl: troffData.fileUrl || '',
        duration: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 0,
      },
    };
  } catch (error) {
    log.e('Error fetching server troff data:', error);
    if (error instanceof Error && error.message.startsWith('No Firebase config')) {
      return { ok: false, useAlert: true, message: error.message };
    }
    return {
      ok: false,
      useAlert: true,
      message: 'Could not fetch the song data from the server due to a network error.',
    };
  }
}

/**
 * Fetch TroffData from Firestore for a given serverId/fileName pair.
 * Returns the parsed marker data including markers, states, and info.
 * Used by the import/merge dialog when a hash link points to an existing song.
 *
 * Thin wrapper over `fetchServerTroffDataResult` keeping the legacy UX:
 * toast for link problems, alert for thrown errors, `null` on failure.
 */
export async function fetchServerTroffData(
  serverId: string | number,
  fileName: string
): Promise<{
  markers: TroffMarker[];
  states: string[];
  info: string;
  serverId: number;
  fileUrl: string;
  duration: number;
} | null> {
  const result = await fetchServerTroffDataResult(serverId, fileName);
  if (!result.ok) {
    if (result.useAlert) {
      alert(result.message);
    } else {
      showToast(result.message, 'error', 5000);
    }
    return null;
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Rebuild a `markerJsonString` from an already-parsed server payload so the
 * import/merge dialog handlers (which only have `fetchServerTroffData` data)
 * can record version history via `saveDownloadLinkHistory` (v1 parity:
 * `scriptTroffClass` importNew/merge save the raw server TroffData).
 *
 * Only `markers`/`aStates`/`info`/`duration` survive the parsed payload —
 * `fileData` details (title/genre/tags) are unavailable, so history entries
 * from this path fall back to the file name for `displayName` and `''` for
 * genre/tags. The `troffDataId` (what version counting needs) is always exact.
 */
export function buildMarkerJsonStringForHistory(serverData: {
  markers: TroffMarker[];
  states: string[];
  info: string;
  duration: number;
}): string {
  return JSON.stringify({
    markers: serverData.markers,
    aStates: serverData.states,
    info: serverData.info,
    fileData: { duration: serverData.duration },
  });
}

/**
 * Fetch a file from a remote URL and store it in the cache for offline playback.
 *
 * When an `onProgress` callback is provided and the server sends a
 * `Content-Length` header, the download stream is intercepted to call the
 * callback with (loadedBytes, totalBytes) for every chunk received.
 */
async function fetchAndCacheFile(
  fileUrl: string,
  songKey: string,
  onProgress?: (loaded: number, total: number) => void
): Promise<void> {
  const storageHandle = await getStorageHandle();
  const freshUrl = await storageHandle.getFreshDownloadUrl(fileUrl);

  const maxRetries = 3;
  let response: Response | undefined;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      response = await fetch(freshUrl);
      if (response.ok) {
        break;
      }
    } catch {
      response = undefined;
    }
    if (attempt < maxRetries) {
      const delay = Math.pow(2, attempt) * 1000;
      log.d(`fetchAndCacheFile retry ${attempt + 1}/${maxRetries} for ${songKey} in ${delay}ms`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  if (!response || !response.ok) {
    const status = response?.status ?? 0;
    const statusText = response?.statusText ?? 'Network error';
    const error = new Error(`Fetch failed for ${songKey}: ${statusText}`) as Error & {
      status: number;
    };
    error.status = status;
    throw error;
  }

  const contentLength = response.headers.get('Content-Length');
  const total = contentLength ? Number(contentLength) : 0;

  const cache = await caches.open(CACHE_NAME);
  const headers = new Headers(response.headers);

  if (onProgress && total > 0 && response.body) {
    // Intercept the response stream to measure progress
    let loaded = 0;
    const reader = response.body.getReader();
    const stream = new ReadableStream({
      async start(controller) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          loaded += value.length;
          onProgress(loaded, total);
          controller.enqueue(value);
        }
        controller.close();
      },
    });

    const cachedResponse = new Response(stream, {
      status: 200,
      statusText: 'OK',
      headers,
    });
    await cache.put(songKey, cachedResponse);
  } else {
    const cachedResponse = new Response(response.body, {
      status: 200,
      statusText: 'OK',
      headers,
    });
    await cache.put(songKey, cachedResponse);
  }
}

/**
 * Save the download link history to nDB for tracking.
 * Mirrors the v1 `saveDownloadLinkHistory` method in `scriptTroffClass.ts`.
 */
export function saveDownloadLinkHistory(
  serverTroffDataId: number,
  fileName: string,
  troffData: { markerJsonString: string }
): void {
  const fileNameUri = encodeURI(fileName);
  const markerObject = JSON.parse(troffData.markerJsonString || '{}');
  const fileData = markerObject.fileData;

  const displayName = fileData?.customName || fileData?.choreography || fileData?.title || fileName;
  const nrMarkers = Array.isArray(markerObject.markers) ? markerObject.markers.length : 0;
  const nrStates = Array.isArray(markerObject.aStates) ? markerObject.aStates.length : 0;
  const info = (markerObject.info || '').substring(0, 99);
  const genre = fileData?.genre || '';
  const tags = fileData?.tags || '';

  const serverSongs: TroffHistoryList[] = nDB.get(TROFF_TROFF_DATA_ID_AND_FILE_NAME) || [];

  const newEntry: TroffDataIdObject = {
    troffDataId: serverTroffDataId,
    firstTimeLoaded: new Date().getTime(),
    displayName,
    nrMarkers,
    nrStates,
    infoBeginning: info,
    genre,
    tags,
  };

  const existing = serverSongs.find((ss) => ss.fileNameUri === fileNameUri);
  if (existing) {
    const alreadyHas = existing.troffDataIdObjectList.some(
      (td) => td.troffDataId === serverTroffDataId
    );
    if (!alreadyHas) {
      existing.troffDataIdObjectList.push(newEntry);
    }
  } else {
    serverSongs.push({
      fileNameUri,
      troffDataIdObjectList: [newEntry],
    });
  }

  nDB.set(TROFF_TROFF_DATA_ID_AND_FILE_NAME, serverSongs);
}
