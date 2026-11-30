// Tests for the MIME helpers used to repair cached media blobs before they
// reach the media element (iOS/WebKit refuses blob URLs with an empty,
// application/octet-stream or text/* type).

import { describe, it, expect } from 'vitest';
import { isPlayableMime, mimeCategory, mimeForExtension } from './media-mime.js';

describe('mimeCategory — numeric scale for PII-free Sentry contexts', () => {
  it('classifies audio and video types', () => {
    expect(mimeCategory('audio/mpeg')).toBe(1);
    expect(mimeCategory('audio/mp4')).toBe(1);
    expect(mimeCategory('video/mp4')).toBe(2);
    expect(mimeCategory('video/quicktime')).toBe(2);
  });

  it('classifies an empty type as unknown', () => {
    expect(mimeCategory('')).toBe(0);
  });

  it('separates the types WebKit refuses to play', () => {
    expect(mimeCategory('application/octet-stream')).toBe(3);
    expect(mimeCategory('text/plain')).toBe(4);
    expect(mimeCategory('text/html')).toBe(4);
  });

  it('classifies everything else as other', () => {
    expect(mimeCategory('image/png')).toBe(5);
    expect(mimeCategory('application/json')).toBe(5);
  });
});

describe('isPlayableMime', () => {
  it('is true only for audio/* and video/*', () => {
    expect(isPlayableMime('audio/mpeg')).toBe(true);
    expect(isPlayableMime('video/webm')).toBe(true);
    expect(isPlayableMime('')).toBe(false);
    expect(isPlayableMime('application/octet-stream')).toBe(false);
    expect(isPlayableMime('text/plain')).toBe(false);
    expect(isPlayableMime('image/png')).toBe(false);
  });
});

describe('mimeForExtension', () => {
  it('maps common audio and video extensions', () => {
    expect(mimeForExtension('song.mp3')).toBe('audio/mpeg');
    expect(mimeForExtension('song.m4a')).toBe('audio/mp4');
    expect(mimeForExtension('clip.mp4')).toBe('video/mp4');
    expect(mimeForExtension('clip.mov')).toBe('video/quicktime');
  });

  it('is case-insensitive', () => {
    expect(mimeForExtension('SONG.MP3')).toBe('audio/mpeg');
    expect(mimeForExtension('clip.Mp4')).toBe('video/mp4');
  });

  it('ignores query strings and hashes', () => {
    expect(mimeForExtension('song.mp3?v=2')).toBe('audio/mpeg');
    expect(mimeForExtension('song.mp3#t=10')).toBe('audio/mpeg');
  });

  it('handles keys that contain a path', () => {
    expect(mimeForExtension('font/song.mp3')).toBe('audio/mpeg');
  });

  it('returns undefined for names without a known extension', () => {
    expect(mimeForExtension('no-extension')).toBeUndefined();
    expect(mimeForExtension('mystery-file')).toBeUndefined();
    expect(mimeForExtension('song.xyz')).toBeUndefined();
    // A dot in a directory name is not an extension.
    expect(mimeForExtension('my.folder/file')).toBeUndefined();
  });
});
