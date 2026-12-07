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
 *
 * When the song is already local under a different server, v2Script opens the
 * import dialog instead: the list must stay open while that dialog is up, and
 * close once the user picks import / merge / keep (i.e. once the marker work
 * is done — "keep" applies nothing but still leaves the list).
 */

interface SongListStub extends HTMLElement {
  visible: boolean;
  searchQuery: string;
  reloadSongs?: () => Promise<void>;
  clearSearchOnSelect?: () => void;
}

interface DownloadCallbacks {
  onStarted?: () => void;
  onProgress?: (loaded: number, total: number) => void;
}

interface ServerPayload {
  markers: Array<{ id: string; time: number }>;
  states: string[];
  info: string;
  serverId: number;
  fileUrl: string;
  duration: number;
}

type FetchResult =
  | { ok: true; data: ServerPayload }
  | { ok: false; message: string; useAlert: boolean };

const SONG_KEY = 'track.mp3';

describe('v2Script: hash download closes the song list', () => {
  const nDBStore: Record<string, unknown> = {};
  let downloadSongFromHashMock: ReturnType<typeof vi.fn>;
  let fetchServerTroffDataResultMock: ReturnType<typeof vi.fn>;
  /** Song state captured at the exact moment songList.visible flips to false —
   *  proves the marker work finished BEFORE the list closed. */
  let closeSnapshots: Array<{ serverId?: number; markerCount: number }> = [];
  /** Stands in for t-media-parent.clearSearchOnSelect (the real one is
   *  covered in tests/settings-clear-search-on-select.test.ts); here we only
   *  assert that v2Script calls it for every server-link selection. */
  let clearSearchOnSelectSpy: ReturnType<typeof vi.fn>;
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
    closeSnapshots = [];
    // Stand-in for t-media-parent.clearSearchOnSelect: the real one (and the
    // Advanced Settings toggle it honours) is covered in
    // tests/settings-clear-search-on-select.test.ts — here we only assert that
    // v2Script invokes it, and simulate its effect on the search box.
    songList.searchQuery = 'tan';
    clearSearchOnSelectSpy = vi.fn(() => {
      songList.searchQuery = '';
    });
    songList.clearSearchOnSelect = clearSearchOnSelectSpy;
    let visible = true;
    Object.defineProperty(songList, 'visible', {
      configurable: true,
      get: () => visible,
      set: (value: boolean) => {
        visible = value;
        if (value === false) {
          const song = nDBStore[SONG_KEY] as LocalSong | undefined;
          closeSnapshots.push({
            serverId: song?.serverId,
            markerCount: song?.markers?.length ?? 0,
          });
        }
      },
    });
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
    // Quiet server-metadata fetch used by the import dialog prefetch.
    fetchServerTroffDataResultMock = vi.fn(async (): Promise<FetchResult> => ({
      ok: true,
      data: {
        markers: [{ id: 'srv1', time: 42 }],
        // States are stored as JSON strings (see handleMergeMarkers).
        states: [JSON.stringify({ currentMarker: 'srv1', currentStopMarker: 'srv1S' })],
        info: 'server info',
        serverId: 123,
        fileUrl: 'https://example.com/track.mp3',
        duration: 120,
      },
    }));

    vi.doMock('../utils/hash-download.js', async (importOriginal) => {
      const actual = await importOriginal<typeof import('../utils/hash-download.js')>();
      return {
        ...actual,
        downloadSongFromHash: (
          hash: string,
          callbacks?: DownloadCallbacks
        ): Promise<string | null> => downloadSongFromHashMock(hash, callbacks),
        fetchServerTroffDataResult: (
          serverId: number | string,
          fileName: string
        ): Promise<FetchResult> => fetchServerTroffDataResultMock(serverId, fileName),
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
      showLoading: vi.fn(() => ({
        update: vi.fn(),
        done: vi.fn(),
        fail: vi.fn(),
      })),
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

  interface LocalSong {
    serverId?: number;
    markers?: Array<{ id: string; time: number }>;
    aStates?: string[];
    info?: string;
  }

  const localSong = () => nDBStore[SONG_KEY] as LocalSong;

  function getImportDialog(): HTMLElement | null {
    return document.querySelector('t-import-dialog');
  }

  function chooseImportAction(action: 'import' | 'merge' | 'keep') {
    const dialog = getImportDialog();
    if (!dialog) {
      throw new Error('t-import-dialog not found — import flow never opened');
    }
    dialog.dispatchEvent(
      new CustomEvent('import-action-selected', {
        detail: { action },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** Seed a local copy under a different serverId, boot, and open the import
   *  dialog — the list must still be open when the dialog is up. */
  async function openImportDialog(songList: SongListStub): Promise<void> {
    nDBStore[SONG_KEY] = {
      serverId: 999,
      markers: [{ id: 'local1', time: 5 }],
      aStates: [],
      info: '',
    };

    await bootV2Script();
    window.location.hash = `#123&${SONG_KEY}`;
    await waitFor(() => getImportDialog() !== null);
    await waitFor(() => fetchServerTroffDataResultMock.mock.calls.length > 0);
    // Let the prefetch settle so the action applies without loading UI.
    await flush(30);

    expect(songList.visible, 'list stays open while the dialog is up').toBe(true);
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
    expect(songList.searchQuery, 'search survives until the song is actually selected').toBe('tan');

    releaseDownload(SONG_KEY);
    await flush();

    // selectSongFromHash runs once the download finishes — that is when the
    // search box clears (honouring the "Clear search on select" setting).
    expect(songList.searchQuery, 'search cleared after the download completes').toBe('');
    expect(clearSearchOnSelectSpy).toHaveBeenCalledTimes(1);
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
    expect(songList.searchQuery, 'nothing selected, so the search stays').toBe('tan');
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
    expect(songList.searchQuery, 'selecting the song also clears the search').toBe('');
  }, 30000);

  it('closes the song list when the same download hash is activated again', async () => {
    const songList = createRequiredDom();
    nDBStore[SONG_KEY] = { serverId: 123, markers: [] };
    mockModules();

    await bootV2Script();
    window.location.hash = `#123&${SONG_KEY}`;
    await flush(50);
    expect(songList.visible).toBe(false);

    // The user opens the list, searches, and clicks Download on this same
    // version. The hash does not change, so the button replays hashchange.
    songList.visible = true;
    songList.searchQuery = 'tan';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await flush(50);

    expect(songList.visible).toBe(false);
    expect(songList.searchQuery, 'selecting the song also clears the search').toBe('');
  }, 30000);

  it('leaves the song list open when the existing song needs the import dialog', async () => {
    const songList = createRequiredDom();
    nDBStore[SONG_KEY] = { serverId: 999, markers: [] };
    mockModules();

    await bootV2Script();
    window.location.hash = `#123&${SONG_KEY}`;
    await flush(50);

    expect(songList.visible).toBe(true);
    expect(songList.searchQuery, 'no choice yet, so the search stays').toBe('tan');
    expect(downloadSongFromHashMock).not.toHaveBeenCalled();
  }, 30000);

  it('closes the song list after the server markers are imported', async () => {
    const songList = createRequiredDom();
    mockModules();
    await openImportDialog(songList);

    chooseImportAction('import');
    await waitFor(() => !songList.visible);

    // The snapshot is taken the instant the list flips to closed.
    expect(closeSnapshots[0], 'markers must already be applied when it closes').toEqual({
      serverId: 123,
      markerCount: 1,
    });
    expect(localSong().markers?.some((marker) => marker.time === 42)).toBe(true);
    expect(songList.visible).toBe(false);
    expect(songList.searchQuery, 'search cleared with the selection').toBe('');
  }, 30000);

  it('closes the song list after the server markers are merged', async () => {
    const songList = createRequiredDom();
    mockModules();
    await openImportDialog(songList);

    chooseImportAction('merge');
    await waitFor(() => !songList.visible);

    expect(closeSnapshots[0], 'both marker sets must be merged when it closes').toEqual({
      serverId: undefined,
      markerCount: 2,
    });

    const markerTimes = localSong().markers?.map((marker) => marker.time) ?? [];
    expect(markerTimes).toEqual(expect.arrayContaining([5, 42]));
    expect(songList.visible).toBe(false);
    expect(songList.searchQuery, 'search cleared with the selection').toBe('');
  }, 30000);

  it('closes the song list when the user keeps the existing markers', async () => {
    const songList = createRequiredDom();
    mockModules();
    await openImportDialog(songList);

    chooseImportAction('keep');
    await waitFor(() => !songList.visible);

    expect(closeSnapshots[0], 'keep must not touch the local song').toEqual({
      serverId: 999,
      markerCount: 1,
    });
    expect(localSong().markers?.map((marker) => marker.id)).toEqual(['local1']);
    expect(songList.visible).toBe(false);
    expect(songList.searchQuery, 'search cleared even though nothing was applied').toBe('');
  }, 30000);

  it('leaves the song list open when the marker fetch fails', async () => {
    const songList = createRequiredDom();
    mockModules();
    fetchServerTroffDataResultMock.mockResolvedValue({
      ok: false,
      message: 'Could not fetch the song data from the server due to a network error.',
      useAlert: false,
    });
    await openImportDialog(songList);

    chooseImportAction('import');
    await flush(50);

    expect(closeSnapshots, 'nothing completed, so the list never closed').toEqual([]);
    expect(localSong().serverId, 'nothing was applied').toBe(999);
    expect(songList.visible).toBe(true);
    expect(songList.searchQuery, 'nothing selected, so the search stays').toBe('tan');
  }, 30000);
});
