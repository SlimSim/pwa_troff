import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Same firebaseClient mock as the other v2Script harnesses (auth IIFE + boot dynamic import).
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
 * Clicking Download in t-server-song-list only sets the location hash.
 * The song-list overlay must close once that download is actually underway
 * (metadata in, audio fetch starting), and also when Download re-selects a
 * song that is already on the device. A failed metadata fetch must leave the
 * list open.
 */

interface SongListStub extends HTMLElement {
  visible: boolean;
  reloadSongs?: () => Promise<void>;
}

interface DownloadCallbacks {
  onStarted?: () => void;
  onProgress?: (loaded: number, total: number) => void;
}

const SONG_KEY = 'track.mp3';

describe('v2Script: hash download closes the song list', () => {
  const nDBStore: Record<string, unknown> = {};
  let downloadSongFromHashMock: ReturnType<typeof vi.fn>;
  let trackedListeners: Array<{
    target: EventTarget;
    type: string;
    listener: EventListenerOrEventListenerObject;
  }>;

  function createRequiredDom(): SongListStub {
    document.body.innerHTML = '';

    const header = document.createElement('div');
    header.id = 'header';
    document.body.appendChild(header);

    const songList = document.createElement('div') as unknown as SongListStub;
    songList.id = 'songList';
    songList.visible = true;
    document.body.appendChild(songList);

    const footer = document.createElement('div');
    footer.id = 'footer';
    document.body.appendChild(footer);

    const settingsPanel = document.createElement('div');
    settingsPanel.id = 'settingsPanel';
    document.body.appendChild(settingsPanel);

    const markerSlider = document.createElement('div');
    markerSlider.id = 'markerSlider';
    document.body.appendChild(markerSlider);

    return songList;
  }

  function mockModules() {
    downloadSongFromHashMock = vi.fn(async () => null);

    vi.doMock('../utils/hash-download.js', async (importOriginal) => {
      const actual = await importOriginal<typeof import('../utils/hash-download.js')>();
      return {
        ...actual,
        downloadSongFromHash: (
          hash: string,
          callbacks?: DownloadCallbacks
        ): Promise<string | null> => downloadSongFromHashMock(hash, callbacks),
      };
    });

    vi.doMock('../utils/current-song.js', () => ({
      updateHeaderWithCurrentSong: vi.fn(),
      setCurrentSong: vi.fn(),
      getCurrentSongMetadata: vi.fn(() => null),
      getCurrentSongKey: vi.fn(() => null),
      updateFooterWithCurrentSong: vi.fn(),
    }));

    vi.doMock('../assets/internal/db.js', () => ({
      nDB: {
        get: vi.fn((key: string) => nDBStore[key] ?? null),
        set: vi.fn((key: string, value: unknown) => {
          nDBStore[key] = value;
        }),
        setOnSong: vi.fn(),
      },
    }));

    vi.doMock('../services/audio.js', () => ({
      audio: {
        currentTime: 0,
        duration: 120,
        playbackRate: 1,
        volume: 1,
        paused: true,
        src: '',
        load: vi.fn(),
        addEventListener: vi.fn(),
      },
      loadSong: vi.fn(async () => null),
    }));

    vi.doMock('../utils/firebase-sync.js', () => ({
      syncFirebaseGroups: vi.fn(async () => {}),
    }));

    vi.doMock('../utils/firebase-realtime.js', () => ({
      setupListeners: vi.fn(() => Promise.resolve()),
      setupGroupSongListeners: vi.fn(() => Promise.resolve()),
      teardownListeners: vi.fn(),
      saveSongData: vi.fn(() => Promise.resolve()),
      setLiveUpdateCallback: vi.fn(),
      setGroupUpdateCallback: vi.fn(),
    }));

    vi.doMock('../assets/internal/notify-js/notify.config.js', () => ({}));

    vi.doMock('../utils/notification.js', () => ({
      showToast: vi.fn(),
      showLoading: vi.fn(),
      showDownloadProgress: vi.fn(() => ({
        update: vi.fn(),
        done: vi.fn(),
        fail: vi.fn(),
      })),
      hideDownloadProgress: vi.fn(),
    }));
  }

  async function bootV2Script() {
    await import('../v2Script.js');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await new Promise((resolve) => setTimeout(resolve, 30));
  }

  const flush = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

  async function waitFor(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
    const start = Date.now();
    while (!predicate()) {
      if (Date.now() - start > timeoutMs) {
        throw new Error(`waitFor: condition not met within ${timeoutMs}ms`);
      }
      await flush(10);
    }
  }

  beforeEach(() => {
    vi.resetModules();
    Object.keys(nDBStore).forEach((key) => delete nDBStore[key]);
    document.body.innerHTML = '';

    const raf = (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    };
    vi.stubGlobal('requestAnimationFrame', raf);
    window.requestAnimationFrame = raf;

    const registry = customElements;
    const originalDefine = registry.define.bind(registry);
    const patched = Object.create(registry);
    patched.define = (
      name: string,
      constructor: CustomElementConstructor,
      options?: ElementDefinitionOptions
    ) => {
      if (!registry.get(name)) {
        originalDefine(name, constructor, options);
      }
    };
    vi.stubGlobal('customElements', patched);

    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    window.location.hash = '';

    trackedListeners = [];
    const origDocAdd = document.addEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions
      ) => {
        if (listener) {
          trackedListeners.push({ target: document, type, listener });
          origDocAdd(type, listener, options);
        }
      }
    );
    const origWinAdd = window.addEventListener.bind(window);
    vi.spyOn(window, 'addEventListener').mockImplementation(
      (
        type: string,
        listener: EventListenerOrEventListenerObject | null,
        options?: boolean | AddEventListenerOptions
      ) => {
        if (listener) {
          trackedListeners.push({ target: window, type, listener });
          origWinAdd(type, listener, options);
        }
      }
    );

    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    for (const { target, type, listener } of trackedListeners) {
      target.removeEventListener(type, listener);
    }
    trackedListeners = [];
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    window.location.hash = '';
  });

  it('closes the song list when the audio download starts, not before metadata is in', async () => {
    const songList = createRequiredDom();
    mockModules();

    let releaseDownload!: (fileName: string | null) => void;
    downloadSongFromHashMock.mockImplementation(
      async (_hash: string, callbacks?: DownloadCallbacks) => {
        callbacks?.onStarted?.();
        return new Promise<string | null>((resolve) => {
          releaseDownload = resolve;
        });
      }
    );

    await bootV2Script();
    expect(songList.visible).toBe(true);

    window.location.hash = `#123&${SONG_KEY}`;
    await waitFor(() => downloadSongFromHashMock.mock.calls.length > 0);
    await flush();

    expect(songList.visible, 'list closes once the audio download has started').toBe(false);

    releaseDownload(SONG_KEY);
    await flush();
  }, 30000);

  it('leaves the song list open when the metadata fetch fails', async () => {
    const songList = createRequiredDom();
    mockModules();
    downloadSongFromHashMock.mockResolvedValue(null);

    await bootV2Script();
    window.location.hash = `#123&${SONG_KEY}`;
    await waitFor(() => downloadSongFromHashMock.mock.calls.length > 0);
    await flush();

    expect(songList.visible).toBe(true);
    const callbacks = downloadSongFromHashMock.mock.calls[0][1] as DownloadCallbacks;
    expect(callbacks.onStarted, 'the close hook must be passed through').toBeTypeOf('function');
  }, 30000);

  it('closes the song list when Download re-selects a song already on the device', async () => {
    const songList = createRequiredDom();
    nDBStore[SONG_KEY] = { serverId: 123, markers: [] };
    mockModules();

    await bootV2Script();
    expect(songList.visible).toBe(true);

    window.location.hash = `#123&${SONG_KEY}`;
    await flush(50);

    expect(downloadSongFromHashMock, 'already-local song is not downloaded again').not.toHaveBeenCalled();
    expect(songList.visible).toBe(false);
  }, 30000);

  it('leaves the song list open when the existing song needs the import dialog', async () => {
    const songList = createRequiredDom();
    nDBStore[SONG_KEY] = { serverId: 999, markers: [] };
    mockModules();

    await bootV2Script();
    window.location.hash = `#123&${SONG_KEY}`;
    await flush(50);

    expect(songList.visible).toBe(true);
    expect(downloadSongFromHashMock).not.toHaveBeenCalled();
  }, 30000);
});
