import { Fragment } from 'react';
import type { MediaItem } from '../types';
import { requestMediaViewer } from '../lib/mediaViewer';

type Props = {
  media: MediaItem[];
};

const boxOf = (item: MediaItem) =>
  item.width && item.height ? { aspectRatio: `${item.width} / ${item.height}` } : undefined;

export function PostMedia({ media }: Props) {
  const stacked = media.length > 1;

  return (
    <div className={stacked ? 'post-media stack' : 'post-media'}>
      {media.map((item) => {
        // Every attachment reserves its own box, so the page is as tall before the
        // bytes arrive as after and nothing below a post moves while they load.
        const box = boxOf(item);
        const picture =
          item.kind === 'video' ? (
            <video
              className="post-video"
              style={box}
              src={item.url}
              poster={item.poster || undefined}
              playsInline
              preload="metadata"
            />
          ) : (
            <img
              src={item.url}
              alt={item.alt || ''}
              style={box}
              loading="lazy"
              decoding="async"
            />
          );

        // A tap opens the attachment over the reader, as large as the screen allows.
        const open = (
          <button
            type="button"
            className="post-media-open"
            onClick={() => requestMediaViewer(item)}
            aria-label={item.kind === 'video' ? 'Play video' : item.alt || 'Open photo'}
          >
            {picture}
            {item.kind === 'video' ? <span className="post-media-play" aria-hidden="true" /> : null}
          </button>
        );

        if (!stacked || !box) return <Fragment key={item.url}>{open}</Fragment>;

        // Each picture keeps its own shape and the cell stretches to the row, so a
        // blurred, dimmed copy of the same picture fills the height the row leaves over.
        const backdrop = item.kind === 'video' && item.poster ? item.poster : item.url;
        return (
          <div key={item.url} className="post-media-cell" style={{ backgroundImage: `url("${backdrop}")` }}>
            {open}
          </div>
        );
      })}
    </div>
  );
}
