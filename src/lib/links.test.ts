import { describe, expect, it } from 'vitest';
import { isXUrl, parseTwitterUrl } from './links';

describe('parseTwitterUrl', () => {
  it('finds the post id behind every status path shape', () => {
    expect(parseTwitterUrl('https://x.com/nasa/status/1580601008614396928')).toEqual({
      kind: 'tweet',
      id: '1580601008614396928',
    });
    expect(parseTwitterUrl('https://x.com/i/status/20')).toEqual({ kind: 'tweet', id: '20' });
    expect(parseTwitterUrl('https://x.com/i/web/status/20')).toEqual({ kind: 'tweet', id: '20' });
  });

  it('ignores the tracking parameters and fragments links arrive with', () => {
    expect(parseTwitterUrl('https://x.com/nasa/status/20?s=20&t=abc#reply')).toEqual({
      kind: 'tweet',
      id: '20',
    });
  });

  it('accepts the twitter.com hosts and the mobile variants', () => {
    for (const host of ['twitter.com', 'www.twitter.com', 'mobile.twitter.com']) {
      expect(parseTwitterUrl(`https://${host}/mayabuilds/status/20`)).toEqual({
        kind: 'tweet',
        id: '20',
      });
    }
    expect(parseTwitterUrl('https://mobile.x.com/mayabuilds')).toEqual({
      kind: 'profile',
      handle: 'mayabuilds',
    });
  });

  it('reads a bare handle as a profile and normalises its case', () => {
    expect(parseTwitterUrl('https://x.com/mayabuilds')).toEqual({ kind: 'profile', handle: 'mayabuilds' });
    expect(parseTwitterUrl('https://twitter.com/MayaBuilds')).toEqual({
      kind: 'profile',
      handle: 'mayabuilds',
    });
    // The native layer hands over bare paths, so those have to work too.
    expect(parseTwitterUrl('/mayabuilds')).toEqual({ kind: 'profile', handle: 'mayabuilds' });
  });

  it('never mistakes a reserved X path for a profile', () => {
    for (const path of ['/home', '/explore', '/search', '/settings', '/i', '/notifications', '/login']) {
      expect(parseTwitterUrl(`https://x.com${path}`).kind).toBe('other');
    }
    expect(parseTwitterUrl('https://x.com/hashtag/tipoftheday')).toEqual({
      kind: 'other',
      path: '/hashtag/tipoftheday',
    });
    expect(parseTwitterUrl('https://x.com/i/lists/42')).toEqual({ kind: 'other', path: '/i/lists/42' });
  });

  it('reports other hosts and junk as other', () => {
    expect(parseTwitterUrl('https://example.com/x.com/status/1')).toEqual({
      kind: 'other',
      path: '/x.com/status/1',
    });
    expect(parseTwitterUrl('').kind).toBe('other');
    expect(parseTwitterUrl('not a link').kind).toBe('other');
    expect(parseTwitterUrl('   ').kind).toBe('other');
  });
});

describe('isXUrl', () => {
  it('is true for every declared X host', () => {
    for (const url of [
      'https://x.com/mayabuilds',
      'https://www.x.com/status/1',
      'https://mobile.x.com/status/1',
      'https://twitter.com/mayabuilds',
      'https://www.twitter.com/mayabuilds',
      'https://mobile.twitter.com/mayabuilds',
    ]) {
      expect(isXUrl(url)).toBe(true);
    }
  });

  it('is false for other hosts and for text that is not a URL', () => {
    expect(isXUrl('https://lerp.report/214')).toBe(false);
    expect(isXUrl('https://notx.com/mayabuilds')).toBe(false);
    expect(isXUrl('mayabuilds')).toBe(false);
  });
});
