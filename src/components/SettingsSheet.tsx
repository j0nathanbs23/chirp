import { useCallback, useEffect, useState } from 'react';
import type { AppVersion } from '../types';
import { linkStatus, openLinkSettings, type LinkStatus } from '../bridge';
import { FollowingEditor } from './FollowingEditor';
import { CloseIcon } from './Icons';

type Props = {
  open: boolean;
  onClose: () => void;
  following: string[];
  onFollowingChange: (handles: string[]) => void;
  mirror: string;
  onMirrorChange: (value: string) => void;
  version: AppVersion | null;
  inApp: boolean;
};

const DOMAINS: { key: keyof LinkStatus; label: string }[] = [
  { key: 'x', label: 'x.com' },
  { key: 'twitter', label: 'twitter.com' },
];

export function SettingsSheet({
  open,
  onClose,
  following,
  onFollowingChange,
  mirror,
  onMirrorChange,
  version,
  inApp,
}: Props) {
  const [status, setStatus] = useState<LinkStatus>({ x: false, twitter: false });
  const [mirrorDraft, setMirrorDraft] = useState(mirror);
  const ready = status.x && status.twitter;

  const refresh = useCallback(() => {
    setStatus(linkStatus());
    setMirrorDraft(mirror);
  }, [mirror]);

  useEffect(() => {
    if (!open) return;
    refresh();

    // Re-check when the user comes back from Android's link settings screen.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [open, refresh]);

  if (!open) return null;

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Chirp settings"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sheet-head">
          <h2>Settings</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close settings">
            <CloseIcon />
          </button>
        </header>

        <h3>Open X links in Chirp</h3>

        {!inApp ? (
          <>
            <span className="status na">Browser preview</span>
            <p>
              Link handling lives in the Android app. When Chrome, Messages or any other app opens an
              x.com or twitter.com link, Android can hand it to Chirp instead.
            </p>
          </>
        ) : (
          <>
            <span className={`status ${ready ? 'on' : 'off'}`}>
              {ready ? 'Chirp opens X links' : 'Needs your approval'}
            </span>

            <ul className="link-status">
              {DOMAINS.map(({ key, label }) => (
                <li key={key} className={status[key] ? 'on' : 'off'}>
                  <code>{label}</code>
                  <span>{status[key] ? 'opens here' : 'opens in browser'}</span>
                </li>
              ))}
            </ul>

            {ready ? (
              <p>
                Tapping an x.com or twitter.com link in another app now opens it here, without ads and
                without a login.
              </p>
            ) : (
              <>
                <p>
                  Android sends a site&rsquo;s links to the browser until you approve the app for that
                  domain, and it approves each domain separately — so both rows above have to say
                  &ldquo;opens here&rdquo;.
                </p>
                <ol className="steps">
                  <li>Tap the button below to open Chirp&rsquo;s link settings.</li>
                  <li>
                    Turn on <strong>Open supported links</strong>, then tick <code>x.com</code> and{' '}
                    <code>twitter.com</code> under &ldquo;Links to open in this app&rdquo;.
                  </li>
                  <li>
                    If the official X app is installed, turn <em>its</em> links off first — Android
                    lets only one app own a domain.
                  </li>
                  <li>On Samsung: Settings → Apps → Choose default apps → Opening links → Chirp.</li>
                </ol>
                <button type="button" className="button primary" onClick={openLinkSettings}>
                  Open Android link settings
                </button>
              </>
            )}

            <p className="sheet-note">
              Links you tap on a page that is already open <em>inside</em> Chrome stay in Chrome. Share
              those to Chirp instead — that needs no approval at all.
            </p>
          </>
        )}

        <h3>Following</h3>
        <FollowingEditor handles={following} onSave={onFollowingChange} hasNativeBridge={inApp} />

        <h3>Reading source</h3>
        <p>
          Posts, profiles and replies are read through a public mirror that needs no account.
          Only change this if your network blocks the default host.
        </p>
        <label className="field">
          <span>Mirror address</span>
          <input
            value={mirrorDraft}
            onChange={(event) => setMirrorDraft(event.target.value)}
            placeholder="https://api.fxtwitter.com/2"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          className="button"
          disabled={!inApp}
          onClick={() => onMirrorChange(mirrorDraft.trim())}
        >
          Save mirror
        </button>

        <h3>Why verification isn't automatic</h3>
        <p>
          Silent link opening requires the site owner to publish a verification file on their own
          domain. Only X can do that for x.com, so every third-party reader — including this one —
          needs the manual approval above.
        </p>

        <h3>What Chirp does</h3>
        <ul>
          <li>No account, no cookies, no analytics.</li>
          <li>Opening a link reads that one post, its media and its replies through the mirror.</li>
          <li>Sharing a link to Chirp from Chrome or Messages works without any approval.</li>
        </ul>

        <h3>What is bundled</h3>
        <p>
          The <em>For you</em> tab ships with the app: X&rsquo;s timeline endpoints need a session, so
          there is nothing honest to fetch there. <em>Following</em> reads the accounts you list above.
        </p>

        <div className="sheet-footer">
          <button type="button" className="button" onClick={onClose}>
            Close
          </button>
          {version ? (
            <span className="version">
              Chirp {version.name} ({version.code})
            </span>
          ) : null}
        </div>
      </section>
    </div>
  );
}
