import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER } from '../constants/constants.js';

// Static mock for firebaseClient to prevent real Firebase during v2Script boot (auth IIFE + any dynamic).
vi.mock('../services/firebaseClient.js', () => ({
  auth: {},
  onAuthStateChanged: vi.fn(() => () => {}),
  db: {},
  doc: vi.fn(),
  setDoc: vi.fn(),
  getDoc: vi.fn(),
  onSnapshot: vi.fn(),
}));

/**
 * Regression: applying a State (Advanced → state-item) must seek the player to
 * the start of the (new) active playing region. v2Script's setState() used to
 * call updateMarkerSlider(markerSlider, false) — i.e. setAudioTime = false —
 * so markers/speed/loops were restored but the playhead stayed put.
 */
describe('setState seeks to the start of the active playing region', () => {
  const SONG_KEY = 'test-song.mp3';

  const nDBStore: Record<string, any> = {};

  // Captured audio mock so tests can inspect/set playback position.
  let audioMock: {
    currentTime: number;
    duration: number;
    playbackRate: number;
    volume: number;
    paused: boolean;
    addEventListener: ReturnType<typeof vi.fn>;
  };

  function createRequiredDom() {
    document.body.innerHTML = '';

    const header = document.createElement('div');
    header.id = 'header';
    document.body.appendChild(header);

    const songList = document.createElement('div');
    songList.id = 'songList';
    document.body.appendChild(songList);

    const footer = document.createElement('div');
    footer.id = 'footer';
    document.body.appendChild(footer);

    const settingsPanel = document.createElement('div');
    settingsPanel.id = 'settingsPanel';
    document.body.appendChild(settingsPanel);

    const markerSlider = document.createElement('div');
    markerSlider.id = 'markerSlider';
    (markerSlider as any).getPlaybackStart = vi.fn(() => 10);
    (markerSlider as any).startMarkerId = 'markerNr0';
    (markerSlider as any).stopMarkerId = 'markerNr1S';
    (markerSlider as any).max = 180;
    (markerSlider as any).min = 0;
    (markerSlider as any).value = 0;
    (markerSlider as any).requestUpdate = vi.fn();
    (markerSlider as any).selectPreviousMarker = vi.fn();
    (markerSlider as any).selectNextMarker = vi.fn();
    document.body.appendChild(markerSlider);

    const currentSongControls = document.createElement('div');
    currentSongControls.id = 'currentSongControls';
    document.body.appendChild(currentSongControls);

    return { header, songList, footer, settingsPanel, markerSlider, currentSongControls };
  }

  function mockModules(songKey = SONG_KEY) {
    vi.doMock('../utils/current-song.js', () => ({
      updateHeaderWithCurrentSong: vi.fn(),
      setCurrentSong: vi.fn(),
      getCurrentSongMetadata: vi.fn(() => ({ duration: 180 })),
      getCurrentSongKey: vi.fn(() => songKey),
      updateFooterWithCurrentSong: vi.fn(),
    }));

    vi.doMock('../assets/internal/db.js', () => ({
      nDB: {
        get: vi.fn((key: string) => nDBStore[key] ?? null),
        set: vi.fn((key: string, value: unknown) => {
          nDBStore[key] = value;
        }),
        setOnSong: vi.fn((key: string, path: string | string[], value: unknown) => {
          const songData = nDBStore[key] ?? {};
          if (Array.isArray(path)) {
            let target: any = songData;
            for (let i = 0; i < path.length - 1; i++) {
              if (!target[path[i]]) target[path[i]] = {};
              target = target[path[i]];
            }
            target[path[path.length - 1]] = value;
          } else {
            songData[path] = value;
          }
          nDBStore[key] = songData;
        }),
      },
    }));

    audioMock = {
      currentTime: 0,
      duration: 180,
      playbackRate: 1,
      volume: 1,
      paused: true,
      addEventListener: vi.fn(),
    };
    vi.doMock('../services/audio.js', () => ({ audio: audioMock, loadSong: vi.fn() }));

    vi.doMock('../utils/firebase-sync.js', () => ({
      syncFirebaseGroups: vi.fn().mockResolvedValue(undefined),
    }));

    vi.doMock('../utils/firebase-realtime.js', () => ({
      setupListeners: vi.fn().mockResolvedValue(undefined),
      setupGroupSongListeners: vi.fn().mockResolvedValue(undefined),
      teardownListeners: vi.fn(),
      saveSongData: vi.fn().mockResolvedValue(undefined),
      isSongInFirebaseGroup: vi.fn(() => true),
      setLiveUpdateCallback: vi.fn(),
      setGroupUpdateCallback: vi.fn(),
    }));

    vi.doMock('../assets/internal/notify-js/notify.config.js', () => ({}));

    vi.doMock('../utils/log.js', () => ({
      default: {
        i: vi.fn(),
        w: vi.fn(),
        e: vi.fn(),
      },
    }));

    vi.doMock('../utils/notification.js', () => ({
      showToast: vi.fn(),
    }));

    vi.doMock('../utils/marker-actions.js', () => ({
      getSelectedMarkerRange: vi.fn(() => [0, 2]),
      copyMarkers: vi.fn((markers: any[]) => [...markers]),
      moveMarkers: vi.fn((markers: any[]) => [...markers]),
      stretchMarkers: vi.fn((markers: any[]) => [...markers]),
      deleteMarkers: vi.fn((markers: any[]) => markers.slice(0, 1)),
      normalizeMarkerTime: vi.fn((t: number) => t),
      mergeNearbyMarkers: vi.fn((markers: any[]) => markers),
    }));

    vi.doMock('../utils/marker-import.js', () => ({
      mergeImportedMarkers: vi.fn((existing: any[], imported: any[]) => [...existing, ...imported]),
    }));

    vi.doMock('../utils/troff-settings.js', () => ({
      configureMarkerSlider: vi.fn(),
      getStartBefore: vi.fn(() => 0),
      getStopAfter: vi.fn(() => 0),
      getIncrementUntil: vi.fn(() => 0),
      ensureDefaultMarkers: vi.fn((songData: any) => songData.markers || []),
    }));

    vi.doMock('../utils/formatters.js', () => ({
      formatDuration: vi.fn((t: number) => String(t)),
      countLast30Days: vi.fn(() => 0),
    }));

    vi.doMock('../utils/utils.js', () => ({
      toSongKey: vi.fn((k: string) => k),
    }));
  }

  async function bootV2Script() {
    await import('../v2Script.js');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    // Allow auth IIFE + any setTimeout in boot to settle (mirrors existing v2 tests).
    await new Promise((resolve) => setTimeout(resolve, 30));
  }

  beforeEach(() => {
    vi.resetModules();
    Object.keys(nDBStore).forEach((key) => delete nDBStore[key]);
    document.body.innerHTML = '';

    // Make rAF synchronous (happy-dom does not implement it; v2Script uses for UI timing).
    const raf = (cb: Function) => {
      cb();
      return 0;
    };
    vi.stubGlobal('requestAnimationFrame', raf);
    window.requestAnimationFrame = raf;

    // Prevent duplicate custom element define errors on repeated v2Script imports (see v2Script.test.ts).
    const registry = customElements;
    const originalDefine = registry.define.bind(registry);
    const patched = Object.create(registry);
    patched.define = (name: string, constructor: CustomElementConstructor, options?: ElementDefinitionOptions) => {
      if (!registry.get(name)) {
        originalDefine(name, constructor, options);
      }
    };
    vi.stubGlobal('customElements', patched);

    window.location.hash = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  async function bootWithState() {
    createRequiredDom();
    nDBStore[SONG_KEY] = {
      markers: [
        { id: 'markerNr0', time: 0, name: 'Start', info: '', color: 'None' },
        { id: 'markerNr1', time: 60, name: 'Chorus', info: '', color: 'None' },
      ],
      aStates: [
        JSON.stringify({
          name: 'Chorus',
          currentMarker: 'markerNr1',
          currentStopMarker: 'markerNr1S',
        }),
      ],
    };
    mockModules();
    await bootV2Script();

    // Pretend the user has scrubbed somewhere else in the song.
    audioMock.currentTime = 42;

    document
      .getElementById('settingsPanel')!
      .dispatchEvent(
        new CustomEvent('song-action-requested', {
          detail: { action: 'setState', index: 0 },
          bubbles: true,
          composed: true,
        })
      );
  }

  it('seeks to markerSlider.getPlaybackStart() when "Go to marker on select" is enabled', async () => {
    await bootWithState();

    expect(
      audioMock.currentTime,
      'Applying a state must seek the player to the start of the active playing region'
    ).toBe(10);
  });

  it('leaves the playhead untouched when "Go to marker on select" is disabled', async () => {
    // Unset (null) falls back to true, so store the explicit "off" value before boot.
    nDBStore[TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER] = false;
    await bootWithState();

    expect(
      audioMock.currentTime,
      'With the setting off, applying a state must not move the playhead'
    ).toBe(42);
  });
});
