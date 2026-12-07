/**
 * Download buttons are links (`<a href="#serverId&file">`). The app selects
 * the song and closes the header from the `hashchange` listener. A click on
 * the link for the hash already in the address bar does not navigate and
 * does not fire `hashchange`, so that path never runs.
 *
 * Dispatch the event ourselves in that case. A click that will actually
 * change the hash is left to the browser, which fires `hashchange` once.
 */
export function replayHashChangeIfUnchanged(href: string, event?: Event): void {
  if (!href.startsWith('#')) return;
  if (event?.defaultPrevented) return;
  if (isModifiedClick(event)) return;

  const current = window.location.hash;
  if (!current) return;

  const probe = document.createElement('a');
  probe.href = href;
  if (probe.hash !== current) return;

  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

function isModifiedClick(event: Event | undefined): boolean {
  if (!event || !('button' in event)) return false;
  const mouse = event as MouseEvent;
  if (mouse.button !== 0) return true;
  return mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.altKey;
}
