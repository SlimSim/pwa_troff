import './components/atom/t-butt.js';
import './components/atom/t-icon.js';
import './components/atom/t-loading.js';
import './assets/external/jquery-3.6.0.min.js';
import './components/molecule/t-footer.js';
import './components/molecule/t-settings-panel.js';
import './components/molecule/t-header.js';
import './components/molecule/t-media-parent.js';
import './components/molecule/t-main-layout.js';
import './components/molecule/t-current-song-controls.js';
import './components/molecule/t-group-dialog.js';
import './components/molecule/t-song-edit-dialog.js';
import type { SongEditDialog } from './components/molecule/t-song-edit-dialog.js';
import type { ShareSongDialog } from './components/molecule/t-share-song-dialog.js';
import type { TextInputDialog } from './components/molecule/t-text-input-dialog.js';
import './components/molecule/t-import-export-dialog.js';
import './components/molecule/t-marker-tools-dialog.js';
import './components/molecule/t-share-song-dialog.js';
import './components/molecule/t-text-input-dialog.js';
import './components/molecule/t-zoom-info-dialog.js';
import type { ZoomInfoDialog } from './components/molecule/t-zoom-info-dialog.js';
import './components/molecule/t-v2-welcome-dialog.js';
import type { V2WelcomeDialog } from './components/molecule/t-v2-welcome-dialog.js';
import { ZOOM_INFO_DONT_SHOW_KEY, isZoomNoop, shouldShowZoomInfo } from './utils/zoom-info.js';
import './components/molecule/t-import-dialog.js';
import type { ImportDialog } from './components/molecule/t-import-dialog.js';
import './components/organisms/t-marker-slider.js';
import './components/organisms/t-video-player.js';
import {
  updateHeaderWithCurrentSong,
  setCurrentSong,
  getCurrentSongMetadata,
  getCurrentSongKey,
  updateFooterWithCurrentSong,
} from './utils/current-song.js';
import { updateHeaderGroupsWithCurrentSong } from './utils/song-groups.js';
import { nDB } from './assets/internal/db.js';
import {
  audio,
  loadSong,
  setVolumePercent,
  volumePercentToElementVolume,
  getAudioDebugState,
} from './services/audio.js';
import type { AudioDebugState, SongLoadDiagnostics } from './services/audio.js';
import { formatDuration, countLast30Days } from './utils/formatters.js';
import {
  getSelectedMarkerRange,
  copyMarkers,
  moveMarkers,
  stretchMarkers,
  deleteMarkers,
  normalizeMarkerTime,
  mergeNearbyMarkers,
} from './utils/marker-actions.js';
import { mergeImportedMarkers } from './utils/marker-import.js';
import { MarkerSlider } from './components/organisms/t-marker-slider.js';
import {
  configureMarkerSlider,
  getStartBefore,
  getStopAfter,
  getIncrementUntil,
  ensureDefaultMarkers,
} from './utils/troff-settings.js';
import { extractAlbumArt } from './utils/album-art.js';
import { generateWaveformPeaks, getWaveformDebugState } from './utils/waveform.js';
import type { WaveformDebugState } from './utils/waveform.js';
import { calculateIncrementUntilSpeed } from './utils/increment-until.js';
import type {
  TroffMarker,
  State,
  State_WithTime,
  TroffManualImportExport,
  TroffFileData,
  TroffHistoryList,
  TroffFirebaseGroupIdentifyer,
  TroffFirebaseSongIdentifyer,
} from './types/troff.d.js';
import {
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_START_BEFORE_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE,
  TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_VALUE,
  TROFF_SETTING_SONG_DEFAULT_START_BEFORE_ON,
  TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_ON,
  TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_ON,
  TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_ON,
  TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_ON,
  TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_INFINIT_IS_ON,
  TROFF_SETTING_EXTENDED_MARKER_COLOR,
  TROFF_SETTING_EXTRA_EXTENDED_MARKER_COLOR,
  TROFF_SETTING_KEEP_SCREEN_ON,
  TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER,
  TROFF_SETTING_CLEAR_SEARCH_ON_SELECT,
  TROFF_SETTING_UI_LARGER_PLAY_BUTTON_MOBILE,
  TROFF_SETTING_DARK_MODE,
  TROFF_SETTING_THEME,
  TROFF_SETTING_BANNER_SHOW,
  TROFF_SETTING_PREFER_VERSION,
  TROFF_TROFF_DATA_ID_AND_FILE_NAME,
} from './constants/constants.js';
import log from './utils/log.js';
import { installConsoleBuffer } from './utils/console-buffer.js';
import { hasCookieConsent } from './utils/cookie-consent.js';

// Capture console output from boot so Advanced Settings can copy it.
installConsoleBuffer();
import { showToast, showLoading } from './utils/notification.js';
import { initPwa } from './utils/pwa.js';
import { maybeShowMessengerBrowserNotice } from './utils/messengerBrowser.js';
import { syncFirebaseGroups } from './utils/firebase-sync.js';
import { toSongKey } from './utils/utils.js';
import {
  setupListeners,
  setupGroupSongListeners,
  teardownListeners,
  saveSongData,
  setLiveUpdateCallback,
  setGroupUpdateCallback,
} from './utils/firebase-realtime.js';
import {
  setSentryEnvironment,
  setSentryVersion,
  setSentryApp,
  addAndStartSentry,
  SentryCaptureException,
} from './utils/sentry.js';
import {
  clampSeekTime,
  isDiscontinuity,
  shouldTreatEndedAsGap,
  isStopAtMediaEnd,
  buildPlaybackErrorContext,
  isBenignPlayError,
  detectPlaybackSkip,
  buildPlaybackSkipContext,
} from './utils/playback-resilience.js';
import type { PlaybackSkipResult } from './utils/playback-resilience.js';
import { isAudioGraphEnabled, isWaveformEnabled } from './utils/debug-flags.js';
import { getManifest } from './utils/manifestHelper.js';
import { updateWakeLockForPlayback } from './utils/phoneUtils.js';

// Arrow key time increments (matching v1)
export const ALT_TIME = 1 / 12; // one frame at 12fps
export const REGULAR_TIME = 10 / 12; // 10 frames
export const SHIFT_TIME = 100 / 12; // 100 frames

// Hostname→Sentry environment mapping — mirrors utils/firebase-getter.ts
// (which itself mirrors the legacy assets/internal/environment.ts selection).
function getSentryEnvironment(): 'dev' | 'test' | 'prod' {
  switch (window.location.hostname) {
    case 'slimsim.github.io':
    case 'beta.troff.app':
      return 'test';
    case 'troff.app':
    case 'ios.troff.app':
    case 'troff.slimsim.heliohost.org':
    case 'troff.ternsjo-it.heliohost.us':
      return 'prod';
    default:
      return 'dev';
  }
}

function getBannerText(): string {
  switch (window.location.hostname) {
    case 'localhost':
      return 'Welcome to dev';
    case 'slimsim.github.io':
    case 'beta.troff.app':
      return 'Welcome to beta.troff.app';
    case 'troff.app':
    case 'ios.troff.app':
    case 'troff.slimsim.heliohost.org':
    case 'troff.ternsjo-it.heliohost.us':
      return 'Welcome to prod';
    default:
      return 'Welcome to dev';
  }
}

function getBannerDefault(): boolean {
  switch (window.location.hostname) {
    case 'localhost':
      return true;
    case 'slimsim.github.io':
    case 'beta.troff.app':
      return true;
    default:
      return false;
  }
}

// Bootstrap PWA install/update handling (registers the service worker on load,
// surfaces the install prompt and notifies the user of new versions).
initPwa({
  onFirstInstall: () =>
    showToast('Troff is now cached and will work offline. Have fun!', 'success'),
  onNewVersionAvailable: () =>
    showToast(
      'A new version of Troff is available. Please reload to start using it!',
      'info',
      8000,
      {
        label: 'Reload',
        onClick: () => window.location.reload(),
      }
    ),
});
maybeShowMessengerBrowserNotice();

// The media element currently playing (audio singleton, or the #videoElement when
// a video song is loaded). Defaults to audio so audio-only playback is unchanged.
let activeMedia: HTMLMediaElement = audio;
const getActiveMedia = () => activeMedia;

// Diagnostic exports are guarded: some tests (and older cached deployments)
// mock services/audio.js or utils/waveform.js without the new debug helpers.
const getSafeAudioDebugState = (): AudioDebugState => {
  try {
    if (typeof getAudioDebugState === 'function') {
      return getAudioDebugState();
    }
  } catch {
    /* diagnostics unavailable — fall back to documented defaults */
  }
  return {
    elementVolumeWorks: true,
    audioGraphEnabled: isAudioGraphEnabled(),
    audioGraphCreated: false,
    audioContextState: 'none',
    audioContextSampleRate: 0,
    volumePercent: 100,
    gainValue: 1,
  };
};

const getSafeWaveformDebugState = (): WaveformDebugState => {
  try {
    if (typeof getWaveformDebugState === 'function') {
      return getWaveformDebugState();
    }
  } catch {
    /* diagnostics unavailable — fall back to documented defaults */
  }
  return {
    waveformEnabled: isWaveformEnabled(),
    waveformInProgress: false,
    waveformLastDurationMs: 0,
  };
};

// Centralized volume helpers with fallback for test mocks that stub
// services/audio.js with only { audio, loadSong }. In production the imports
// are functions; in those mocked tests they are undefined, so fall back to an
// inline clamp that matches volumePercentToElementVolume for 0-100%.
const safeElementVolume = (percent: number): number => {
  try {
    if (typeof volumePercentToElementVolume === 'function') {
      return volumePercentToElementVolume(percent);
    }
  } catch {
    /* fall through to inline clamp */
  }
  const n = Number(percent);
  if (!Number.isFinite(n)) {
    return 0;
  }
  return Math.max(0, Math.min(1, n / 100));
};

const applyVolumeSafely = (percent: number): void => {
  try {
    if (typeof setVolumePercent === 'function') {
      setVolumePercent(percent);
      return;
    }
  } catch {
    /* fall through to direct set */
  }
  try {
    audio.volume = safeElementVolume(percent);
  } catch {
    /* ignore media failure */
  }
};

// Corrupt-MP3 resilience: the buffered seekable range can end early (iOS
// WebKit skips corrupt frames), so every currentTime assignment is clamped to
// what is actually seekable. Never throws when seekable is unavailable.
const getSeekableEnd = (media: HTMLMediaElement): number => {
  try {
    const seekable = media.seekable;
    if (seekable && seekable.length > 0) {
      const end = seekable.end(seekable.length - 1);
      if (Number.isFinite(end) && end > 0) {
        return end;
      }
    }
  } catch {
    // TimeRanges unavailable (e.g. mocks) — fall through to duration.
  }
  const duration = Number(media.duration);
  return Number.isFinite(duration) ? duration : 0;
};

const clampMediaTime = (media: HTMLMediaElement, requested: number): number =>
  clampSeekTime(requested, Number(media.duration), getSeekableEnd(media));

const tempoSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

type FooterElement = HTMLElement & {
  settingsPanelVisible?: boolean;
  speed?: number;
  volume?: number;
  pauseBefore?: number;
  waitBetween?: number;
  disablePauseBefore?: boolean;
  disableWaitBetween?: boolean;
  playUseTimer?: boolean;
  isStartingPlayback?: boolean;
  playbackCountdown?: number;
  markerName?: string;
  isPlaying?: boolean;
  loopTimesLeftLabel?: string;
  markerDialogInitialTime?: number;
  markerDialogSuggestedName?: string;
  openMarkerDialogForEdit?: (markerData: Partial<TroffMarker>) => void;
  openMarkerDialog?: () => void;
};

type ImportExportDialogElement = HTMLElement & {
  open: boolean;
  exportData: TroffManualImportExport | null;
  addEventListener(
    type: 'import-requested' | 'dialog-cancelled',
    listener: (ev: CustomEvent) => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  removeEventListener(
    type: 'import-requested' | 'dialog-cancelled',
    listener: (ev: CustomEvent) => void,
    options?: boolean | EventListenerOptions
  ): void;
};

type MarkerToolsDialogElement = HTMLElement & {
  open: boolean;
  mode: 'copy' | 'move' | 'delete' | 'stretch';
  nrOfSelectedMarkers: number;
  initialTime: number;
  totalMarkers: number;
  addEventListener(
    type: 'marker-tools-action' | 'dialog-cancelled',
    listener: (ev: CustomEvent) => void,
    options?: boolean | AddEventListenerOptions
  ): void;
  removeEventListener(
    type: 'marker-tools-action' | 'dialog-cancelled',
    listener: (ev: CustomEvent) => void,
    options?: boolean | EventListenerOptions
  ): void;
};

interface VideoPlayerWithMarkerProps {
  markers: TroffMarker[];
  startMarkerId: string;
  speed?: number;
}

// Function to update marker slider with current song markers
const updateMarkerSlider = (markerSlider: MarkerSlider, setAudioTime: boolean = true) => {
  console.log('updateMarkerSlider -> setAudioTime:', setAudioTime);
  const currentSongMetadata = getCurrentSongMetadata();
  const songDuration =
    getActiveMedia().duration > 0 ? getActiveMedia().duration : currentSongMetadata?.duration || 0;
  if (currentSongMetadata && markerSlider) {
    // Load real markers from current song
    const songKey = getCurrentSongKey();
    const currentSongData = songKey ? nDB.get(songKey) : null;
    const hadMarkers =
      Array.isArray(currentSongData?.markers) && currentSongData.markers.length > 0;
    const markers = ensureDefaultMarkers(currentSongData, songDuration);
    if (!hadMarkers && markers.length > 0 && songKey && currentSongData) {
      // ensureDefaultMarkers created default markers — save to nDB
      nDB.set(songKey, currentSongData);
    }

    markerSlider.markers = markers;
    const videoPlayerEl = document.getElementById('videoPlayer') as
      | (HTMLElement & VideoPlayerWithMarkerProps)
      | null;
    // Only feed the video player when it is actually shown (a video song is
    // loaded): it starts hidden and gains `hidden = false` once the video
    // finishes loading.
    if (videoPlayerEl && !videoPlayerEl.hidden) {
      videoPlayerEl.markers = markers;
      videoPlayerEl.startMarkerId = markerSlider.startMarkerId;
      const defaultSpeed =
        Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE)) || 100;
      const storedSpeed = Number(currentSongData?.TROFF_VALUE_speedBar);
      videoPlayerEl.speed =
        Number.isFinite(storedSpeed) && storedSpeed > 0 ? storedSpeed : defaultSpeed;
    }
    markerSlider.min = 0;
    markerSlider.max = songDuration;
    markerSlider.unit = 's';
    configureMarkerSlider(markerSlider, currentSongData);

    if (setAudioTime) {
      console.log('markerSlider.getPlaybackStart()', markerSlider.getPlaybackStart());
      console.log('markerSlider.startMarkerId', markerSlider.startMarkerId);
      setTimeout(() => {
        console.log('markerSlider.getPlaybackStart()', markerSlider.getPlaybackStart());
        console.log('markerSlider.startMarkerId', markerSlider.startMarkerId);
      }, 30);

      const media = getActiveMedia();
      media.currentTime = clampMediaTime(media, markerSlider.getPlaybackStart());
    }
  } else if (markerSlider) {
    // No song selected, use default state
    markerSlider.markers = [];
    const videoPlayerEl = document.getElementById('videoPlayer') as
      | (HTMLElement & VideoPlayerWithMarkerProps)
      | null;
    if (videoPlayerEl && !videoPlayerEl.hidden) {
      videoPlayerEl.markers = [];
      videoPlayerEl.startMarkerId = '';
      videoPlayerEl.speed = 100;
    }
    markerSlider.min = 0;
    markerSlider.max = 0;
    markerSlider.unit = '';
    markerSlider.value = 0;
    if (setAudioTime) {
      getActiveMedia().currentTime = 0;
    }
  }
};

/** Record a song start: increment nrTimesLoaded and save a timestamp for the month badge */
function recordSongStart(songKey: string): void {
  const songData = nDB.get(songKey);
  if (!songData?.localInformation) return;
  const localInfo = songData.localInformation;

  // Increment total play count
  const nrTimesLoaded = localInfo.nrTimesLoaded || 0;
  nDB.setOnSong(songKey, ['localInformation', 'nrTimesLoaded'], nrTimesLoaded + 1);

  // Track song starts for last-30-days count
  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const songStarts = (localInfo.songStartsLastMonth || []).filter(
    (t: number) => now - t < thirtyDaysMs
  );
  songStarts.push(now);
  nDB.setOnSong(songKey, ['localInformation', 'songStartsLastMonth'], songStarts);
}

/**
 * Set or clear the URL hash to show the current song.
 * When a `serverId` exists (song was uploaded/downloaded from server),
 * the hash is `#serverId&encodedSongKey` so the URL can be shared.
 * When called with no serverId, the hash is cleared (markers/settings changed).
 */
const setUrlToSong = (serverId: string | number | undefined, songKey: string | null) => {
  if (serverId === undefined) {
    if (!window.location.hash) {
      return;
    }
    // Remove URL hash completely:
    history.pushState('', document.title, window.location.pathname + window.location.search);
    return;
  }
  if (songKey === null) {
    return;
  }
  window.location.hash = '#' + String(serverId) + '&' + encodeURIComponent(songKey);
};

const saveSharedSongData = (songKey: string): Promise<void> => {
  const p = saveSongData(songKey);
  if (songKey) {
    nDB.setOnSong(songKey, 'serverId', undefined);
  }
  setUrlToSong(undefined, null);
  return p;
};

// --- Editable-element guard (module scope, usable by any handler) ---
const isEditableHostElement = (element: HTMLElement): boolean => {
  const tagName = element.tagName.toLowerCase();
  return tagName === 't-input' || tagName === 't-textarea';
};

const isEditableKeyEvent = (event: KeyboardEvent) => {
  const path = event.composedPath();
  for (const target of path) {
    if (!(target instanceof HTMLElement)) {
      continue;
    }
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      return true;
    }
    if (target.isContentEditable) {
      return true;
    }
    if (isEditableHostElement(target)) {
      return true;
    }
  }

  const activeElement = document.activeElement;
  if (activeElement instanceof HTMLInputElement || activeElement instanceof HTMLTextAreaElement) {
    return true;
  }
  if (activeElement instanceof HTMLElement && activeElement.isContentEditable) {
    return true;
  }
  if (activeElement instanceof HTMLElement && isEditableHostElement(activeElement)) {
    return true;
  }
  if (activeElement instanceof HTMLElement) {
    const shadowActiveElement = activeElement.shadowRoot?.activeElement;
    if (
      shadowActiveElement instanceof HTMLInputElement ||
      shadowActiveElement instanceof HTMLTextAreaElement
    ) {
      return true;
    }
    if (shadowActiveElement instanceof HTMLElement && shadowActiveElement.isContentEditable) {
      return true;
    }
    if (shadowActiveElement instanceof HTMLElement && isEditableHostElement(shadowActiveElement)) {
      return true;
    }
  }

  return false;
};

// --- Arrow key handler (module scope to avoid DOMContentLoaded accumulation) ---
const handleArrowKeyDown = (event: KeyboardEvent) => {
  if (event.isComposing) {
    return;
  }
  if (event.ctrlKey || event.metaKey || isEditableKeyEvent(event)) {
    return;
  }

  const isArrow =
    event.key === 'ArrowLeft' ||
    event.key === 'ArrowRight' ||
    event.key === 'ArrowUp' ||
    event.key === 'ArrowDown';

  if (!isArrow) {
    return;
  }

  // Left/Right arrows: seek audio (works without modifiers)
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    event.stopPropagation();

    const increment = event.shiftKey ? SHIFT_TIME : event.altKey ? ALT_TIME : REGULAR_TIME;

    const media = getActiveMedia();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    media.currentTime = clampMediaTime(media, media.currentTime + direction * increment);
    return;
  }

  // ArrowUp / ArrowDown — move selected marker (requires Alt, Shift, or both)
  // Bare up/down with no modifier is a no-op (matches v1 behavior)
  if (!event.shiftKey && !event.altKey) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();

  const increment =
    event.shiftKey && event.altKey ? SHIFT_TIME : event.shiftKey ? REGULAR_TIME : ALT_TIME;

  const markerSlider = document.getElementById('markerSlider') as MarkerSlider | null;
  if (!markerSlider?.startMarkerId) {
    return;
  }

  const songKey = getCurrentSongKey();
  if (!songKey) {
    return;
  }

  const songData = nDB.get(songKey) || {};
  const markers: TroffMarker[] = Array.isArray(songData.markers) ? songData.markers : [];
  const maxTime = markerSlider?.max ?? getActiveMedia().duration ?? 0;

  // Find only the start marker index — not the range that includes the stop marker
  let startNr = -1;
  for (let k = 0; k < markers.length; k++) {
    if (markers[k].id === markerSlider.startMarkerId) {
      startNr = k;
      break;
    }
  }
  if (startNr === -1) return;

  const direction = event.key === 'ArrowDown' ? 1 : -1;
  const result = moveMarkers(markers, direction * increment, startNr, startNr + 1, maxTime);

  nDB.setOnSong(songKey, 'markers', result);
  updateMarkerSlider(markerSlider, false);
};

document.addEventListener('keydown', handleArrowKeyDown, true);

// Initialize components and set up event listeners

document.addEventListener('DOMContentLoaded', function handleV2Boot() {
  // DOMContentLoaded fires once per page load, but each module re-import
  // (e.g. per-test setups using vi.resetModules) would stack another boot
  // handler on the shared document, wiring stale media mocks to the new DOM.
  // Self-remove so only the latest boot stays active.
  document.removeEventListener('DOMContentLoaded', handleV2Boot);
  // Global handler for the iOS WebKit IndexedDB connection-lost bug
  // (WebKit Bug #273827 / #277615). When iOS kills the network process under
  // memory pressure, Firebase's internal IndexedDB operations fail with this
  // error and the only reliable fix is a page reload.
  let storageErrorToastShown = false;
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason ?? '');
    if (
      message.includes('Connection to Indexed Database server lost') ||
      message.includes('IndexedDB server lost')
    ) {
      event.preventDefault(); // suppress noisy console/Sentry error
      if (!storageErrorToastShown) {
        storageErrorToastShown = true;
        showToast(
          'Troff lost its connection to storage (a known iOS issue). Please reload to continue.',
          'error',
          60000,
          { label: 'Reload', onClick: () => window.location.reload() }
        );
      }
    }
  });

  // v2 default rollout welcome (placed right after settingsPanel setup per spec, inside listener; parent controls .open)
  const pref = nDB.get(TROFF_SETTING_PREFER_VERSION);
  if (pref == null) {
    if (nDB.get('millisFirstTimeStartingApp') != null) {
      const dlg = document.getElementById('v2WelcomeDialog') as V2WelcomeDialog | null;
      if (dlg) {
        dlg.open = true;
      }
      // attach listeners for the events the dialog dispatches ('v2-welcome-continue', 'v2-welcome-switch-back' or 'dialog-cancelled')
      // on continue/close: nDB.set(TROFF_SETTING_PREFER_VERSION, 2)
      // on switch-back: nDB.set(..., 1); location = '/v1.html' + ...
      const onContinueOrClose = () => {
        nDB.set(TROFF_SETTING_PREFER_VERSION, 2);
      };
      const onBack = () => {
        nDB.set(TROFF_SETTING_PREFER_VERSION, 1);
        window.location.replace('/v1.html' + (window.location.hash || ''));
      };
      if (dlg) {
        dlg.addEventListener('v2-welcome-continue', onContinueOrClose, { once: true });
        dlg.addEventListener('dialog-cancelled', onContinueOrClose, { once: true });
        dlg.addEventListener('v2-welcome-switch-back', onBack, { once: true });
      }
    }
    // no else, no set for new users
  }

  // Sentry observability — mirrors script.ts initEnvironment without legacy
  // imports. Tag every event with app: 'v2' unconditionally, then set env,
  // version, and init once consent has been given.
  setSentryApp('v2');
  setSentryEnvironment(getSentryEnvironment());
  void getManifest()
    .then((manifest) => {
      setSentryVersion(manifest.version);
      // Consent key lives in utils/cookie-consent.ts (single source of truth).
      if (hasCookieConsent()) {
        addAndStartSentry();
      }
      // Set up dev banner on header
      if (header) {
        header.versionNumber = manifest.version;
        header.bannerText = getBannerText();
        const storedBannerShow = nDB.get(TROFF_SETTING_BANNER_SHOW);
        header.showBanner =
          storedBannerShow !== null ? storedBannerShow === true : getBannerDefault();
      }
    })
    .catch((error) => {
      log.w('Sentry init skipped (manifest fetch failed):', error);
    });
  const footer = document.getElementById('footer') as FooterElement | null;
  const settingsPanel = document.getElementById('settingsPanel') as any;
  const currentSongControls = document.getElementById('currentSongControls') as any;
  const header = document.getElementById('header') as any;
  const songList = document.getElementById('songList') as any;
  const markerSlider = document.getElementById('markerSlider') as MarkerSlider;
  const videoPlayer = document.getElementById('videoPlayer') as
    | (HTMLElement & VideoPlayerWithMarkerProps)
    | null;
  const videoElement = document.getElementById('videoElement') as HTMLVideoElement | null;
  let pendingPlaybackStart: number | undefined;
  let playbackCountdownInterval: number | undefined;
  let isLoopTransitionPause = false;
  // Set when the stop marker is reached and we seek back to the start marker.
  // A queued native `ended` can arrive afterwards (the media had already
  // reached its end before the seek) and must not be mistaken for a corrupt
  // tail — otherwise it cancels the wait-between restart and resumes playback.
  let ignoreEndedAfterLoopSeek = false;
  let lastTimeUpdateTime = 0;
  let configuredLoopTimes = 1;
  let loopTimesLeft = 1;
  // Bumped for every waveform request so a slow (stale) song's peaks can
  // never overwrite the peaks of a song that loaded after it.
  let waveformRequestId = 0;

  // iOS decoder-skip diagnostics: every timeupdate is compared against the
  // wall clock so a large unexplained forward jump can be reported silently.
  let skipSampleMedia: HTMLMediaElement | null = null;
  let skipSampleTime = 0;
  let skipSampleWallMs = 0;
  let skipSamplePlaybackRate = 1;
  let hasReportedSkip = false;
  let lastSkipReportWallMs = 0;
  let lastSeekWallMs = 0;
  const SKIP_REPORT_COOLDOWN_MS = 60_000;
  const SEEK_SUPPRESSION_MS = 1_500;
  const resetSkipSample = () => {
    skipSampleMedia = null;
    skipSampleTime = 0;
    skipSampleWallMs = 0;
    skipSamplePlaybackRate = 1;
  };
  // Play/pause start a new comparison window at the current media position so
  // the first following timeupdate is measured against it (instead of being
  // discarded as an unrelated baseline).
  const seedSkipSample = (media: HTMLMediaElement) => {
    const time = Number(media.currentTime);
    const rate = Number(media.playbackRate);
    skipSampleMedia = media;
    skipSampleTime = Number.isFinite(time) ? time : 0;
    skipSampleWallMs = Date.now();
    skipSamplePlaybackRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  };

  // Current auth state, kept in sync by the onAuthStateChanged callback below
  let currentUserSignedIn = false;
  let currentUserEmail = '';

  // Diagnostics of the source currently set on the player, captured by
  // loadSong() at load time and attached to MediaError reports. Updated only
  // on success: a failed load leaves the previous source in place, so the
  // stored values keep describing what the media element actually points at.
  let currentSourceDiagnostics: SongLoadDiagnostics = {
    bytes: 0,
    mimeCategory: 0,
    mimeRepaired: 0,
  };

  // Load a song from the cache and route it to the audio element or the video
  // element depending on whether the cached file is a video.
  const loadSongIntoPlayer = async (songKey: string) => {
    const result = await loadSong(songKey);
    if (!result) return;
    currentSourceDiagnostics = result.diagnostics;
    // Recover album art from the cached file's ID3 tags — no-op when the art
    // is already present or the nDB entry does not exist yet.
    void extractAlbumArt(songKey);
    if (result.isVideo) {
      activeMedia = videoElement ?? audio;
      if (videoElement) {
        videoElement.src = result.url;
        videoElement.load();
        // keep volume/rate in sync with what the user has set on audio
        videoElement.volume = audio.volume;
        videoElement.playbackRate = audio.playbackRate;
      }
      if (videoPlayer) videoPlayer.hidden = false;
    } else {
      activeMedia = audio;
      audio.src = result.url;
      audio.load();
      if (videoPlayer) videoPlayer.hidden = true;
      if (videoElement) videoElement.pause();
    }

    // A new media source invalidates the previous song's skip baseline.
    resetSkipSample();

    if (isWaveformEnabled()) {
      const requestId = ++waveformRequestId;
      // Clear the previous song's waveform right away so it doesn't linger
      // while the new song's peaks are generated (async audio decode).
      markerSlider.waveformPeaks = [];
      void generateWaveformPeaks(result.url).then((peaks) => {
        if (requestId !== waveformRequestId || !peaks) return;
        // Float32Array -> number[]; toFixed strips the float32 representation
        // noise so the component gets clean values (0.2 instead of 0.200000003).
        markerSlider.waveformPeaks = Array.from(peaks, (peak) => Number(peak.toFixed(6)));
      });
    } else {
      // Bump the request id so any in-flight generation cannot repopulate the
      // slider after the kill switch cleared it.
      waveformRequestId += 1;
      markerSlider.waveformPeaks = [];
    }

    applyStoredVolumeAndSpeedToMedia();
  };

  // Responsive placement: video player sits at the top on narrow screens and
  // moves into the sidebar on wide screens.
  const mq = window.matchMedia('(min-width: 768px)');
  const applyVideoPlacement = () => {
    if (videoPlayer) {
      videoPlayer.slot = mq.matches ? 'video-sidebar' : 'video-top';
    }
  };
  mq.addEventListener('change', applyVideoPlacement);
  applyVideoPlacement();

  const withSafeNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const getVersionInfo = (songKey: string): { numberOfVersions: number; findUrl: string } => {
    const fileNameUri = encodeURI(songKey);
    const dbHistory: TroffHistoryList[] | null = nDB.get(TROFF_TROFF_DATA_ID_AND_FILE_NAME);
    if (dbHistory == null) {
      return { numberOfVersions: 0, findUrl: '' };
    }

    const hist = dbHistory.filter((h) => h.fileNameUri === fileNameUri);
    if (
      hist.length === 0 ||
      hist[0].troffDataIdObjectList == null ||
      hist[0].troffDataIdObjectList.length === 0
    ) {
      return { numberOfVersions: 0, findUrl: '' };
    }

    if (hist[0].troffDataIdObjectList.length === 1 && nDB.get(songKey)?.serverId !== undefined) {
      return { numberOfVersions: 0, findUrl: '' };
    }

    return {
      numberOfVersions: hist[0].troffDataIdObjectList.length,
      findUrl: 'find.html#f=my&id=' + fileNameUri,
    };
  };

  const getTimelineDuration = () => {
    // Prefer the live media duration: markerSlider.max can be stale after a
    // corrupt-tail skip revised the duration mid-file.
    const liveDuration = withSafeNumber(getActiveMedia().duration, 0);
    if (liveDuration > 0) {
      return liveDuration;
    }

    const durationFromSlider = withSafeNumber(markerSlider?.max, 0);
    if (durationFromSlider > 0) {
      return durationFromSlider;
    }

    const metadataDuration = withSafeNumber(getCurrentSongMetadata()?.duration, 0);
    return Math.max(0, metadataDuration);
  };

  const normalizeZoomWindow = (startTime: number, endTime: number, duration: number) => {
    const boundedDuration = Math.max(0, duration);
    const boundedStart = Math.max(0, Math.min(startTime, boundedDuration));
    const boundedEnd = Math.max(0, Math.min(endTime, boundedDuration));

    if (boundedEnd <= boundedStart) {
      return { startTime: 0, endTime: boundedDuration };
    }

    return { startTime: boundedStart, endTime: boundedEnd };
  };

  const persistZoomWindow = (startTime: number, endTime: number) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    nDB.setOnSong(songKey, 'zoomStartTime', startTime);
    nDB.setOnSong(songKey, 'zoomEndTime', endTime);
  };

  const getMarkerViewportPaddingTime = (visibleWindow: number) => {
    if (!markerSlider || visibleWindow <= 0) {
      return 0;
    }

    const mainLayout = document.querySelector('t-main-layout') as HTMLElement | null;
    const mainContent = mainLayout?.shadowRoot?.querySelector(
      '.main-content'
    ) as HTMLElement | null;
    const markerElement = markerSlider.shadowRoot?.querySelector(
      '.preset-marker'
    ) as HTMLElement | null;

    if (!mainContent || !markerElement || mainContent.clientHeight <= 0) {
      return 0;
    }

    const halfMarkerHeight = markerElement.getBoundingClientRect().height / 2;
    if (halfMarkerHeight <= 0) {
      return 0;
    }

    return (visibleWindow * halfMarkerHeight) / mainContent.clientHeight;
  };

  const applyMarkerSliderZoom = async (
    startTime: number,
    endTime: number,
    persist: boolean,
    addMarkerPadding: boolean = false
  ) => {
    if (!markerSlider) {
      return;
    }

    const duration = getTimelineDuration();
    const baseZoomWindow = normalizeZoomWindow(startTime, endTime, duration);
    const paddingTime = addMarkerPadding
      ? getMarkerViewportPaddingTime(baseZoomWindow.endTime - baseZoomWindow.startTime)
      : 0;
    const zoomWindow = normalizeZoomWindow(
      baseZoomWindow.startTime - paddingTime,
      baseZoomWindow.endTime + paddingTime,
      duration
    );
    const visibleWindow = zoomWindow.endTime - zoomWindow.startTime;
    const zoomLevel = visibleWindow > 0 && duration > 0 ? duration / visibleWindow : 1;

    markerSlider.zoomLevel = Math.max(markerSlider.minZoom, zoomLevel);

    if (persist) {
      persistZoomWindow(zoomWindow.startTime, zoomWindow.endTime);
    }

    await markerSlider.updateComplete;

    const mainLayout = document.querySelector('t-main-layout') as HTMLElement | null;
    const mainContent = mainLayout?.shadowRoot?.querySelector(
      '.main-content'
    ) as HTMLElement | null;
    const sliderContainer = markerSlider.shadowRoot?.querySelector(
      '.slider-container'
    ) as HTMLElement | null;

    if (!mainContent || !sliderContainer || duration <= 0) {
      return;
    }

    const centerTime = (zoomWindow.startTime + zoomWindow.endTime) / 2;
    const centerFraction = Math.max(0, Math.min(1, centerTime / duration));

    const sliderRect = sliderContainer.getBoundingClientRect();
    const contentRect = mainContent.getBoundingClientRect();
    const targetViewportY = sliderRect.top + sliderRect.height * centerFraction;
    const delta = targetViewportY - (contentRect.top + contentRect.height / 2);
    const maxScrollTop = Math.max(0, mainContent.scrollHeight - mainContent.clientHeight);
    const nextScrollTop = Math.max(0, Math.min(maxScrollTop, mainContent.scrollTop + delta));

    mainContent.scrollTo({ top: nextScrollTop, behavior: 'smooth' });
  };

  const zoomToPlayableRegion = async () => {
    if (!markerSlider) {
      return;
    }

    // Detect the no-op case (already zoomed to the active playing region) and
    // show the zoom-info dialog, mirroring v1 `zoomToMarker()`. Compare the
    // UNPADDED normalized playback window against the saved window with a
    // 0.5s tolerance to cover marker padding and float rounding.
    const duration = getTimelineDuration();
    const target = normalizeZoomWindow(
      markerSlider.getPlaybackStart(),
      markerSlider.getPlaybackStop(),
      duration
    );
    const songKey = getCurrentSongKey();
    const songData = songKey ? nDB.get(songKey) || {} : {};
    const saved = normalizeZoomWindow(
      withSafeNumber(songData.zoomStartTime, 0),
      withSafeNumber(songData.zoomEndTime, duration),
      duration
    );
    if (shouldShowZoomInfo(isZoomNoop(saved, target, 0.5), nDB.get(ZOOM_INFO_DONT_SHOW_KEY))) {
      const zoomInfoDialog = document.getElementById('zoomInfoDialog') as ZoomInfoDialog | null;
      if (zoomInfoDialog) {
        zoomInfoDialog.open = true;
      }
    }

    await applyMarkerSliderZoom(
      markerSlider.getPlaybackStart(),
      markerSlider.getPlaybackStop(),
      true,
      true
    );
  };

  const zoomOutTimeline = async () => {
    const duration = getTimelineDuration();
    await applyMarkerSliderZoom(0, duration, true);
  };

  const handleImportExport = async () => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    const songData = nDB.get(songKey) || {};

    // Ensure import/export dialog exists (create lazily like group dialog)
    let importExportDialog = document.querySelector(
      't-import-export-dialog'
    ) as ImportExportDialogElement | null;
    if (!importExportDialog) {
      importExportDialog = document.createElement(
        't-import-export-dialog'
      ) as ImportExportDialogElement;
      document.body.append(importExportDialog);
    }

    // Prepare export data
    const markers: TroffMarker[] = Array.isArray(songData.markers) ? songData.markers : [];
    const states: string[] = Array.isArray(songData.aStates) ? songData.aStates : [];
    const songInfo: string = songData.info || '';

    // Convert states from marker IDs to marker times (for portability)
    const statesWithTimes: State_WithTime[] = states.map((stateStr) => {
      try {
        const state = JSON.parse(stateStr) as State;
        const { currentMarker, currentStopMarker, ...rest } = state;
        const newState: State_WithTime = { ...rest };

        // Find marker by ID and get its time
        const startMarker = markers.find((m) => m.id === currentMarker);
        if (startMarker) {
          newState.currentMarkerTime = startMarker.time;
        }

        const stopMarker = markers.find(
          (m) => m.id === (currentStopMarker?.replace('S', '') || '')
        );
        if (stopMarker) {
          newState.currentStopMarkerTime = stopMarker.time;
        }

        return newState;
      } catch {
        // If parsing fails, return a minimal state with times
        return {
          name: 'Imported State',
          currentMarkerTime: 0,
          currentStopMarkerTime: 0,
          buttStartBefore: false,
          buttStopAfter: false,
          buttPauseBefStart: false,
          buttWaitBetweenLoops: false,
          buttIncrementUntil: false,
          currentLoop: '1',
          pauseBeforeStart: 0,
          speedBar: 100,
          startBefore: 0,
          stopAfter: 0,
          volumeBar: 75,
          waitBetweenLoops: 0,
        } as State_WithTime;
      }
    });

    const exportData: TroffManualImportExport = {
      strSongInfo: songInfo,
      aoMarkers: markers,
      aoStates: statesWithTimes,
    };

    // Set export data and open dialog
    importExportDialog.exportData = exportData;
    importExportDialog.open = true;

    // Handle dialog events (one-time listeners)
    const handleImportRequested = async (event: CustomEvent) => {
      const { data, mode } = event.detail as {
        data: TroffManualImportExport;
        mode: 'replace' | 'merge';
      };

      try {
        let finalMarkers: TroffMarker[];

        // Clamp imported marker times to the song duration so they never land
        // outside the song (no song duration -> only clamp below 0)
        const maxTime = getTimelineDuration() > 0 ? getTimelineDuration() : Infinity;

        if (mode === 'replace') {
          finalMarkers = data.aoMarkers.map((m) => ({
            ...m,
            time: normalizeMarkerTime(m.time, maxTime),
          }));
        } else {
          // Merge with existing: an imported marker within 0.001 s of an existing marker
          // is merged into it (legacy threshold scriptTroffClass.ts:2310); the rest get
          // new unique ids.
          finalMarkers = mergeImportedMarkers(
            Array.isArray(songData.markers) ? songData.markers : [],
            data.aoMarkers,
            maxTime
          );
        }

        // Convert states back from times to marker IDs
        const newStates: string[] = data.aoStates.map((stateWithTime) => {
          // Find closest markers for the times
          const startTime = stateWithTime.currentMarkerTime ?? 0;
          const stopTime = stateWithTime.currentStopMarkerTime ?? 0;

          let startMarkerId = finalMarkers[0]?.id || 'markerNr0';
          let stopMarkerId = finalMarkers[1]?.id || 'markerNr1';

          let minStartDiff = Infinity;
          let minStopDiff = Infinity;

          for (const marker of finalMarkers) {
            const markerTime = Number(marker.time);
            const startDiff = Math.abs(markerTime - startTime);
            const stopDiff = Math.abs(markerTime - stopTime);

            if (startDiff < minStartDiff) {
              minStartDiff = startDiff;
              startMarkerId = marker.id;
            }
            if (stopDiff < minStopDiff) {
              minStopDiff = stopDiff;
              stopMarkerId = marker.id;
            }
          }

          const state: State = {
            name: stateWithTime.name || 'Imported State',
            currentMarker: startMarkerId,
            currentStopMarker: stopMarkerId + 'S',
            buttStartBefore: stateWithTime.buttStartBefore ?? false,
            buttStopAfter: stateWithTime.buttStopAfter ?? false,
            buttPauseBefStart: stateWithTime.buttPauseBefStart ?? false,
            buttWaitBetweenLoops: stateWithTime.buttWaitBetweenLoops ?? false,
            buttIncrementUntil: stateWithTime.buttIncrementUntil ?? false,
            currentLoop: stateWithTime.currentLoop || '1',
            pauseBeforeStart: stateWithTime.pauseBeforeStart ?? 0,
            speedBar: stateWithTime.speedBar ?? 100,
            startBefore: stateWithTime.startBefore ?? 0,
            stopAfter: stateWithTime.stopAfter ?? 0,
            volumeBar: stateWithTime.volumeBar ?? 75,
            waitBetweenLoops: stateWithTime.waitBetweenLoops ?? 0,
          };

          return JSON.stringify(state);
        });

        // Save to nDB
        nDB.setOnSong(songKey, 'markers', finalMarkers);
        nDB.setOnSong(songKey, 'aStates', newStates);
        nDB.setOnSong(songKey, 'info', data.strSongInfo || '');

        // Update marker slider
        updateMarkerSlider(markerSlider!, false);

        // Replace mode invalidated the previous selection — reselect first/last
        if (mode === 'replace') {
          selectFirstAndLastMarkers();
        }

        // Sync UI
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();

        // Save to Firebase if applicable
        await saveSharedSongData(songKey);
      } catch (error) {
        log.e('Import failed:', error);
        alert('Import failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
      }
    };

    // Add one-time event listeners
    importExportDialog.addEventListener('import-requested', handleImportRequested, { once: true });
    importExportDialog.addEventListener(
      'dialog-cancelled',
      () => {
        importExportDialog.removeEventListener('import-requested', handleImportRequested);
      },
      { once: true }
    );
  };

  const openShareSongDialog = () => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      showToast(
        'You do not have a song to upload yet. Add a song to Troff and then try again!',
        'error'
      );
      return;
    }
    if (!navigator.onLine) {
      showToast(
        'You appear to be offline, please wait until you have an internet connection and try again then.',
        'error'
      );
      return;
    }

    let shareDialog = document.querySelector('t-share-song-dialog') as ShareSongDialog | null;
    if (!shareDialog) {
      shareDialog = document.createElement('t-share-song-dialog');
      document.body.append(shareDialog);
    }
    shareDialog.songName = songKey;

    if (window.location.hash) {
      shareDialog.alreadyUploaded = true;
      shareDialog.shareUrl = window.location.href;
      shareDialog.state = 'done';
      shareDialog.open = true;
      return;
    }

    shareDialog.alreadyUploaded = false;
    shareDialog.state = 'confirm';
    shareDialog.open = true;

    const handleShareConfirmed = async () => {
      shareDialog.removeEventListener('dialog-cancelled', handleShareDialogCancelled);
      shareDialog.state = 'uploading';
      shareDialog.progress = 0;
      const { uploadSongToServer, buildShareUrl } = await import('./utils/upload-song.js');
      const result = await uploadSongToServer(songKey, (percent) => {
        shareDialog.progress = percent;
      });
      if (!result) {
        shareDialog.removeEventListener('share-confirmed', handleShareConfirmed);
        shareDialog.open = false;
        showToast('Upload failed. Please try again.', 'error');
        return;
      }
      setUrlToSong(result.id, result.fileName); // existing local function in v2Script
      shareDialog.shareUrl = buildShareUrl(result.id, result.fileName);
      shareDialog.state = 'done';
    };

    const handleShareDialogCancelled = () => {
      shareDialog.removeEventListener('share-confirmed', handleShareConfirmed);
    };

    shareDialog.addEventListener('share-confirmed', handleShareConfirmed, { once: true });
    shareDialog.addEventListener('dialog-cancelled', handleShareDialogCancelled, { once: true });
  };

  const openMarkerToolsDialog = (action: string) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    const songData = nDB.get(songKey) || {};
    const markers: TroffMarker[] = Array.isArray(songData.markers) ? songData.markers : [];

    // Ensure marker tools dialog exists (create lazily like the group dialog)
    let markerToolsDialog = document.querySelector(
      't-marker-tools-dialog'
    ) as MarkerToolsDialogElement | null;
    if (!markerToolsDialog) {
      markerToolsDialog = document.createElement(
        't-marker-tools-dialog'
      ) as MarkerToolsDialogElement;
      document.body.append(markerToolsDialog);
    }

    const modeByAction: Record<string, 'copy' | 'move' | 'delete' | 'stretch'> = {
      copyMarkers: 'copy',
      moveMarkers: 'move',
      deleteMarkers: 'delete',
      stretchMarkers: 'stretch',
    };

    const [startNr, endNr] = getSelectedMarkerRange(
      markers,
      markerSlider.startMarkerId,
      markerSlider.stopMarkerId
    );

    markerToolsDialog.mode = modeByAction[action] ?? 'copy';
    markerToolsDialog.nrOfSelectedMarkers = endNr - startNr;
    markerToolsDialog.totalMarkers = markers.length;
    markerToolsDialog.initialTime = getActiveMedia().currentTime;
    markerToolsDialog.open = true;

    // Handle dialog events (one-time listeners)
    const handleMarkerToolsAction = (event: CustomEvent) => {
      markerToolsDialog.removeEventListener('dialog-cancelled', handleDialogCancelled);
      const { action: dialogAction, value } = event.detail as {
        action: string;
        value?: number;
      };
      applyMarkerToolsAction(dialogAction, value);
    };

    const handleDialogCancelled = () => {
      markerToolsDialog.removeEventListener('marker-tools-action', handleMarkerToolsAction);
    };

    markerToolsDialog.addEventListener('marker-tools-action', handleMarkerToolsAction, {
      once: true,
    });
    markerToolsDialog.addEventListener('dialog-cancelled', handleDialogCancelled, { once: true });
  };

  const applyMarkerToolsAction = (dialogAction: string, value?: number) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    try {
      const songData = nDB.get(songKey) || {};
      const markers: TroffMarker[] = Array.isArray(songData.markers) ? songData.markers : [];
      const maxTime = markerSlider?.max ?? getActiveMedia().duration ?? 0;
      const [startNr, endNr] = getSelectedMarkerRange(
        markers,
        markerSlider.startMarkerId,
        markerSlider.stopMarkerId
      );

      let result: TroffMarker[];
      switch (dialogAction) {
        case 'copy':
          result = copyMarkers(markers, value ?? 0, startNr, endNr, maxTime);
          break;
        case 'moveUp':
          result = moveMarkers(markers, -(value ?? 0), startNr, endNr, maxTime);
          break;
        case 'moveDown':
          result = moveMarkers(markers, value ?? 0, startNr, endNr, maxTime);
          break;
        case 'moveAllUp':
          result = moveMarkers(markers, -(value ?? 0), 0, markers.length, maxTime);
          break;
        case 'moveAllDown':
          result = moveMarkers(markers, value ?? 0, 0, markers.length, maxTime);
          break;
        case 'deleteSelected':
          result = deleteMarkers(markers, startNr, endNr);
          break;
        case 'deleteAll':
          // v1 behavior: keeps the first and last marker
          result = deleteMarkers(markers, 1, markers.length - 1);
          break;
        case 'stretchSelected':
          result = stretchMarkers(
            markers,
            value ?? 100,
            Number(markers[startNr]?.time ?? 0),
            startNr,
            endNr,
            maxTime
          );
          break;
        case 'stretchAll':
          result = stretchMarkers(markers, value ?? 100, 0, 0, markers.length, maxTime);
          break;
        default:
          return;
      }

      // Save result
      nDB.setOnSong(songKey, 'markers', result);

      // Update marker slider and UI
      updateMarkerSlider(markerSlider, false);
      syncSettingsPanelValues();
      syncCurrentSongControlsValues();

      // Save to Firebase if applicable
      void saveSharedSongData(songKey);
    } catch (error) {
      log.e('Marker tools action failed:', error);
    }
  };

  const applySavedZoomWindowForCurrentSong = async () => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    const songData = nDB.get(songKey) || {};
    const duration = getTimelineDuration();
    const fallbackEnd = duration;

    const savedStart = withSafeNumber(songData.zoomStartTime, 0);
    const savedEnd = withSafeNumber(songData.zoomEndTime, fallbackEnd);
    const normalized = normalizeZoomWindow(savedStart, savedEnd, duration);

    await applyMarkerSliderZoom(normalized.startTime, normalized.endTime, false);
  };

  /**
   * Compute the currently visible time window from the markerSlider's zoomLevel
   * and the main-content scroll position, then persist it via the existing
   * zoomStartTime/zoomEndTime keys so that pinch, ctrl+wheel and manual scroll
   * survive app restart.
   */
  const persistCurrentViewport = () => {
    const songKey = getCurrentSongKey();
    if (!songKey || !markerSlider) {
      return;
    }

    const duration = getTimelineDuration();
    if (duration <= 0) {
      return;
    }

    const zoom = markerSlider.zoomLevel || 1;
    if (zoom <= 1) {
      persistZoomWindow(0, duration);
      return;
    }

    const mainLayout = document.querySelector('t-main-layout') as HTMLElement | null;
    const mainContent = mainLayout?.shadowRoot?.querySelector(
      '.main-content'
    ) as HTMLElement | null;
    const sliderContainer = markerSlider.shadowRoot?.querySelector(
      '.slider-container'
    ) as HTMLElement | null;

    if (!mainContent || !sliderContainer) {
      persistZoomWindow(0, duration);
      return;
    }

    const viewportHeight = mainContent.clientHeight || 0;
    const scrollTop = mainContent.scrollTop;

    const sliderRect = sliderContainer.getBoundingClientRect();
    const contentRect = mainContent.getBoundingClientRect();

    // Map viewport center to a fraction of the (zoomed) slider content
    const sliderTopInContent = sliderRect.top - contentRect.top + scrollTop;
    const viewportCenterY = scrollTop + viewportHeight / 2;
    const yInSlider = viewportCenterY - sliderTopInContent;
    const sliderContentHeight = sliderRect.height || 1;

    const fraction = Math.max(0, Math.min(1, yInSlider / sliderContentHeight));
    const centerTime = fraction * duration;

    const visibleDuration = duration / zoom;
    const half = visibleDuration / 2;

    const startTime = Math.max(0, centerTime - half);
    const endTime = Math.min(duration, centerTime + half);

    const normalized = normalizeZoomWindow(startTime, endTime, duration);
    persistZoomWindow(normalized.startTime, normalized.endTime);
  };

  const selectFirstAndLastMarkers = (force: boolean = false) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }

    const songData = nDB.get(songKey) || {};
    const songDuration = getActiveMedia().duration > 0 ? getActiveMedia().duration : 0;
    const hadMarkers = Array.isArray(songData.markers) && songData.markers.length > 0;
    const markers = ensureDefaultMarkers(songData, songDuration);
    if (!hadMarkers && markers.length > 0) {
      // ensureDefaultMarkers created default markers — save to nDB
      nDB.set(songKey, songData);
    }
    if (markers.length === 0) {
      return;
    }

    const markerToNumericTime = (markerTime: unknown) => {
      if (markerTime === 'max') {
        return Number.POSITIVE_INFINITY;
      }

      const parsed = Number(markerTime);
      return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
    };

    markers.sort((a, b) => markerToNumericTime(a.time) - markerToNumericTime(b.time));

    const knownMarkerIds = new Set(markers.map((m) => String(m.id)));

    // Preserve existing start marker if it still exists (unless forced)
    if (!force && songData.currentStartMarker && knownMarkerIds.has(songData.currentStartMarker)) {
      markerSlider.startMarkerId = songData.currentStartMarker;
    } else {
      const firstMarkerId = String(markers[0].id);
      songData.currentStartMarker = firstMarkerId;
      markerSlider.startMarkerId = firstMarkerId;
    }

    // Preserve existing stop marker if it still exists (unless forced)
    const stopIdWithoutS = songData.currentStopMarker?.replace(/S$/, '');
    if (
      !force &&
      songData.currentStopMarker &&
      stopIdWithoutS &&
      knownMarkerIds.has(stopIdWithoutS)
    ) {
      markerSlider.stopMarkerId = songData.currentStopMarker;
    } else {
      const lastMarkerId = String(markers[markers.length - 1].id);
      songData.currentStopMarker = `${lastMarkerId}S`;
      markerSlider.stopMarkerId = `${lastMarkerId}S`;
    }

    nDB.set(songKey, songData);
    markerSlider.requestUpdate();
  };

  const parseConfiguredLoopTimes = (value: unknown) => {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'inf' || normalized === 'infinite' || normalized === '∞') {
        return Number.POSITIVE_INFINITY;
      }
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 1;
    }

    return Math.floor(parsed);
  };

  const normalizeLoopTimesInput = (value: unknown): number | string => {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'inf' || normalized === 'infinite' || normalized === '∞') {
        return 'Inf';
      }
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 1;
    }

    return Math.floor(parsed);
  };

  const getDefaultLoopTimesValue = (): string | number => {
    const infiniteOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_INFINIT_IS_ON) === true;
    if (infiniteOn) {
      return 'Inf';
    }
    const defaultNr =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_VALUE)) || 1;
    return defaultNr;
  };

  const updateLoopTimesDisplay = () => {
    if (footer) {
      footer.loopTimesLeftLabel = Number.isFinite(loopTimesLeft) ? String(loopTimesLeft) : '∞';
    }

    if (header) {
      header.statusLoopsLeft = Number.isFinite(loopTimesLeft) ? `${loopTimesLeft}#` : '∞#';
    }
  };

  const updateHeaderCountdownDisplay = () => {
    if (!header) {
      return;
    }

    if (pendingPlaybackStart !== undefined && footer?.isStartingPlayback) {
      header.statusCountdown = `${Math.max(1, footer.playbackCountdown ?? 1)}s`;
      return;
    }

    if (!getActiveMedia().paused) {
      header.statusCountdown = '0s';
      return;
    }

    const pauseBeforeSeconds =
      footer && !footer.disablePauseBefore ? Math.max(0, footer.pauseBefore ?? 0) : 0;
    header.statusCountdown = `${pauseBeforeSeconds}s`;
  };

  const syncSettingsPanelValues = () => {
    if (!settingsPanel) {
      return;
    }

    const songKey = getCurrentSongKey();
    const songData = songKey ? nDB.get(songKey) : null;
    const states = songKey && songData && Array.isArray(songData.aStates) ? songData.aStates : [];
    type SongStatesHost = HTMLElement & { songStates?: string[] };
    if (currentSongControls) (currentSongControls as SongStatesHost).songStates = states;
    const settingsCtl = settingsPanel?.shadowRoot?.querySelector(
      '#settingsCurrentSongControls'
    ) as SongStatesHost | null;
    if (settingsCtl) settingsCtl.songStates = states;
    const rawLoopTimes =
      songData?.loopTimes !== undefined ? songData.loopTimes : getDefaultLoopTimesValue();
    const configuredLoops = parseConfiguredLoopTimes(rawLoopTimes);

    settingsPanel.loopTimesValue = Number.isFinite(configuredLoops)
      ? String(configuredLoops)
      : 'Inf';

    // Load song-specific numeric settings and their disabled states.
    // Disabled state must be set BEFORE value so the t-dial knows its disabled
    // state when receiving the new value (for correct display).
    if (songKey && songData) {
      if (songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore === undefined) {
        const globalStartBeforeOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_START_BEFORE_ON) ?? false;
        settingsPanel.startBeforeDisabled = !globalStartBeforeOn;
      } else {
        settingsPanel.startBeforeDisabled =
          songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore === false;
      }
      settingsPanel.startBeforeValue = getStartBefore(songData);
      if (songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter === undefined) {
        const globalStopAfterOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_ON) ?? false;
        settingsPanel.stopAfterDisabled = !globalStopAfterOn;
      } else {
        settingsPanel.stopAfterDisabled = songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter === false;
      }
      settingsPanel.stopAfterValue = getStopAfter(songData);
      if (songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil === undefined) {
        const globalIncrementUntilOn =
          nDB.get(TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_ON) ?? false;
        settingsPanel.incrementUntillDisabled = !globalIncrementUntilOn;
      } else {
        settingsPanel.incrementUntillDisabled =
          songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil !== true;
      }
      settingsPanel.incrementUntillValue = getIncrementUntil(songData);
    } else {
      settingsPanel.startBeforeValue = 0;
      settingsPanel.startBeforeDisabled = false;
      settingsPanel.stopAfterValue = 0;
      settingsPanel.stopAfterDisabled = false;
      settingsPanel.incrementUntillValue = 0;
      settingsPanel.incrementUntillDisabled = false;
    }

    settingsPanel.keepScreenOn = nDB.get(TROFF_SETTING_KEEP_SCREEN_ON) ?? true;
    settingsPanel.onSelectMarkerGoToMarker =
      nDB.get(TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER) ?? true;
    settingsPanel.clearSearchOnSelect = nDB.get(TROFF_SETTING_CLEAR_SEARCH_ON_SELECT) ?? true;
    settingsPanel.largerPlayButtonMobile = nDB.get(TROFF_SETTING_UI_LARGER_PLAY_BUTTON_MOBILE) ?? true;
    void updateWakeLockForPlayback(false, false);
    settingsPanel.darkMode = nDB.get(TROFF_SETTING_DARK_MODE) ?? false;
    settingsPanel.theme = nDB.get(TROFF_SETTING_THEME) ?? 'col1';
    const storedBannerShow = nDB.get(TROFF_SETTING_BANNER_SHOW);
    settingsPanel.bannerShow =
      storedBannerShow !== null ? storedBannerShow === true : getBannerDefault();
    settingsPanel.preferVersion2 = nDB.get(TROFF_SETTING_PREFER_VERSION) === 2;
    const extendedColorSetting = nDB.get(TROFF_SETTING_EXTENDED_MARKER_COLOR);
    const extraExtendedColorSetting = nDB.get(TROFF_SETTING_EXTRA_EXTENDED_MARKER_COLOR);
    settingsPanel.extendedMarkerColor = extendedColorSetting === true;
    settingsPanel.extraExtendedMarkerColor =
      (extendedColorSetting === null && extraExtendedColorSetting === null) ||
      extraExtendedColorSetting === true;

    // Load global default song values from nDB
    settingsPanel.defaultStartBeforeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_START_BEFORE_VALUE)) || 4;
    settingsPanel.defaultStartBeforeOn =
      nDB.get(TROFF_SETTING_SONG_DEFAULT_START_BEFORE_ON) ?? false;
    settingsPanel.defaultStopAfterValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_VALUE)) || 2;
    settingsPanel.defaultStopAfterOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_ON) ?? false;
    settingsPanel.defaultPauseBeforeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_VALUE)) || 3;
    settingsPanel.defaultPauseBeforeOn =
      nDB.get(TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_ON) ?? true;
    settingsPanel.defaultWaitBetweenValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_VALUE)) || 1;
    settingsPanel.defaultWaitBetweenOn =
      nDB.get(TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_ON) ?? true;
    settingsPanel.defaultIncrementUntilValue =
      Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_VALUE')) || 100;
    settingsPanel.defaultIncrementUntilOn =
      nDB.get(TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_ON) ?? false;
    settingsPanel.defaultNrLoopsValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_VALUE)) || 1;
    settingsPanel.defaultNrLoopsInfiniteOn =
      nDB.get(TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_INFINIT_IS_ON) ?? false;
    settingsPanel.defaultVolumeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE)) || 75;
    settingsPanel.defaultSpeedValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE)) || 100;
  };

  const syncCurrentSongControlsValues = () => {
    if (!currentSongControls) {
      return;
    }

    const songKey = getCurrentSongKey();
    const songData = songKey ? nDB.get(songKey) : null;
    const rawLoopTimes =
      songData?.loopTimes !== undefined ? songData.loopTimes : getDefaultLoopTimesValue();
    const configuredLoops = parseConfiguredLoopTimes(rawLoopTimes);

    currentSongControls.loopTimesValue = Number.isFinite(configuredLoops)
      ? String(configuredLoops)
      : 'Inf';

    // Load global default song values (the t-dial reset targets) from nDB
    currentSongControls.defaultStartBeforeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_START_BEFORE_VALUE)) || 4;
    currentSongControls.defaultStopAfterValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_VALUE)) || 2;
    currentSongControls.defaultPauseBeforeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_VALUE)) || 3;
    currentSongControls.defaultWaitBetweenValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_VALUE)) || 1;
    currentSongControls.defaultIncrementUntilValue =
      Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_VALUE')) || 100;
    currentSongControls.defaultVolumeValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE)) || 75;
    currentSongControls.defaultSpeedValue =
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE)) || 100;

    // Version link info
    const versionInfo = songKey ? getVersionInfo(songKey) : { numberOfVersions: 0, findUrl: '' };
    currentSongControls.numberOfVersions = versionInfo.numberOfVersions;
    currentSongControls.findUrl = versionInfo.findUrl;

    // Load song-specific numeric settings and their disabled states.
    // Disabled state must be set BEFORE value so the t-dial knows its disabled
    // state when receiving the new value (for correct display).
    if (songKey && songData) {
      if (songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore === undefined) {
        const globalStartBeforeOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_START_BEFORE_ON) ?? false;
        currentSongControls.startBeforeDisabled = !globalStartBeforeOn;
      } else {
        currentSongControls.startBeforeDisabled =
          songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore === false;
      }
      currentSongControls.startBeforeValue = getStartBefore(songData);
      if (songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter === undefined) {
        const globalStopAfterOn = nDB.get(TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_ON) ?? false;
        currentSongControls.stopAfterDisabled = !globalStopAfterOn;
      } else {
        currentSongControls.stopAfterDisabled =
          songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter === false;
      }
      currentSongControls.stopAfterValue = getStopAfter(songData);
      if (songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil === undefined) {
        const globalIncrementUntilOn =
          nDB.get(TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_ON) ?? false;
        currentSongControls.incrementUntillDisabled = !globalIncrementUntilOn;
      } else {
        currentSongControls.incrementUntillDisabled =
          songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil !== true;
      }
      currentSongControls.incrementUntillValue = getIncrementUntil(songData);

      // Sync playback controls (pause before, wait between, volume, speed)
      const parseStoredNumber = (value: unknown, fallback: number) => {
        const parsedValue = Number(value);
        return Number.isFinite(parsedValue) ? parsedValue : fallback;
      };
      currentSongControls.pauseBefore = parseStoredNumber(
        songData.TROFF_VALUE_pauseBeforeStart,
        Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_VALUE')) || 3
      );
      currentSongControls.waitBetween = parseStoredNumber(
        songData.TROFF_VALUE_waitBetweenLoops,
        Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_VALUE')) || 1
      );
      currentSongControls.volume = parseStoredNumber(
        songData.TROFF_VALUE_volumeBar,
        Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE')) || 75
      );
      currentSongControls.speed = parseStoredNumber(
        songData.TROFF_VALUE_speedBar,
        Number(nDB.get('TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE')) || 100
      );
      currentSongControls.tempo = parseStoredNumber(songData.TROFF_VALUE_tapTempo, 0);
      if (songData.TROFF_CLASS_TO_TOGGLE_buttPauseBefStart === undefined) {
        const globalPauseBeforeOn = nDB.get('TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_ON') ?? true;
        currentSongControls.disablePauseBefore = !globalPauseBeforeOn;
      } else {
        currentSongControls.disablePauseBefore = !songData.TROFF_CLASS_TO_TOGGLE_buttPauseBefStart;
      }
      if (songData.TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops === undefined) {
        const globalWaitBetweenOn = nDB.get('TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_ON') ?? true;
        currentSongControls.disableWaitBetween = !globalWaitBetweenOn;
      } else {
        currentSongControls.disableWaitBetween =
          !songData.TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops;
      }
    } else {
      currentSongControls.startBeforeValue = 0;
      currentSongControls.startBeforeDisabled = false;
      currentSongControls.stopAfterValue = 0;
      currentSongControls.stopAfterDisabled = false;
      currentSongControls.incrementUntillValue = 0;
      currentSongControls.incrementUntillDisabled = false;
      currentSongControls.pauseBefore = 3;
      currentSongControls.waitBetween = 1;
      currentSongControls.volume = 75;
      currentSongControls.speed = 100;
      currentSongControls.tempo = 0;
      currentSongControls.disablePauseBefore = false;
      currentSongControls.disableWaitBetween = false;
    }

    // Also sync the settings panel's instance (visible on mobile when sidebar is hidden)
    const settingsControls =
      (settingsPanel?.shadowRoot?.querySelector('#settingsCurrentSongControls') as any) ?? null;
    if (settingsControls) {
      settingsControls.loopTimesValue = currentSongControls.loopTimesValue;
      settingsControls.startBeforeDisabled = currentSongControls.startBeforeDisabled;
      settingsControls.startBeforeValue = currentSongControls.startBeforeValue;
      settingsControls.stopAfterDisabled = currentSongControls.stopAfterDisabled;
      settingsControls.stopAfterValue = currentSongControls.stopAfterValue;
      settingsControls.incrementUntillDisabled = currentSongControls.incrementUntillDisabled;
      settingsControls.incrementUntillValue = currentSongControls.incrementUntillValue;
      settingsControls.pauseBefore = currentSongControls.pauseBefore;
      settingsControls.waitBetween = currentSongControls.waitBetween;
      settingsControls.volume = currentSongControls.volume;
      settingsControls.speed = currentSongControls.speed;
      settingsControls.tempo = currentSongControls.tempo;
      settingsControls.disablePauseBefore = currentSongControls.disablePauseBefore;
      settingsControls.disableWaitBetween = currentSongControls.disableWaitBetween;
      settingsControls.numberOfVersions = currentSongControls.numberOfVersions;
      settingsControls.findUrl = currentSongControls.findUrl;
      settingsControls.defaultStartBeforeValue = currentSongControls.defaultStartBeforeValue;
      settingsControls.defaultStopAfterValue = currentSongControls.defaultStopAfterValue;
      settingsControls.defaultPauseBeforeValue = currentSongControls.defaultPauseBeforeValue;
      settingsControls.defaultWaitBetweenValue = currentSongControls.defaultWaitBetweenValue;
      settingsControls.defaultIncrementUntilValue = currentSongControls.defaultIncrementUntilValue;
      settingsControls.defaultVolumeValue = currentSongControls.defaultVolumeValue;
      settingsControls.defaultSpeedValue = currentSongControls.defaultSpeedValue;
    }

    // Also push tempo onto the settings panel host so the template binding
    // carries it to the internal instance even when that instance renders later.
    if (settingsPanel) {
      settingsPanel.tempo = currentSongControls.tempo;
    }
  };

  // Apply the stored per-song volume/speed to the actual media elements so a
  // song does not play at 100 % until the user touches a slider (issue #38).
  const applyStoredVolumeAndSpeedToMedia = () => {
    const songKey = getCurrentSongKey();
    const songData = songKey ? nDB.get(songKey) : null;
    if (!songData) {
      return;
    }
    const storedVolume = withSafeNumber(
      songData.TROFF_VALUE_volumeBar,
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE)) || 75
    );
    const storedSpeed = withSafeNumber(
      songData.TROFF_VALUE_speedBar,
      Number(nDB.get(TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE)) || 100
    );
    applyVolumeSafely(storedVolume);
    if (videoElement) {
      try {
        videoElement.volume = safeElementVolume(storedVolume);
      } catch {
        /* ignore video volume failure */
      }
    }
    if (storedSpeed > 0) {
      audio.playbackRate = storedSpeed / 100;
      if (videoElement) {
        videoElement.playbackRate = audio.playbackRate;
      }
      if (videoPlayer) {
        (videoPlayer as { speed?: number }).speed = storedSpeed;
      }
    }
  };

  const syncLoopTimesFromSong = () => {
    const songKey = getCurrentSongKey();
    const songData = songKey ? nDB.get(songKey) : null;
    const rawLoopTimes =
      songData?.loopTimes !== undefined ? songData.loopTimes : getDefaultLoopTimesValue();
    configuredLoopTimes = parseConfiguredLoopTimes(rawLoopTimes);
    loopTimesLeft = configuredLoopTimes;
    updateLoopTimesDisplay();
  };

  const resetLoopTimesCounter = () => {
    loopTimesLeft = configuredLoopTimes;
    updateLoopTimesDisplay();
  };

  const updatePlaybackCountdown = (millisecondsLeft: number) => {
    const countdownSeconds = Math.max(1, Math.ceil(millisecondsLeft / 1000));

    if (footer) {
      footer.isStartingPlayback = true;
      footer.playbackCountdown = countdownSeconds;
    }
    void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);

    if (header) {
      header.statusCountdown = `${countdownSeconds}s`;
    }
  };

  const clearPlaybackCountdown = () => {
    if (playbackCountdownInterval !== undefined) {
      window.clearInterval(playbackCountdownInterval);
      playbackCountdownInterval = undefined;
    }

    if (footer) {
      footer.isStartingPlayback = false;
      footer.playbackCountdown = 0;
    }
    void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);

    updateHeaderCountdownDisplay();
  };

  const clearPendingPlaybackStart = () => {
    if (pendingPlaybackStart === undefined) {
      clearPlaybackCountdown();
      return;
    }

    window.clearTimeout(pendingPlaybackStart);
    pendingPlaybackStart = undefined;
    clearPlaybackCountdown();
  };

  const getPauseBeforeDelay = () => {
    if (!footer || footer.disablePauseBefore) {
      return 0;
    }

    return Math.max(0, footer.pauseBefore ?? 0) * 1000;
  };

  const getWaitBetweenDelay = () => {
    if (!footer || footer.disableWaitBetween) {
      return 0;
    }

    return Math.max(0, footer.waitBetween ?? 0) * 1000;
  };

  // Numeric-only snapshot of the live playback state for silent Sentry
  // capture (no song keys, names, URLs — no PII).
  const buildLivePlaybackContext = (errorCode: number) =>
    buildPlaybackErrorContext({
      duration: Number(getActiveMedia().duration),
      currentTime: Number(getActiveMedia().currentTime),
      seekableEnd: getSeekableEnd(getActiveMedia()),
      playbackStart: markerSlider ? Number(markerSlider.getPlaybackStart()) : 0,
      playbackStop: markerSlider ? Number(markerSlider.getPlaybackStop()) : 0,
      loopTimesLeft: Number(loopTimesLeft),
      fileSize: currentSourceDiagnostics.bytes,
      readyState: Number(getActiveMedia().readyState),
      networkState: Number(getActiveMedia().networkState),
      errorCode,
      sourceMimeCategory: currentSourceDiagnostics.mimeCategory,
      sourceMimeRepaired: currentSourceDiagnostics.mimeRepaired,
    });

  // Numeric-only snapshot of a detected decoder skip (same no-PII rules as
  // buildLivePlaybackContext, plus the live audio/waveform diagnostic state).
  const buildLiveSkipContext = (
    media: HTMLMediaElement,
    previousTime: number,
    result: PlaybackSkipResult
  ) => {
    const audioDebug = getSafeAudioDebugState();
    const waveformDebug = getSafeWaveformDebugState();
    return buildPlaybackSkipContext({
      duration: Number(media.duration),
      currentTime: Number(media.currentTime),
      previousTime,
      seekableEnd: getSeekableEnd(media),
      playbackStart: markerSlider ? Number(markerSlider.getPlaybackStart()) : 0,
      playbackStop: markerSlider ? Number(markerSlider.getPlaybackStop()) : 0,
      markerSliderMax: markerSlider ? Number(markerSlider.max) : 0,
      loopTimesLeft: Number(loopTimesLeft),
      fileSize: 0,
      readyState: Number(media.readyState),
      networkState: Number(media.networkState),
      errorCode: 0,
      wallClockDeltaMs: result.wallClockDeltaMs,
      forwardSkipSeconds: result.forwardSkipSeconds,
      volumePercent: audioDebug.volumePercent,
      gainValue: audioDebug.gainValue,
      elementVolumeWorks: audioDebug.elementVolumeWorks,
      audioGraphEnabled: audioDebug.audioGraphEnabled,
      audioGraphCreated: audioDebug.audioGraphCreated,
      audioContextState: audioDebug.audioContextState,
      audioContextSampleRate: audioDebug.audioContextSampleRate,
      waveformEnabled: waveformDebug.waveformEnabled,
      waveformInProgress: waveformDebug.waveformInProgress,
      waveformLastDurationMs: waveformDebug.waveformLastDurationMs,
      mediaKind: media === videoElement ? 'video' : 'audio',
      playbackRate: Number(media.playbackRate),
      preservesPitch: Boolean(
        (media as HTMLMediaElement & { preservesPitch?: boolean }).preservesPitch
      ),
    });
  };

  // Sample the media clock on every timeupdate. Paused playback, pending
  // restarts and fresh seeks re-baseline instead of reporting. Reports are
  // rate-limited so one broken file cannot flood Sentry.
  const recordPlaybackSkipSample = (media: HTMLMediaElement, currentTime: number) => {
    try {
      const wallNow = Date.now();
      const playbackRate = Number(media.playbackRate);
      const suppressed =
        media.paused ||
        pendingPlaybackStart !== undefined ||
        (lastSeekWallMs > 0 && wallNow - lastSeekWallMs < SEEK_SUPPRESSION_MS);
      if (
        suppressed ||
        skipSampleMedia !== media ||
        !Number.isFinite(currentTime) ||
        playbackRate !== skipSamplePlaybackRate
      ) {
        skipSampleMedia = media;
        skipSampleTime = Number.isFinite(currentTime) ? currentTime : 0;
        skipSampleWallMs = wallNow;
        skipSamplePlaybackRate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
        return;
      }
      const previousTime = skipSampleTime;
      const wallClockDeltaMs = wallNow - skipSampleWallMs;
      const result = detectPlaybackSkip({
        previousTime,
        currentTime,
        wallClockDeltaMs,
        playbackRate,
      });
      skipSampleMedia = media;
      skipSampleTime = currentTime;
      skipSampleWallMs = wallNow;
      skipSamplePlaybackRate = playbackRate;
      if (!result.skipped) return;
      if (hasReportedSkip && wallNow - lastSkipReportWallMs < SKIP_REPORT_COOLDOWN_MS) return;
      hasReportedSkip = true;
      lastSkipReportWallMs = wallNow;
      SentryCaptureException(
        new Error('Playback skip detected'),
        buildLiveSkipContext(media, previousTime, result)
      );
    } catch (error) {
      console.error(error);
    }
  };

  // Silent playback-error reporting: real decode/network failures are captured
  // to Sentry with numeric-only context (no toast/alert; cookie consent is
  // enforced inside SentryCaptureException which no-ops when Sentry is absent).
  // Benign AbortError/NotAllowedError interruptions stay local (console only).
  const handlePlayRejection = (error: unknown): void => {
    if (isBenignPlayError(error)) {
      console.error(error);
      return;
    }
    console.error(error);
    try {
      const playError = error instanceof Error ? error : new Error('Playback failed');
      SentryCaptureException(playError, buildLivePlaybackContext(0));
    } catch (captureError) {
      console.error(captureError);
    }
  };

  const schedulePlaybackAfterDelay = (delay: number) => {
    clearPendingPlaybackStart();

    if (delay <= 0) {
      clearPlaybackCountdown();
      getActiveMedia().play().catch(handlePlayRejection);
      return;
    }

    const targetTime = Date.now() + delay;
    updatePlaybackCountdown(delay);
    playbackCountdownInterval = window.setInterval(() => {
      const millisecondsLeft = targetTime - Date.now();
      if (millisecondsLeft <= 0) {
        return;
      }

      updatePlaybackCountdown(millisecondsLeft);
    }, 100);

    pendingPlaybackStart = window.setTimeout(() => {
      pendingPlaybackStart = undefined;
      getActiveMedia()
        .play()
        .catch((error) => {
          clearPendingPlaybackStart();
          handlePlayRejection(error);
        });
    }, delay);
  };

  const seekToStartMarker = () => {
    const startTime = markerSlider.getPlaybackStart();
    if (Number.isFinite(startTime)) {
      const media = getActiveMedia();
      media.currentTime = clampMediaTime(media, startTime);
    }
  };

  const startPlayback = () => {
    void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);
    if (pendingPlaybackStart !== undefined) {
      resetLoopTimesCounter();
      clearPendingPlaybackStart();
      updateHeaderCountdownDisplay();
      return;
    }

    if (!getActiveMedia().paused) {
      resetLoopTimesCounter();
      seekToStartMarker();
      getActiveMedia().pause();
      updateHeaderCountdownDisplay();
      return;
    }

    seekToStartMarker();
    schedulePlaybackAfterDelay(getPauseBeforeDelay());
    updateHeaderCountdownDisplay();
  };

  const startQuickPlayback = () => {
    void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);

    // If a countdown is running, cancel it and play immediately
    if (pendingPlaybackStart !== undefined) {
      clearPendingPlaybackStart();
      clearPlaybackCountdown();
      getActiveMedia().play().catch(handlePlayRejection);
      updateHeaderCountdownDisplay();
      return;
    }

    // If playing, pause immediately (no go-to-marker)
    if (!getActiveMedia().paused) {
      getActiveMedia().pause();
      updateHeaderCountdownDisplay();
      return;
    }

    // If paused, play immediately (no delay)
    getActiveMedia().play().catch(handlePlayRejection);
    updateHeaderCountdownDisplay();
  };

  // Keyboard shortcut: n = next marker, Shift+n = previous marker
  const handleMarkerNavigationKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || event.repeat) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || isEditableKeyEvent(event)) {
      return;
    }
    if (event.key === 'n') {
      event.preventDefault();
      if (event.shiftKey) {
        markerSlider?.selectPreviousMarker();
      } else {
        markerSlider?.selectNextMarker();
      }
    }
  };
  document.addEventListener('keydown', handleMarkerNavigationKeyDown);

  // Set CSS variables for header and footer heights (simple one-time calculation)
  const setComponentHeights = () => {
    if (typeof document === 'undefined') return;
    if (header) {
      const headerHeight = header.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--header-height', `${headerHeight}px`);
    }
    if (footer) {
      const footerHeight = footer.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--footer-height', `${footerHeight}px`);
    }
  };

  // Set heights after components are rendered
  setTimeout(setComponentHeights, 200);

  const rememberCurrentState = () => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }
    const songData = nDB.get(songKey) || {};
    const existingStates: string[] = Array.isArray(songData.aStates) ? songData.aStates : [];
    const suggested = 'State ' + (existingStates.length + 1);

    // Lazily create/get the dialog (same lazy pattern as the share/marker-tools dialogs)
    let textDialog = document.querySelector('t-text-input-dialog') as TextInputDialog | null;
    if (!textDialog) {
      textDialog = document.createElement('t-text-input-dialog');
      document.body.append(textDialog);
    }

    const onDialogEvent = (event: Event) => {
      textDialog.removeEventListener('text-input-confirmed', onDialogEvent);
      textDialog.removeEventListener('dialog-cancelled', onDialogEvent);
      if (event.type === 'text-input-confirmed') {
        const name = (event as CustomEvent<{ value: string }>).detail.value.trim();
        if (!name) {
          return;
        }
        // ---- existing state-building logic (unchanged) ----
        const parseNum = (v: unknown, fb: number) => {
          const n = Number(v);
          return Number.isFinite(n) ? n : fb;
        };
        const state: State = {
          name,
          currentMarker: markerSlider
            ? markerSlider.startMarkerId
            : songData.currentStartMarker || '',
          currentStopMarker: markerSlider
            ? markerSlider.stopMarkerId
            : songData.currentStopMarker || '',
          currentLoop: songData.loopTimes !== undefined ? songData.loopTimes : '1',
          buttPauseBefStart: songData.TROFF_CLASS_TO_TOGGLE_buttPauseBefStart !== false,
          buttStartBefore: songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore !== false,
          buttStopAfter: songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter !== false,
          buttWaitBetweenLoops: songData.TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops !== false,
          buttIncrementUntil: songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil === true,
          pauseBeforeStart: parseNum(
            songData.TROFF_VALUE_pauseBeforeStart,
            parseNum(footer?.pauseBefore, 3)
          ),
          speedBar: parseNum(songData.TROFF_VALUE_speedBar, parseNum(footer?.speed, 100)),
          startBefore: parseNum(songData.TROFF_VALUE_startBefore, 0),
          stopAfter: parseNum(songData.TROFF_VALUE_stopAfter, 0),
          volumeBar: parseNum(songData.TROFF_VALUE_volumeBar, parseNum(footer?.volume, 75)),
          waitBetweenLoops: parseNum(
            songData.TROFF_VALUE_waitBetweenLoops,
            parseNum(footer?.waitBetween, 1)
          ),
        };
        const aStates: string[] = existingStates.slice();
        aStates.push(JSON.stringify(state));
        nDB.setOnSong(songKey, 'aStates', aStates);
        void saveSharedSongData(songKey);
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        // Deliberately do NOT touch the marker slider here.
        // Remembering a state only snapshots the *current settings* (loop times,
        // dials, start/stop markers, etc.) into aStates. It must never alter
        // the timeline, markers, zoom, or playback position.
      }
      // 'dialog-cancelled' or empty name → nothing to do
    };

    textDialog.title = 'Remember state';
    textDialog.label = 'State name';
    textDialog.placeholder = 'Name this state';
    textDialog.initialValue = suggested;
    textDialog.required = true;
    textDialog.addEventListener('text-input-confirmed', onDialogEvent);
    textDialog.addEventListener('dialog-cancelled', onDialogEvent);
    textDialog.open = true;
  };

  const setState = (index: number) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }
    const songData: Record<string, unknown> = nDB.get(songKey) || {};
    const aStates: string[] = Array.isArray(songData.aStates)
      ? (songData.aStates as string[]).slice()
      : [];
    if (index < 0 || index >= aStates.length) {
      return;
    }
    let state: State;
    try {
      state = JSON.parse(aStates[index]) as State;
    } catch {
      return;
    }
    songData.currentStartMarker =
      state.currentMarker || (songData.currentStartMarker as string) || '';
    songData.currentStopMarker =
      state.currentStopMarker || (songData.currentStopMarker as string) || '';
    if (state.currentLoop !== undefined) {
      songData.loopTimes = state.currentLoop;
    }
    songData.TROFF_CLASS_TO_TOGGLE_buttPauseBefStart = !!state.buttPauseBefStart;
    songData.TROFF_CLASS_TO_TOGGLE_buttStartBefore = !!state.buttStartBefore;
    songData.TROFF_CLASS_TO_TOGGLE_buttStopAfter = !!state.buttStopAfter;
    songData.TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops = !!state.buttWaitBetweenLoops;
    songData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil = !!state.buttIncrementUntil;
    songData.TROFF_VALUE_pauseBeforeStart = state.pauseBeforeStart;
    songData.TROFF_VALUE_speedBar = state.speedBar;
    songData.TROFF_VALUE_startBefore = state.startBefore;
    songData.TROFF_VALUE_stopAfter = state.stopAfter;
    songData.TROFF_VALUE_volumeBar = state.volumeBar;
    songData.TROFF_VALUE_waitBetweenLoops = state.waitBetweenLoops;
    nDB.set(songKey, songData);
    const vol = Number(state.volumeBar);
    if (Number.isFinite(vol)) {
      applyVolumeSafely(vol);
      if (videoElement) {
        try {
          videoElement.volume = safeElementVolume(vol);
        } catch {
          /* ignore video volume failure */
        }
      }
    }
    const spd = Number(state.speedBar);
    if (Number.isFinite(spd) && spd > 0) {
      audio.playbackRate = spd / 100;
      if (videoElement) {
        videoElement.playbackRate = audio.playbackRate;
      }
      if (videoPlayer) {
        (videoPlayer as { speed?: number }).speed = spd;
      }
    }
    syncLoopTimesFromSong();
    syncSettingsPanelValues();
    syncCurrentSongControlsValues();
    updateFooterWithCurrentSong();
    updateHeaderCountdownDisplay();
    if (markerSlider) {
      // Respect the "Go to marker on select" advanced setting: seek to the start
      // of the (new) active playing region when it is on, otherwise leave the
      // playhead where it is.
      const goToMarker: boolean = nDB.get(TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER) ?? true;
      updateMarkerSlider(markerSlider, goToMarker);
    }
  };

  const removeState = (index: number) => {
    const songKey = getCurrentSongKey();
    if (!songKey) {
      return;
    }
    const songData = nDB.get(songKey) || {};
    const aStates: string[] = Array.isArray(songData.aStates)
      ? (songData.aStates as string[]).slice()
      : [];
    if (index < 0 || index >= aStates.length) {
      return;
    }
    aStates.splice(index, 1);
    nDB.setOnSong(songKey, 'aStates', aStates);
    syncSettingsPanelValues();
    syncCurrentSongControlsValues();
    // Deliberately do NOT touch the marker slider here.
    // Removing a state only affects the list of saved states.
    // It must never alter the timeline, markers, or playback position.
  };

  if (footer && settingsPanel) {
    // Listen for settings toggle events from footer
    footer.addEventListener('settings-toggle', (event: any) => {
      settingsPanel.visible = event.detail.visible;
      if (event.detail.visible) {
        songList.visible = false; // Close song list when settings open
      }
    });

    // Listen for settings panel close events
    settingsPanel.addEventListener('settings-panel-closed', () => {
      settingsPanel.visible = false;
      footer.settingsPanelVisible = false;
    });

    // Listen for setting changes
    settingsPanel.addEventListener('setting-changed', (event: any) => {
      const setting = String(event.detail.setting ?? '');
      const value = event.detail.value;
      const songKey = getCurrentSongKey();
      console.log('Setting changed. setting:', setting, ' value:', value, 'songKey:', songKey);

      if (setting === 'playFullSong') {
        selectFirstAndLastMarkers(true);
        return;
      }

      if (setting === 'startBefore' || setting === 'stopAfter' || setting === 'incrementUntill') {
        if (!songKey) {
          return;
        }

        const currentSongData = nDB.get(songKey) || {};
        if (setting === 'startBefore') {
          currentSongData.TROFF_VALUE_startBefore = value;
          // If startBefore is disabled, set the slider to 0 so the region doesn't extend
          markerSlider.startBefore = settingsPanel.startBeforeDisabled ? 0 : Number(value) || 0;
        }
        if (setting === 'stopAfter') {
          currentSongData.TROFF_VALUE_stopAfter = value;
          markerSlider.stopAfter = settingsPanel.stopAfterDisabled ? 0 : Number(value) || 0;
        }
        if (setting === 'incrementUntill') {
          currentSongData.TROFF_VALUE_incrementUntilValue = value;
        }

        nDB.set(songKey, currentSongData);
        markerSlider.requestUpdate();
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        return;
      }

      if (
        setting === 'startBeforeDisabled' ||
        setting === 'stopAfterDisabled' ||
        setting === 'incrementUntillDisabled'
      ) {
        if (!songKey) {
          return;
        }

        const currentSongData = nDB.get(songKey) || {};
        if (setting === 'startBeforeDisabled') {
          currentSongData.TROFF_CLASS_TO_TOGGLE_buttStartBefore = !value;
          // Update the marker slider immediately: 0 when disabled, restore when enabled
          markerSlider.startBefore = value ? 0 : Number(settingsPanel.startBeforeValue) || 0;
        }
        if (setting === 'stopAfterDisabled') {
          currentSongData.TROFF_CLASS_TO_TOGGLE_buttStopAfter = !value;
          markerSlider.stopAfter = value ? 0 : Number(settingsPanel.stopAfterValue) || 0;
        }
        if (setting === 'incrementUntillDisabled') {
          currentSongData.TROFF_CLASS_TO_TOGGLE_buttIncrementUntil = !value;
        }

        nDB.set(songKey, currentSongData);
        markerSlider.requestUpdate();
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        return;
      }

      if (setting === 'loopTimes') {
        if (!songKey) {
          return;
        }

        const normalizedLoopTimes = normalizeLoopTimesInput(value);
        nDB.setOnSong(songKey, 'loopTimes', normalizedLoopTimes);
        syncLoopTimesFromSong();
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        return;
      }

      if (setting === 'tempo') {
        if (!songKey) {
          return;
        }

        const currentSongData = nDB.get(songKey) || {};
        currentSongData.TROFF_VALUE_tapTempo = value;
        nDB.set(songKey, currentSongData);

        const existing = tempoSaveTimers.get(songKey);
        if (existing) {
          clearTimeout(existing);
        }
        const timer = setTimeout(() => {
          void saveSharedSongData(songKey);
          tempoSaveTimers.delete(songKey);
        }, 900);
        tempoSaveTimers.set(songKey, timer);

        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        return;
      }

      // Handle playback controls (pause before, wait between, volume, speed)
      if (
        setting === 'pauseBefore' ||
        setting === 'waitBetween' ||
        setting === 'volume' ||
        setting === 'speed' ||
        setting === 'pauseBeforeDisabled' ||
        setting === 'waitBetweenDisabled'
      ) {
        if (!songKey) {
          return;
        }

        const currentSongData = nDB.get(songKey) || {};
        if (setting === 'pauseBefore') {
          currentSongData.TROFF_VALUE_pauseBeforeStart = value;
        }
        if (setting === 'waitBetween') {
          currentSongData.TROFF_VALUE_waitBetweenLoops = value;
        }
        if (setting === 'volume') {
          currentSongData.TROFF_VALUE_volumeBar = value;
          const volNum = Number(value);
          applyVolumeSafely(volNum);
          if (videoElement) {
            try {
              videoElement.volume = safeElementVolume(volNum);
            } catch {
              /* ignore video volume failure */
            }
          }
        }
        if (setting === 'speed') {
          currentSongData.TROFF_VALUE_speedBar = value;
          audio.playbackRate = Number(value) / 100;
          if (videoElement) {
            videoElement.playbackRate = Number(value) / 100;
          }
          if (videoPlayer) {
            videoPlayer.speed = Number(value);
          }
        }
        if (setting === 'pauseBeforeDisabled') {
          currentSongData.TROFF_CLASS_TO_TOGGLE_buttPauseBefStart = !value;
        }
        if (setting === 'waitBetweenDisabled') {
          currentSongData.TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops = !value;
        }

        nDB.set(songKey, currentSongData);
        updateFooterWithCurrentSong();
        updateHeaderCountdownDisplay();
        syncSettingsPanelValues();
        syncCurrentSongControlsValues();
        return;
      }

      // Save global default song values to nDB
      const defaultNumericKeyBySetting: Record<string, string> = {
        defaultStartBeforeValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_START_BEFORE_VALUE,
        defaultStopAfterValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_VALUE,
        defaultPauseBeforeValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_VALUE,
        defaultWaitBetweenValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_VALUE,
        defaultIncrementUntilValue:
          'TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_VALUE',
        defaultNrLoopsValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_VALUE,
        defaultVolumeValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_VOLUME_VALUE,
        defaultSpeedValue: TROFF_SAVE_VALUE_TROFF_SETTING_SONG_DEFAULT_SPEED_VALUE,
      };
      const defaultOnKeyBySetting: Record<string, string> = {
        defaultStartBeforeOn: TROFF_SETTING_SONG_DEFAULT_START_BEFORE_ON,
        defaultStopAfterOn: TROFF_SETTING_SONG_DEFAULT_STOP_AFTER_ON,
        defaultPauseBeforeOn: TROFF_SETTING_SONG_DEFAULT_PAUSE_BEFORE_ON,
        defaultWaitBetweenOn: TROFF_SETTING_SONG_DEFAULT_WAIT_BETWEEN_ON,
        defaultIncrementUntilOn: TROFF_SETTING_SONG_DEFAULT_INCREMENT_UNTIL_ON,
        defaultNrLoopsInfiniteOn: TROFF_SETTING_SONG_DEFAULT_NR_LOOPS_INFINIT_IS_ON,
      };

      const numericKey = defaultNumericKeyBySetting[setting];
      if (numericKey) {
        nDB.set(numericKey, value);
        syncCurrentSongControlsValues();
        updateFooterWithCurrentSong();
        return;
      }

      const onKey = defaultOnKeyBySetting[setting];
      if (onKey) {
        nDB.set(onKey, value === true);
        return;
      }

      const settingsKeyByPanelSetting: Record<string, string> = {
        extendedMarkerColor: TROFF_SETTING_EXTENDED_MARKER_COLOR,
        extraExtendedMarkerColor: TROFF_SETTING_EXTRA_EXTENDED_MARKER_COLOR,
        keepScreenOn: TROFF_SETTING_KEEP_SCREEN_ON,
        onSelectMarkerGoToMarker: TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER,
        clearSearchOnSelect: TROFF_SETTING_CLEAR_SEARCH_ON_SELECT,
        largerPlayButtonMobile: TROFF_SETTING_UI_LARGER_PLAY_BUTTON_MOBILE,
        darkMode: TROFF_SETTING_DARK_MODE,
        theme: TROFF_SETTING_THEME,
        bannerShow: TROFF_SETTING_BANNER_SHOW,
      };

      const storageKey = settingsKeyByPanelSetting[setting];
      if (!storageKey) {
        return;
      }

      nDB.set(storageKey, value === true ? true : value);
      if (setting === 'keepScreenOn') {
        void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);
      }
      if (setting === 'darkMode') {
        if (value === true) {
          document.body.setAttribute('data-mode', 'dark');
        } else {
          document.body.setAttribute('data-mode', 'light');
        }
      }
      if (setting === 'theme') {
        document.body.setAttribute('data-theme', String(value));
      }
      if (setting === 'bannerShow') {
        header.showBanner = value === true;
      }
      syncSettingsPanelValues();
      syncCurrentSongControlsValues();

      if (setting === 'extendedMarkerColor' || setting === 'extraExtendedMarkerColor') {
        const songKey = getCurrentSongKey();
        const songData = songKey ? nDB.get(songKey) : null;
        configureMarkerSlider(markerSlider, songData);
        markerSlider.requestUpdate();
      }
    });

    settingsPanel.addEventListener('song-action-requested', async (event: Event) => {
      const customEvent = event as CustomEvent<{ action?: string; index?: number }>;
      const action = String(customEvent.detail?.action ?? '');
      const stateIndex = customEvent.detail?.index;

      if (action === 'rememberState') {
        rememberCurrentState();
        return;
      }

      if (action === 'setState' && typeof stateIndex === 'number') {
        setState(stateIndex);
        return;
      }

      if (action === 'removeState' && typeof stateIndex === 'number') {
        removeState(stateIndex);
        const songKey = getCurrentSongKey();
        if (songKey) {
          void saveSharedSongData(songKey);
        }
        return;
      }

      if (action === 'zoom') {
        await zoomToPlayableRegion();
        return;
      }

      if (action === 'zoomOut') {
        await zoomOutTimeline();
      }

      if (action === 'importExport') {
        await handleImportExport();
      }

      if (action === 'shareSong') {
        openShareSongDialog();
        return;
      }

      if (
        action === 'copyMarkers' ||
        action === 'moveMarkers' ||
        action === 'deleteMarkers' ||
        action === 'stretchMarkers'
      ) {
        openMarkerToolsDialog(action);
      }
    });

    // Forward events from the sidebar current-song-controls to the settings panel,
    // so the existing handlers process them (single source of truth).
    if (currentSongControls) {
      currentSongControls.addEventListener('setting-changed', (event: Event) => {
        const detail = (event as CustomEvent).detail;
        settingsPanel.dispatchEvent(
          new CustomEvent('setting-changed', { detail, bubbles: true, composed: true })
        );
      });
      currentSongControls.addEventListener('song-action-requested', (event: Event) => {
        const detail = (event as CustomEvent).detail;
        settingsPanel.dispatchEvent(
          new CustomEvent('song-action-requested', { detail, bubbles: true, composed: true })
        );
      });
    }

    // Handle sign-in / sign-out requests from the settings panel and the song list
    const handleSignInRequest = async (event: Event) => {
      const customEvent = event as CustomEvent<{ action: string }>;
      const action = customEvent.detail?.action;

      // Re-entry guard: ignore a second request while one is still pending
      if (settingsPanel?.authBusy) {
        return;
      }

      if (settingsPanel) {
        settingsPanel.authBusy = true;
      }
      if (songList) {
        songList.authBusy = true;
      }
      const signInGroupDialog = document.querySelector('t-group-dialog') as unknown as {
        authBusy: boolean;
      } | null;
      if (signInGroupDialog) {
        signInGroupDialog.authBusy = true;
      }

      try {
        // Ensure notify.js is loaded so cookie_consent doesn't enter an infinite retry loop
        await import('./assets/internal/notify-js/notify.config.js');
        const { auth, GoogleAuthProvider, signInWithPopup, signOut } = await import(
          './services/firebaseClient.js'
        );

        if (action === 'sign-in') {
          const provider = new GoogleAuthProvider();
          await signInWithPopup(auth, provider);
        } else if (action === 'sign-out') {
          await signOut(auth);
        }
      } catch (error) {
        log.e('Auth error:', error);
        const code = (error as { code?: string } | null)?.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          showToast('Sign-in cancelled', 'info');
        }
      } finally {
        if (settingsPanel) {
          settingsPanel.authBusy = false;
        }
        if (songList) {
          songList.authBusy = false;
        }
        const doneGroupDialog = document.querySelector('t-group-dialog') as unknown as {
          authBusy: boolean;
        } | null;
        if (doneGroupDialog) {
          doneGroupDialog.authBusy = false;
        }
      }
    };

    // Element-scoped so the listeners die with their elements on re-boot
    // (a document-level listener would accumulate stale handlers whose
    // re-entry guard closes over detached elements). Events from the lazily
    // created group dialog are forwarded via settingsPanel (see
    // ensureGroupDialog); the dialog stays open and onAuthStateChanged syncs
    // its signedIn state.
    settingsPanel.addEventListener('sign-in-requested', handleSignInRequest);
    songList?.addEventListener('sign-in-requested', handleSignInRequest);
  }

  // Keep the settings panel auth state in sync with Firebase on every page load
  (async () => {
    try {
      // Ensure notify.js is loaded so cookie_consent doesn't enter an infinite retry loop
      await import('./assets/internal/notify-js/notify.config.js');
      const { auth, onAuthStateChanged } = await import('./services/firebaseClient.js');
      onAuthStateChanged(auth, async (user) => {
        try {
          currentUserSignedIn = user !== null;
          currentUserEmail = user?.email ?? '';
          if (settingsPanel) {
            settingsPanel.signedIn = user !== null;
            settingsPanel.userName = user?.displayName ?? '';
            settingsPanel.userPhotoUrl = user?.photoURL ?? '';
          }
          if (songList) {
            songList.signedIn = user !== null;
            songList.userName = user?.displayName ?? '';
            songList.userPhotoUrl = user?.photoURL ?? '';
          }
          if (groupDialog) {
            groupDialog.signedIn = user !== null;
            groupDialog.userEmail = user?.email ?? '';
          }

          if (!user) {
            // Tear down any active Firestore listeners when signing out
            teardownListeners();
          }

          if (user) {
            // Fetch groups and songs from Firestore, cache them, and update local DB
            await syncFirebaseGroups(user.email ?? '');

            // Reload song list to reflect newly cached Firebase songs
            if (songList && typeof (songList as any).reloadSongs === 'function') {
              await (songList as any).reloadSongs();
            }

            // Set up real-time listeners for Firebase song changes
            await setupListeners();
            await setupGroupSongListeners();
            setLiveUpdateCallback(
              async (
                songKey: string,
                _remoteData: Record<string, unknown>,
                metadataChanged: boolean
              ) => {
                // The caller discards this promise, so catch here to avoid an
                // unhandled rejection escaping the invocation's try/catch.
                try {
                  // If the updated song is currently selected, refresh UI without interrupting playback
                  refreshCurrentSongUI(songKey);

                  if (!metadataChanged) return;

                  // Shared metadata (info / fileData) changed remotely: refresh the
                  // header/footer titles when the changed song is the open one, and
                  // always reload the track list so other songs' metadata updates show.
                  const currentKey = getCurrentSongKey();
                  const isCurrentSong =
                    !!currentKey && (!songKey || toSongKey(currentKey) === toSongKey(songKey));
                  if (isCurrentSong) {
                    updateHeaderWithCurrentSong();
                    updateFooterWithCurrentSong();
                  }

                  if (songList && typeof songList.reloadSongs === 'function') {
                    await songList.reloadSongs();
                  }
                } catch (error) {
                  log.e('setLiveUpdateCallback handler failed:', error);
                }
              }
            );
            setGroupUpdateCallback(() => {
              // Refresh the group song list when a group's songs change remotely
              if (songList && typeof (songList as any).reloadSongs === 'function') {
                (songList as any).reloadSongs();
              }
              updateHeaderGroupsWithCurrentSong();
            });

            // A song that was already open (auto-restored) at boot may have had
            // its markers drawn from stale nDB before this sync completed. Re-render
            // it deterministically so synced markers/settings appear immediately.
            refreshCurrentSongUI();
            updateHeaderGroupsWithCurrentSong();
          }
        } catch (error) {
          log.e('onAuthStateChanged callback failed:', error);
        }
      });
    } catch (error) {
      // Firebase may not be available (e.g. tests, offline)
      log.i('Firebase auth not available:', error);
    }
  })();

  if (footer) {
    // Set defaults for global control settings if they have never been stored.
    // This ensures both the UI and the behaviour start with the correct values.
    const defaultsIfUnset: [string, boolean][] = [
      [TROFF_SETTING_KEEP_SCREEN_ON, true],
      [TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER, true],
      [TROFF_SETTING_CLEAR_SEARCH_ON_SELECT, true],
      [TROFF_SETTING_UI_LARGER_PLAY_BUTTON_MOBILE, true],
      [TROFF_SETTING_DARK_MODE, false],
    ];
    for (const [key, defaultValue] of defaultsIfUnset) {
      if (nDB.get(key) == null) {
        nDB.set(key, defaultValue);
      }
    }
    if (nDB.get(TROFF_SETTING_THEME) == null) {
      nDB.set(TROFF_SETTING_THEME, 'col1');
    }

    // Apply theme on startup
    const savedTheme = nDB.get(TROFF_SETTING_THEME) ?? 'col1';
    document.body.setAttribute('data-theme', String(savedTheme));

    // Apply dark mode on startup
    if (nDB.get(TROFF_SETTING_DARK_MODE) === true) {
      document.body.setAttribute('data-mode', 'dark');
    } else {
      document.body.setAttribute('data-mode', 'light');
    }

    updateFooterWithCurrentSong();
    syncLoopTimesFromSong();
    syncSettingsPanelValues();
    syncCurrentSongControlsValues();
    updateHeaderCountdownDisplay();

    // Listen for nav-click events
    footer.addEventListener('nav-click', (event: any) => {
      if (event.detail.action === 'play') {
        startPlayback();
      } else if (event.detail.action === 'quick-play') {
        // Quick play: cancel countdown if running, then play/pause instantly
        startQuickPlayback();
      }
    });

    footer.addEventListener('pause-requested', () => {
      if (pendingPlaybackStart !== undefined) {
        clearPendingPlaybackStart();
        clearPlaybackCountdown();
      }
      if (!getActiveMedia().paused) {
        getActiveMedia().pause();
      }
      updateHeaderCountdownDisplay();
    });

    // Listen for speed and volume changes. Speed changes come from both the
    // footer dial and the video player's vertical-scroll gesture, so they share
    // one handler that applies the rate to every media element.
    const applySpeedChange = (event: Event) => {
      const speed = (event as CustomEvent<{ speed: number }>).detail?.speed;
      if (!Number.isFinite(speed)) {
        return;
      }
      audio.playbackRate = speed / 100;
      if (videoElement) {
        videoElement.playbackRate = speed / 100;
      }
      if (videoPlayer) {
        videoPlayer.speed = speed;
      }
      if (footer) {
        footer.speed = speed;
      }
      const songKey = getCurrentSongKey();
      if (songKey) {
        nDB.setOnSong(songKey, 'TROFF_VALUE_speedBar', speed);
      }
      syncCurrentSongControlsValues();
    };
    footer.addEventListener('speed-changed', applySpeedChange);

    footer.addEventListener('volume-changed', (event: any) => {
      const volNum = Number(event.detail.volume);
      applyVolumeSafely(volNum);
      if (videoElement) {
        try {
          videoElement.volume = safeElementVolume(volNum);
        } catch {
          /* ignore video volume failure */
        }
      }
      const songKey = getCurrentSongKey();
      if (songKey) {
        nDB.setOnSong(songKey, 'TROFF_VALUE_volumeBar', event.detail.volume);
      }
      syncCurrentSongControlsValues();
    });

    // Listen for pause before and wait between changes
    footer.addEventListener('pause-before-changed', (event: any) => {
      const songKey = getCurrentSongKey();
      if (songKey) {
        nDB.setOnSong(songKey, 'TROFF_VALUE_pauseBeforeStart', event.detail.pauseBefore);
        nDB.setOnSong(songKey, 'TROFF_CLASS_TO_TOGGLE_buttPauseBefStart', !event.detail.disabled);
      }
      updateHeaderCountdownDisplay();
      syncCurrentSongControlsValues();
    });

    footer.addEventListener('wait-between-changed', (event: any) => {
      const songKey = getCurrentSongKey();
      if (songKey) {
        nDB.setOnSong(songKey, 'TROFF_VALUE_waitBetweenLoops', event.detail.waitBetween);
        nDB.setOnSong(
          songKey,
          'TROFF_CLASS_TO_TOGGLE_buttWaitBetweenLoops',
          !event.detail.disabled
        );
      }
      syncCurrentSongControlsValues();
    });

    footer.addEventListener('increment-until-changed', (event: any) => {
      const songKey = getCurrentSongKey();
      if (songKey) {
        nDB.setOnSong(songKey, 'TROFF_VALUE_incrementUntilValue', event.detail.value);
        nDB.setOnSong(songKey, 'TROFF_CLASS_TO_TOGGLE_buttIncrementUntil', !event.detail.disabled);
      }
      syncSettingsPanelValues();
      syncCurrentSongControlsValues();
    });

    footer.addEventListener('marker-created', (event: any) => {
      // Save the marker to localStorage (following existing pattern)
      const songKey = getCurrentSongKey();
      if (songKey && event.detail.marker) {
        const currentSongData = nDB.get(songKey) || {};
        const existingMarkers = currentSongData.markers || [];
        // Defensive guard: never store a marker outside the song length
        const maxTime = getTimelineDuration() > 0 ? getTimelineDuration() : Infinity;
        event.detail.marker.time = normalizeMarkerTime(event.detail.marker.time, maxTime);
        existingMarkers.push(event.detail.marker);
        // Merge any markers that are now within the time threshold of each other
        const mergedMarkers = mergeNearbyMarkers(existingMarkers);
        // Sort by time so next/prev marker navigation works correctly
        mergedMarkers.sort((a, b) => {
          const timeA = a.time === 'max' ? Infinity : Number(a.time);
          const timeB = b.time === 'max' ? Infinity : Number(b.time);
          return timeA - timeB;
        });
        nDB.setOnSong(songKey, 'markers', mergedMarkers);
        void saveSharedSongData(songKey);
      }

      // Update the marker slider UI
      updateMarkerSlider(markerSlider, false);
    });

    footer.addEventListener('marker-dialog-opened', () => {
      const songKey = getCurrentSongKey();
      const currentSongData = songKey ? nDB.get(songKey) : null;
      const existingMarkers = (currentSongData?.markers || []) as TroffMarker[];

      footer.markerDialogInitialTime = getActiveMedia().currentTime || 0;
      footer.markerDialogSuggestedName = `marker nr ${existingMarkers.length + 1}`;
    });

    // The video player's add-marker button opens the footer's marker dialog
    // (create mode) — guarded so a footer without openMarkerDialog is ignored.
    if (videoPlayer) {
      videoPlayer.addEventListener('video-marker-add-requested', () => {
        if (footer?.openMarkerDialog) {
          footer.openMarkerDialog();
        }
      });

      videoPlayer.addEventListener('video-prev-marker-requested', () => {
        if (markerSlider) {
          markerSlider.selectPreviousMarker();
        }
      });

      videoPlayer.addEventListener('video-next-marker-requested', () => {
        if (markerSlider) {
          markerSlider.selectNextMarker();
        }
      });

      videoPlayer.addEventListener('video-replay-requested', () => {
        // Check if we have a playback start time defined in markerSlider
        const media = getActiveMedia();
        if (media) {
          media.currentTime = clampMediaTime(media, markerSlider.getPlaybackStart());
        }
      });

      videoPlayer.addEventListener('speed-changed', applySpeedChange);

      videoPlayer.addEventListener('video-scrub-requested', (event: Event) => {
        const detail = (event as CustomEvent<{ time?: number }>).detail;
        const time = Number(detail?.time);
        const media = getActiveMedia();
        if (!media || !Number.isFinite(time)) {
          return;
        }
        media.currentTime = clampMediaTime(media, time);
        if (markerSlider) {
          markerSlider.value = time;

          if (markerSlider.markers.length > 0 && time > markerSlider.getPlaybackStop()) {
            const lastMarker = markerSlider.markers[markerSlider.markers.length - 1];
            markerSlider.stopMarkerId = lastMarker.id + 'S';

            const songKey = getCurrentSongKey();
            if (songKey) {
              const currentSongData = nDB.get(songKey);
              if (currentSongData) {
                currentSongData.currentStopMarker = lastMarker.id + 'S';
                nDB.set(songKey, currentSongData);
                updateMarkerSlider(markerSlider, false);
              }
            }
          }
        }
        if (header) {
          header.currentTime = formatDuration(time);
        }
      });
    }

    footer.addEventListener('marker-updated', (event: any) => {
      // Update the marker in localStorage
      const songKey = getCurrentSongKey();
      if (songKey && event.detail.marker) {
        const currentSongData = nDB.get(songKey) || {};
        const existingMarkers = currentSongData.markers || [];
        const markerIndex = existingMarkers.findIndex((m: any) => m.id === event.detail.marker.id);
        if (markerIndex !== -1) {
          // Defensive guard: never store a marker outside the song length
          const maxTime = getTimelineDuration() > 0 ? getTimelineDuration() : Infinity;
          event.detail.marker.time = normalizeMarkerTime(event.detail.marker.time, maxTime);
          existingMarkers[markerIndex] = event.detail.marker;
          // Merge any markers that are now within the time threshold of each other
          const mergedMarkers = mergeNearbyMarkers(existingMarkers);
          // Sort by time so next/prev marker navigation works correctly
          mergedMarkers.sort((a, b) => {
            const timeA = a.time === 'max' ? Infinity : Number(a.time);
            const timeB = b.time === 'max' ? Infinity : Number(b.time);
            return timeA - timeB;
          });
          nDB.setOnSong(songKey, 'markers', mergedMarkers);
        }
        void saveSharedSongData(songKey);
      }

      // Update the marker slider UI
      updateMarkerSlider(markerSlider, false);
    });

    footer.addEventListener('marker-deleted', (event: Event) => {
      const customEvent = event as CustomEvent<{ markerId?: string }>;
      // Remove the marker from localStorage
      const songKey = getCurrentSongKey();
      if (songKey && customEvent.detail.markerId) {
        const currentSongData = nDB.get(songKey) || {};
        const existingMarkers = currentSongData.markers || [];
        const updatedMarkers = existingMarkers.filter(
          (m: TroffMarker) => m.id !== customEvent.detail.markerId
        );
        nDB.setOnSong(songKey, 'markers', updatedMarkers);
        void saveSharedSongData(songKey);
      }

      // Update the marker slider UI
      updateMarkerSlider(markerSlider, false);
    });

    // Listen for marker-edit events from t-marker components
    document.addEventListener('marker-edit', (event: Event) => {
      const customEvent = event as CustomEvent<{ marker?: Partial<TroffMarker> }>;
      if (footer && customEvent.detail?.marker && footer.openMarkerDialogForEdit) {
        footer.openMarkerDialogForEdit(customEvent.detail.marker);
      }
    });
  }

  if (header) {
    // Listen for header expand events
    header.addEventListener('header-expand', (event: any) => {
      const expanded = event.detail.expanded;

      // Toggle song list visibility
      if (songList) {
        songList.visible = expanded;
        if (expanded) {
          settingsPanel.visible = false; // Close settings panel when song list opens
          if (footer) {
            footer.settingsPanelVisible = false;
          }
        }
      }
    });

    // Listen for song list close events
    if (songList) {
      // Apply group colour to the header when a group detail is opened/closed
      songList.addEventListener('group-header-color', (event: any) => {
        const color = event.detail?.color || '';
        if (color) {
          header.style.setProperty('--theme-color', color);
        } else {
          header.style.removeProperty('--theme-color');
        }
        updateHeaderGroupsWithCurrentSong();
      });

      songList.addEventListener('song-list-closed', () => {
        header.expanded = false;
      });

      // Keep the header in sync when the song list opens itself (e.g. Ctrl+F),
      // so the chevron points the right way and one header click closes it.
      songList.addEventListener('song-list-opened', () => {
        header.expanded = true;
      });

      // Listen for song selection
      songList.addEventListener('media-selected', (event: any) => {
        // Update current song in localStorage
        const songKey = event.detail.songKey;
        if (songKey) {
          clearPendingPlaybackStart();
          setCurrentSong(songKey);
          void loadSongIntoPlayer(songKey);
          recordSongStart(songKey);

          // Set URL hash for shareability if the song has a serverId
          const songData = nDB.get(songKey);
          setUrlToSong(songData?.serverId, songKey);

          // Update badge on the clicked media element immediately
          const mediaItem = event.composedPath?.().find((el: any) => el?.tagName === 'T-MEDIA');
          if (mediaItem) {
            if (songData?.localInformation) {
              mediaItem.playsTotal = songData.localInformation.nrTimesLoaded || 0;
              mediaItem.playsMonth = countLast30Days(songData.localInformation.songStartsLastMonth);
            }
          }

          updateFooterWithCurrentSong();
          syncLoopTimesFromSong();
          syncSettingsPanelValues();
          syncCurrentSongControlsValues();
          updateHeaderCountdownDisplay();

          // Update marker slider with new song markers
          updateMarkerSlider(markerSlider);
          void applySavedZoomWindowForCurrentSong();
        }
      });
    }

    // Initialize header with current song data
    updateHeaderWithCurrentSong();

    const currentSongKey = getCurrentSongKey();
    if (currentSongKey) {
      clearPendingPlaybackStart();
      void loadSongIntoPlayer(currentSongKey);
      recordSongStart(currentSongKey);

      // Set URL hash for shareability ONLY if there's no navigation hash.
      // If there IS a navigation hash, handleHashDownload will process it
      // (triggered via the hashchange listener below) and will select the
      // correct song — we shouldn't overwrite that hash here.
      if (!window.location.hash) {
        const bootSongData = nDB.get(currentSongKey);
        setUrlToSong(bootSongData?.serverId, currentSongKey);
      }

      syncLoopTimesFromSong();
      syncSettingsPanelValues();
      syncCurrentSongControlsValues();
      updateHeaderCountdownDisplay();
      void applySavedZoomWindowForCurrentSong();
    }

    // Auto-open song list if no song is selected and there's no
    // navigation hash (which would trigger a download). The empty
    // state / getting-started screen inside t-media-parent greets
    // the user with actionable options when the library is empty.
    //
    // We use requestAnimationFrame + the header-expand event so the
    // CSS transition plays (the component has a chance to render its
    // initial hidden state before visible is set) and goes through
    // the same code path as if the user clicked the header.
    if (!currentSongKey && !window.location.hash && header) {
      requestAnimationFrame(() => {
        header.expanded = true;
        header.dispatchEvent(
          new CustomEvent('header-expand', {
            detail: { expanded: true },
            bubbles: true,
            composed: true,
          })
        );
      });
    }

    // Add audio/video event listeners for timing (attached to both the audio
    // singleton and the video element so they operate on whichever is active)
    const onLoadedMetadata = () => {
      header.totalTime = formatDuration(getActiveMedia().duration);
      updateMarkerSlider(markerSlider);
      selectFirstAndLastMarkers();
      void applySavedZoomWindowForCurrentSong();
      syncSliderMaxToLiveDuration();

      // Save the media duration on the song if it isn't saved yet (issue #31)
      const duration = getActiveMedia().duration;
      const songKey = getCurrentSongKey();
      const savedDuration = songKey ? nDB.get(songKey)?.fileData?.duration : undefined;
      if (
        Number.isFinite(duration) &&
        duration > 0 &&
        songKey &&
        !(Number.isFinite(savedDuration) && savedDuration > 0)
      ) {
        nDB.setOnSong(songKey, ['fileData', 'duration'], duration);
        if (songList && typeof songList.reloadSongs === 'function') {
          void songList.reloadSongs();
        }
      }
    };
    const handlePlaybackStopReached = () => {
      const media = getActiveMedia();
      if (!markerSlider) {
        return;
      }
      const playbackStart = markerSlider.getPlaybackStart();
      // Any `ended` queued from the playback we are stopping belongs to the
      // pre-seek position; ignore it in onEnded (see flag declaration).
      ignoreEndedAfterLoopSeek = true;
      if (Number.isFinite(loopTimesLeft)) {
        if (loopTimesLeft <= 1) {
          media.pause();
          media.currentTime = clampMediaTime(media, playbackStart);
          resetLoopTimesCounter();
          return;
        }

        loopTimesLeft -= 1;
        updateLoopTimesDisplay();
      }

      // Apply "increment until" speed change on each loop restart
      if (settingsPanel && !settingsPanel.incrementUntillDisabled) {
        const targetSpeed = Number(settingsPanel.incrementUntillValue) || 0;
        const currentSpeed = getActiveMedia().playbackRate * 100;
        const newSpeed = calculateIncrementUntilSpeed(currentSpeed, targetSpeed, loopTimesLeft);
        getActiveMedia().playbackRate = newSpeed / 100;
        if (videoElement) {
          videoElement.playbackRate = newSpeed / 100;
        }
        if (videoPlayer) {
          (videoPlayer as { speed?: number }).speed = newSpeed;
        }
        if (footer) {
          footer.speed = newSpeed;
        }
        const songKey = getCurrentSongKey();
        if (songKey) {
          nDB.setOnSong(songKey, 'TROFF_VALUE_speedBar', newSpeed);
        }
        syncCurrentSongControlsValues();
      }

      const waitBetweenDelay = getWaitBetweenDelay();
      isLoopTransitionPause = true;
      media.currentTime = clampMediaTime(media, playbackStart);
      schedulePlaybackAfterDelay(waitBetweenDelay);
      if (waitBetweenDelay > 0) {
        media.pause();
      }
    };
    const onTimeUpdate = () => {
      try {
        const media = getActiveMedia();
        const now = Number(media.currentTime);
        // Always reflect the ACTUAL media time (even across decoder jumps) —
        // never freeze the UI on a stale value.
        if (header) {
          header.currentTime = formatDuration(now);
        }
        if (markerSlider && Number.isFinite(now)) {
          markerSlider.value = now;
        }
        if (Number.isFinite(now) && isDiscontinuity(lastTimeUpdateTime, now)) {
          console.log('Playback discontinuity detected:', lastTimeUpdateTime, now);
        }
        if (Number.isFinite(now)) {
          lastTimeUpdateTime = now;
          recordPlaybackSkipSample(media, now);
        }
        if (!markerSlider) {
          return;
        }

        // Check if playback reached the stop point
        if (now >= markerSlider.getPlaybackStop()) {
          handlePlaybackStopReached();
        }
      } catch (error) {
        console.error(error);
      }
    };
    const onPlay = () => {
      clearPlaybackCountdown();
      seedSkipSample(getActiveMedia());
      // Playback is running again, so any future `ended` is a real one.
      ignoreEndedAfterLoopSeek = false;
      if (footer) {
        footer.isPlaying = true;
      }
      void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);
      updateHeaderCountdownDisplay();
    };
    const onPause = () => {
      seedSkipSample(getActiveMedia());
      const wasLoopTransition = isLoopTransitionPause;
      if (isLoopTransitionPause) {
        isLoopTransitionPause = false;
      } else {
        clearPendingPlaybackStart();
      }
      if (footer) {
        footer.isPlaying = false;
      }
      if (!wasLoopTransition) {
        void updateWakeLockForPlayback(!!footer?.isPlaying, !!footer?.isStartingPlayback);
      }
      updateHeaderCountdownDisplay();
    };
    const onEnded = () => {
      // A queued `ended` can fire right after the stop marker seeked playback
      // back to the start. The loop restart / final stop is already handled:
      // do not clear the pending wait-between restart and do not run the
      // corrupt-tail recovery below (it would resume from the start marker and
      // bypass both the countdown and the loop limit).
      if (ignoreEndedAfterLoopSeek) {
        ignoreEndedAfterLoopSeek = false;
        // Leave isLoopTransitionPause alone: a `pause` event may still be
        // queued from the pause() in handlePlaybackStopReached, and onPause
        // must recognise it as a loop transition so it keeps the pending
        // restart alive.
        if (footer) {
          footer.isPlaying = false;
        }
        updateHeaderCountdownDisplay();
        return;
      }
      const endedMedia = getActiveMedia();
      const playbackStop = markerSlider ? markerSlider.getPlaybackStop() : NaN;
      const endedTime = Number(endedMedia.currentTime);
      const endedAtStop =
        !!markerSlider &&
        Number.isFinite(playbackStop) &&
        ((Number.isFinite(endedTime) && endedTime >= playbackStop) ||
          // iOS can deliver `ended` before currentTime ever reaches a stop
          // marker that sits at the end of the song (decoder-skipped corrupt
          // tail, or a live duration that differs from the stored marker
          // position). Nothing is left to play, so this `ended` IS the loop
          // end — otherwise iOS just stops without the wait-between countdown.
          isStopAtMediaEnd(playbackStop, Number(endedMedia.duration)));

      // End-marker at duration: native `ended` must behave identically to
      // timeupdate reaching the stop marker (same loop count / wait-between
      // / seek-to-start logic). Same condition as onTimeUpdate.
      if (endedAtStop) {
        handlePlaybackStopReached();
        updateHeaderCountdownDisplay();
        return;
      }
      if (isLoopTransitionPause) {
        isLoopTransitionPause = false;
      } else {
        clearPendingPlaybackStart();
      }
      if (footer) {
        footer.isPlaying = false;
      }
      // Corrupt-tail recovery: ended fired while content remains and no loop
      // restart is pending — nudge forward past the gap and resume, silently.
      const media = getActiveMedia();
      if (
        pendingPlaybackStart === undefined &&
        shouldTreatEndedAsGap(Number(media.currentTime), Number(media.duration))
      ) {
        try {
          media.currentTime = clampMediaTime(media, Number(media.currentTime) + 2);
          media.play().catch(handlePlayRejection);
        } catch (error) {
          console.error(error);
        }
      }
      updateHeaderCountdownDisplay();
    };
    const onMediaError = (event: Event): void => {
      // Corrupt-file MediaError: capture the code only — silently (no
      // toast/alert) and with no PII.
      try {
        const target = (event as unknown as { target?: { error?: { code?: unknown } } }).target;
        const code = Number(target?.error?.code);
        const safeCode = Number.isFinite(code) ? code : 0;
        console.error('Media element error:', safeCode);
        SentryCaptureException(
          new Error(`Media error code ${safeCode}`),
          buildLivePlaybackContext(safeCode)
        );
      } catch (error) {
        console.error(error);
      }
    };
    // Re-sync the slider range from the LIVE duration (loadedmetadata can
    // revise it, and durationchange fires when iOS skips a corrupt tail).
    const syncSliderMaxToLiveDuration = () => {
      const liveDuration = getActiveMedia().duration;
      if (markerSlider && Number.isFinite(liveDuration) && liveDuration > 0) {
        markerSlider.max = liveDuration;
      }
    };
    const onDurationChange = () => {
      syncSliderMaxToLiveDuration();
    };
    const onSeeking = () => {
      lastSeekWallMs = Date.now();
      resetSkipSample();
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onMediaError);
    audio.addEventListener('seeking', onSeeking);
    if (videoElement) {
      videoElement.addEventListener('loadedmetadata', onLoadedMetadata);
      videoElement.addEventListener('durationchange', onDurationChange);
      videoElement.addEventListener('timeupdate', onTimeUpdate);
      videoElement.addEventListener('play', onPlay);
      videoElement.addEventListener('pause', onPause);
      videoElement.addEventListener('ended', onEnded);
      videoElement.addEventListener('error', onMediaError);
      videoElement.addEventListener('seeking', onSeeking);
    }
  }

  // Set up marker slider with real markers from current song
  if (markerSlider) {
    // Initialize marker slider with current song markers
    updateMarkerSlider(markerSlider);

    // Listen for slider value changes
    markerSlider.addEventListener('value-changed', (event: any) => {
      const media = getActiveMedia();
      media.currentTime = clampMediaTime(media, Number(event.detail.value));
    });

    // Listen for start marker selection
    markerSlider.addEventListener('set-start-marker', (event: any) => {
      const markerId = event.detail.markerId;
      const songKey = getCurrentSongKey();
      if (songKey) {
        const currentSongData = nDB.get(songKey);
        if (currentSongData) {
          currentSongData.currentStartMarker = markerId;
          nDB.set(songKey, currentSongData);
          const goToMarker: boolean = nDB.get(TROFF_SETTING_ON_SELECT_MARKER_GO_TO_MARKER) ?? true;
          updateMarkerSlider(markerSlider, goToMarker);
        }
      }
    });

    // Listen for stop marker selection
    markerSlider.addEventListener('set-stop-marker', (event: any) => {
      const markerId = event.detail.markerId;
      const songKey = getCurrentSongKey();
      if (songKey) {
        const currentSongData = nDB.get(songKey);
        if (currentSongData) {
          currentSongData.currentStopMarker = markerId + 'S';
          nDB.set(songKey, currentSongData);
          updateMarkerSlider(markerSlider, false);
        }
      }
    });

    // Persist zoom/position when the user uses pinch, ctrl+wheel or scroll
    // (the component only fires this for actual gesture changes, not programmatic sets).
    markerSlider.addEventListener('zoom-changed', () => {
      // Wait for any async scroll adjustment from the gesture to land,
      // then capture the final viewport for persistence.
      void markerSlider.updateComplete.then(() => {
        persistCurrentViewport();
      });
    });
  }

  // Setup for persisting manual scroll of the zoomed timeline (debounced).
  // We attach to the nearest scroll container used by the marker slider.
  const setupScrollPersistence = () => {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
      return;
    }
    const mainLayout = document.querySelector('t-main-layout') as HTMLElement | null;
    const mainContent = mainLayout?.shadowRoot?.querySelector(
      '.main-content'
    ) as HTMLElement | null;
    if (!mainContent) {
      // Try once more shortly after first paint (custom elements may upgrade late)
      setTimeout(setupScrollPersistence, 50);
      return;
    }
    // Prevent duplicate listeners (use dataset to avoid `any`)
    if (mainContent.dataset.troffZoomScrollHooked === 'true') {
      return;
    }
    mainContent.dataset.troffZoomScrollHooked = 'true';

    let scrollTimer: number | undefined;
    mainContent.addEventListener(
      'scroll',
      () => {
        if (!markerSlider || (markerSlider.zoomLevel || 1) <= 1) {
          return;
        }
        if (scrollTimer !== undefined) {
          window.clearTimeout(scrollTimer);
        }
        scrollTimer = window.setTimeout(() => {
          persistCurrentViewport();
        }, 250);
      },
      { passive: true }
    );
  };
  setupScrollPersistence();

  // Persist the zoom-info "Don't show again" suppression flag (v1 compatible).
  document.addEventListener('zoom-info-closed', (event: Event) => {
    const detail = (event as CustomEvent<{ dontShowAgain?: boolean }>).detail;
    if (detail?.dontShowAgain) {
      nDB.set(ZOOM_INFO_DONT_SHOW_KEY, true);
    }
  });

  // -------- Helper: load/select a song (shared by hash download and dialog actions) --------

  // The song-list overlay stays open across a hash change on its own — every
  // path that lands on a song from a server link must leave it: a finished
  // audio download, a finished marker import/merge, or "keep existing".
  // A download that never starts (failed metadata, or a dialog the user has
  // not answered yet) never gets here, so the list stays open there.
  const closeSongList = () => {
    if (songList) {
      songList.visible = false;
    }
  };

  const selectSongFromHash = async (fileName: string) => {
    if (songList && typeof songList.reloadSongs === 'function') {
      await songList.reloadSongs();
    }
    clearPendingPlaybackStart();
    setCurrentSong(fileName);
    void loadSongIntoPlayer(fileName);
    recordSongStart(fileName);

    updateFooterWithCurrentSong();
    syncLoopTimesFromSong();
    syncSettingsPanelValues();
    syncCurrentSongControlsValues();
    updateHeaderCountdownDisplay();

    updateMarkerSlider(markerSlider);
    void applySavedZoomWindowForCurrentSong();

    // Highlight the song in the song list.  This must happen after all other
    // updates so the Lit render cycle from reloadSongs() has settled.
    if (songList) {
      songList.currentSongKey = fileName;
      if (typeof songList.requestUpdate === 'function') {
        songList.requestUpdate();
      }
    }

    // Song is selected (markers applied) — leave the list, so the next open
    // is pre-positioned on this song (mirrors t-media-parent's media-selected).
    closeSongList();

    // …and clear the search box with it, unless the user turned off
    // "Clear search on select" in Advanced Settings (same rule as clicking a
    // local song, which goes through t-media-parent's media-selected handler).
    if (typeof songList?.clearSearchOnSelect === 'function') {
      songList.clearSearchOnSelect();
    }
  };

  // -------- Import dialog for songs that already exist locally (V2) --------
  let importDialog: ImportDialog | null = null;

  // Prefetch state: the server fetch starts when the dialog opens, so
  // import/merge apply instantly if it already settled, or show loading only
  // while still in flight. Errors stay deferred until the user picks an
  // action. `keep` discards the prefetch so a late settlement never surfaces.
  type PrefetchedServerData =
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
  let importPrefetchPromise: Promise<PrefetchedServerData> | null = null;
  let importPrefetchSettled = false;
  let importPrefetchResult: PrefetchedServerData | null = null;
  let importPrefetchDiscarded = false;

  const openImportDialog = (fileName: string, hashServerId: number) => {
    if (!importDialog) {
      importDialog = document.createElement('t-import-dialog');
      document.body.append(importDialog);
    }

    importDialog.fileName = fileName;
    importDialog.open = true;

    // Start the prefetch immediately (once per dialog open).
    importPrefetchDiscarded = false;
    importPrefetchSettled = false;
    importPrefetchResult = null;
    importPrefetchPromise = null;
    void import('./utils/hash-download.js')
      .then((mod) => {
        const fetchResult = (
          mod as unknown as {
            fetchServerTroffDataResult?: (
              serverId: number,
              fileName: string
            ) => Promise<PrefetchedServerData>;
          }
        ).fetchServerTroffDataResult;
        if (typeof fetchResult !== 'function') return;
        try {
          const p = fetchResult(hashServerId, fileName);
          if (!p || typeof p.then !== 'function') return;
          importPrefetchPromise = p;
          p.then(
            (r) => {
              if (importPrefetchDiscarded) return;
              importPrefetchSettled = true;
              importPrefetchResult = r;
            },
            (e: unknown) => {
              if (importPrefetchDiscarded) return;
              importPrefetchSettled = true;
              importPrefetchResult = {
                ok: false,
                useAlert: true,
                message:
                  e instanceof Error
                    ? e.message
                    : 'Could not fetch the song data from the server due to a network error.',
              };
            }
          );
          p.catch(() => {
            // Handled via the then() above; avoid unhandled rejection noise.
          });
        } catch {
          // No prefetch; handlers fall back to the legacy fetch below.
        }
      })
      .catch(() => {
        // No prefetch; handlers fall back to the legacy fetch below.
      });

    const handleAction = (event: Event) => {
      const { action } = (event as CustomEvent).detail as { action: 'import' | 'merge' | 'keep' };
      if (action === 'import') {
        void handleImportNewMarkers(fileName, hashServerId);
      } else if (action === 'merge') {
        void handleMergeMarkers(fileName, hashServerId);
      } else {
        void handleKeepExistingMarkers(fileName);
      }
    };

    importDialog.addEventListener('import-action-selected', handleAction, { once: true });
  };

  /**
   * Resolve the server data for import/merge, preferring the dialog-open
   * prefetch: settled → apply instantly with no loading; pending → show
   * loading until it settles; failed → surface at click time (toast/alert).
   * Falls back to the legacy fetch when no prefetch exists (e.g. the quiet
   * fetch is unavailable).
   */
  const getImportServerData = async (
    fileName: string,
    hashServerId: number
  ): Promise<
    PrefetchedServerData extends never
      ? never
      : Extract<PrefetchedServerData, { ok: true }>['data'] | null
  > => {
    const surfaceError = async (result: Extract<PrefetchedServerData, { ok: false }>) => {
      const { showToast } = await import('./utils/notification.js');
      if (result.useAlert) {
        alert(result.message);
      } else {
        showToast(result.message, 'error', 5000);
      }
    };

    // Already settled before the click → no loading UI.
    if (importPrefetchSettled && importPrefetchResult) {
      const settled = importPrefetchResult;
      importPrefetchPromise = null;
      if (!settled.ok) {
        await surfaceError(settled);
        return null;
      }
      return settled.data;
    }

    // Still in flight → show loading until it settles.
    const pending = importPrefetchPromise;
    if (pending) {
      const { showLoading } = await import('./utils/notification.js');
      const ctl = showLoading('Fetching markers from server…');
      let result: PrefetchedServerData;
      try {
        result = await pending;
      } catch (e: unknown) {
        result = {
          ok: false,
          useAlert: true,
          message:
            e instanceof Error
              ? e.message
              : 'Could not fetch the song data from the server due to a network error.',
        };
      }
      if (importPrefetchDiscarded) return null;
      importPrefetchPromise = null;
      importPrefetchSettled = true;
      importPrefetchResult = result;
      if (!result.ok) {
        ctl.fail(result.message);
        await surfaceError(result);
        return null;
      }
      ctl.done();
      return result.data;
    }

    // No prefetch (unavailable) → legacy behavior with its own UI.
    const { fetchServerTroffData } = await import('./utils/hash-download.js');
    return await fetchServerTroffData(hashServerId, fileName);
  };

  // -------- Dialog actions --------
  const handleImportNewMarkers = async (fileName: string, hashServerId: number) => {
    const { saveDownloadLinkHistory, buildMarkerJsonStringForHistory } = await import(
      './utils/hash-download.js'
    );
    const serverData = await getImportServerData(fileName, hashServerId);
    if (!serverData) return;

    // v1 parity (scriptTroffClass importNew): record the newly seen server
    // version so getVersionInfo counts it.
    saveDownloadLinkHistory(hashServerId, fileName, {
      markerJsonString: buildMarkerJsonStringForHistory(serverData),
    });

    const songData = nDB.get(fileName) || {};
    // Clamp imported marker times to the song duration (no duration -> only clamp below 0)
    const maxTime = serverData.duration > 0 ? serverData.duration : Infinity;
    songData.markers = serverData.markers.map((m) => ({
      ...m,
      time: normalizeMarkerTime(m.time, maxTime),
    }));
    songData.aStates = serverData.states;
    songData.info = serverData.info;
    songData.serverId = hashServerId;
    nDB.set(fileName, songData);

    await selectSongFromHash(fileName);
    // Keep the hash — the song now matches the server
  };

  const handleMergeMarkers = async (fileName: string, hashServerId: number) => {
    const { saveDownloadLinkHistory, buildMarkerJsonStringForHistory } = await import(
      './utils/hash-download.js'
    );
    const serverData = await getImportServerData(fileName, hashServerId);
    if (!serverData) return;

    // v1 parity (scriptTroffClass merge): record the newly seen server
    // version so getVersionInfo counts it.
    saveDownloadLinkHistory(hashServerId, fileName, {
      markerJsonString: buildMarkerJsonStringForHistory(serverData),
    });

    const songData = nDB.get(fileName) || {};
    const existingMarkers: TroffMarker[] = songData.markers || [];
    const existingStates: string[] = songData.aStates || [];

    // Clamp imported marker times to the song duration (no duration -> only clamp below 0)
    const maxTime = serverData.duration > 0 ? serverData.duration : Infinity;

    // ----- Step 1: Build merged marker list (matching v1's addMarkers behavior) -----
    // An imported marker within 0.001s of an existing one is merged into it;
    // the rest get new unique markerNrN ids. mergeImportedMarkers handles
    // name joining, info joining, color rules, and time normalization.
    const mergedMarkers = mergeImportedMarkers(existingMarkers, serverData.markers, maxTime);
    songData.markers = mergedMarkers;

    // ----- Step 2: Merge states (matching v1's importStates behavior) -----
    // v1 flow: convert server state marker IDs → time values (replaceMarkerIdWithMarkerTimeInState),
    // then look up by time in the merged markers (importStates / getMarkerFromTime)
    const mergedStates: string[] = [...existingStates];
    for (const stateJson of serverData.states) {
      const state: State = JSON.parse(stateJson);

      // replaceMarkerIdWithMarkerTimeInState: find time values from server markers
      let markerTime: number | undefined;
      let stopMarkerTime: number | undefined;
      for (const serverMarker of serverData.markers) {
        if (state.currentMarker === serverMarker.id) {
          markerTime = Number(serverMarker.time);
        }
        if (state.currentStopMarker === serverMarker.id + 'S') {
          stopMarkerTime = Number(serverMarker.time);
        }
      }

      // importStates / getMarkerFromTime: look up markers by time in merged array
      const newState: State = { ...state };
      if (markerTime !== undefined) {
        const markerByTime = mergedMarkers.find(
          (m) => Math.abs(Number(m.time) - markerTime) < 0.001
        );
        if (markerByTime) {
          newState.currentMarker = markerByTime.id;
        } else {
          // v1 fallback: log error and use the first marker
          log.e(
            'Could not find a marker at the time ' + markerTime + '; returning the first marker'
          );
          newState.currentMarker = mergedMarkers[0]?.id || '';
        }
      }
      if (stopMarkerTime !== undefined) {
        const markerByTime = mergedMarkers.find(
          (m) => Math.abs(Number(m.time) - stopMarkerTime) < 0.001
        );
        if (markerByTime) {
          newState.currentStopMarker = markerByTime.id + 'S';
        } else {
          log.e(
            'Could not find a marker at the time ' + stopMarkerTime + '; returning the first marker'
          );
          newState.currentStopMarker = (mergedMarkers[0]?.id || '') + 'S';
        }
      }

      mergedStates.push(JSON.stringify(newState));
    }
    songData.aStates = mergedStates;

    // ----- Step 3: Merge song info (v1: append text) -----
    if (serverData.info) {
      songData.info = (songData.info || '') + serverData.info;
    }

    // Clear serverId so the hash won't match next time (markers are modified)
    songData.serverId = undefined;
    nDB.set(fileName, songData);

    await selectSongFromHash(fileName);
    setUrlToSong(undefined, null); // Clear hash — markers are modified
  };

  const handleKeepExistingMarkers = async (fileName: string) => {
    // Discard the prefetch so a late settlement never surfaces UI or writes.
    importPrefetchDiscarded = true;
    importPrefetchPromise = null;
    await selectSongFromHash(fileName);
    setUrlToSong(undefined, null); // Clear hash — we chose not to sync with server
  };

  // -------- Main hash download handler --------
  const handleHashDownload = async (hash: string) => {
    const { parseHash, downloadSongFromHash } = await import('./utils/hash-download.js');
    const { createGroupSongAddedEvent } = await import('./utils/online-group-add.js');
    const parsed = parseHash(hash);
    if (!parsed) return;

    const { serverId: hashServerId, fileName } = parsed;

    // Check if the song already exists locally
    const existingSongData = nDB.get(fileName);

    if (!existingSongData) {
      // New song — download it with progress notification.
      // onStarted fires after metadata/markers are in and the audio fetch
      // begins; a failed metadata fetch never closes the list.
      const { showDownloadProgress, showToast } = await import('./utils/notification.js');
      const progress = showDownloadProgress(fileName);
      const downloadedFileName = await downloadSongFromHash(hash, {
        onProgress: (loaded, total) => progress.update(Math.round((loaded / total) * 100)),
        onStarted: closeSongList,
      });
      progress.done();
      if (!downloadedFileName) return;

      showToast(`"${downloadedFileName}" downloaded successfully!`, 'success');
      await selectSongFromHash(downloadedFileName);
      const groupSongAddedEvent = createGroupSongAddedEvent(downloadedFileName);
      if (groupSongAddedEvent) document.dispatchEvent(groupSongAddedEvent);
      // Hash stays — song is now downloaded with serverId set
      return;
    }

    // Song exists locally — check if it's from the same server
    const localServerId = existingSongData.serverId;
    if (localServerId != null && String(localServerId) === String(hashServerId)) {
      // Same serverId — just select the song (no dialog needed);
      // selectSongFromHash closes the list once the song is loaded.
      await selectSongFromHash(fileName);
      const existingGroupSongAddedEvent = createGroupSongAddedEvent(fileName);
      if (existingGroupSongAddedEvent) document.dispatchEvent(existingGroupSongAddedEvent);
      return;
    }

    // Different or missing serverId — show import dialog
    openImportDialog(fileName, hashServerId);
  };

  // -------- Group edit dialog (V2) --------
  let groupDialog: any = null;

  const ensureGroupDialog = () => {
    if (!groupDialog) {
      groupDialog = document.createElement('t-group-dialog') as any;
      // Element-scoped: forward to the settings panel so the single
      // handleSignInRequest above processes it (one signInWithPopup per
      // gesture). Attached once — ensureGroupDialog reuses the instance.
      groupDialog.addEventListener('sign-in-requested', (event: Event) => {
        const detail = (event as CustomEvent<{ action: string }>).detail;
        settingsPanel?.dispatchEvent(
          new CustomEvent('sign-in-requested', { detail, bubbles: true, composed: true })
        );
      });
      document.body.append(groupDialog);
    }
    groupDialog.signedIn = currentUserSignedIn;
    groupDialog.userEmail = currentUserEmail;
    return groupDialog;
  };

  // Listen for group edit requests from the song list
  if (songList) {
    if (typeof songList.addEventListener === 'function') {
      songList.addEventListener('group-edit-requested', (event: Event) => {
        const customEvent = event as CustomEvent<{ group?: any }>;
        const group = customEvent.detail?.group;
        if (!group) return;

        const dlg = ensureGroupDialog();
        dlg.group = group;
        dlg.open = true;
      });

      // Listen for create-group requests
      songList.addEventListener('group-create-requested', () => {
        const dlg = ensureGroupDialog();
        dlg.group = null; // create mode
        dlg.open = true;
      });
    }
  }

  // Listen for group-saved events from the dialog
  document.addEventListener('group-saved', async (event: Event) => {
    const customEvent = event as CustomEvent<{ group?: any }>;
    const group = customEvent.detail?.group;
    if (!group) return;

    document.dispatchEvent(
      new CustomEvent('group-sync-status', {
        detail: { syncing: true },
        bubbles: true,
        composed: true,
      })
    );

    try {
      const songLists: any[] = nDB.get('aoSongLists') || [];
      let found = false;
      let matchIndex = -1;

      for (let i = 0; i < songLists.length; i++) {
        const sl = songLists[i];
        // Match by firebaseGroupDocId first, then by id
        const matchKey = group.firebaseGroupDocId || group.id;
        const slKey = sl.firebaseGroupDocId || sl.id;
        if (matchKey != null && slKey != null && String(matchKey) === String(slKey)) {
          matchIndex = i;
          found = true;
          break;
        }
      }

      // Sync to Firebase first (this may set firebaseGroupDocId on the group for new groups)
      if (group.firebaseGroupDocId || !found) {
        const { saveGroupToFirebase } = await import('./utils/firebase-group-sync.js');
        await saveGroupToFirebase(group);
      }

      // Now save to nDB (with any firebaseGroupDocId set by Firebase sync)
      if (found) {
        songLists[matchIndex] = { ...group };
      } else {
        // New group — ensure it has an identifier
        if (!group.firebaseGroupDocId && !group.id) {
          group.id = Date.now();
        }
        songLists.push({ ...group });
      }
      nDB.set('aoSongLists', songLists);
      updateHeaderGroupsWithCurrentSong();

      // Reload the song list to reflect changes
      if (songList && typeof songList.reloadSongs === 'function') {
        await songList.reloadSongs();
      }

      // Navigate to the new group's detail view after creation
      if (!found) {
        const groupKey = group.firebaseGroupDocId || String(group.id);
        if (songList && typeof songList.openGroupDetail === 'function') {
          songList.openGroupDetail(groupKey);
        }
      }
    } catch (error) {
      log.e('Error saving group:', error);
      showToast('Could not save group', 'error');
    } finally {
      document.dispatchEvent(
        new CustomEvent('group-sync-status', {
          detail: { syncing: false },
          bubbles: true,
          composed: true,
        })
      );
    }
  });

  // Listen for group-deleted events from the dialog
  document.addEventListener('group-deleted', async (event: Event) => {
    const customEvent = event as CustomEvent<{ groupId?: string; group?: any }>;
    const groupId = customEvent.detail?.groupId;
    const group = customEvent.detail?.group;
    if (!groupId) return;

    const ctl = showLoading('Deleting group online…');

    try {
      // Remove from local nDB
      const songLists: any[] = nDB.get('aoSongLists') || [];
      const updatedLists = songLists.filter((sl: any) => {
        const slKey = sl.firebaseGroupDocId || sl.id;
        return slKey != null && String(slKey) !== String(groupId);
      });
      nDB.set('aoSongLists', updatedLists);
      updateHeaderGroupsWithCurrentSong();

      // Delete from Firebase if it's a Firebase group
      if (group?.firebaseGroupDocId) {
        const { deleteGroupFromFirebase } = await import('./utils/firebase-group-sync.js');
        await deleteGroupFromFirebase(group.firebaseGroupDocId);
      }

      // Reload the song list
      if (songList && typeof songList.reloadSongs === 'function') {
        await songList.reloadSongs();
      }

      ctl.done('Group deleted');
    } catch (error) {
      log.e('Error deleting group:', error);
      ctl.fail('Could not delete group');
    }
  });

  // -------- Song edit dialog (V2) --------
  let songEditDialog: SongEditDialog | null = null;

  /** Per-song debounce timers for the Firebase sync of song-info edits. */
  const songInfoSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const ensureSongEditDialog = () => {
    if (!songEditDialog) {
      songEditDialog = document.createElement('t-song-edit-dialog');
      document.body.append(songEditDialog);
    }
    return songEditDialog;
  };

  if (songList) {
    if (typeof songList.addEventListener === 'function') {
      songList.addEventListener('song-edit-requested', (event: Event) => {
        const customEvent = event as CustomEvent<{ songKey?: string }>;
        const songKey = customEvent.detail?.songKey;
        if (!songKey) return;
        const dlg = ensureSongEditDialog();
        dlg.songKey = songKey;
        dlg.songData = nDB.get(songKey);
        dlg.open = true;
      });
    }
  }

  // Listen for song-saved events from the dialog
  document.addEventListener('song-saved', async (event: Event) => {
    const customEvent = event as CustomEvent<{
      songKey?: string;
      fileData?: Partial<TroffFileData>;
    }>;
    const { songKey, fileData } = customEvent.detail ?? {};
    if (!songKey || !fileData) return;

    const songObject = nDB.get(songKey);
    if (!songObject) return;

    songObject.fileData = songObject.fileData || {};
    songObject.fileData.customName = fileData.customName ?? '';
    songObject.fileData.choreography = fileData.choreography ?? '';
    songObject.fileData.choreographer = fileData.choreographer ?? '';
    songObject.fileData.title = fileData.title ?? '';
    songObject.fileData.artist = fileData.artist ?? '';
    songObject.fileData.album = fileData.album ?? '';
    songObject.fileData.genre = fileData.genre ?? '';
    songObject.fileData.tags = fileData.tags ?? '';

    nDB.set(songKey, songObject);

    // Reload the song list to reflect the new metadata
    if (songList && typeof songList.reloadSongs === 'function') {
      await songList.reloadSongs();
    }

    // Refresh header/footer if this is the currently playing song
    if (getCurrentSongKey() === songKey) {
      updateHeaderWithCurrentSong();
      updateFooterWithCurrentSong();
    }

    const { isSongInFirebaseGroup } = await import('./utils/firebase-realtime.js');
    if (isSongInFirebaseGroup(songKey)) {
      document.dispatchEvent(
        new CustomEvent('song-sync-status', {
          detail: { songKey, syncing: true },
          bubbles: true,
          composed: true,
        })
      );
      try {
        await saveSharedSongData(songKey);
      } catch (error) {
        log.e('Error saving song data:', error);
      } finally {
        document.dispatchEvent(
          new CustomEvent('song-sync-status', {
            detail: { songKey, syncing: false },
            bubbles: true,
            composed: true,
          })
        );
      }
    }
  });

  // Listen for song-deleted events from the dialog
  document.addEventListener('song-deleted', async (event: Event) => {
    const customEvent = event as CustomEvent<{ songKey?: string }>;
    const { songKey } = customEvent.detail ?? {};
    if (!songKey) return;

    try {
      nDB.delete(songKey);

      const { cacheImplementation } = await import('./services/FileApiImplementation.js');
      await cacheImplementation.removeSong(songKey);

      // Reload the song list to reflect the deletion
      if (songList && typeof songList.reloadSongs === 'function') {
        await songList.reloadSongs();
      }

      // Refresh header/footer if this is the currently playing song
      if (getCurrentSongKey() === songKey) {
        updateHeaderWithCurrentSong();
        updateFooterWithCurrentSong();
      }
    } catch (error) {
      log.e('Error deleting song:', error);
    }
  });

  // Listen for song info saves from the header dropdown
  document.addEventListener('song-info-saved', (event: Event) => {
    const customEvent = event as CustomEvent<{ info?: string }>;
    const { info } = customEvent.detail ?? {};
    if (info === undefined) return;
    const songKey = getCurrentSongKey();
    if (!songKey) return;
    nDB.setOnSong(songKey, 'info', info);

    // Debounce the Firebase sync per song (the nDB write above stays immediate).
    const previousTimer = songInfoSyncTimers.get(songKey);
    if (previousTimer !== undefined) clearTimeout(previousTimer);
    songInfoSyncTimers.set(
      songKey,
      setTimeout(() => {
        songInfoSyncTimers.delete(songKey);
        void saveSharedSongData(songKey);
      }, 2000)
    );
  });

  // -------- Group song management (add/remove from detail view) --------

  // Re-render the currently-loaded song's markers and settings straight from
  // nDB. Used right after a Firebase sync pull (so a song that was already
  // open when v2 booted picks up synced markers immediately) and by the
  // real-time listener callback. Compared by normalized basename so a
  // path-prefixed "current song" still matches the cached/Firestore songKey.
  const refreshCurrentSongUI = (songKey?: string) => {
    const currentKey = getCurrentSongKey();
    if (!currentKey || !markerSlider) return;
    if (songKey && toSongKey(currentKey) !== toSongKey(songKey)) return;
    updateMarkerSlider(markerSlider, false);
    syncSettingsPanelValues();
    syncCurrentSongControlsValues();
    syncLoopTimesFromSong();
  };

  /** Helper: update a group's songs array in nDB and optionally save to Firebase. */
  async function _updateGroupSongs(
    groupKey: string,
    updater: (songs: any[]) => any[]
  ): Promise<void> {
    const songLists: any[] = nDB.get('aoSongLists') || [];
    let found = false;
    for (let i = 0; i < songLists.length; i++) {
      const sl = songLists[i];
      const slKey = sl.firebaseGroupDocId || sl.id;
      if (slKey != null && String(slKey) === String(groupKey)) {
        songLists[i] = {
          ...sl,
          songs: updater(sl.songs || []),
        };
        found = true;
        break;
      }
    }
    if (!found) return;
    nDB.set('aoSongLists', songLists);
    updateHeaderGroupsWithCurrentSong();

    // Save to Firebase if it's a Firebase group
    const updated = songLists.find((sl: any) => {
      const slKey = sl.firebaseGroupDocId || sl.id;
      return slKey != null && String(slKey) === String(groupKey);
    });
    if (updated?.firebaseGroupDocId) {
      try {
        const { saveGroupToFirebase } = await import('./utils/firebase-group-sync.js');
        await saveGroupToFirebase(updated);
      } catch (err) {
        log.e('Error saving group songs to Firebase:', err);
      }
    }

    // Reload the song list
    if (songList && typeof songList.reloadSongs === 'function') {
      await songList.reloadSongs();
    }
  }

  // Listen for song removal from group detail view
  document.addEventListener('group-song-removed', async (event: Event) => {
    const customEvent = event as CustomEvent<{ groupKey: string; songKey: string }>;
    const { groupKey, songKey } = customEvent.detail || {};
    if (!groupKey || !songKey) return;

    try {
      // Capture the removed song entry (with its Firebase identity) BEFORE the local update
      const songListsBefore: any[] = nDB.get('aoSongLists') || [];
      const groupBefore = songListsBefore.find((sl: any) => {
        const slKey = sl.firebaseGroupDocId || sl.id;
        return slKey != null && String(slKey) === String(groupKey);
      });
      const removedEntry = groupBefore?.songs?.find((s: any) => s.fullPath === songKey);

      await _updateGroupSongs(groupKey, (songs) =>
        songs.filter((s: any) => s.fullPath !== songKey)
      );

      // Delete the song doc (and storage file) from Firebase if it was synced
      if (groupBefore?.firebaseGroupDocId && removedEntry?.firebaseSongDocId) {
        try {
          const { removeSongFromFirebaseGroup } = await import('./utils/firebase-group-sync.js');
          await removeSongFromFirebaseGroup(groupBefore.firebaseGroupDocId, removedEntry);
        } catch (err) {
          log.e('Error removing song from Firebase group:', err);
        }
      }
    } catch (error) {
      log.e('Error removing song from group:', error);
    }
  });

  // Listen for song addition to group detail view
  document.addEventListener('group-song-added', async (event: Event) => {
    const customEvent = event as CustomEvent<{ groupKey: string; songKey: string; title: string }>;
    const { groupKey, songKey, title } = customEvent.detail || {};
    if (!groupKey || !songKey) return;

    try {
      await _updateGroupSongs(groupKey, (songs) => {
        // Don't add duplicates
        if (songs.some((s: any) => s.fullPath === songKey)) return songs;
        return [...songs, { fullPath: songKey, galleryId: title || songKey }];
      });

      // Share the song with the Firebase group: upload the file and create the
      // Songs subcollection doc so other devices in the group receive it.
      const songListsAfter: any[] = nDB.get('aoSongLists') || [];
      const updatedGroup = songListsAfter.find((sl: any) => {
        const slKey = sl.firebaseGroupDocId || sl.id;
        return slKey != null && String(slKey) === String(groupKey);
      });
      if (updatedGroup?.firebaseGroupDocId) {
        // Report per-row upload progress to t-media-parent via a bubbling
        // CustomEvent dispatched on `document` — always connected for the
        // upload's lifetime, so progress updates (including the final -1
        // clear) still arrive if the originating element (e.g. t-group-list)
        // unmounts while the upload is in flight.
        const dispatchUploadProgress = (percent: number) => {
          document.dispatchEvent(
            new CustomEvent('song-upload-progress', {
              detail: { songKey, percent },
              bubbles: true,
              composed: true,
            })
          );
        };
        try {
          const { shareSongToFirebaseGroup } = await import('./utils/firebase-group-sync.js');
          dispatchUploadProgress(0);
          const firebaseSongDocId = await shareSongToFirebaseGroup(
            updatedGroup,
            songKey,
            dispatchUploadProgress
          );
          dispatchUploadProgress(-1);
          if (firebaseSongDocId) {
            showToast(`"${title || songKey}" was shared with the group.`, 'success');
          } else {
            // shareSongToFirebaseGroup returns undefined on no-op (offline /
            // file not cached) — the song WAS added to the group locally
            // above, so don't report the group-add itself as failed.
            showToast(
              `"${title || songKey}" was added to the group but not uploaded — check your connection, it may sync later.`,
              'info'
            );
          }
        } catch (err) {
          dispatchUploadProgress(-1);
          showToast(`Could not share "${title || songKey}" with the group.`, 'error');
          log.e('Error sharing song to Firebase group:', err);
        }
      }
    } catch (error) {
      log.e('Error adding song to group:', error);
    }
  });

  // Listen for group song status changes from the group detail view
  document.addEventListener('group-song-status-changed', async (event: Event) => {
    const customEvent = event as CustomEvent<{
      groupKey: string;
      songKey: string;
      status: unknown;
    }>;
    const { groupKey, songKey, status } = customEvent.detail || {};
    if (!groupKey || !songKey) return;

    try {
      const { normalizeGroupSongStatus } = await import('./utils/group-song-status.js');
      const { applyGroupSongStatusChange } = await import('./utils/group-song-status-ui.js');
      const normalized = normalizeGroupSongStatus(status);

      await _updateGroupSongs(groupKey, (songs) =>
        applyGroupSongStatusChange(songs, songKey, normalized)
      );

      // Persist the status to the Firestore Songs doc when the entry is synced
      const songListsAfter = (nDB.get('aoSongLists') as TroffFirebaseGroupIdentifyer[] | undefined) || [];
      const updatedGroup = songListsAfter.find((sl: TroffFirebaseGroupIdentifyer) => {
        const slKey = sl.firebaseGroupDocId || sl.id;
        return slKey != null && String(slKey) === String(groupKey);
      });
      const entry = updatedGroup?.songs?.find((s: TroffFirebaseSongIdentifyer) => s.fullPath === songKey);
      if (updatedGroup?.firebaseGroupDocId && entry?.firebaseSongDocId) {
        try {
          const firebaseClient = await import('./services/firebaseClient.js');
          const { db, doc, setDoc } = firebaseClient;
          await setDoc(
            doc(db, 'Groups', updatedGroup.firebaseGroupDocId, 'Songs', entry.firebaseSongDocId),
            { status: normalized },
            { merge: true }
          );
        } catch (err) {
          log.e('Error saving group song status to Firebase:', err);
        }
      }
    } catch (error) {
      log.e('Error changing group song status:', error);
    }
  });

  if (window.location.hash) {
    handleHashDownload(window.location.hash).catch((error) => {
      log.e('Hash download on boot failed:', error);
    });
  }

  window.addEventListener('hashchange', () => {
    if (window.location.hash) {
      handleHashDownload(window.location.hash).catch((error) => {
        log.e('Hash download on hashchange failed:', error);
      });
    }
  });

  document.getElementById('loadScreen')?.remove();
});
