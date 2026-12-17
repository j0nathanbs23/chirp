import { useState } from 'react';

type Props = {
  handles: string[];
  onSave: (handles: string[]) => void;
  hasNativeBridge: boolean;
};

/** Comma or newline separated handles, cleaned and capped at 25 accounts. */
export function parseHandles(value: string): string[] {
  const parts = value
    .split(/[\s,]+/)
    .map((part) => part.trim().replace(/^@/, ''))
    .filter(Boolean);

  const unique: string[] = [];
  for (const part of parts) {
    const handle = part.toLowerCase();
    if (/^[a-z0-9_]{1,15}$/.test(handle) && !unique.includes(handle)) {
      unique.push(handle);
    }
    if (unique.length >= 25) break;
  }
  return unique;
}

export function FollowingEditor({ handles, onSave, hasNativeBridge }: Props) {
  const [draft, setDraft] = useState(handles.join(', '));
  const [saved, setSaved] = useState(false);

  return (
    <div className="following-editor">
      <label className="field">
        <span>Accounts to read</span>
        <textarea
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setSaved(false);
          }}
          rows={3}
          placeholder="nasa, x, …"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
      </label>
      <p className="field-hint">
        {handles.length === 0
          ? 'No accounts yet. The Following tab stays empty until you add some.'
          : `Reading ${handles.length} account${handles.length === 1 ? '' : 's'}.`}{' '}
        Comma or newline separated, no @ needed, up to 25.
      </p>
      <button
        type="button"
        className="button"
        disabled={!hasNativeBridge}
        onClick={() => {
          onSave(parseHandles(draft));
          setSaved(true);
        }}
      >
        {saved ? 'Saved' : 'Save following list'}
      </button>
      {!hasNativeBridge ? (
        <p className="field-hint">The list is stored by the Android app.</p>
      ) : null}
    </div>
  );
}
