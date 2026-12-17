import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { MediaItem } from '../types';
import { CloseIcon } from './Icons';

type Props = {
  item: MediaItem;
  onClose: () => void;
};

/** One attachment, as large as the screen allows, floating over whatever is behind it. */
export function MediaViewer({ item, onClose }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // The reader behind the viewer must not scroll while it is open.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Attachment" onClick={onClose}>
      {item.kind === 'video' ? (
        <video
          className="viewer-media"
          src={item.url}
          poster={item.poster || undefined}
          controls
          autoPlay
          playsInline
          onClick={(event) => event.stopPropagation()}
        />
      ) : (
        <img className="viewer-media" src={item.url} alt={item.alt || ''} />
      )}
      <button type="button" className="viewer-close" onClick={onClose} aria-label="Close">
        <CloseIcon />
      </button>
    </div>,
    document.body,
  );
}
