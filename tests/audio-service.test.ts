import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { loadSong, audio } from '../services/audio.js';

/**
 * Feature spec #32 — `loadSong(songKey)` signature change:
 * It must return `Promise<{ url, isVideo, diagnostics } | null>`, pause the
 * `audio` singleton, open cache `songCache-v1.0`, match the songKey, and return
 * `{ url: URL.createObjectURL(blob), isVideo: <effective type>.startsWith('video/') }`.
 * It must NO LONGER set `audio.src` (the caller decides where the URL goes).
 *
 * Hardening (Sentry `Media error code 4` on iOS):
 *  - a 0-byte cache entry is deleted and reported as null, so the song goes
 *    back to "pending download" instead of failing on every future play;
 *  - an unusable stored type (empty / application/octet-stream / text/*) is
 *    re-derived from the file extension before the blob URL is created;
 *  - `diagnostics` carries the numeric-only values attached to MediaError
 *    reports: blob byte size, MIME category of the type AS STORED, and whether
 *    a repair was applied.
 */
describe('loadSong (audio service) — video support', () => {
  const cachesOpenMock = vi.fn();
  let cacheMatchMock: ReturnType<typeof vi.fn>;
  let cacheDeleteMock: ReturnType<typeof vi.fn>;
  let createObjectURLMock: MockInstance<(obj: Blob | MediaSource) => string>;

  beforeEach(() => {
    cacheMatchMock = vi.fn();
    cacheDeleteMock = vi.fn().mockResolvedValue(true);
    cachesOpenMock.mockReset();
    cachesOpenMock.mockResolvedValue({ match: cacheMatchMock, delete: cacheDeleteMock });
    vi.stubGlobal('caches', { open: cachesOpenMock });
    createObjectURLMock = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    vi.stubGlobal('alert', vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('resolves to { url, isVideo: true } when the cached blob is a video', async () => {
    const blob = new Blob(['fake video data'], { type: 'video/mp4' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('video.mp4');

    expect(cachesOpenMock).toHaveBeenCalledWith('songCache-v1.0');
    expect(cacheMatchMock).toHaveBeenCalledWith('video.mp4');
    expect(result).toEqual({
      url: 'blob:mock-url',
      isVideo: true,
      diagnostics: { bytes: 15, mimeCategory: 2, mimeRepaired: 0 },
    });
  });

  it('resolves to { url, isVideo: false } when the cached blob is audio', async () => {
    const blob = new Blob(['fake audio data'], { type: 'audio/mpeg' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('song.mp3');

    expect(result).toEqual({
      url: 'blob:mock-url',
      isVideo: false,
      diagnostics: { bytes: 15, mimeCategory: 1, mimeRepaired: 0 },
    });
  });

  it('resolves to null when the song is missing from the cache (does not throw)', async () => {
    cacheMatchMock.mockResolvedValue(undefined);

    await expect(loadSong('missing.mp3')).resolves.toBeNull();
    expect(cacheDeleteMock).not.toHaveBeenCalled();
  });

  it('pauses the audio singleton and does NOT set audio.src (caller decides)', async () => {
    const pauseSpy = vi.spyOn(audio, 'pause').mockImplementation(() => {});
    // Use the raw attribute: the `src` PROPERTY getter resolves relative URLs
    // to absolute in happy-dom (like real browsers), so assert on the attribute
    // to genuinely verify loadSong never set/overwrote audio.src.
    audio.setAttribute('src', 'old-src.mp3');

    const blob = new Blob(['fake audio data'], { type: 'audio/mpeg' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    await loadSong('song.mp3');

    expect(pauseSpy).toHaveBeenCalled();
    expect(audio.getAttribute('src')).toBe('old-src.mp3');
  });

  // ---- hardening: empty cache entry ----------------------------------------

  it('deletes a 0-byte cache entry and resolves to null (song becomes re-downloadable)', async () => {
    cacheMatchMock.mockResolvedValue(new Response(new Blob([])));

    await expect(loadSong('empty.mp3')).resolves.toBeNull();

    expect(cacheDeleteMock).toHaveBeenCalledWith('empty.mp3');
    expect(createObjectURLMock).not.toHaveBeenCalled();
  });

  it('does not touch the cache for a non-empty entry', async () => {
    cacheMatchMock.mockResolvedValue(new Response(new Blob(['fake audio data'])));

    await loadSong('song.mp3');

    expect(cacheDeleteMock).not.toHaveBeenCalled();
  });

  // ---- hardening: unusable stored MIME type --------------------------------

  it('re-types an application/octet-stream entry from the file extension', async () => {
    const blob = new Blob(['fake video data'], { type: 'application/octet-stream' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('clip.mp4');

    expect(result?.isVideo).toBe(true);
    expect(result?.diagnostics).toEqual({ bytes: 15, mimeCategory: 3, mimeRepaired: 1 });
    const createdBlob = createObjectURLMock.mock.calls[0]?.[0] as Blob;
    expect(createdBlob.type).toBe('video/mp4');
  });

  it('re-types a text/* entry from the file extension', async () => {
    const blob = new Blob(['fake audio data'], { type: 'text/plain' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('song.mp3');

    expect(result?.isVideo).toBe(false);
    expect(result?.diagnostics).toEqual({ bytes: 15, mimeCategory: 4, mimeRepaired: 1 });
    const createdBlob = createObjectURLMock.mock.calls[0]?.[0] as Blob;
    expect(createdBlob.type).toBe('audio/mpeg');
  });

  it('re-types an entry with no stored type at all from the file extension', async () => {
    const blob = new Blob(['fake audio data']);
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('song.mp3');

    expect(result?.diagnostics).toEqual({ bytes: 15, mimeCategory: 0, mimeRepaired: 1 });
    expect(result?.isVideo).toBe(false);
    const createdBlob = createObjectURLMock.mock.calls[0]?.[0] as Blob;
    expect(createdBlob.type).toBe('audio/mpeg');
  });

  it('leaves the stored type alone when the extension is unknown (still reports it)', async () => {
    const blob = new Blob(['fake audio data'], { type: 'text/plain' });
    cacheMatchMock.mockResolvedValue(new Response(blob));

    const result = await loadSong('mystery-file');

    expect(result?.diagnostics).toEqual({ bytes: 15, mimeCategory: 4, mimeRepaired: 0 });
    expect(result?.isVideo).toBe(false);
    const createdBlob = createObjectURLMock.mock.calls[0]?.[0] as Blob;
    expect(createdBlob.type).toBe('text/plain');
  });
});
