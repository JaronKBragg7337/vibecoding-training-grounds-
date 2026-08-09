import { useEffect, useMemo, useState } from 'react';
import {
  Activity, Binary, BookOpen, Box, Braces, Bug, ChevronDown, ChevronRight, CircleDot,
  Copy, Eye, Gauge, Layers3, Link2, Network, Pause, Play, RotateCcw, Save, Sparkles,
  Trash2, Variable, X,
} from 'lucide-react';
import type { BehaviorProgram, PropertyValue, WorldEntity } from '../core/model';
import { getConcept, tokenizeExplainableCode } from '../core/knowledgeGraph';
import { behaviorToAbstractionLayers, behaviorToCode, behaviorToPlainLanguage, behaviorToVisualGraph } from '../core/representations';
import { compileBehaviorCode, compileCodeToIntent } from '../core/safeCodeCompiler';
import { worldStore } from '../core/worldStore';
import { useWorldSnapshot } from './useWorld';

type InspectorTab = 'intent' | 'code' | 'logic' | 'inside' | 'state' | 'debug' | 'learn';

interface InspectorPanelProps {
  open: boolean;
  onClose: () => void;
  onKnowledge: (concept: string) => void;
  onToast: (message: string, tone?: 'good' | 'warn' | 'bad') => void;
}

const tabs: Array<{ id: InspectorTab; label: string; icon: typeof Box }> = [
  { id: 'intent', label: 'Intent', icon: Sparkles },
  { id: 'code', label: 'Code', icon: Braces },
  { id: 'logic', label: 'Logic', icon: Network },
  { id: 'inside', label: 'Inside', icon: Layers3 },
  { id: 'state', label: 'State', icon: Variable },
  { id: 'debug', label: 'Debug', icon: Bug },
  { id: 'learn', label: 'Learn', icon: BookOpen },
];

function findBehavior(entity: WorldEntity, behaviors: BehaviorProgram[]): BehaviorProgram | undefined {
  return behaviors.find((behavior) => entity.behaviorIds.includes(behavior.id))
    ?? behaviors.find((behavior) => behavior.physical?.nodeIds.includes(entity.id));
}

function ValueBadge({ value }: { value: PropertyValue | undefined }) {
  if (typeof value === 'boolean') return <span className={`value-badge value-badge--${value ? 'true' : 'false'}`}>{value ? 'true · 1' : 'false · 0'}</span>;
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return <code>{`{ ${value.x.toFixed(2)}, ${value.y.toFixed(2)}, ${value.z.toFixed(2)} }`}</code>;
  if (Array.isArray(value)) return <code>[{value.join(', ')}]</code>;
  return <span>{String(value ?? 'undefined')}</span>;
}

function LiveProperty({ entity, name, value, state = false }: { entity: WorldEntity; name: string; value: PropertyValue; state?: boolean }) {
  const editable = !state && (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string');
  const update = (next: string | boolean) => {
    let parsed: PropertyValue = next;
    if (typeof value === 'number') parsed = Number(next);
    if (typeof value === 'boolean') parsed = Boolean(next);
    worldStore.updateEntityProperty(entity.id, name, parsed);
  };
  return (
    <div className="property-row">
      <code>{name}</code>
      {editable && typeof value === 'boolean'
        ? <button className={`boolean-toggle ${value ? 'is-on' : ''}`} onClick={() => update(!value)}><span />{value ? 'true' : 'false'}</button>
        : editable
          ? <input aria-label={`${name} value`} value={String(value)} type={typeof value === 'number' ? 'number' : 'text'} step="any" onChange={(event) => update(event.target.value)} />
          : <ValueBadge value={value} />}
    </div>
  );
}

export function InspectorPanel({ open, onClose, onKnowledge, onToast }: InspectorPanelProps) {
  const snapshot = useWorldSnapshot();
  const entity = snapshot.entities.find((item) => item.id === snapshot.selectedEntityId);
  const candidateBehavior = entity ? findBehavior(entity, snapshot.behaviors) : undefined;
  const [tab, setTab] = useState<InspectorTab>('intent');
  const [behaviorId, setBehaviorId] = useState<string>();
  const [codeDraft, setCodeDraft] = useState('');
  const [layerIndex, setLayerIndex] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const behaviorsForEntity = useMemo(() => entity
    ? snapshot.behaviors.filter((behavior) => entity.behaviorIds.includes(behavior.id) || behavior.physical?.nodeIds.includes(entity.id))
    : [], [entity, snapshot.behaviors]);
  const behavior = behaviorsForEntity.find((item) => item.id === behaviorId) ?? candidateBehavior;
  const directBehavior = behavior ? worldStore.getBehavior(behavior.id) : undefined;

  useEffect(() => {
    setBehaviorId(candidateBehavior?.id);
    setTab('intent');
    setConfirmDelete(false);
  }, [candidateBehavior?.id, entity?.id]);

  useEffect(() => {
    if (directBehavior) setCodeDraft(behaviorToCode(directBehavior, worldStore.entities));
    else if (entity) setCodeDraft(`${entity.kind.replaceAll('-', '')}.moveForward(2);`);
  }, [directBehavior?.generatedCode, directBehavior?.id, entity?.id]);

  const prompt = entity
    ? [...snapshot.prompts].reverse().find((item) => item.entityIds.includes(entity.id) || item.subjectId === entity.id)
    : undefined;
  const graph = directBehavior ? behaviorToVisualGraph(directBehavior, worldStore.entities, worldStore.relationships) : undefined;
  const layers = directBehavior ? behaviorToAbstractionLayers(directBehavior, worldStore.entities, worldStore.relationships) : [];
  const activeLayer = layers[layerIndex] ?? layers[0];

  if (!open || !entity) return null;

  const applyCode = () => {
    if (directBehavior) {
      const result = compileBehaviorCode(codeDraft, directBehavior, worldStore.entities);
      if (!result.value) {
        onToast(result.errors[0] ?? 'The code could not be compiled.', 'bad');
        return;
      }
      const next = result.value;
      next.generatedCode = codeDraft;
      next.plainLanguage = behaviorToPlainLanguage(next, worldStore.entities);
      worldStore.updateBehavior(next.id, next);
      if (next.physical && next.condition?.type === 'distance') {
        const sensorId = next.physical.nodeIds[0];
        if (sensorId) worldStore.updateEntityProperty(sensorId, 'radius', next.condition.value);
      }
      onToast('Code compiled into the shared behavior.', 'good');
    } else {
      const result = compileCodeToIntent(codeDraft, { selectedEntity: entity, entities: worldStore.entities });
      if (!result.value) {
        onToast(result.errors[0] ?? 'The code is outside the safe subset.', 'bad');
        return;
      }
      worldStore.applyIntent(result.value);
      onToast('Code became validated world instructions.', 'good');
    }
  };

  const updateThreshold = (value: number) => {
    if (!directBehavior?.condition || directBehavior.condition.type !== 'distance') return;
    const next = structuredClone(directBehavior);
    if (!next.condition || next.condition.type !== 'distance') return;
    next.condition.value = value;
    next.generatedCode = behaviorToCode(next, worldStore.entities);
    next.plainLanguage = behaviorToPlainLanguage(next, worldStore.entities);
    worldStore.updateBehavior(next.id, next);
    if (next.physical) {
      const sensorId = next.physical.nodeIds[0];
      if (sensorId) worldStore.updateEntityProperty(sensorId, 'radius', value);
    }
  };

  const updatePhysicalOperator = (operator: 'BUFFER' | 'NOT') => {
    if (!directBehavior?.physical) return;
    const logicId = directBehavior.physical.nodeIds.find((id) => worldStore.entities.get(id)?.kind === 'logic-node');
    if (!logicId) return;
    const current = String(worldStore.entities.get(logicId)?.properties.operator ?? 'BUFFER');
    if (current === operator) return;
    worldStore.updateEntityProperty(logicId, 'operator', operator);
    const next = structuredClone(directBehavior);
    [next.whenTrue, next.whenFalse] = [next.whenFalse, next.whenTrue];
    next.generatedCode = behaviorToCode(next, worldStore.entities);
    next.plainLanguage = behaviorToPlainLanguage(next, worldStore.entities);
    worldStore.updateBehavior(next.id, next);
  };

  const relatedRelationships = snapshot.relationships.filter((item) => item.subjectId === entity.id || item.objectId === entity.id || item.objectIds?.includes(entity.id));
  const filteredDiagnostics = snapshot.diagnostics.filter((item) => !item.entityId || item.entityId === entity.id || item.behaviorId === behavior?.id);
  const filteredTraces = snapshot.traces.filter((item) => !item.entityId || item.entityId === entity.id || item.behaviorId === behavior?.id).slice(0, 18);
  const liveSignal = entity.state.output ?? entity.state.signal ?? entity.state.isOn;

  return (
    <aside className="inspector glass-panel" aria-label={`Inspector for ${entity.name}`}>
      <header className="inspector__header">
        <div className="entity-avatar" data-kind={entity.kind}><Box size={20} /></div>
        <div className="inspector__identity">
          <span className="eyebrow">{entity.kind.replaceAll('-', ' ')}</span>
          <h2>{entity.name}</h2>
        </div>
        {typeof liveSignal === 'boolean' && <div className={`live-bit ${liveSignal ? 'is-on' : ''}`} title="Live runtime boolean"><CircleDot size={13} />{liveSignal ? 1 : 0}</div>}
        <button className="icon-button" onClick={onClose} aria-label="Close inspector"><X size={18} /></button>
      </header>

      {behaviorsForEntity.length > 1 && (
        <label className="behavior-picker"><span>Behavior</span><select value={behavior?.id} onChange={(event) => setBehaviorId(event.target.value)}>{behaviorsForEntity.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={14} /></label>
      )}

      <nav className="inspector-tabs" aria-label="Object representations">
        {tabs.map((item) => <button key={item.id} className={tab === item.id ? 'is-active' : ''} onClick={() => setTab(item.id)} title={item.label}><item.icon size={16} /><span>{item.label}</span></button>)}
      </nav>

      <div className="inspector__body">
        {tab === 'intent' && (
          <div className="panel-stack">
            <section className="object-summary"><p>{entity.description}</p><div className="concept-chips">{entity.tags.filter((tag) => !['starter', entity.kind].includes(tag)).slice(0, 6).map((tag) => <span key={tag}>{tag}</span>)}</div></section>
            {prompt ? (
              <section className="intent-card">
                <span className="section-kicker">You said</span><blockquote>“{prompt.text}”</blockquote>
                <div className="representation-arrow"><ChevronDown size={16} /></div>
                <span className="section-kicker">World interpretation</span>
                <div className="interpretation-grid">{prompt.interpretation.map((item) => <div key={`${item.label}-${item.value}`}><small>{item.label}</small><strong>{item.value}</strong></div>)}</div>
                {prompt.explanation && <p className="plain-explanation">{prompt.explanation}</p>}
              </section>
            ) : (
              <section className="intent-card intent-card--system">
                <span className="section-kicker">Starting-world object</span>
                <p>This object is registered in the same entity model used by prompts, code, logic, rendering, and saving. Give it an intent from the command bar.</p>
              </section>
            )}
            <section>
              <span className="section-kicker">What can this do?</span>
              <div className="capability-list">{entity.capabilities.map((capability) => <button key={capability} onClick={() => onKnowledge('method')}><code>{capability}()</code><ChevronRight size={14} /></button>)}</div>
            </section>
            <button className="enter-machine-button" onClick={() => setTab('inside')}><Layers3 size={18} /><span><strong>How does this work?</strong><small>Descend through every representation</small></span><ChevronRight size={17} /></button>
          </div>
        )}

        {tab === 'code' && (
          <div className="panel-stack code-editor-panel">
            <div className="safe-runtime-note"><Save size={15} /><p><strong>Capability sandbox</strong> — parsed into approved world instructions; never passed to unrestricted eval().</p></div>
            <label className="field-label"><span>JavaScript representation</span><textarea className="code-editor" value={codeDraft} onChange={(event) => setCodeDraft(event.target.value)} spellCheck={false} rows={11} /></label>
            <div className="editor-actions"><button onClick={() => setCodeDraft(directBehavior ? behaviorToCode(directBehavior, worldStore.entities) : codeDraft)}><RotateCcw size={15} /> Reset view</button><button className="primary-button" onClick={applyCode}><Play size={15} /> Apply code</button></div>
            <section className="explainable-code">
              <span className="section-kicker"><Eye size={14} /> Tap a term to explore it</span>
              <pre><code>{tokenizeExplainableCode(codeDraft).map((token, index) => token.conceptId
                ? <button key={`${token.text}-${index}`} onClick={() => onKnowledge(token.conceptId!)}>{token.text}</button>
                : <span key={`${token.text}-${index}`}>{token.text}</span>)}</code></pre>
            </section>
            {directBehavior && <section className="translation-card"><span className="section-kicker">Plain-language translation</span><p>{behaviorToPlainLanguage(directBehavior, worldStore.entities)}</p></section>}
          </div>
        )}

        {tab === 'logic' && (
          <div className="panel-stack">
            {directBehavior && graph ? (
              <>
                <div className="logic-toolbar">
                  <button className={directBehavior.enabled ? 'is-active' : ''} onClick={() => worldStore.updateBehavior(directBehavior.id, { enabled: !directBehavior.enabled })}>{directBehavior.enabled ? <Pause size={14} /> : <Play size={14} />}{directBehavior.enabled ? 'Running' : 'Paused'}</button>
                  {directBehavior.physical && <label>Gate<select value={String(worldStore.entities.get(directBehavior.physical.nodeIds.find((id) => worldStore.entities.get(id)?.kind === 'logic-node') ?? '')?.properties.operator ?? 'BUFFER')} onChange={(event) => updatePhysicalOperator(event.target.value as 'BUFFER' | 'NOT')}><option>BUFFER</option><option>NOT</option></select></label>}
                </div>
                {directBehavior.condition?.type === 'distance' && (
                  <label className="threshold-control"><span>Distance threshold <strong>{directBehavior.condition.value.toFixed(1)} m</strong></span><input type="range" min="0.5" max="30" step="0.5" value={directBehavior.condition.value} onChange={(event) => updateThreshold(Number(event.target.value))} /></label>
                )}
                <div className="logic-graph" data-physical={Boolean(directBehavior.physical)}>
                  {graph.nodes.map((node, index) => (
                    <div className="logic-node-wrap" key={node.id}>
                      {index > 0 && <div className={`logic-wire ${graph.edges[index - 1]?.value ? 'is-on' : ''}`}><span>{graph.edges[index - 1]?.label}</span></div>}
                      <button className={`logic-node logic-node--${node.kind} ${node.value === true ? 'is-on' : ''}`} onClick={() => node.entityId && worldStore.selectEntity(node.entityId)}>
                        <small>{node.kind}</small><strong>{node.label}</strong><span>{node.detail}</span>{node.value !== undefined && <b>{Boolean(node.value) ? '1' : '0'}</b>}
                      </button>
                    </div>
                  ))}
                </div>
                {directBehavior.physical && <div className="physical-proof"><Activity size={16} /><p>The illuminated links are reading <strong>relationship.signalValue</strong> from the runtime. They are not a decorative copy.</p></div>}
              </>
            ) : <div className="empty-state"><Network size={28} /><h3>No behavior graph yet</h3><p>Describe a continuous behavior for this object, then its validated graph will appear here.</p></div>}
          </div>
        )}

        {tab === 'inside' && (
          <div className="panel-stack">
            {directBehavior && activeLayer ? (
              <>
                <div className="depth-header"><div><span className="eyebrow">Enter the machine</span><h3>{activeLayer.title}</h3></div><span className="depth-level">Level {activeLayer.level} / {layers.length}</span></div>
                <div className="depth-rail" role="tablist" aria-label="Abstraction depth">
                  {layers.map((layer, index) => <button key={layer.id} className={index === layerIndex ? 'is-active' : ''} onClick={() => setLayerIndex(index)} title={layer.title}><span>{layer.level}</span><small>{layer.id}</small></button>)}
                </div>
                <section className={`depth-chamber depth-chamber--${activeLayer.id}`}>
                  <div className="depth-chamber__glow" />
                  <span className="section-kicker">{activeLayer.summary}</span>
                  {['intent', 'code', 'operations', 'storage'].includes(activeLayer.id) ? <pre><code>{activeLayer.detail}</code></pre> : <p>{activeLayer.detail}</p>}
                  {activeLayer.id === 'binary' && <div className="bit-tunnel"><span>0</span><span>1</span><span>0</span><span>1</span><span>{Boolean(directBehavior.runtimeState.lastCondition) ? 1 : 0}</span></div>}
                </section>
                <div className="depth-navigation"><button disabled={layerIndex === 0} onClick={() => setLayerIndex((value) => value - 1)}>Go more abstract</button><button disabled={layerIndex === layers.length - 1} onClick={() => setLayerIndex((value) => value + 1)}>Go deeper <ChevronRight size={14} /></button></div>
                <p className="future-note">This first “inside” view is inspectable now. Its graph data is spatial and entity-linked so a future release can instantiate the same nodes as a traversable interior without changing the runtime model.</p>
              </>
            ) : <div className="empty-state"><Layers3 size={28} /><h3>Nothing to enter yet</h3><p>Add a behavior to create an abstraction stack for this object.</p></div>}
          </div>
        )}

        {tab === 'state' && (
          <div className="panel-stack">
            <section><span className="section-kicker">Transform · real world units</span><div className="transform-readout"><div><small>POSITION</small><code>x {entity.transform.position.x.toFixed(2)}<br />y {entity.transform.position.y.toFixed(2)}<br />z {entity.transform.position.z.toFixed(2)}</code></div><div><small>ROTATION</small><code>x {entity.transform.rotation.x.toFixed(2)}<br />y {entity.transform.rotation.y.toFixed(2)}<br />z {entity.transform.rotation.z.toFixed(2)}</code></div><div><small>SCALE</small><code>x {entity.transform.scale.x.toFixed(2)}<br />y {entity.transform.scale.y.toFixed(2)}<br />z {entity.transform.scale.z.toFixed(2)}</code></div></div></section>
            <section><span className="section-kicker">Editable properties</span><div className="property-table">{Object.entries(entity.properties).map(([name, value]) => <LiveProperty key={name} entity={entity} name={name} value={value} />)}</div></section>
            <section><span className="section-kicker">Live runtime state</span><div className="property-table">{Object.entries(entity.state).map(([name, value]) => <LiveProperty key={name} entity={entity} name={name} value={value} state />)}</div></section>
            <section><span className="section-kicker"><Link2 size={14} /> Relationships</span><div className="relationship-list">{relatedRelationships.map((relationship) => <div key={relationship.id} className={relationship.kind === 'signal-link' && relationship.signalValue ? 'is-on' : ''}><span>{relationship.kind.replaceAll('-', ' ')}</span><p>{relationship.note}</p>{relationship.kind === 'signal-link' && <b>{relationship.signalValue ? 1 : 0}</b>}</div>)}{!relatedRelationships.length && <p className="muted">No semantic relationships yet.</p>}</div></section>
          </div>
        )}

        {tab === 'debug' && (
          <div className="panel-stack">
            <div className="debug-status"><Gauge size={18} /><div><strong>{filteredDiagnostics.filter((item) => item.severity === 'error').length ? 'Needs attention' : 'Runtime healthy'}</strong><span>{filteredDiagnostics.length} contextual diagnostic{filteredDiagnostics.length === 1 ? '' : 's'}</span></div></div>
            <section><span className="section-kicker">Diagnostics</span><div className="diagnostic-list">{filteredDiagnostics.map((item) => <article key={item.id} data-severity={item.severity}><header><Bug size={15} /><strong>{item.title}</strong><span>{item.severity}</span></header><code>{item.technical}</code><p>{item.translation}</p>{item.expected && <div className="expected-actual"><span><small>EXPECTED</small>{item.expected}</span><span><small>ACTUAL</small>{item.actual}</span></div>}<div className="repair-list">{item.fixes.map((fix) => <button key={fix} onClick={() => setCodeDraft(fix)}>{fix}</button>)}</div></article>)}{!filteredDiagnostics.length && <p className="muted">No relevant errors. Try applying <code>robot.follow(missingTarget)</code> to see contextual debugging.</p>}</div></section>
            <section><span className="section-kicker">Live trace</span><div className="trace-list">{filteredTraces.map((trace) => <div key={trace.id}><span className={`trace-icon trace-icon--${trace.kind}`} /><time>{new Date(trace.time).toLocaleTimeString([], { minute: '2-digit', second: '2-digit' })}</time><p><strong>{trace.message}</strong>{trace.detail && <small>{trace.detail}</small>}</p></div>)}</div></section>
          </div>
        )}

        {tab === 'learn' && (
          <div className="panel-stack">
            <section className="learning-summary"><BookOpen size={22} /><div><span className="eyebrow">Concepts living in this object</span><h3>{entity.learning.concepts.length + (behavior?.concepts.length ?? 0)} connected ideas</h3></div></section>
            <div className="learning-concepts">{[...new Set([...entity.learning.concepts, ...(behavior?.concepts ?? [])])].map((concept) => { const known = getConcept(concept); return <button key={concept} onClick={() => onKnowledge(known?.id ?? concept)}><span>{known?.term ?? concept}</span><small>{known?.normalMeaning ?? 'Explore how this concept connects to the current world.'}</small><ChevronRight size={15} /></button>; })}</div>
          </div>
        )}
      </div>

      <footer className="inspector__footer">
        {!confirmDelete ? (
          <><button onClick={() => { worldStore.duplicateEntity(entity.id); onToast(`Duplicated ${entity.name}.`, 'good'); }}><Copy size={15} /> Duplicate</button><button className="danger-ghost" onClick={() => setConfirmDelete(true)}><Trash2 size={15} /> Delete</button></>
        ) : (
          <div className="delete-confirm"><span>Delete {entity.name} and connected logic?</span><button onClick={() => setConfirmDelete(false)}>Cancel</button><button className="danger-button" onClick={() => { worldStore.deleteEntity(entity.id); onClose(); onToast(`${entity.name} deleted.`, 'warn'); }}>Delete</button></div>
        )}
      </footer>
    </aside>
  );
}
