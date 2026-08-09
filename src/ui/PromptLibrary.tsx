import { Copy, History, Play, X } from 'lucide-react';
import type { PromptRecord } from '../core/model';

interface PromptLibraryProps {
  open: boolean;
  prompts: PromptRecord[];
  onClose: () => void;
  onReplay: (prompt: PromptRecord) => void;
  onDuplicateText: (prompt: PromptRecord) => void;
}

export function PromptLibrary({ open, prompts, onClose, onReplay, onDuplicateText }: PromptLibraryProps) {
  if (!open) return null;
  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Prompt intent library">
      <section className="prompt-library glass-panel">
        <header className="modal-header">
          <div className="modal-header__title"><History size={18} /><div><span className="eyebrow">Intent graph</span><h2>Things you asked the world to do</h2></div></div>
          <button className="icon-button" onClick={onClose} aria-label="Close prompt library"><X size={19} /></button>
        </header>
        <div className="prompt-card-grid">
          {prompts.map((prompt) => (
            <article className="prompt-card" key={prompt.id}>
              <div className={`prompt-card__status prompt-card__status--${prompt.status}`}>{prompt.status.replace('-', ' ')}</div>
              <p>“{prompt.text}”</p>
              <div className="prompt-card__interpretation">
                {prompt.interpretation.slice(0, 4).map((item) => <span key={`${item.label}-${item.value}`}><small>{item.label}</small>{item.value}</span>)}
              </div>
              <div className="concept-chips">{prompt.concepts.slice(0, 5).map((item) => <span key={item}>{item}</span>)}</div>
              <footer>
                <button onClick={() => onDuplicateText(prompt)}><Copy size={14} /> Edit a copy</button>
                <button onClick={() => onReplay(prompt)}><Play size={14} /> Run again</button>
              </footer>
            </article>
          ))}
          {!prompts.length && <div className="empty-state"><History size={30} /><h3>No retained intents yet</h3><p>Ask the world to make or change something. Every prompt will remain inspectable here.</p></div>}
        </div>
      </section>
    </div>
  );
}
