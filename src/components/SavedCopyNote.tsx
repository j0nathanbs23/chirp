/** Shown where content came from the mirror's disk cache because the mirror was unreachable. */
export function SavedCopyNote() {
  return (
    <p className="tweet-note tweet-note-inline">
      Saved copy: the mirror was unreachable, so this is what Chirp read last time.
    </p>
  );
}
