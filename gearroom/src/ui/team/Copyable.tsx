import { useEffect, useRef, useState } from 'react';
import { copyText } from '../copyText';

export const MANUAL_COPY = 'Zaznaczono — skopiuj ręcznie (Ctrl/Cmd+C).';

/**
 * A read-only field with `Kopiuj` and its feedback. Without a working clipboard the text is selected (and focused)
 * for a manual copy.
 */
export function Copyable({ text, label, multiline = false }: { text: string; label: string; multiline?: boolean }) {
  const [result, setResult] = useState<'copied' | 'manual' | null>(null);
  const [selectNonce, setSelectNonce] = useState(0);
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const setField = (el: HTMLInputElement | HTMLTextAreaElement | null) => { fieldRef.current = el; };

  useEffect(() => {
    if (!selectNonce) return;
    fieldRef.current?.focus();
    fieldRef.current?.select();
  }, [selectNonce]);

  const copy = async () => {
    const r = await copyText(text);
    setResult(r);
    if (r === 'manual') setSelectNonce((n) => n + 1);
  };

  return (
    <div className="team-copy">
      {multiline
        ? <textarea ref={setField} className="team-copy__field" readOnly rows={4} aria-label={label} value={text} />
        : <input ref={setField} className="team-copy__field" readOnly aria-label={label} value={text} />}
      <button type="button" className="btn team-copy__btn" onClick={() => void copy()}>Kopiuj</button>
      {/* The live region stays in the DOM (a region added with its text may not be announced). */}
      <p role="status" className="team__note">
        {result === 'copied' ? 'Skopiowano.' : result === 'manual' ? MANUAL_COPY : ''}
      </p>
    </div>
  );
}
