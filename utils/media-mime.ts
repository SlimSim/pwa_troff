// MIME helpers for cached media blobs.
//
// A blob: URL resolves against the blob's `type`. WebKit (every iOS browser)
// refuses to start resource selection when that type is empty,
// `application/octet-stream` or `text/*`, and the media element then reports
// MediaError code 4 (MEDIA_ERR_SRC_NOT_SUPPORTED). Chromium and Firefox sniff
// the bytes instead, so the very same cache entry plays there — which is why a
// bad Content-Type only ever shows up as an iOS failure.
//
// Cached entries inherit their Content-Type verbatim from the upstream
// download response (see utils/hash-download.ts), so entries stored without a
// usable type have to be re-typed from the file name before they reach the
// media element.

/**
 * Numeric MIME scale used in PII-free Sentry contexts:
 * 0 = unknown/empty, 1 = audio/*, 2 = video/*,
 * 3 = application/octet-stream, 4 = text/*, 5 = anything else.
 */
export function mimeCategory(mime: string): number {
  if (!mime) {
    return 0;
  }
  if (mime.startsWith('audio/')) {
    return 1;
  }
  if (mime.startsWith('video/')) {
    return 2;
  }
  if (mime === 'application/octet-stream') {
    return 3;
  }
  if (mime.startsWith('text/')) {
    return 4;
  }
  return 5;
}

/** True when a media element can plausibly start resource selection on this type. */
export function isPlayableMime(mime: string): boolean {
  return mime.startsWith('audio/') || mime.startsWith('video/');
}

const EXTENSION_TO_MIME: Record<string, string | undefined> = {
  // audio
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  weba: 'audio/webm',
  // video
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv',
  flv: 'video/x-flv',
  '3gp': 'video/3gpp',
  mkv: 'video/x-matroska',
  mpeg: 'video/mpeg',
  mpg: 'video/mpeg',
};

/**
 * Derive a playable MIME type from a file name's extension.
 * Query strings and hashes are ignored; returns undefined when the name has no
 * extension or the extension is not a known audio/video one.
 */
export function mimeForExtension(fileName: string): string | undefined {
  const withoutSuffix = fileName.split(/[?#]/)[0] ?? fileName;
  const lastDot = withoutSuffix.lastIndexOf('.');
  if (lastDot === -1) {
    return undefined;
  }
  const extension = withoutSuffix.slice(lastDot + 1).toLowerCase();
  return EXTENSION_TO_MIME[extension];
}
