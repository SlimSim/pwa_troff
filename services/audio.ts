import { isAudioGraphEnabled } from '../utils/debug-flags.js';
import { isIOSFamily } from '../utils/browserEnv.js';
import { isPlayableMime, mimeCategory, mimeForExtension } from '../utils/media-mime.js';

const audio = new Audio();

export { audio };

export const MAX_VOLUME_PERCENT = 420;

/**
 * Detects whether HTMLMediaElement.volume writes actually stick.
 * On iOS Safari the volume setter silently ignores (or throws on) writes, so
 * the in-app slider does nothing — in that case we route the full 0-420%
 * range through the GainNode instead. Probe with a throwaway Audio element
 * (create, write, read back, discard); anything that throws → false.
 */
function detectElementVolumeWorks(): boolean {
  try {
    const probe = new Audio();
    probe.volume = 0.5;
    return probe.volume === 0.5;
  } catch {
    return false;
  }
}

/**
 * The Web Audio volume graph is never built on iOS-family browsers: it causes
 * audible playback skipping there, and element volume is a no-op anyway.
 * Evaluated at call time so debug flags and UA stay in sync.
 */
export function isVolumeGraphAllowed(): boolean {
  return isAudioGraphEnabled() && !isIOSFamily();
}

export const elementVolumeWorks = detectElementVolumeWorks() && !isIOSFamily();

export function volumePercentToElementVolume(percent: number): number {
  const n = Number(percent);
  if (!Number.isFinite(n)) {
    return 0;
  }
  return Math.max(0, Math.min(1, n / 100));
}

export function volumePercentToGain(percent: number): number {
  if (!isVolumeGraphAllowed()) {
    return 1;
  }
  const n = Number(percent);
  if (!Number.isFinite(n)) {
    return 1;
  }
  if (elementVolumeWorks && n <= 100) {
    /* element volume handles attenuation — keep the GainNode at unity */
    return 1;
  }
  /* element volume is broken (or percent > 100): map through the gain */
  return Math.max(0, Math.min(4.2, n / 100));
}

export interface VolumeElementTarget {
  volume: number;
}

export interface VolumeGainTarget {
  gain: { value: number };
}

export interface VolumeTargets {
  element?: VolumeElementTarget;
  gainNode?: VolumeGainTarget;
}

let boostContext: AudioContext | null = null;
let boostGainNode: GainNode | null = null;
let boostSourceCreated = false;
let lastVolumePercent = 100;

export interface AudioDebugState {
  elementVolumeWorks: boolean;
  audioGraphEnabled: boolean;
  audioGraphCreated: boolean;
  audioContextState: 'none' | 'running' | 'suspended' | 'closed' | 'interrupted';
  audioContextSampleRate: number;
  volumePercent: number;
  gainValue: number;
}

/** Numeric-only snapshot of the live volume/graph state for silent diagnostics. */
export function getAudioDebugState(): AudioDebugState {
  const graphEnabled = isAudioGraphEnabled();
  let audioContextState: AudioDebugState['audioContextState'] = 'none';
  let audioContextSampleRate = 0;
  try {
    const state: string | undefined = boostContext?.state;
    if (
      state === 'running' ||
      state === 'suspended' ||
      state === 'closed' ||
      state === 'interrupted'
    ) {
      audioContextState = state;
    }
    const sampleRate = Number(boostContext?.sampleRate);
    if (Number.isFinite(sampleRate)) {
      audioContextSampleRate = sampleRate;
    }
  } catch {
    /* diagnostics must never throw */
  }
  return {
    elementVolumeWorks,
    audioGraphEnabled: graphEnabled,
    audioGraphCreated: boostSourceCreated,
    audioContextState,
    audioContextSampleRate,
    volumePercent: lastVolumePercent,
    gainValue: isVolumeGraphAllowed() ? volumePercentToGain(lastVolumePercent) : 1,
  };
}

/**
 * When element volume is broken (iOS), the GainNode is the ONLY way to change
 * loudness, so the AudioContext must be running whenever audio plays.
 * Attach once at boost AudioContext creation; every resume is best-effort and
 * must never throw or leave an unhandled rejection.
 */
function attachResumeHooks(context: AudioContext): void {
  try {
    audio.addEventListener('play', () => {
      try {
        void context.resume?.().catch(() => {
          /* resume requires user gesture — ignore */
        });
      } catch {
        /* best-effort resume — ignore */
      }
    });
    context.addEventListener('statechange', () => {
      try {
        if (context.state !== 'running') {
          void context.resume?.().catch(() => {
            /* resume requires user gesture — ignore */
          });
        }
      } catch {
        /* best-effort resume — ignore */
      }
    });
  } catch {
    /* event listeners unavailable — ignore */
  }
}

function getBoostGain(): GainNode | null {
  if (!isVolumeGraphAllowed()) {
    return null;
  }
  try {
    if (boostGainNode) {
      return boostGainNode;
    }
    const scope = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    if (!boostContext) {
      boostContext = new Ctor();
      if (!elementVolumeWorks) {
        attachResumeHooks(boostContext);
      }
    }
    try {
      void boostContext.resume?.();
    } catch {
      /* resume requires user gesture — ignore */
    }
    if (!boostSourceCreated) {
      try {
        const source = boostContext.createMediaElementSource(audio);
        const gain = boostContext.createGain();
        gain.gain.value = 1;
        source.connect(gain);
        gain.connect(boostContext.destination);
        boostGainNode = gain;
        boostSourceCreated = true;
        return boostGainNode;
      } catch {
        return boostGainNode;
      }
    }
    return boostGainNode;
  } catch {
    return null;
  }
}

export function setVolumePercent(percent: number, targets?: VolumeTargets): void {
  try {
    const graphAllowed = isVolumeGraphAllowed();
    const numericPercent = Number(percent);
    if (Number.isFinite(numericPercent)) {
      lastVolumePercent = numericPercent;
    }
    /* Broken mode: pin element to unity — WebKit plumbs element.volume into
       MediaElementAudioSource input, so the gain node is the single source
       of truth (avoids double-attenuation). With the debug kill switch the
       graph is disabled, so fall back to plain v1 element volume. */
    const elementVolume =
      graphAllowed && !elementVolumeWorks ? 1 : volumePercentToElementVolume(percent);
    const gainValue = graphAllowed ? volumePercentToGain(percent) : 1;
    if (targets !== undefined && targets !== null && typeof targets === 'object') {
      const maybe = targets as Partial<VolumeTargets>;
      try {
        if (maybe.element && typeof maybe.element.volume === 'number') {
          maybe.element.volume = elementVolume;
        }
      } catch {
        /* ignore injectable element failure */
      }
      try {
        if (
          maybe.gainNode &&
          maybe.gainNode.gain &&
          typeof maybe.gainNode.gain.value === 'number'
        ) {
          maybe.gainNode.gain.value = gainValue;
        }
      } catch {
        /* ignore injectable gain failure */
      }
    }
    try {
      audio.volume = elementVolume;
    } catch {
      /* media unavailable in some test envs — ignore */
    }
    try {
      if (boostGainNode) {
        boostGainNode.gain.value = gainValue;
      }
    } catch {
      /* ignore gain update failure */
    }
    if (graphAllowed && (gainValue > 1 || !elementVolumeWorks)) {
      try {
        const liveGain = getBoostGain();
        if (liveGain) {
          liveGain.gain.value = gainValue;
        }
      } catch {
        /* AudioContext unavailable — element volume already applied */
      }
    }
  } catch {
    /* never throw (happy-dom has no AudioContext) */
  }
}

export function applyVolumeBoost(percent: number, targets?: VolumeTargets): void {
  setVolumePercent(percent, targets);
}

/**
 * Numeric-only diagnostics of the cached source, for silent Sentry capture.
 * No song keys, names or URLs.
 */
export interface SongLoadDiagnostics {
  /** Blob byte size. 0 means the cache entry is empty and can never play. */
  bytes: number;
  /** Numeric MIME scale (see utils/media-mime.ts) of the type as stored. */
  mimeCategory: number;
  /** 1 when the stored type was unusable and got re-derived from the file name. */
  mimeRepaired: number;
}

export interface SongLoadResult {
  url: string;
  isVideo: boolean;
  diagnostics: SongLoadDiagnostics;
}

export async function loadSong(songKey: string): Promise<SongLoadResult | null> {
  try {
    audio.pause();
    const cache = await caches.open('songCache-v1.0');
    const response = await cache.match(songKey);
    if (!response) {
      throw new Error(`Song ${songKey} not found in cache`);
    }
    const blob = await response.blob();

    // An empty cache entry can never play, and it stays broken forever because
    // a song in the cache counts as "downloaded". Drop it so the song goes back
    // to "pending download" and can be fetched again.
    if (blob.size === 0) {
      console.error(`Error loading song: cached entry for "${songKey}" is empty`);
      await cache.delete(songKey);
      return null;
    }

    // A blob: URL resolves against the blob's type, and WebKit only starts
    // resource selection for audio/* or video/* — re-type an unusable entry
    // from the file name instead of letting it fail with media error code 4.
    const storedMime = blob.type;
    let effectiveMime = storedMime;
    let repaired = false;
    if (!isPlayableMime(storedMime)) {
      const derivedMime = mimeForExtension(songKey);
      if (derivedMime !== undefined && isPlayableMime(derivedMime)) {
        effectiveMime = derivedMime;
        repaired = true;
      }
    }

    return {
      url: URL.createObjectURL(repaired ? new Blob([blob], { type: effectiveMime }) : blob),
      isVideo: effectiveMime.startsWith('video/'),
      diagnostics: {
        bytes: blob.size,
        mimeCategory: mimeCategory(storedMime),
        mimeRepaired: repaired ? 1 : 0,
      },
    };
  } catch (error) {
    console.error('Error loading song:', error);
    return null;
  }
}
