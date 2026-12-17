import type { MediaItem } from '../types';

const OPEN_MEDIA = 'chirp:open-media';

/** A tapped attachment asks the app shell to show it, without a prop chain through the cards. */
export function requestMediaViewer(item: MediaItem) {
  window.dispatchEvent(new CustomEvent<MediaItem>(OPEN_MEDIA, { detail: item }));
}

export function onMediaViewerRequest(handler: (item: MediaItem) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<MediaItem>).detail);
  window.addEventListener(OPEN_MEDIA, listener);
  return () => window.removeEventListener(OPEN_MEDIA, listener);
}
