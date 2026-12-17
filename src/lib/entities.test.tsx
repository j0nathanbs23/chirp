import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderRichText } from './entities';

type AnchorProps = {
  href: string;
  children?: ReactNode;
  onClick?: (event: { preventDefault: () => void }) => void;
};

function anchors(nodes: ReactNode[]): ReactElement<AnchorProps>[] {
  return nodes.filter(
    (node): node is ReactElement<AnchorProps> =>
      typeof node === 'object' && node !== null && 'props' in node,
  );
}

describe('renderRichText', () => {
  it('turns a hashtag into an entity link labelled with the tag', () => {
    const [anchor] = anchors(renderRichText('tip: #tipoftheday'));
    expect(anchor.props.href).toBe('https://x.com/hashtag/tipoftheday');
    expect(anchor.props.children).toBe('#tipoftheday');
  });

  it('turns a mention into a profile link', () => {
    const [anchor] = anchors(renderRichText('@jonahbuilds tuesdays are cursed'));
    expect(anchor.props.href).toBe('https://x.com/jonahbuilds');
    expect(anchor.props.children).toBe('@jonahbuilds');
  });

  it('keeps the URL but shows the bare domain, like X does', () => {
    const [anchor] = anchors(renderRichText('new issue https://lerp.report/214 today'));
    expect(anchor.props.href).toBe('https://lerp.report/214');
    expect(anchor.props.children).toBe('lerp.report');
  });

  it('preserves the plain text around and between tokens', () => {
    const nodes = renderRichText('a @sam and #type');
    expect(nodes[0]).toBe('a ');
    expect(nodes[2]).toBe(' and ');
    expect(nodes).toHaveLength(4);
  });

  it('routes clicks through the handler when one is given', () => {
    const onOpen = vi.fn();
    const [anchor] = anchors(renderRichText('see #type', onOpen));
    const preventDefault = vi.fn();

    anchor.props.onClick?.({ preventDefault });

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('https://x.com/hashtag/type');
  });

  it('leaves the click alone when there is no handler', () => {
    const [anchor] = anchors(renderRichText('#type'));
    expect(anchor.props.onClick).toBeUndefined();
  });

  it('returns the text untouched when there is nothing to link', () => {
    expect(renderRichText('no links here')).toEqual(['no links here']);
  });
});
