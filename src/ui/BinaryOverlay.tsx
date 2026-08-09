import { useMemo, useState } from 'react';
import { Binary, ChevronRight, Play, X } from 'lucide-react';
import { decodeBinaryToText, encodeTextToBinary } from '../core/binary';

interface BinaryOverlayProps {
  open: boolean;
  onClose: () => void;
  onRunInstruction: (instruction: string) => void;
}

export function BinaryOverlay({ open, onClose, onRunInstruction }: BinaryOverlayProps) {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [source, setSource] = useState('turn the lamp on');

  const encoded = useMemo(() => encodeTextToBinary(mode === 'encode' ? source : ''), [mode, source]);
  const decodeResult = useMemo(() => {
    if (mode !== 'decode') return { text: '', error: undefined as string | undefined };
    try {
      return { text: decodeBinaryToText(source), error: undefined as string | undefined };
    } catch (value) {
      return { text: '', error: value instanceof Error ? value.message : 'Could not decode the binary input.' };
    }
  }, [mode, source]);

  if (!open) return null;
  const resultText = mode === 'encode' ? encoded.text : decodeResult.text;

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Binary decipher lab">
      <section className="binary-shell glass-panel">
        <header className="modal-header">
          <div className="modal-header__title"><Binary size={19} /><div><span className="eyebrow">Decipher layer</span><h2>Information beneath the world</h2></div></div>
          <button className="icon-button" onClick={onClose} aria-label="Close binary lab"><X size={19} /></button>
        </header>
        <div className="segmented-control" role="tablist">
          <button className={mode === 'encode' ? 'is-active' : ''} onClick={() => { setMode('encode'); setSource('turn the lamp on'); }}>Text → binary</button>
          <button className={mode === 'decode' ? 'is-active' : ''} onClick={() => { setMode('decode'); setSource('01110100 01110010 01110101 01100101'); }}>Binary → text</button>
        </div>
        <div className="encoding-chain" aria-label="Encoding representation chain">
          <span>text</span><ChevronRight size={14} /><span>characters</span><ChevronRight size={14} /><span>UTF-8 bytes</span><ChevronRight size={14} /><span>bits</span><ChevronRight size={14} /><span>world intent</span>
        </div>
        <label className="field-label">
          <span>{mode === 'encode' ? 'Text or instruction' : '8-bit binary bytes'}</span>
          <textarea value={source} onChange={(event) => setSource(event.target.value)} rows={3} spellCheck={false} />
        </label>
        {decodeResult.error && <div className="inline-error">{decodeResult.error}</div>}
        <section className="binary-result">
          <span className="section-kicker">{mode === 'encode' ? 'UTF-8 binary' : 'Decoded text'}</span>
          <div className={mode === 'encode' ? 'binary-stream' : 'decoded-output'}>{mode === 'encode' ? encoded.binary || '—' : decodeResult.text || '—'}</div>
        </section>
        {mode === 'encode' && (
          <div className="character-grid">
            {encoded.characters.slice(0, 24).map((character, index) => (
              <article key={`${character.character}-${index}`}>
                <strong>{character.character === ' ' ? 'space' : character.character}</strong>
                <span>U+{character.codePoint.toString(16).toUpperCase().padStart(4, '0')}</span>
                <code>{character.binary.join(' ')}</code>
              </article>
            ))}
          </div>
        )}
        <div className="binary-truth-table">
          <div><span className="signal-dot signal-dot--off" />false <strong>0</strong></div>
          <div><span className="signal-dot signal-dot--on" />true <strong>1</strong></div>
          <p>These are the same boolean states carried by physical signal links in the world.</p>
        </div>
        <footer className="modal-footer">
          <p>Binary is an inspectable encoding layer—not a hidden replacement for the semantic runtime.</p>
          <button className="primary-button" disabled={!resultText.trim()} onClick={() => { onRunInstruction(resultText); onClose(); }}><Play size={16} /> Run decoded text as intent</button>
        </footer>
      </section>
    </div>
  );
}
