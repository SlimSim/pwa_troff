import { LitElement, html, css, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import './t-track-list.js';
import './t-artist-list.js';
import './t-genre-list.js';
import './t-group-list.js';
import './t-media-footer.js';
import './t-list-header.js';
import './t-header-actions.js';
import './t-server-song-list.js';
import '../atom/t-butt.js';
import '../atom/t-dropdown-button.js';
import '../atom/t-input.js';
import '../atom/t-loading.js';
import type { TInput } from '../atom/t-input.js';
import { LocalSongDataService } from '../../utils/local-song-data.js';
import type { TroffFirebaseGroupIdentifyer } from '../../types/troff.js';
import { nDB } from '../../assets/internal/db.js';
import { getCurrentSongKey } from '../../utils/current-song.js';
import { getBgColor } from '../../utils/colorHelpers.js';
import { toSongKey } from '../../utils/utils.js';
import { createNewSongEntry } from '../../utils/troff-settings.js';
import {
  filterTracks,
  filterArtists,
  filterGenres,
  filterGroups,
} from '../../utils/media-search.js';
import type { TrackLike } from '../../utils/media-search.js';
import {
  filterServerSongs,
  getCachedServerSongList,
  refreshServerSongList,
  sortServerSongs,
} from '../../utils/server-song-list.js';
import type { ServerSongTab, ServerSongSortBy, ServerSongSortOrder } from '../../utils/server-song-list.js';
import log from '../../utils/log.js';
import { extractAlbumArt } from '../../utils/album-art.js';
import { setActiveOnlineGroupAdd } from '../../utils/online-group-add.js';
import { TROFF_SETTING_CLEAR_SEARCH_ON_SELECT } from '../../constants/constants.js';

const ts = () => new Date().toLocaleTimeString();

/** Minimal surface of the detail-view list components for closing details. */
interface DetailViewListElement extends HTMLElement {
  closeDetail?: () => void;
  clearDetailSearch?: () => void;
}

/** Sub-list component rendered for each song-list filter. */
const SUB_LIST_SELECTORS: Record<string, string> = {
  tracks: 't-track-list',
  artists: 't-artist-list',
  genre: 't-genre-list',
  groups: 't-group-list',
};

// Module-level diagnostic listener: registers at module load time to verify
// whether the Esc keydown reaches the window at all. This bypasses any
// component lifecycle issues with connectedCallback registration.
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      console.log('[t-media-parent MODULE] Esc keydown on window', {
        key: event.key,
        target: (event.target as Element | null)?.tagName,
        activeElement: (document.activeElement as Element | null)?.tagName,
      });
    }
  });
}

@customElement('t-media-parent')
export class MediaParent extends LitElement {
  static styles = css`
    :host {
      position: absolute;
      top: -100%;
      left: 0;
      right: 0;
      background-color: var(--tertiary-color);
      color: var(--on-primary-color);
      z-index: 999;
      transition: transform 0.15s ease-in-out;
      height: 100%;
      overflow-y: auto;
      box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
      display: flex;
      flex-direction: column;
    }

    :host([visible]) {
      transform: translateY(100%);
    }

    .sort-dropdown {
      position: absolute;
      top: 100%;
      right: 0;
      background-color: var(--theme-color, #003366);
      border: 1px solid var(--on-theme-color, #ffffff);
      border-radius: 4px;
      margin-top: 4px;
      z-index: 1000;
      min-width: 180px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    }

    .sort-option-item {
      padding: 10px 16px;
      cursor: pointer;
      border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
      font-size: 0.9rem;
      transition: background-color 0.2s ease;
    }

    .sort-option-item:last-child {
      border-bottom: none;
    }

    .sort-option-item:hover {
      background-color: color-mix(in srgb, currentColor 10%, transparent);
    }

    .sort-option-item.active {
      background-color: color-mix(in srgb, currentColor 14%, transparent);
      font-weight: 600;
    }
    .sort-option-item.active:hover {
      background-color: color-mix(in srgb, currentColor 20%, transparent);
    }

    .sort-order-container {
      display: flex;
      gap: 0;
      border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
    }

    .sort-order-container .sort-option-item {
      flex: 1;
      border-bottom: 1px solid var(--list-border-color, rgba(255, 255, 255, 0.1));
      border-right: 1px solid var(--list-border-color, rgba(255, 255, 255, 0.1));
      border-right: 1px solid color-mix(in srgb, currentColor 10%, transparent);
    }

    .sort-order-container .sort-option-item:last-child {
      border-right: none;
    }

    .songs-container {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 0;
    }

    /* A group/artist/genre detail fills this box instead of scrolling with it,
       so its t-list-header stays put and only the rows move. */
    .songs-container.detail-open {
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .songs-container.detail-open > .local-songs-content {
      flex: 1 1 auto;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }

    .songs-container.detail-open > .local-songs-content > * {
      flex: 1 1 auto;
      min-height: 0;
      height: 100%;
    }

    .song-item {
      display: flex;
      align-items: center;
      padding: 12px 16px;
      border-bottom: 1px solid var(--list-border-color, rgba(255, 255, 255, 0.1));
      cursor: pointer;
      transition: background-color 0.2s ease;
    }

    .song-item:hover {
      background-color: color-mix(in srgb, currentColor 10%, transparent);
    }

    .song-item.active {
      background-color: color-mix(in srgb, currentColor 20%, transparent);
    }

    .song-info {
      flex: 1;
      min-width: 0;
    }

    .song-title {
      font-size: 0.95rem;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-bottom: 4px;
    }

    .song-artist {
      font-size: 0.8rem;
      opacity: 0.8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .song-duration {
      font-size: 0.75rem;
      opacity: 0.6;
    }

    /* Hidden file input used for adding songs */
    #fileInput {
      display: none;
    }

    /* Mobile responsive */
    @media (max-width: 768px) {
      .song-item {
        padding: 10px 12px;
      }

      .song-title {
        font-size: 0.9rem;
      }

      .song-artist {
        font-size: 0.75rem;
      }

      .song-duration {
        font-size: 0.7rem;
      }
    }

    /* ── Empty state (no songs, no groups) ── */
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      padding: 32px 24px;
      box-sizing: border-box;
      text-align: center;
    }

    .empty-state-icon {
      display: block;
      margin-bottom: 12px;
      opacity: 0.5;
    }

    .empty-state-title {
      font-size: 1.3rem;
      font-weight: 600;
      margin: 0 0 6px 0;
      color: var(--on-primary-color);
    }

    .empty-state-subtitle {
      font-size: 0.95rem;
      margin: 0 0 28px 0;
      opacity: 0.65;
      color: var(--on-primary-color);
      line-height: 1.5;
    }

    .empty-state-actions {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 12px;
      width: 100%;
      max-width: 280px;
    }

    .empty-action-btn {
      display: flex;
      width: 100%;
      font-size: 1rem;
    }

    .empty-state-sign-in-note {
      font-size: 0.85rem;
      opacity: 0.65;
      color: var(--on-primary-color);
      line-height: 1.5;
      margin: 0;
    }

    .empty-state-auth-busy {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 6px;
      width: 100%;
      font-size: 1rem;
    }

    .empty-state-user-avatar {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      overflow: hidden;
      margin-bottom: 12px;
      background: var(--border-color, #333);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .empty-state-user-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .empty-state-user-avatar t-icon {
      width: 28px;
      height: 28px;
      color: var(--text-color, #000);
    }

    .empty-state-user-name {
      font-size: 1.1rem;
      font-weight: 600;
      margin: 0 0 4px 0;
      color: var(--on-primary-color);
    }

    /* ── No-results state (active search, empty list) ── */
    .no-results {
      padding: 24px 16px;
      text-align: center;
      opacity: 0.7;
    }

    .no-results-text {
      margin-bottom: 12px;
      font-size: 0.9rem;
    }

    /* ── "Not finding it? Add song from device" (active search) ── */
    .add-song-from-device-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 12px var(--container-padding-x);
      cursor: pointer;
      border-top: 1px solid var(--list-border-color);
      color: var(--on-primary-color);
    }

    .add-song-from-device-row:hover {
      background-color: var(--list-hover-bg);
    }

    /* Add choice dropdown menu */
    .add-choice-menu {
      min-width: 180px;
      padding: 4px 0;
    }

    .add-choice-menu t-butt {
      width: 100%;
      text-align: left;
      justify-content: flex-start;
    }

    /* Definite height so t-group-list :host(.managing) { height: 100% }
       resolves against a real box instead of auto (manage-mode split pane). */
    .local-songs-content {
      height: 100%;
    }

    .local-songs-content.hidden-in-online-mode {
      display: none;
    }

    .online-add-back {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px var(--container-padding-x);
      font-size: 0.9rem;
      color: var(--on-gray-out, #666);
    }

    .more-content {
      display: flex;
      flex-direction: column;
      padding: 8px;
      gap: 4px;
    }

    .more-content t-butt {
      width: 100%;
      justify-content: flex-start;
      text-align: left;
    }

    .more-content .header-sort-btn,
    .header-sort-btn {
      width: 100%;
    }

    .more-content .header-sort-btn t-butt,
    .header-sort-btn t-butt {
      width: 100%;
      justify-content: flex-start;
      text-align: left;
    }
  `;

  @property({ type: Boolean, reflect: true }) visible = false;
  @property({ type: String }) currentFilter = 'tracks';
  @property({ type: String }) sortBy = 'playsMonth';
  @property({ type: String }) sortOrder = 'descending';
  @property({ type: Boolean }) showSortDropdown = false;
  @property({ type: String }) groupSortBy = 'name';
  @property({ type: String }) groupSortOrder = 'ascending';
  @property({ type: Boolean }) showGroupSortDropdown = false;
  @property({ type: String }) artistSortBy = 'name';
  @property({ type: String }) artistSortOrder = 'ascending';
  @property({ type: Boolean }) showArtistSortDropdown = false;
  @property({ type: String }) genreSortBy = 'name';
  @property({ type: String }) genreSortOrder = 'ascending';
  @property({ type: Boolean }) showGenreSortDropdown = false;
  @property({ type: String }) serverSortBy: ServerSongSortBy = 'uploaded';
  @property({ type: String }) serverSortOrder: ServerSongSortOrder = 'descending';
  @property({ type: Boolean }) showServerSortDropdown = false;
  @property({ type: String }) searchQuery = '';
  @state() private _onlineAddMode = false;
  @property({ type: Boolean }) isDesktop = false;
  @property({ type: Number }) highlightedIndex = -1;
  @property({ type: Boolean, state: true })
  isSearchFocused = false;
  @property({ type: Array }) private songs: any[] = [];
  @property({ type: Array }) private groups: TroffFirebaseGroupIdentifyer[] = [];
  @property({ type: String }) currentSongKey = '';

  /** Auth state — pushed from v2Script on every onAuthStateChanged. */
  @property({ type: Boolean }) signedIn = false;
  @property({ type: String }) userName = '';
  @property({ type: String }) userPhotoUrl = '';
  /** True while a sign-in/sign-out request is in flight. */
  @property({ type: Boolean }) authBusy = false;

  /** Per-song download progress (songKey → 0-100, or -1 for waiting in queue). */
  private _downloadProgress = new Map<string, number>();

  /**
   * Per-song upload progress (songKey → 0-100) while a share-upload is in
   * flight. A percent of -1 is a clear sentinel: the entry is deleted, so a
   * finished/failed upload drops back to "not tracked".
   */
  private _uploadProgress = new Map<string, number>();

  /**
   * Handle song-upload-progress events. Listens on `document` (registered in
   * connectedCallback, removed in disconnectedCallback) because v2Script
   * dispatches there — the originating element (e.g. t-group-list) can
   * unmount mid-upload, and a detached target would swallow the final -1
   * clear, leaving a stuck "Uploading X%" bar.
   */
  private readonly _handleSongUploadProgress = (e: Event) => {
    const { songKey, percent } = (e as CustomEvent<{ songKey: string; percent: number }>).detail;
    if (percent === -1) {
      this._uploadProgress.delete(songKey);
    } else {
      this._uploadProgress.set(songKey, percent);
    }
    this.requestUpdate();
  };

  /** The group key of the currently open group detail view (empty = not in a group). */
  @property({ type: String, state: true }) private _currentGroupKey = '';
  /** Type of the current detail context ('group' | 'artist' | 'genre' | ''). */
  @property({ type: String, state: true }) private _contextType: 'group' | 'artist' | 'genre' | '' =
    '';
  /** Display name for the context bar. */
  @property({ type: String, state: true }) private _contextName = '';
  /** Color for the context bar. */
  @property({ type: String, state: true }) private _contextColor = '';
  /** Context key (group firebaseGroupDocId/id). */
  private _contextKey = '';
  /** Saved nav state from nDB, applied on first song-list expansion. */
  private _pendingNavState: { tab: string; entity: string } | null = null;
  /** When set, the next file upload will also add songs to this group. */
  private _pendingGroupKey: string | null = null;
  /** Pending scroll-to-active-song timeout — cleared on disconnect so it never fires after teardown. */
  private _scrollActiveSongTimeout: ReturnType<typeof setTimeout> | null = null;
  /** Set once this instance has kicked off the lazy server-song refresh. */
  private _serverSongsRequested = false;
  /** True while the lazy server-song list fetch is in flight. */
  private _serverSongsLoading = false;

  /** Persist the current navigation state (tab + selected entity) to nDB. */
  private _saveNavigationState() {
    let entity = '';
    if (this._contextType === 'group') {
      entity = this._contextKey;
    } else if (this._contextType === 'artist' || this._contextType === 'genre') {
      entity = this._contextName;
    }
    nDB.set('TROFF_SONG_LIST_NAVIGATION_STATE', {
      tab: this.currentFilter,
      selected_entity: entity,
    });
  }

  // Add lifecycle method to load songs
  async connectedCallback() {
    super.connectedCallback();
    this.isDesktop = window.matchMedia('(pointer: fine)').matches;
    await this._loadSongs();
    this._restoreHeaderColorFromSavedState();
    this.currentSongKey = getCurrentSongKey() || '';

    // Apply the saved navigation state on first load (not just on first open)
    // so the song list is pre-positioned in the user's last view. This makes
    // the app-start scroll land in that view instead of the default tracks
    // view.
    if (this._pendingNavState) {
      this._applyNavigationState(this._pendingNavState);
      this._pendingNavState = null;
    }

    // Pre-position the active song on first load so it is already in view the
    // first time the song list is opened.
    this._scrollActiveSongIntoView();
    this.addEventListener('media-selected', (e: any) => {
      this.currentSongKey = e.detail.songKey || '';
      this.visible = false; // close the song list when a song is selected
      this.clearSearchOnSelect();
      this.requestUpdate(); // Force re-render to update active states
    });

    // Handle click on a pending (not yet downloaded) song — start priority download
    this.addEventListener('pending-song-clicked', (e: any) => {
      this._handlePendingSongClick(e.detail.songKey);
    });

    // Per-row upload progress while sharing songs to a Firebase group
    // (document-level so events dispatched on `document` are received).
    document.addEventListener('song-upload-progress', this._handleSongUploadProgress);

    // Listen for group detail open/close to change header controls
    this.addEventListener('group-detail-opened', this._handleGroupDetailOpened);
    this.addEventListener('group-detail-closed', this._handleGroupDetailClosed);
    // Listen for add-song-to-group requests from the group detail header
    this.addEventListener('group-add-song-requested', this._handleGroupAddSongRequested);
    // Listen for artist detail open/close
    this.addEventListener('artist-detail-opened', this._handleArtistDetailOpened);
    this.addEventListener('artist-detail-closed', this._handleContextDetailClosed);
    // Listen for genre detail open/close
    this.addEventListener('genre-detail-opened', this._handleGenreDetailOpened);
    this.addEventListener('genre-detail-closed', this._handleContextDetailClosed);
    // Listen for add-song requests from artist/genre detail headers
    this.addEventListener('add-song-requested', () => this._handleAddSong());
    window.addEventListener('keydown', this._handleGlobalKeydown);
    window.addEventListener('keydown', this._handleGlobalEsc);
  }

  protected firstUpdated() {
    // Read saved nav state but don't apply it yet — wait until the user
    // expands the song list so they arrive at the same place as last time.
    let saved = nDB.get('TROFF_SONG_LIST_NAVIGATION_STATE');

    // Migrate from previous keys (_activeGroup / _activeContext) if present
    if (!saved) {
      const old = nDB.get('_activeGroup') || nDB.get('_activeContext');
      if (old?.type) {
        saved = {
          tab: old.type === 'artist' ? 'artists' : old.type === 'genre' ? 'genre' : 'groups',
          selected_entity: old.key || old.name || '',
        };
        nDB.set('TROFF_SONG_LIST_NAVIGATION_STATE', saved);
        nDB.delete('_activeGroup');
        nDB.delete('_activeContext');
      }
    }

    if (saved?.tab) {
      this._pendingNavState = { tab: saved.tab, entity: saved.selected_entity || '' };
    }
  }

  /** Apply a saved navigation state (tab + entity) after the song list renders. */
  private _applyNavigationState(state: { tab: string; entity: string }) {
    this.currentFilter = state.tab;
    if (!state.entity) return;

    if (state.tab === 'groups') {
      const exists = this.groups.some((g) => {
        const gKey = (g as any).firebaseGroupDocId || String((g as any).id);
        return gKey === state.entity;
      });
      if (exists) {
        void this.updateComplete.then(() => this.openGroupDetail(state.entity));
      }
    } else if (state.tab === 'artists') {
      const exists = this.songs.some(
        (s: any) => (s.artist || 'Unknown').toLowerCase() === state.entity.toLowerCase()
      );
      if (exists) {
        void this.updateComplete.then(() => this.openArtistDetail(state.entity));
      }
    } else if (state.tab === 'genre') {
      const exists = this.songs.some(
        (s: any) => (s.genre || 'Unknown').toLowerCase() === state.entity.toLowerCase()
      );
      if (exists) {
        void this.updateComplete.then(() => this.openGenreDetail(state.entity));
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._scrollActiveSongTimeout !== null) {
      clearTimeout(this._scrollActiveSongTimeout);
      this._scrollActiveSongTimeout = null;
    }
    window.removeEventListener('keydown', this._handleGlobalKeydown);
    window.removeEventListener('keydown', this._handleGlobalEsc);
    document.removeEventListener('song-upload-progress', this._handleSongUploadProgress);
  }

  updated(changedProperties: PropertyValues) {
    if (changedProperties.has('visible') && !this.visible) {
      this._onlineAddMode = false;
      setActiveOnlineGroupAdd(null);
      this.dispatchEvent(
        new CustomEvent('song-list-closed', {
          bubbles: true,
          composed: true,
        })
      );
      // Scroll the active song into view as the panel closes (it is already
      // off-screen by then, so there is no visible jump) so it is pre-positioned
      // for the next time the list opens.
      this._scrollActiveSongIntoView();
    }
    if (changedProperties.has('visible') && this.visible) {
      this.dispatchEvent(
        new CustomEvent('song-list-opened', {
          bubbles: true,
          composed: true,
        })
      );
      if (this._pendingNavState) {
        // First song-list expansion after load — restore saved nav state
        this._applyNavigationState(this._pendingNavState);
        this._pendingNavState = null;
      }
    }
    if (changedProperties.has('searchQuery')) {
      const items = this._getVisibleItems();
      this.highlightedIndex = items.length > 0 ? 0 : -1;
      this._maybeRefreshServerSongs();
    }
  }

  /**
   * Scroll the currently active song into view. This is triggered when the song
   * list closes (and once on app start), not when it opens — by then the panel
   * is off-screen so the scroll is invisible and the list is pre-positioned for
   * the next open. We scroll ONLY the real scroll container (never the
   * document/window) so the slide-down position and any sibling panels stay
   * intact, and the song is simply brought into view rather than forced to the
   * centre.
   */
  private _scrollActiveSongIntoView() {
    void this.updateComplete.then(() => {
      // Wait for the slide-in transition to finish and the sub-list to render.
      // The timeout is tracked so it can be cancelled on disconnect, and the
      // callback bails on a detached element — otherwise the timer outlives
      // the component (and, in tests, the DOM environment itself).
      if (this._scrollActiveSongTimeout !== null) {
        clearTimeout(this._scrollActiveSongTimeout);
      }
      this._scrollActiveSongTimeout = setTimeout(() => {
        this._scrollActiveSongTimeout = null;
        if (!this.isConnected) return;
        const activeMedia = this._findActiveMediaElement();
        if (!activeMedia) return;

        // Find the actual scroll container for the song (it may be
        // .songs-container, an inner list scroller, or the host itself).
        const scroller = this._findScrollContainer(activeMedia);
        if (!scroller) return;

        const containerRect = scroller.getBoundingClientRect();
        const elementRect = activeMedia.getBoundingClientRect();

        // Already fully visible → leave it (avoids needless motion).
        if (elementRect.top >= containerRect.top && elementRect.bottom <= containerRect.bottom) {
          return;
        }

        // When the scroller is the host itself, the sticky list header
        // overlaps the scroll area, so keep the active song clear of it.
        const headerOffset =
          scroller === this
            ? (this.shadowRoot?.querySelector<HTMLElement>('t-list-header')?.offsetHeight ?? 0)
            : 0;

        let target: number;
        if (elementRect.top < containerRect.top) {
          // Above the viewport → align just below the sticky header.
          target = scroller.scrollTop + (elementRect.top - containerRect.top) - headerOffset;
        } else {
          // Below the viewport → align to the bottom edge.
          target = scroller.scrollTop + (elementRect.bottom - containerRect.bottom);
        }
        target = Math.max(0, target);
        scroller.scrollTo({ top: target, behavior: 'instant' });
      }, 350);
    });
  }

  /**
   * Walk up from `start` to the nearest scrollable ancestor that lives inside
   * this panel. We deliberately stop at `this` so we never return the
   * document/window as a scroll target. Shadow boundaries are crossed via the
   * host element (a node's `parentElement` is null at the top of a shadow root).
   */
  private _findScrollContainer(start: HTMLElement): HTMLElement | null {
    let node: HTMLElement | null = start;
    while (node) {
      if (this._isScrollable(node)) return node;
      if (node === this) return null;
      const parent: HTMLElement | null = node.parentElement;
      if (parent) {
        node = parent;
      } else {
        const root = node.getRootNode();
        node = root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
      }
    }
    return null;
  }

  private _isScrollable(el: HTMLElement): boolean {
    if (typeof getComputedStyle === 'undefined') return false;
    const overflowY = getComputedStyle(el).overflowY;
    return (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight;
  }

  /**
   * Traverse shadow DOM boundaries to find the active `t-media` element
   * inside whichever sub-list is currently rendered.
   */
  private _findActiveMediaElement(): HTMLElement | null {
    const listSelector = SUB_LIST_SELECTORS[this.currentFilter];
    if (!listSelector) return null;

    const listEl = this.shadowRoot?.querySelector<HTMLElement>(listSelector);
    if (!listEl?.shadowRoot) return null;

    // In a detail view the active song is a `t-media[active]` row. In a list
    // view (tracks/artists/genres/groups collapsed) the related item is marked
    // with `data-current-song` (e.g. the artist/genre/group that contains the
    // currently selected song).
    return (
      listEl.shadowRoot.querySelector<HTMLElement>('t-media[active]') ??
      listEl.shadowRoot.querySelector<HTMLElement>('[data-current-song]')
    );
  }

  // Ctrl/Cmd+F opens the song view and focuses the search input.
  // Esc clears the search input — handled here (not on the <t-input> keydown)
  // because in some browsers the Esc keydown does not cross the shadow DOM
  // boundary to the host element, but the window listener always fires.
  private _handleGlobalKeydown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() !== 'f') return;
      event.preventDefault();
      if (!this.visible) {
        this.visible = true;
      }
      void this.updateComplete.then(() => {
        const tInput = this._getSearchInput();
        if (!tInput) return;
        tInput.focus();
        if (this.searchQuery || tInput.value) {
          tInput.select();
        }
      });
      return;
    }
    if (event.key === 'Escape' && this.isSearchFocused) {
      log.d('Esc pressed in search input');
      event.preventDefault();
      const hadQuery = this.searchQuery !== '';
      this.searchQuery = '';
      this._blurSearchInput();
      if (hadQuery) {
        // This press only clears the search — stop the global Esc handler
        // from also closing the song list on the same press.
        event.stopImmediatePropagation();
      }
    }
  };

  // Dedicated global Esc handler — blurs any active field. Separate from
  // _handleGlobalKeydown (which also handles Ctrl+F and search-specific Esc
  // behavior) so we can verify it fires independently.
  private _handleGlobalEsc = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    console.log('[t-media-parent] Global Esc handler fired', {
      key: event.key,
      activeElement: document.activeElement?.tagName,
      activeElementId: (document.activeElement as HTMLElement)?.id,
    });
    const activeElement = document.activeElement as HTMLElement | null;
    if (activeElement && activeElement !== document.body) {
      activeElement.blur();
    }
    // Esc closes the song list. When the search had a query, the keydown
    // handler above already consumed this press (clear only) and stopped
    // propagation, so reaching here means it is safe to close.
    if (this.visible) {
      this.visible = false;
    }
  };

  // Add method to load songs
  private async _loadSongs() {
    try {
      this.songs = await LocalSongDataService.getAllSongsWithDownloadStatus();

      // Load groups from localStorage
      const songLists = nDB.get('aoSongLists') || [];
      this.groups = songLists;

      // If the currently open group no longer exists (e.g. it was deleted),
      // leave its detail view so the groups list header reappears.
      if (this._currentGroupKey) {
        const stillExists = songLists.some((g: any) => {
          const gKey = (g as any).firebaseGroupDocId || String((g as any).id);
          return gKey === this._currentGroupKey;
        });
        if (!stillExists) {
          this._closeOpenDetailViews();
        }
      }

      const downloaded = this.songs.filter((s: any) => s.downloaded === true);
      const pending = this.songs.filter((s: any) => s.downloaded === false);
      console.log(
        `${ts()} [t-media-parent] _loadSongs: ${this.songs.length} total songs → ` +
          `${downloaded.length} downloaded, ${pending.length} pending download`
      );
      for (const s of pending) {
        console.log(
          `${ts()} [t-media-parent]   ⏳ pending: "${(s as any).title || (s as any).songKey}" (fileUrl: ${(s as any).fileUrl ? 'yes' : 'no'})`
        );
      }

      this.requestUpdate();

      // Kick off background downloads for pending songs (non-blocking)
      this._downloadPendingSongs();
    } catch (error) {
      console.error('Failed to load songs and groups:', error);
      this.songs = [];
      this.groups = [];
    }
  }

  /**
   * Download songs that are in groups but not yet in the local cache.
   * Runs in the background — does not block rendering.
   * Uses ReadableStream to track byte-level download progress per song.
   */
  private _downloadPendingSongs() {
    const pending = this.songs.filter((s: any) => s.downloaded === false && s.fileUrl);
    if (pending.length === 0) {
      console.log(`${ts()} [t-media-parent] _downloadPendingSongs: nothing to download`);
      return;
    }

    console.log(
      `${ts()} [t-media-parent] _downloadPendingSongs: starting download of ${pending.length} song(s)`
    );
    const downloadNext = async (index: number): Promise<void> => {
      if (index >= pending.length) return;
      const song = pending[index] as any;
      await this._downloadSong(song);
      // Continue to next song
      await downloadNext(index + 1);
    };

    // Start but don't await — fire and forget
    downloadNext(0).catch(() => {
      /* intentionally ignored */
    });
  }

  /**
   * Download a single song with byte-level progress tracking.
   * Updates _downloadProgress map and re-renders the track list as bytes arrive.
   */
  private async _downloadSong(song: any): Promise<boolean> {
    const songKey = song.songKey as string;
    const fileUrl = song.fileUrl as string;
    if (!fileUrl) return false;

    // Mark as waiting in queue if another song is currently downloading
    if (!this._downloadProgress.has(songKey)) {
      this._downloadProgress.set(songKey, -1);
      this.requestUpdate();
    }

    console.log(`${ts()} [t-media-parent] ⬇️  downloading: "${song.title || songKey}"`);
    try {
      let response: Response = await fetch(fileUrl);
      if (!response.ok && (response.status === 401 || response.status === 403)) {
        const staleUrl: string = fileUrl;
        const staleStatus: number = response.status;
        const songTitle: string = song.title || songKey;
        let freshUrl: string = staleUrl;
        try {
          const { getStorageHandle } = await import('../../utils/firebase-getter.js');
          const storageHandle = await getStorageHandle();
          const mintedUrl: string = await storageHandle.getFreshDownloadUrl(staleUrl);
          if (mintedUrl) {
            freshUrl = mintedUrl;
          }
        } catch {
          // Fall through — still retry once with the stale URL below.
        }
        if (freshUrl !== staleUrl) {
          song.fileUrl = freshUrl;
        }
        let retryResponse: Response;
        try {
          retryResponse = await fetch(freshUrl);
        } catch (retryErr) {
          console.warn(
            `${ts()} [t-media-parent] ❌ download retry error: "${songTitle}"`,
            retryErr
          );
          this._downloadProgress.delete(songKey);
          this.requestUpdate();
          const { showToast } = await import('../../utils/notification.js');
          showToast(
            `Could not download "${songTitle}" (${staleStatus}). The link may have expired.`,
            'error'
          );
          return false;
        }
        if (!retryResponse.ok) {
          console.warn(
            `${ts()} [t-media-parent] ❌ download retry failed (${retryResponse.status}): "${songTitle}"`
          );
          this._downloadProgress.delete(songKey);
          this.requestUpdate();
          const { showToast } = await import('../../utils/notification.js');
          showToast(
            `Could not download "${songTitle}" (${retryResponse.status}). The link may have expired.`,
            'error'
          );
          return false;
        }
        response = retryResponse;
      } else if (!response.ok) {
        console.warn(
          `${ts()} [t-media-parent] ❌ download failed (${response.status}): "${song.title || songKey}"`
        );
        this._downloadProgress.delete(songKey);
        this.requestUpdate();
        return false;
      }

      // Use Content-Length for total bytes if available
      const contentLength = Number(response.headers.get('Content-Length')) || 0;
      const reader = response.body?.getReader();
      if (!reader || contentLength === 0) {
        // No stream or no Content-Length — store without progress tracking
        const cache = await caches.open('songCache-v1.0');
        await cache.put(songKey, response.clone());
        await reader?.cancel();
      } else {
        // Read with byte-level progress
        let received = 0;
        const chunks: Uint8Array[] = [];
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          const pct = Math.round((received / contentLength) * 100);
          this._downloadProgress.set(songKey, pct);
          // Throttle re-renders to ~4 per second
          if (pct % 25 === 0 || pct >= 95) {
            this.requestUpdate();
          }
        }
        // Combine chunks and store in cache
        const blob = new Blob(chunks as unknown as BlobPart[]);
        const cacheResponse = new Response(blob, {
          headers: response.headers,
        });
        const cache = await caches.open('songCache-v1.0');
        await cache.put(songKey, cacheResponse);
      }

      // Extract album art from the freshly cached file's ID3 tags.
      await extractAlbumArt(songKey);

      // Mark as downloaded
      song.downloaded = true;
      this._downloadProgress.delete(songKey);
      console.log(`${ts()} [t-media-parent] ✅ downloaded: "${song.title || songKey}"`);
      this.requestUpdate();
      return true;
    } catch (err) {
      console.warn(`${ts()} [t-media-parent] ❌ download error: "${song.title || songKey}"`, err);
      this._downloadProgress.delete(songKey);
      this.requestUpdate();
      return false;
    }
  }

  /**
   * Handle click on a pending (not yet downloaded) song.
   * Starts a priority download of that specific song, then auto-loads it.
   */
  private async _handlePendingSongClick(songKey: string): Promise<void> {
    const song = this.songs.find((s: any) => s.songKey === songKey) as any;
    if (!song || !song.fileUrl) {
      const { showToast } = await import('../../utils/notification.js');
      showToast(`"${songKey}" is not available for download.`, 'error');
      return;
    }

    // If already being downloaded (progress >= 0), just inform the user
    const currentProgress = this._downloadProgress.get(songKey);
    if (currentProgress !== undefined && currentProgress >= 0) {
      const { showToast } = await import('../../utils/notification.js');
      showToast(`Downloading "${song.title || songKey}"... (${currentProgress}%)`, 'info', 2000);
      return;
    }

    const { showToast } = await import('../../utils/notification.js');
    showToast(`Downloading "${song.title || songKey}"...`, 'info', 2000);

    // Download this song now (skips the queue)
    const success = await this._downloadSong(song);
    if (success) {
      // Auto-load the song into the player
      this.currentSongKey = songKey;
      this.visible = false;
      this.requestUpdate();
      // Dispatch media-selected so v2Script loads the song
      this.dispatchEvent(
        new CustomEvent('media-selected', {
          detail: { songKey },
          bubbles: true,
          composed: true,
        })
      );
    }
  }

  /**
   * Get the download progress for a song (for passing to t-media).
   * Returns -1 for waiting in queue, 0-100 for actively downloading,
   * or -2 if not being tracked (already downloaded or not pending).
   */
  getDownloadProgress(songKey: string): number {
    return this._downloadProgress.has(songKey) ? (this._downloadProgress.get(songKey) ?? -1) : -2;
  }

  /**
   * Convert the download progress Map to a plain object for passing to child components.
   */
  private _getDownloadProgressMap(): Record<string, number> {
    const obj: Record<string, number> = {};
    this._downloadProgress.forEach((val, key) => {
      obj[key] = val;
    });
    return obj;
  }

  /**
   * Get the upload progress for a song (for passing to t-media).
   * Returns 0-100 while uploading, or -2 if not tracked — a -1 clear
   * removes the entry (upload finished/failed), so it reports -2 again
   * (mirrors getDownloadProgress).
   */
  getUploadProgress(songKey: string): number {
    return this._uploadProgress.has(songKey) ? (this._uploadProgress.get(songKey) ?? -1) : -2;
  }

  /**
   * Convert the upload progress Map to a plain object for passing to child components.
   */
  private _getUploadProgressMap(): Record<string, number> {
    const obj: Record<string, number> = {};
    this._uploadProgress.forEach((val, key) => {
      obj[key] = val;
    });
    return obj;
  }

  /**
   * Public wrapper to reload the song list after external changes (e.g., hash download).
   */
  async reloadSongs(): Promise<void> {
    await this._loadSongs();
  }

  private _getSortedSongs(songs: any[]): any[] {
    const sorted = [...songs];
    sorted.sort((a, b) => {
      let aVal: any = a[this.sortBy as keyof typeof a];
      let bVal: any = b[this.sortBy as keyof typeof b];

      // Handle tempo parsing (extract number from 'XXX BPM' format)
      if (this.sortBy === 'tempo') {
        aVal = parseInt(String(aVal).split(' ')[0], 10);
        bVal = parseInt(String(bVal).split(' ')[0], 10);
      }

      // Handle string comparisons (case-insensitive)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      // Compare values
      let comparison = 0;
      if (aVal < bVal) comparison = -1;
      if (aVal > bVal) comparison = 1;

      // Reverse if descending
      return this.sortOrder === 'descending' ? -comparison : comparison;
    });
    return sorted;
  }

  private _getVisibleTracks(): TrackLike[] {
    return this._getSortedSongs(filterTracks(this.songs, this.searchQuery));
  }

  private _getVisibleArtists(): any[] {
    return filterArtists(this._getSortedArtists(this.songs), this.searchQuery);
  }

  private _getVisibleGenres(): any[] {
    return filterGenres(this._getSortedGenres(this.songs), this.searchQuery);
  }

  private _getVisibleGroups(): any[] {
    return this._getSortedGroups(
      filterGroups(this.groups, this.searchQuery).map((group) => ({
        ...group,
        tracks: this.songs.filter((song) =>
          (group as any).songs?.some(
            (gs: any) => gs.fullPath === song.songKey || gs.galleryId === song.songKey
          )
        ),
      }))
    );
  }

  /** Return the visible items for the current filter. */
  private _getVisibleItems(): any[] {
    switch (this.currentFilter) {
      case 'tracks':
        return this._getVisibleTracks();
      case 'artists':
        return this._getVisibleArtists();
      case 'genre':
        return this._getVisibleGenres();
      case 'groups':
        return this._getVisibleGroups();
      default:
        return [];
    }
  }

  private _handleFilterChanged(event: CustomEvent) {
    this.currentFilter = event.detail.filter;
    this._onlineAddMode = false;
    setActiveOnlineGroupAdd(null);
    this.searchQuery = '';
    this._closeOpenDetailViews();
    this._clearContext();
    this._saveNavigationState();
    this._dispatchHeaderColor();
  }

  private _handleFooterSwipeUp() {
    if (this.visible) this.visible = false;
  }

  /** Close any open detail view in the mounted list components. */
  private _closeOpenDetailViews() {
    this.shadowRoot?.querySelector<DetailViewListElement>('t-group-list')?.closeDetail?.();
    this.shadowRoot?.querySelector<DetailViewListElement>('t-artist-list')?.closeDetail?.();
    this.shadowRoot?.querySelector<DetailViewListElement>('t-genre-list')?.closeDetail?.();
  }

  private _handleToggleSortDropdown() {
    this.showSortDropdown = !this.showSortDropdown;
  }

  private _handleSortDropdownToggled(event: CustomEvent) {
    this.showSortDropdown = event.detail.open;
  }

  private _handleSortOption(option: string) {
    this.sortBy = option;
  }

  private _handleSortOrder(order: 'ascending' | 'descending') {
    this.sortOrder = order;
  }

  /** Open a group's detail view in the group-list, if present. */
  public openGroupDetail(groupKey: string) {
    const groupList = this.shadowRoot?.querySelector('t-group-list') as any;
    if (groupList && typeof groupList.openGroup === 'function') {
      groupList.openGroup(groupKey);
    }
  }

  /** Open an artist's detail view in the artist-list, if present. */
  public openArtistDetail(artist: string) {
    const artistList = this.shadowRoot?.querySelector('t-artist-list') as any;
    if (artistList && typeof artistList.openArtist === 'function') {
      artistList.openArtist(artist);
    }
  }

  /** Open a genre's detail view in the genre-list, if present. */
  public openGenreDetail(genre: string) {
    const genreList = this.shadowRoot?.querySelector('t-genre-list') as any;
    if (genreList && typeof genreList.openGenre === 'function') {
      genreList.openGenre(genre);
    }
  }

  private _handleAddSong() {
    const input = this.shadowRoot?.getElementById('fileInput') as HTMLInputElement | null;
    if (input) {
      input.click();
    }
  }

  private _chooseAddOption(option: 'online' | 'device') {
    // Close the dropdown (the specific add choice one)
    const dd = this.shadowRoot?.querySelector('t-dropdown-button.add-choice') as any;
    if (dd) dd.open = false;

    if (option === 'device') {
      this._handleAddSong();
    } else {
      this._onlineAddMode = true;
      setActiveOnlineGroupAdd(
        this._currentGroupKey || (this._contextType === 'group' ? this._contextKey : '') || null
      );
      this.searchQuery = '';
      this._maybeRefreshServerSongs();
      this.requestUpdate();
    }
  }

  private _exitOnlineAddMode() {
    this._onlineAddMode = false;
    setActiveOnlineGroupAdd(null);
    this.requestUpdate();
  }

  private _handleSignIn() {
    this.dispatchEvent(
      new CustomEvent('sign-in-requested', {
        detail: { action: 'sign-in' },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _handleAddGroup() {
    this.dispatchEvent(
      new CustomEvent('group-create-requested', {
        bubbles: true,
        composed: true,
      })
    );
  }

  /** Handle add-song-to-group request from t-group-list detail-header. */
  private _handleGroupAddSongRequested(event: Event) {
    const detail = (event as CustomEvent<{ groupKey?: string }>).detail;
    this._pendingGroupKey = detail?.groupKey || this._currentGroupKey;
    this._handleAddSong();
  }

  /** Return black or white text colour depending on background luminance. */
  private _contrastColor(bg: string | undefined): string {
    const cssBg = bg ? getBgColor(bg).color || bg : '';
    if (!cssBg) return 'inherit';
    const hex = cssBg.replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.55 ? '#111111' : '#ffffff';
  }

  /** Dispatch the group colour to the parent so it can tint the <t-header>. */
  private _dispatchHeaderColor() {
    const color = this._contextType === 'group' ? this._contextColor : '';
    this.dispatchEvent(
      new CustomEvent('group-header-color', {
        detail: { color },
        bubbles: true,
        composed: true,
      })
    );
  }

  /**
   * Restore the header colour for the group saved in nDB so a reload keeps
   * the tinted header without the user re-expanding the song list. This only
   * dispatches the colour — the group detail still opens only on user action
   * (see updated()).
   */
  private _restoreHeaderColorFromSavedState() {
    const saved = nDB.get('TROFF_SONG_LIST_NAVIGATION_STATE');
    if (!saved || saved.tab !== 'groups' || !saved.selected_entity) return;
    const group = this.groups.find((g) => {
      const gKey = g.firebaseGroupDocId || String(g.id);
      return gKey === saved.selected_entity;
    });
    if (!group?.color) return;
    const color = getBgColor(group.color).color || group.color;
    this.dispatchEvent(
      new CustomEvent('group-header-color', {
        detail: { color },
        bubbles: true,
        composed: true,
      })
    );
  }

  /** Listen for group detail open/close events from the group-list. */
  private _handleGroupDetailOpened(event: Event) {
    const detail = (event as CustomEvent<{ groupKey?: string }>).detail;
    const key = detail?.groupKey || '';
    this._currentGroupKey = key;
    this.searchQuery = '';

    if (key) {
      const group = this.groups.find((g) => {
        const gKey = (g as any).firebaseGroupDocId || String((g as any).id);
        return gKey === key;
      }) as any;
      this._contextType = 'group';
      this._contextKey = key;
      this._contextName = group?.name || '';
      this._contextColor = group?.color ? getBgColor(group.color).color || group.color : '';
    } else {
      this._clearContext();
    }
    this._saveNavigationState();
    this._dispatchHeaderColor();
  }

  private _handleGroupDetailClosed() {
    this._currentGroupKey = '';
    this._clearContext();
    this._saveNavigationState();
    this._dispatchHeaderColor();
  }

  /** Listen for artist detail open/close. */
  private _handleArtistDetailOpened(event: Event) {
    const detail = (event as CustomEvent<{ artist?: string }>).detail;
    const artist = detail?.artist || '';
    this.searchQuery = '';
    if (artist) {
      this._contextType = 'artist';
      this._contextKey = artist;
      this._contextName = artist;
      this._contextColor = '';
    }
    this._saveNavigationState();
    // Not dispatching header colour for non‑group contexts
  }

  /** Listen for genre detail open/close. */
  private _handleGenreDetailOpened(event: Event) {
    const detail = (event as CustomEvent<{ genre?: string }>).detail;
    const genre = detail?.genre || '';
    this.searchQuery = '';
    if (genre) {
      this._contextType = 'genre';
      this._contextKey = genre;
      this._contextName = genre;
      this._contextColor = '';
    }
    this._saveNavigationState();
    // Not dispatching header colour for non‑group contexts
  }

  /** Shared handler for artist/genre closed — clears the context. */
  private _handleContextDetailClosed() {
    this._clearContext();
    this._saveNavigationState();
    // Artist/genre close always clears the group colour too.
    this._dispatchHeaderColor();
  }

  /** Clear the current context. */
  private _clearContext() {
    this._currentGroupKey = '';
    this._contextType = '';
    this._contextKey = '';
    this._contextName = '';
    this._contextColor = '';
  }

  /** Navigate to the persisted active context. */
  private _goToActiveContext() {
    if (!this._contextType) return;
    if (this._contextType === 'group') {
      this.currentFilter = 'groups';
      void this.updateComplete.then(() => {
        this.openGroupDetail(this._contextKey);
      });
    } else if (this._contextType === 'artist') {
      this.currentFilter = 'artists';
      void this.updateComplete.then(() => {
        this.openArtistDetail(this._contextName);
      });
    } else if (this._contextType === 'genre') {
      this.currentFilter = 'genre';
      void this.updateComplete.then(() => {
        this.openGenreDetail(this._contextName);
      });
    }
  }

  private async _handleFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;

    const addedKeys: string[] = [];
    const groupKey = this._pendingGroupKey; // capture before reset

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!this._isSupportedFileType(file)) {
        console.warn(`Skipping unsupported file: ${file.name} (type: ${file.type})`);
        continue;
      }
      try {
        const songKey = toSongKey(file.name);
        await this._saveFileToCache(file, songKey);
        await this._createSongEntry(file, songKey);
        addedKeys.push(songKey);
      } catch (err) {
        console.error(`Failed to add file "${file.name}":`, err);
      }
    }

    // Reset the input so the same files can be picked again
    input.value = '';

    // Refresh the song list to include the newly added songs
    await this._loadSongs();

    if (addedKeys.length === 0) {
      if (groupKey) {
        this._pendingGroupKey = null;
      }
      return;
    }

    // Select the first added song so it loads in the player.
    const selectedKey = addedKeys[0];
    this.currentSongKey = selectedKey;
    this.dispatchEvent(
      new CustomEvent('media-selected', {
        detail: { songKey: selectedKey },
        bubbles: true,
        composed: true,
      })
    );

    // If we were inside a group, add the new songs to the group
    if (groupKey) {
      this._pendingGroupKey = null;
      for (const songKey of addedKeys) {
        this.dispatchEvent(
          new CustomEvent('group-song-added', {
            detail: { groupKey, songKey, title: songKey },
            bubbles: true,
            composed: true,
          })
        );
      }
      return;
    }

    // A group is selected but the add came from the generic "+" button —
    // ask whether the new song(s) should be added to that group.
    const activeGroupKey =
      this._currentGroupKey || (this._contextType === 'group' ? this._contextKey : '');
    if (activeGroupKey) {
      this.dispatchEvent(
        new CustomEvent('group-add-songs-prompt', {
          detail: { groupKey: activeGroupKey, songKeys: addedKeys, songKey: selectedKey },
          bubbles: true,
          composed: true,
        })
      );
      const message =
        addedKeys.length === 1
          ? `Add "${addedKeys[0]}" to the selected group?`
          : `Add ${addedKeys.length} songs (${addedKeys.join(', ')}) to the selected group?`;
      let confirmed = false;
      try {
        confirmed =
          typeof window !== 'undefined' && typeof window.confirm === 'function'
            ? window.confirm(message)
            : false;
      } catch {
        confirmed = false;
      }
      if (confirmed) {
        for (const songKey of addedKeys) {
          this.dispatchEvent(
            new CustomEvent('group-song-added', {
              detail: { groupKey: activeGroupKey, songKey, title: songKey },
              bubbles: true,
              composed: true,
            })
          );
        }
      }
    }
  }

  /**
   * Check whether the given file is a supported type (audio, video, or image).
   * Falls back to extension-based check when the browser does not provide a MIME type.
   */
  private _isSupportedFileType(file: File): boolean {
    if (file.type) {
      return /^(audio|video|image)\//.test(file.type);
    }
    // No MIME type provided — check by file extension
    const ext = file.name.split('.').pop()?.toLowerCase();
    const supportedExtensions = [
      'mp3',
      'm4a',
      'wav',
      'ogg',
      'mp4',
      'webm',
      'avi',
      'mov',
      'wmv',
      'flv',
      '3gp',
      'mpeg',
      'png',
      'jpg',
      'jpeg',
      'gif',
      'webp',
      'bmp',
    ];
    return ext ? supportedExtensions.includes(ext) : false;
  }

  /**
   * Save the raw file to the Cache Storage API so it can be played offline.
   */
  private async _saveFileToCache(file: File, songKey: string): Promise<void> {
    const cache = await caches.open('songCache-v1.0');
    const response = new Response(file, {
      status: 200,
      statusText: 'OK',
    });
    await cache.put(songKey, response);
  }

  /**
   * Create or update the song metadata entry in nDB (localStorage).
   * When the song already exists we only mark it as added-from-device.
   */
  private async _createSongEntry(file: File, songKey: string): Promise<void> {
    const existing = nDB.get(songKey);

    if (!existing) {
      nDB.set(songKey, await createNewSongEntry(file, songKey));
    } else {
      nDB.setOnSong(songKey, ['localInformation', 'addedFromThisDevice'], true);
    }
  }

  /**
   * Fetch the server song list lazily: on the first non-empty search query,
   * and only once per session (refreshServerSongList has its own module-level
   * guard, so later calls — including other MediaParent instances — reuse the
   * fetched list instead of hitting Firebase again).
   */
  private _maybeRefreshServerSongs() {
    if (this._serverSongsRequested) return;
    // Allow empty query when explicitly entering "search online" mode (to show full unfiltered server list).
    // Normal search still requires non-empty query to avoid unnecessary fetches.
    if (this.searchQuery.trim() === '' && !this._onlineAddMode) return;
    this._serverSongsRequested = true;
    this._serverSongsLoading = true;
    this.requestUpdate();
    refreshServerSongList()
      .catch((error: unknown) => {
        log.w('Could not refresh the server song list', error);
      })
      .finally(() => {
        this._serverSongsLoading = false;
        this.requestUpdate();
      });
  }

  private _handleSearchInput(event: Event) {
    // <t-input> dispatches a custom 'input' event with detail = { value, event }
    // AND the original native 'input' event also bubbles out of its shadow DOM.
    // Only react to the custom event (identified by detail being an object with
    // a string `value`); ignore the native InputEvent (detail is a number).
    const detail = (event as CustomEvent).detail;
    if (typeof detail?.value === 'string') {
      this.searchQuery = detail.value;
    }
    const items = this._getVisibleItems();
    this.highlightedIndex = items.length > 0 ? 0 : -1;
  }

  private _handleSearchKeydown(event: Event) {
    // t-header-actions dispatches a CustomEvent with { key, originalEvent }.
    const detail = (event as CustomEvent).detail;
    const key: string | undefined = detail?.key;
    const originalEvent = detail?.originalEvent as KeyboardEvent | undefined;
    if (!key) return;

    // Enter should always load the currently highlighted search result,
    // even on devices where pointer detection is not "fine".
    if (key === 'Enter') {
      originalEvent?.preventDefault();
      const items = this._getVisibleItems();
      const item = items[this.highlightedIndex];
      if (!item) return;
      switch (this.currentFilter) {
        case 'tracks':
          this._selectTrackForEnter(item);
          break;
        case 'artists':
          this.openArtistDetail((item as any).name);
          break;
        case 'genre':
          this.openGenreDetail((item as any).name);
          break;
        case 'groups': {
          const gKey = (item as any).firebaseGroupDocId || String((item as any).id);
          this.openGroupDetail(gKey);
          break;
        }
      }
      return;
    }

    if (!this.isDesktop) return;

    switch (key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        originalEvent?.preventDefault();
        const items = this._getVisibleItems();
        if (items.length === 0) return;
        const max = items.length - 1;
        if (this.highlightedIndex === -1) {
          this.highlightedIndex = key === 'ArrowDown' ? 0 : max;
        } else {
          const next = this.highlightedIndex + (key === 'ArrowDown' ? 1 : -1);
          this.highlightedIndex = Math.max(0, Math.min(max, next));
        }
        break;
      }
      default:
        break;
    }
  }

  private _handleSearchFocus = (): void => {
    this.isSearchFocused = true;
  };

  private _handleSearchBlur = (): void => {
    this.isSearchFocused = false;
  };

  /**
   * Find the search <t-input> that is visible in the current view.
   *
   * List view: t-media-parent → shadow DOM → t-list-header → light DOM (slot)
   *            → t-header-actions → shadow DOM → t-input.search-input
   *
   * Detail view (the list header is hidden): t-media-parent → shadow DOM
   *            → t-*-list → shadow DOM → t-list-header → light DOM (slot)
   *            → t-header-actions → shadow DOM → t-input.search-input
   *
   * Pass `includeDetailView = false` to look in the list header only (used by
   * the Esc handler, whose behaviour stays header-only).
   */
  private _getSearchInput(includeDetailView = true): TInput | null {
    const listHeader = this.shadowRoot?.querySelector<HTMLElement>('t-list-header');
    const headerActions = listHeader?.querySelector<HTMLElement>('t-header-actions');
    const actions =
      headerActions ?? (includeDetailView ? this._getDetailHeaderActions() : null);
    return actions?.shadowRoot?.querySelector<TInput>('t-input.search-input') ?? null;
  }

  /** The `t-header-actions` of the mounted sub-list's detail header, if any. */
  private _getDetailHeaderActions(): HTMLElement | null {
    const listSelector = SUB_LIST_SELECTORS[this.currentFilter];
    if (!listSelector) return null;
    const subList = this.shadowRoot?.querySelector<HTMLElement>(listSelector);
    const detailHeader = subList?.shadowRoot?.querySelector<HTMLElement>('t-list-header');
    return detailHeader?.querySelector<HTMLElement>('t-header-actions') ?? null;
  }

  private _blurSearchInput() {
    const tInput = this._getSearchInput(false);
    const innerInput = tInput?.shadowRoot?.querySelector<HTMLInputElement>('input');
    innerInput?.blur();
  }

  /** Clear the search query (used by the no-results clear button). */
  private _clearSearch() {
    this.searchQuery = '';
  }

  /**
   * Clear the active search field(s) when a song is selected, unless the user
   * disabled "Clear search on select" in Advanced Settings. This covers both
   * the main list search and the detail-view track search (artist/genre/group).
   *
   * Called from the `media-selected` handler (local song clicks) and by
   * v2Script after a server-link selection (download / import / merge / keep).
   */
  public clearSearchOnSelect() {
    if (nDB.get(TROFF_SETTING_CLEAR_SEARCH_ON_SELECT) === false) return;
    if (this.searchQuery) this.searchQuery = '';
    const listSelector = SUB_LIST_SELECTORS[this.currentFilter];
    if (!listSelector) return;
    this.shadowRoot
      ?.querySelector<DetailViewListElement>(listSelector)
      ?.clearDetailSearch?.();
  }

  private _selectTrackForEnter(track: any) {
    if (!track) return;
    this.dispatchEvent(
      new CustomEvent('media-selected', {
        detail: {
          title: track.title,
          artist: track.artist,
          album: track.album,
          genre: track.genre,
          year: track.year,
          comment: track.comment,
          duration: track.duration,
          rating: track.rating,
          tempo: track.tempo,
          playsMonth: track.playsMonth,
          playsTotal: track.playsTotal,
          albumArt: track.albumArt,
          songKey: track.songKey,
        },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _renderSortDropdown() {
    return html`
      <div class="sort-order-container">
        <div
          class="sort-option-item ${this.sortOrder === 'ascending' ? 'active' : ''}"
          @click=${() => this._handleSortOrder('ascending')}
        >
          Ascending
        </div>
        <div
          class="sort-option-item ${this.sortOrder === 'descending' ? 'active' : ''}"
          @click=${() => this._handleSortOrder('descending')}
        >
          Descending
        </div>
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'title' ? 'active' : ''}"
        @click=${() => this._handleSortOption('title')}
      >
        By Title
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'artist' ? 'active' : ''}"
        @click=${() => this._handleSortOption('artist')}
      >
        By Artist
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'album' ? 'active' : ''}"
        @click=${() => this._handleSortOption('album')}
      >
        By Album
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'genre' ? 'active' : ''}"
        @click=${() => this._handleSortOption('genre')}
      >
        By Genre
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'rating' ? 'active' : ''}"
        @click=${() => this._handleSortOption('rating')}
      >
        By Rating
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'tempo' ? 'active' : ''}"
        @click=${() => this._handleSortOption('tempo')}
      >
        By Tempo
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'playsMonth' ? 'active' : ''}"
        @click=${() => this._handleSortOption('playsMonth')}
      >
        By Plays (Month)
      </div>
      <div
        class="sort-option-item ${this.sortBy === 'playsTotal' ? 'active' : ''}"
        @click=${() => this._handleSortOption('playsTotal')}
      >
        By Plays (Total)
      </div>
    `;
  }

  private _handleGroupSortDropdownToggled(event: CustomEvent) {
    this.showGroupSortDropdown = event.detail.open;
  }

  private _handleGroupSortOption(option: string) {
    this.groupSortBy = option;
  }

  private _handleGroupSortOrder(order: 'ascending' | 'descending') {
    this.groupSortOrder = order;
  }

  private _getSortedGroups(groups: any[]): any[] {
    const sorted = [...groups];
    sorted.sort((a, b) => {
      let aVal: any = a[this.groupSortBy as keyof typeof a];
      let bVal: any = b[this.groupSortBy as keyof typeof b];

      // Handle array length (for track count)
      if (Array.isArray(aVal) && Array.isArray(bVal)) {
        aVal = aVal.length;
        bVal = bVal.length;
      }

      // Handle string comparisons (case-insensitive)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      // Compare values
      let comparison = 0;
      if (aVal < bVal) comparison = -1;
      if (aVal > bVal) comparison = 1;

      // Reverse if descending
      return this.groupSortOrder === 'descending' ? -comparison : comparison;
    });
    return sorted;
  }

  private _renderGroupSortDropdown() {
    return html`
      <div class="sort-order-container">
        <div
          class="sort-option-item ${this.groupSortOrder === 'ascending' ? 'active' : ''}"
          @click=${() => this._handleGroupSortOrder('ascending')}
        >
          ${this.groupSortOrder === 'ascending' ? '✓ ' : ''}Ascending
        </div>
        <div
          class="sort-option-item ${this.groupSortOrder === 'descending' ? 'active' : ''}"
          @click=${() => this._handleGroupSortOrder('descending')}
        >
          ${this.groupSortOrder === 'descending' ? '✓ ' : ''}Descending
        </div>
      </div>
      <div class="sort-divider"></div>
      <div
        class="sort-option-item ${this.groupSortBy === 'name' ? 'active' : ''}"
        @click=${() => this._handleGroupSortOption('name')}
      >
        By Name
      </div>
      <div
        class="sort-option-item ${this.groupSortBy === 'tracks' ? 'active' : ''}"
        @click=${() => this._handleGroupSortOption('tracks')}
      >
        By Track Count
      </div>
    `;
  }

  private _handleArtistSortDropdownToggled(event: CustomEvent) {
    this.showArtistSortDropdown = event.detail.open;
  }

  private _handleArtistSortOption(option: string) {
    this.artistSortBy = option;
  }

  private _handleArtistSortOrder(order: 'ascending' | 'descending') {
    this.artistSortOrder = order;
  }

  private _getUniqueArtists(songs: any[]) {
    const artists = new Map();
    songs.forEach((song) => {
      const artist = song.artist || 'Unknown';
      if (!artists.has(artist)) {
        artists.set(artist, []);
      }
      artists.get(artist).push(song);
    });
    return Array.from(artists.entries()).map(([name, tracks]) => ({
      name,
      tracks: this._getSortedSongs(tracks),
    }));
  }

  private _getSortedArtists(songs: any[]): any[] {
    const artists = this._getUniqueArtists(songs);
    artists.sort((a, b) => {
      let aVal: any = a[this.artistSortBy as keyof typeof a];
      let bVal: any = b[this.artistSortBy as keyof typeof b];

      // Handle array length (for track count)
      if (Array.isArray(aVal) && Array.isArray(bVal)) {
        aVal = aVal.length;
        bVal = bVal.length;
      }

      // Handle string comparisons (case-insensitive)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      // Compare values
      let comparison = 0;
      if (aVal < bVal) comparison = -1;
      if (aVal > bVal) comparison = 1;

      // Reverse if descending
      return this.artistSortOrder === 'descending' ? -comparison : comparison;
    });
    return artists;
  }

  private _renderArtistSortDropdown() {
    return html`
      <div class="sort-order-container">
        <div
          class="sort-option-item ${this.artistSortOrder === 'ascending' ? 'active' : ''}"
          @click=${() => this._handleArtistSortOrder('ascending')}
        >
          ${this.artistSortOrder === 'ascending' ? '✓ ' : ''}Ascending
        </div>
        <div
          class="sort-option-item ${this.artistSortOrder === 'descending' ? 'active' : ''}"
          @click=${() => this._handleArtistSortOrder('descending')}
        >
          ${this.artistSortOrder === 'descending' ? '✓ ' : ''}Descending
        </div>
      </div>
      <div class="sort-divider"></div>
      <div
        class="sort-option-item ${this.artistSortBy === 'name' ? 'active' : ''}"
        @click=${() => this._handleArtistSortOption('name')}
      >
        By Name
      </div>
      <div
        class="sort-option-item ${this.artistSortBy === 'tracks' ? 'active' : ''}"
        @click=${() => this._handleArtistSortOption('tracks')}
      >
        By Track Count
      </div>
    `;
  }

  private _handleGenreSortDropdownToggled(event: CustomEvent) {
    this.showGenreSortDropdown = event.detail.open;
  }

  private _handleGenreSortOption(option: string) {
    this.genreSortBy = option;
  }

  private _handleGenreSortOrder(order: 'ascending' | 'descending') {
    this.genreSortOrder = order;
  }

  private _handleServerSortDropdownToggled(event: CustomEvent) {
    this.showServerSortDropdown = event.detail.open;
  }

  private _handleServerSortOption(by: ServerSongSortBy) {
    this.serverSortBy = by;
    // numeric fields default to descending (newest/largest first); fileName to ascending (A-Z)
    this.serverSortOrder = by === 'fileName' ? 'ascending' : 'descending';
  }

  private _handleServerSortOrder(order: ServerSongSortOrder) {
    this.serverSortOrder = order;
  }

  private _getUniqueGenres(songs: any[]) {
    const genres = new Map();
    songs.forEach((song) => {
      const genre = song.genre || 'Unknown';
      if (!genres.has(genre)) {
        genres.set(genre, []);
      }
      genres.get(genre).push(song);
    });
    return Array.from(genres.entries()).map(([name, tracks]) => ({
      name,
      tracks: this._getSortedSongs(tracks),
    }));
  }

  private _getSortedGenres(songs: any[]): any[] {
    const genres = this._getUniqueGenres(songs);
    genres.sort((a, b) => {
      let aVal: any = a[this.genreSortBy as keyof typeof a];
      let bVal: any = b[this.genreSortBy as keyof typeof b];

      // Handle array length (for track count)
      if (Array.isArray(aVal) && Array.isArray(bVal)) {
        aVal = aVal.length;
        bVal = bVal.length;
      }

      // Handle string comparisons (case-insensitive)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      // Compare values
      let comparison = 0;
      if (aVal < bVal) comparison = -1;
      if (aVal > bVal) comparison = 1;

      // Reverse if descending
      return this.genreSortOrder === 'descending' ? -comparison : comparison;
    });
    return genres;
  }

  private _renderGenreSortDropdown() {
    return html`
      <div class="sort-order-container">
        <div
          class="sort-option-item ${this.genreSortOrder === 'ascending' ? 'active' : ''}"
          @click=${() => this._handleGenreSortOrder('ascending')}
        >
          ${this.genreSortOrder === 'ascending' ? '✓ ' : ''}Ascending
        </div>
        <div
          class="sort-option-item ${this.genreSortOrder === 'descending' ? 'active' : ''}"
          @click=${() => this._handleGenreSortOrder('descending')}
        >
          ${this.genreSortOrder === 'descending' ? '✓ ' : ''}Descending
        </div>
      </div>
      <div class="sort-divider"></div>
      <div
        class="sort-option-item ${this.genreSortBy === 'name' ? 'active' : ''}"
        @click=${() => this._handleGenreSortOption('name')}
      >
        By Name
      </div>
      <div
        class="sort-option-item ${this.genreSortBy === 'tracks' ? 'active' : ''}"
        @click=${() => this._handleGenreSortOption('tracks')}
      >
        By Track Count
      </div>
    `;
  }

  private _renderServerSortDropdown() {
    return html`
      <div class="sort-order-container">
        <div
          class="sort-option-item ${this.serverSortOrder === 'ascending' ? 'active' : ''}"
          @click=${() => this._handleServerSortOrder('ascending')}
        >
          ${this.serverSortOrder === 'ascending' ? '✓ ' : ''}Ascending
        </div>
        <div
          class="sort-option-item ${this.serverSortOrder === 'descending' ? 'active' : ''}"
          @click=${() => this._handleServerSortOrder('descending')}
        >
          ${this.serverSortOrder === 'descending' ? '✓ ' : ''}Descending
        </div>
      </div>
      <div class="sort-divider"></div>
      <div
        class="sort-option-item ${this.serverSortBy === 'uploaded' ? 'active' : ''}"
        @click=${() => this._handleServerSortOption('uploaded')}
      >
        By Upload Date
      </div>
      <div
        class="sort-option-item ${this.serverSortBy === 'size' ? 'active' : ''}"
        @click=${() => this._handleServerSortOption('size')}
      >
        By Size
      </div>
      <div
        class="sort-option-item ${this.serverSortBy === 'fileName' ? 'active' : ''}"
        @click=${() => this._handleServerSortOption('fileName')}
      >
        By Filename
      </div>
    `;
  }

  render() {
    const songs = this.songs;
    const query = this.searchQuery;
    const hasActiveQuery = query.trim() !== '';
    // While a search query is active the search results take over: the
    // welcome empty state must not be shown.
    const isEmpty = songs.length === 0 && this.groups.length === 0 && !hasActiveQuery;
    const serverTab = this.currentFilter as ServerSongTab;
    // The online-add back bar names where the downloaded songs end up: the
    // group when we are inside one, otherwise the user's own library.
    const onlineAddTargetLabel =
      this._currentGroupKey || (this._contextType === 'group' ? this._contextKey : '')
        ? 'this group'
        : 'your library';
    // In online add mode the header count must reflect the online list, using
    // the exact same filter call as the rendered t-server-song-list below.
    const onlineSongCount = filterServerSongs(getCachedServerSongList(), query, serverTab).length;

    // Tracks: filter by title, then sort.
    const visibleTracks = this._getVisibleTracks();

    // Artists / genres: the existing sort helpers take raw songs and compute
    // unique artists/genres internally, so we sort first and then filter the
    // result. The user-visible order (filtered + sorted) is unchanged.
    const visibleArtists = filterArtists(this._getSortedArtists(songs), query);
    const visibleGenres = filterGenres(this._getSortedGenres(songs), query);

    // Groups: filter the raw group list by name, then map each group to its
    // tracks, then sort. Filtering against the raw list (before mapping) keeps
    // the name comparison against the source-of-truth value.
    let visibleGroups = this._getSortedGroups(
      filterGroups(this.groups, query).map((group) => ({
        ...group,
        tracks: this._getSortedSongs(
          songs.filter((song) =>
            group.songs.some(
              (groupSong) =>
                groupSong.fullPath === song.songKey || groupSong.galleryId === song.songKey
            )
          )
        ),
      }))
    );

    // When inside a group detail, ensure the current group is always present
    // even if the search query would filter it out.
    if (this._currentGroupKey) {
      const hasCurrent = visibleGroups.some((g: any) => {
        const key = (g as any).firebaseGroupDocId || String((g as any).id);
        return key === this._currentGroupKey;
      });
      if (!hasCurrent) {
        const rawGroup = this.groups.find((g: any) => {
          const key = (g as any).firebaseGroupDocId || String((g as any).id);
          return key === this._currentGroupKey;
        });
        if (rawGroup) {
          visibleGroups = [
            ...visibleGroups,
            {
              ...rawGroup,
              tracks: this._getSortedSongs(
                songs.filter((song) =>
                  (rawGroup as any).songs?.some(
                    (groupSong: any) =>
                      groupSong.fullPath === song.songKey || groupSong.galleryId === song.songKey
                  )
                )
              ),
            } as any,
          ];
        }
      }
    }

    // Hide the song-list-header entirely when inside a group/artist/genre detail view
    // (controls moved to the t-list-header of the respective list components).
    const hideSongListHeader =
      (this.currentFilter === 'groups' && this._currentGroupKey) ||
      this._contextType === 'artist' ||
      this._contextType === 'genre';

    // Map currentFilter to a display title for the song-list-header.
    const filterTitles: Record<string, string> = {
      tracks: 'Tracks',
      groups: 'Groups',
      artists: 'Artists',
      genre: 'Genres',
    };
    const headerTitle = filterTitles[this.currentFilter] || 'Song List';

    return html`
      ${hideSongListHeader
        ? ''
        : html`
            <t-list-header
              title=${headerTitle}
              count=${this._onlineAddMode
                ? onlineSongCount
                : this.currentFilter === 'tracks'
                  ? songs.length
                  : this.currentFilter === 'artists'
                    ? this._getUniqueArtists(songs).length
                    : this.currentFilter === 'genre'
                      ? this._getUniqueGenres(songs).length
                      : this.groups.length}
              ?isSearchFocused=${this.isSearchFocused}
            >
              ${this.currentFilter === 'tracks'
                ? html`
                    <t-header-actions
                      slot="actions"
                      searchPlaceholder="Search tracks…"
                      searchValue=${this.searchQuery}
                      ?isSearchFocused=${this.isSearchFocused}
                      ?hideMore=${this._onlineAddMode}
                      @search-input=${this._handleSearchInput}
                      @search-keydown=${this._handleSearchKeydown}
                      @search-focus=${this._handleSearchFocus}
                      @search-blur=${this._handleSearchBlur}
                    >
                      ${this._onlineAddMode
                        ? html`
                            <t-dropdown-button
                              slot="sort"
                              .open=${this.showServerSortDropdown}
                              @dropdown-toggled=${this._handleServerSortDropdownToggled}
                            >
                              <t-butt icon slot="button" title="Sort options">
                                <t-icon name="sort"></t-icon>
                              </t-butt>
                              <div slot="dropdown">${this._renderServerSortDropdown()}</div>
                            </t-dropdown-button>
                          `
                        : html`
                            <div slot="more" class="more-content">
                              <t-butt @click=${() => this._chooseAddOption('device')}>
                                <t-icon name="note-plus"></t-icon>
                                <span>Add song from device</span>
                              </t-butt>
                              <t-butt @click=${() => this._chooseAddOption('online')}>
                                <t-icon name="note-search"></t-icon>
                                <span>Download songs online</span>
                              </t-butt>
                              <t-dropdown-button
                                .open=${this.showSortDropdown}
                                @dropdown-toggled=${this._handleSortDropdownToggled}
                              >
                                <t-butt icon slot="button" title="Sort options">
                                  <t-icon name="sort"></t-icon> Sort
                                </t-butt>
                                <div slot="dropdown">${this._renderSortDropdown()}</div>
                              </t-dropdown-button>
                            </div>
                          `}
                    </t-header-actions>
                  `
                : ''}
              ${this.currentFilter === 'artists'
                ? html`
                    <t-header-actions
                      slot="actions"
                      searchPlaceholder="Search artists…"
                      searchValue=${this.searchQuery}
                      ?isSearchFocused=${this.isSearchFocused}
                      ?hideMore=${this._onlineAddMode}
                      @search-input=${this._handleSearchInput}
                      @search-keydown=${this._handleSearchKeydown}
                      @search-focus=${this._handleSearchFocus}
                      @search-blur=${this._handleSearchBlur}
                    >
                      ${this._onlineAddMode
                        ? html`
                            <t-dropdown-button
                              slot="sort"
                              .open=${this.showServerSortDropdown}
                              @dropdown-toggled=${this._handleServerSortDropdownToggled}
                            >
                              <t-butt icon slot="button" title="Sort options">
                                <t-icon name="sort"></t-icon>
                              </t-butt>
                              <div slot="dropdown">${this._renderServerSortDropdown()}</div>
                            </t-dropdown-button>
                          `
                        : html`
                            <div slot="more" class="more-content">
                              <t-butt @click=${() => this._chooseAddOption('device')}>
                                <t-icon name="note-plus"></t-icon>
                                <span>Add song from device</span>
                              </t-butt>
                              <t-butt @click=${() => this._chooseAddOption('online')}>
                                <t-icon name="note-search"></t-icon>
                                <span>Download songs online</span>
                              </t-butt>
                              <t-dropdown-button
                                .open=${this.showArtistSortDropdown}
                                @dropdown-toggled=${this._handleArtistSortDropdownToggled}
                              >
                                <t-butt icon slot="button" title="Sort options">
                                  <t-icon name="sort"></t-icon> Sort
                                </t-butt>
                                <div slot="dropdown">${this._renderArtistSortDropdown()}</div>
                              </t-dropdown-button>
                            </div>
                          `}
                    </t-header-actions>
                  `
                : ''}
              ${this.currentFilter === 'genre'
                ? html`
                    <t-header-actions
                      slot="actions"
                      searchPlaceholder="Search genres…"
                      searchValue=${this.searchQuery}
                      ?isSearchFocused=${this.isSearchFocused}
                      ?hideMore=${this._onlineAddMode}
                      @search-input=${this._handleSearchInput}
                      @search-keydown=${this._handleSearchKeydown}
                      @search-focus=${this._handleSearchFocus}
                      @search-blur=${this._handleSearchBlur}
                    >
                      ${this._onlineAddMode
                        ? html`
                            <t-dropdown-button
                              slot="sort"
                              .open=${this.showServerSortDropdown}
                              @dropdown-toggled=${this._handleServerSortDropdownToggled}
                            >
                              <t-butt icon slot="button" title="Sort options">
                                <t-icon name="sort"></t-icon>
                              </t-butt>
                              <div slot="dropdown">${this._renderServerSortDropdown()}</div>
                            </t-dropdown-button>
                          `
                        : html`
                            <div slot="more" class="more-content">
                              <t-butt @click=${() => this._chooseAddOption('device')}>
                                <t-icon name="note-plus"></t-icon>
                                <span>Add song from device</span>
                              </t-butt>
                              <t-butt @click=${() => this._chooseAddOption('online')}>
                                <t-icon name="note-search"></t-icon>
                                <span>Download songs online</span>
                              </t-butt>
                              <t-dropdown-button
                                .open=${this.showGenreSortDropdown}
                                @dropdown-toggled=${this._handleGenreSortDropdownToggled}
                              >
                                <t-butt icon slot="button" title="Sort options">
                                  <t-icon name="sort"></t-icon> Sort
                                </t-butt>
                                <div slot="dropdown">${this._renderGenreSortDropdown()}</div>
                              </t-dropdown-button>
                            </div>
                          `}
                    </t-header-actions>
                  `
                : ''}
              ${this.currentFilter === 'groups'
                ? html`
                    ${this._currentGroupKey
                      ? '' /* Controls moved to t-group-list detail-header */
                      : html`
                          <t-header-actions
                            slot="actions"
                            searchPlaceholder="Search groups…"
                            searchValue=${this.searchQuery}
                            ?isSearchFocused=${this.isSearchFocused}
                            ?hideMore=${this._onlineAddMode}
                            @search-input=${this._handleSearchInput}
                            @search-keydown=${this._handleSearchKeydown}
                            @search-focus=${this._handleSearchFocus}
                            @search-blur=${this._handleSearchBlur}
                          >
                            ${this._onlineAddMode
                              ? html`
                                  <t-dropdown-button
                                    slot="sort"
                                    .open=${this.showServerSortDropdown}
                                    @dropdown-toggled=${this._handleServerSortDropdownToggled}
                                  >
                                    <t-butt icon slot="button" title="Sort options">
                                      <t-icon name="sort"></t-icon>
                                    </t-butt>
                                    <div slot="dropdown">${this._renderServerSortDropdown()}</div>
                                  </t-dropdown-button>
                                `
                              : html`
                                  <div slot="more" class="more-content">
                                    <t-butt @click=${this._handleAddGroup}>
                                      <t-icon name="group-plus"></t-icon>
                                      <span>Add group</span>
                                    </t-butt>
                                    <t-butt @click=${() => this._chooseAddOption('device')}>
                                      <t-icon name="note-plus"></t-icon>
                                      <span>Add song from device</span>
                                    </t-butt>
                                    <t-butt @click=${() => this._chooseAddOption('online')}>
                                      <t-icon name="note-search"></t-icon>
                                      <span>Download songs online</span>
                                    </t-butt>
                                    <t-dropdown-button
                                      .open=${this.showGroupSortDropdown}
                                      @dropdown-toggled=${this._handleGroupSortDropdownToggled}
                                    >
                                      <t-butt icon slot="button" title="Sort options">
                                        <t-icon name="sort"></t-icon> Sort
                                      </t-butt>
                                      <div slot="dropdown">${this._renderGroupSortDropdown()}</div>
                                    </t-dropdown-button>
                                  </div>
                                `}
                          </t-header-actions>
                        `}
                  `
                : ''}
            </t-list-header>
          `}
      <!-- Hidden file input for adding songs -->
      <input
        type="file"
        id="fileInput"
        multiple
        accept="audio/*,video/*,image/*"
        @change=${this._handleFilesSelected}
      />

      <div
        class="songs-container${hideSongListHeader && !this._onlineAddMode ? ' detail-open' : ''}"
      >
        ${this._onlineAddMode
          ? html`
              <div class="online-add-back">
                <t-butt @click=${this._exitOnlineAddMode}>← Back to my songs</t-butt>
                <span>Look online for new songs to add to ${onlineAddTargetLabel}</span>
              </div>
              <t-server-song-list
                .songs=${sortServerSongs(
                  filterServerSongs(
                    getCachedServerSongList(),
                    this.searchQuery,
                    this.currentFilter as ServerSongTab
                  ),
                  this.serverSortBy,
                  this.serverSortOrder
                )}
                .query=${this.searchQuery}
                .tab=${this.currentFilter as ServerSongTab}
                .loading=${this._serverSongsLoading}
              ></t-server-song-list>
            `
          : ''}
        <div class="local-songs-content ${this._onlineAddMode ? 'hidden-in-online-mode' : ''}">
          ${isEmpty
            ? html`
                <div class="empty-state">
                  <div class="empty-state-content">
                    ${this.signedIn
                      ? html`
                          <div class="empty-state-user-avatar">
                            ${this.userPhotoUrl
                              ? html`<img src=${this.userPhotoUrl} alt="User avatar" />`
                              : html`<t-icon name="user"></t-icon>`}
                          </div>
                          <h2 class="empty-state-user-name">
                            Welcome to Troff, ${this.userName || 'friend'}!
                          </h2>
                        `
                      : html`
                          <t-icon name="note" class="empty-state-icon" large></t-icon>
                          <h2 class="empty-state-title">Welcome to Troff!</h2>
                        `}
                    <p class="empty-state-subtitle">Get started by adding your first song</p>
                    <div class="empty-state-actions">
                      <t-butt class="empty-action-btn" href="#2582986745&demo.mp4">
                        <t-icon name="download-song"></t-icon>
                        <span>Download the demo song</span>
                      </t-butt>
                      <t-butt class="empty-action-btn" @click=${this._handleAddSong}>
                        <t-icon name="note-plus"></t-icon>
                        <span>Add songs from device</span>
                      </t-butt>
                      <t-butt
                        class="empty-action-btn"
                        @click=${() => this._chooseAddOption('online')}
                      >
                        <t-icon name="note-search"></t-icon>
                        <span>Download songs online</span>
                      </t-butt>
                      ${!this.signedIn
                        ? html`
                            <p class="empty-state-sign-in-note">
                              Sign in to get the songs shared in your groups
                            </p>
                            ${this.authBusy
                              ? html`<div class="empty-state-auth-busy">
                                  <t-loading></t-loading>
                                  <span>Signing in…</span>
                                </div>`
                              : html`<t-butt class="empty-action-btn" @click=${this._handleSignIn}>
                                  <t-icon name="login"></t-icon>
                                  <span style="padding-left: 4px;">Sign in</span>
                                </t-butt>`}
                          `
                        : ''}
                    </div>
                  </div>
                </div>
              `
            : html`
                ${this.currentFilter === 'tracks'
                  ? query.trim() !== '' && visibleTracks.length === 0
                    ? html`
                        <div class="no-results">
                          <div class="no-results-text">No tracks match "${query.trim()}".</div>
                          <t-butt class="no-results-clear" @click=${this._clearSearch}>
                            Clear search
                          </t-butt>
                        </div>
                      `
                    : html`
                        <t-track-list
                          .tracks=${visibleTracks}
                          .highlightedIndex=${this.isSearchFocused ? this.highlightedIndex : -1}
                          .currentSongKey=${this.currentSongKey}
                          .downloadProgressMap=${this._getDownloadProgressMap()}
                          .uploadProgressMap=${this._getUploadProgressMap()}
                        ></t-track-list>
                        ${query.trim() !== ''
                          ? html`
                              <div class="no-results">
                                <div class="no-results-text">
                                  showing ${visibleTracks.length} out of ${songs.length}
                                </div>
                                <t-butt class="no-results-clear" @click=${this._clearSearch}>
                                  Show all
                                </t-butt>
                              </div>
                            `
                          : ''}
                      `
                  : ''}
                ${this.currentFilter === 'artists'
                  ? query.trim() !== '' && visibleArtists.length === 0
                    ? html`
                        <div class="no-results">
                          <div class="no-results-text">No artists match "${query.trim()}".</div>
                          <t-butt class="no-results-clear" @click=${this._clearSearch}>
                            Clear search
                          </t-butt>
                        </div>
                      `
                    : html`
                        <t-artist-list
                          .artists=${visibleArtists}
                          .tracks=${songs}
                          .highlightedIndex=${this.isSearchFocused ? this.highlightedIndex : -1}
                          .currentSongKey=${this.currentSongKey}
                          .downloadProgressMap=${this._getDownloadProgressMap()}
                          .uploadProgressMap=${this._getUploadProgressMap()}
                          @add-online-requested=${() => this._chooseAddOption('online')}
                        >
                          ${this._contextType === 'artist'
                            ? html`<div slot="sort-controls">
                                <t-dropdown-button
                                  class="header-sort-btn"
                                  .open=${this.showSortDropdown}
                                  @dropdown-toggled=${this._handleSortDropdownToggled}
                                >
                                  <t-butt icon slot="button" title="Sort options">
                                    <t-icon name="sort"></t-icon> Sort
                                  </t-butt>
                                  <div slot="dropdown">${this._renderSortDropdown()}</div>
                                </t-dropdown-button>
                              </div>`
                            : ''}
                        </t-artist-list>
                        ${query.trim() !== ''
                          ? html`
                              <div class="no-results">
                                <div class="no-results-text">
                                  showing ${visibleArtists.length} out of
                                  ${this._getUniqueArtists(songs).length}
                                </div>
                                <t-butt class="no-results-clear" @click=${this._clearSearch}>
                                  Show all
                                </t-butt>
                              </div>
                            `
                          : ''}
                      `
                  : ''}
                ${this.currentFilter === 'genre'
                  ? query.trim() !== '' && visibleGenres.length === 0
                    ? html`
                        <div class="no-results">
                          <div class="no-results-text">No genres match "${query.trim()}".</div>
                          <t-butt class="no-results-clear" @click=${this._clearSearch}>
                            Clear search
                          </t-butt>
                        </div>
                      `
                    : html`
                        <t-genre-list
                          .genres=${visibleGenres}
                          .tracks=${songs}
                          .highlightedIndex=${this.isSearchFocused ? this.highlightedIndex : -1}
                          .currentSongKey=${this.currentSongKey}
                          .downloadProgressMap=${this._getDownloadProgressMap()}
                          .uploadProgressMap=${this._getUploadProgressMap()}
                          @add-online-requested=${() => this._chooseAddOption('online')}
                        >
                          ${this._contextType === 'genre'
                            ? html`<div slot="sort-controls">
                                <t-dropdown-button
                                  class="header-sort-btn"
                                  .open=${this.showSortDropdown}
                                  @dropdown-toggled=${this._handleSortDropdownToggled}
                                >
                                  <t-butt icon slot="button" title="Sort options">
                                    <t-icon name="sort"></t-icon> Sort
                                  </t-butt>
                                  <div slot="dropdown">${this._renderSortDropdown()}</div>
                                </t-dropdown-button>
                              </div>`
                            : ''}
                        </t-genre-list>
                        ${query.trim() !== ''
                          ? html`
                              <div class="no-results">
                                <div class="no-results-text">
                                  showing ${visibleGenres.length} out of
                                  ${this._getUniqueGenres(songs).length}
                                </div>
                                <t-butt class="no-results-clear" @click=${this._clearSearch}>
                                  Show all
                                </t-butt>
                              </div>
                            `
                          : ''}
                      `
                  : ''}
                ${this.currentFilter === 'groups'
                  ? query.trim() !== '' && visibleGroups.length === 0
                    ? html`
                        <div class="no-results">
                          <div class="no-results-text">No groups match "${query.trim()}".</div>
                          <t-butt class="no-results-clear" @click=${this._clearSearch}>
                            Clear search
                          </t-butt>
                        </div>
                      `
                    : html`
                        <t-group-list
                          .groups=${visibleGroups}
                          .tracks=${songs}
                          .highlightedIndex=${this.isSearchFocused ? this.highlightedIndex : -1}
                          .currentSongKey=${this.currentSongKey}
                          .downloadProgressMap=${this._getDownloadProgressMap()}
                          .uploadProgressMap=${this._getUploadProgressMap()}
                          @add-online-requested=${() => this._chooseAddOption('online')}
                        >
                          ${this._currentGroupKey
                            ? html`<div slot="sort-controls">
                                <t-dropdown-button
                                  class="header-sort-btn"
                                  .open=${this.showSortDropdown}
                                  @dropdown-toggled=${this._handleSortDropdownToggled}
                                >
                                  <t-butt icon slot="button" title="Sort options">
                                    <t-icon name="sort"></t-icon> Sort
                                  </t-butt>
                                  <div slot="dropdown">${this._renderSortDropdown()}</div>
                                </t-dropdown-button>
                              </div>`
                            : ''}
                        </t-group-list>
                        ${query.trim() !== ''
                          ? html`
                              <div class="no-results">
                                <div class="no-results-text">
                                  showing ${visibleGroups.length} out of ${this.groups.length}
                                </div>
                                <t-butt class="no-results-clear" @click=${this._clearSearch}>
                                  Show all
                                </t-butt>
                              </div>
                            `
                          : ''}
                      `
                  : ''}
                ${this.currentFilter === 'groups' && !this._currentGroupKey && hasActiveQuery
                  ? html`
                      <t-track-list
                        class="groups-local-songs"
                        .tracks=${visibleTracks}
                        .currentSongKey=${this.currentSongKey}
                        .downloadProgressMap=${this._getDownloadProgressMap()}
                        .uploadProgressMap=${this._getUploadProgressMap()}
                      ></t-track-list>
                    `
                  : ''}
                ${hasActiveQuery
                  ? html`
                      <t-server-song-list
                        .songs=${sortServerSongs(
                          filterServerSongs(getCachedServerSongList(), query, serverTab),
                          this.serverSortBy,
                          this.serverSortOrder
                        )}
                        .query=${query}
                        .tab=${serverTab}
                        .loading=${this._serverSongsLoading}
                      ></t-server-song-list>
                      <t-butt ghost class="add-song-from-device-row" @click=${this._handleAddSong}>
                        <t-icon name="note-plus"></t-icon>
                        <span>Not finding it? Add song from device</span>
                      </t-butt>
                    `
                  : ''}
              `}
        </div>
      </div>

      <t-media-footer
        .selected=${this.currentFilter}
        @filter-changed=${this._handleFilterChanged}
        @footer-swipe-up=${this._handleFooterSwipeUp}
      ></t-media-footer>
    `;
  }
}
