import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Box, Braces, Network, Play, X } from 'lucide-react';
import { KNOWLEDGE_GRAPH, conceptsUsedByWorld, getConcept } from '../core/knowledgeGraph';
import { worldStore } from '../core/worldStore';
import { useWorldSnapshot } from './useWorld';

interface KnowledgeOverlayProps {
  open: boolean;
  initialConcept?: string;
  onClose: () => void;
}

export function KnowledgeOverlay({ open, initialConcept = 'if', onClose }: KnowledgeOverlayProps) {
  const snapshot = useWorldSnapshot();
  const [activeId, setActiveId] = useState(initialConcept);
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setActiveId(getConcept(initialConcept)?.id ?? 'if');
      setHistory([]);
    }
  }, [initialConcept, open]);

  const active = getConcept(activeId) ?? KNOWLEDGE_GRAPH.if!;
  const usage = useMemo(
    () => conceptsUsedByWorld(active.id, snapshot.entities, snapshot.behaviors),
    [active.id, snapshot.behaviors, snapshot.entities],
  );

  if (!open) return null;

  const navigate = (next: string) => {
    if (!getConcept(next)) return;
    setHistory((items) => [...items, active.id]);
    setActiveId(getConcept(next)!.id);
  };

  const back = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setActiveId(previous);
    setHistory((items) => items.slice(0, -1));
  };

  return (
    <div className="modal-scrim" role="dialog" aria-modal="true" aria-label="Programming knowledge graph">
      <section className="knowledge-shell glass-panel">
        <header className="modal-header">
          <div className="modal-header__title">
            <Network size={18} />
            <div><span className="eyebrow">Knowledge graph</span><h2>{active.term}</h2></div>
          </div>
          <div className="modal-header__actions">
            <button className="icon-button" onClick={back} disabled={!history.length} aria-label="Go back"><ArrowLeft size={18} /></button>
            <button className="icon-button" onClick={onClose} aria-label="Close knowledge graph"><X size={19} /></button>
          </div>
        </header>

        <div className="knowledge-layout">
          <aside className="concept-index" aria-label="Concept index">
            {Object.values(KNOWLEDGE_GRAPH).map((item) => (
              <button key={item.id} className={item.id === active.id ? 'is-active' : ''} onClick={() => navigate(item.id)}>
                <span>{item.term}</span><small>{item.category}</small>
              </button>
            ))}
          </aside>

          <main className="concept-detail">
            <div className="concept-badge">{active.category}</div>
            <section className="concept-copy-grid">
              <div><span className="section-kicker">Programming meaning</span><p>{active.programmingMeaning}</p></div>
              <div><span className="section-kicker">Normal-language meaning</span><p>{active.normalMeaning}</p></div>
            </section>
            <section className="concept-world-example">
              <Box size={17} /><div><span className="section-kicker">World example</span><p>{active.worldExample}</p></div>
            </section>
            <section>
              <span className="section-kicker"><Braces size={14} /> Structure</span>
              <pre className="code-block"><code>{active.structure}</code></pre>
            </section>
            <section>
              <span className="section-kicker">Connects to</span>
              <div className="concept-network" aria-label={`Concepts connected to ${active.term}`}>
                <div className="concept-network__center">{active.term}</div>
                {active.connectsTo.map((related) => (
                  <button key={related} onClick={() => navigate(related)} disabled={!getConcept(related)}>{getConcept(related)?.term ?? related}</button>
                ))}
              </div>
            </section>
            {active.demonstration && (
              <section className="demo-callout"><Play size={16} /><div><span className="section-kicker">Try it in this world</span><p>{active.demonstration}</p></div></section>
            )}
            <section>
              <span className="section-kicker">Using this now</span>
              <div className="usage-list">
                {usage.entities.map((entity) => (
                  <button key={entity.id} onClick={() => { worldStore.selectEntity(entity.id); onClose(); }}>
                    <span>{entity.name}</span><small>{entity.kind}</small>
                  </button>
                ))}
                {usage.behaviors.map((behavior) => <div key={behavior.id}><span>{behavior.name}</span><small>behavior</small></div>)}
                {!usage.entities.length && !usage.behaviors.length && <p className="muted">No current world object uses this concept yet.</p>}
              </div>
            </section>
          </main>
        </div>
      </section>
    </div>
  );
}
