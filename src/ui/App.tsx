import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Binary, BookOpen, BoxSelect, Braces, Check, ChevronDown, CircleHelp, Copy, Crosshair,
  Code2, Download, Focus, Grip, History, Import, Info, Maximize2, Menu, MousePointer2,
  Move3d, Network, Play, Rotate3d, Save, Settings, Sparkles, Trash2, Undo2, X, Zap,
} from 'lucide-react';
import { INTENT_EXAMPLES, parseIntent } from '../core/intentParser';
import { attachAutosave, createPersistence, exportWorldJson, hydrateStore, importWorldJson } from '../core/persistence';
import { worldStore } from '../core/worldStore';
import type { PromptRecord } from '../core/model';
import type { WorldPerformance } from '../world/ThreeWorld';
import { BinaryOverlay } from './BinaryOverlay';
import { InspectorPanel } from './InspectorPanel';
import { KnowledgeOverlay } from './KnowledgeOverlay';
import { PromptLibrary } from './PromptLibrary';
import { WorldCanvas, type WorldCanvasHandle } from './WorldCanvas';
import { useWorldSnapshot } from './useWorld';

interface ToastState {
  message: string;
  tone: 'good' | 'warn' | 'bad';
}

export function App() {
  const snapshot = useWorldSnapshot();
  const worldRef = useRef<WorldCanvasHandle>(null);
  const commandRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const persistenceRef = useRef(createPersistence());
  const [ready, setReady] = useState(false);
  const [performance, setPerformance] = useState<WorldPerformance>({ fps: 0, drawCalls: 0, triangles: 0, quality: 'auto' });
  const [command, setCommand] = useState('');
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [knowledgeConcept, setKnowledgeConcept] = useState('if');
  const [binaryOpen, setBinaryOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [manipulationMode, setManipulationMode] = useState<'select' | 'translate' | 'rotate' | 'scale'>('select');
  const [toast, setToast] = useState<ToastState>();

  useEffect(() => {
    let detachAutosave: (() => void) | undefined;
    let disposed = false;
    void hydrateStore(worldStore, persistenceRef.current).then((loaded) => {
      if (disposed) return;
      detachAutosave = attachAutosave(worldStore, persistenceRef.current);
      if (loaded) setToast({ message: 'Your saved world was restored.', tone: 'good' });
    });
    return () => {
      disposed = true;
      detachAutosave?.();
    };
  }, []);

  useEffect(() => {
    if (snapshot.selectedEntityId) setInspectorOpen(true);
  }, [snapshot.selectedEntityId]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(undefined), 3400);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === '/' && !(document.activeElement instanceof HTMLInputElement) && !(document.activeElement instanceof HTMLTextAreaElement)) {
        event.preventDefault();
        commandRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setKnowledgeOpen(false);
        setBinaryOpen(false);
        setLibraryOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  const notify = useCallback((message: string, tone: ToastState['tone'] = 'good') => setToast({ message, tone }), []);
  const onReady = useCallback(() => setReady(true), []);
  const onPerformance = useCallback((value: WorldPerformance) => setPerformance(value), []);

  const runIntent = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const parsed = parseIntent(trimmed, {
      selectedEntity: worldStore.getSelectedEntity(),
      playerPosition: { ...worldStore.getPlayerState().position },
    });
    const result = worldStore.applyIntent(parsed);
    if (result.entityIds.length || result.behaviorIds.length) {
      notify(parsed.explanation || 'The world changed.', 'good');
      setInspectorOpen(true);
      setHelpOpen(false);
    } else notify(parsed.unresolved[0] ?? 'That intent needs more context.', 'warn');
    setCommand('');
  }, [notify]);

  const submitCommand = (event: React.FormEvent) => {
    event.preventDefault();
    runIntent(command);
  };

  const changeManipulationMode = (mode: typeof manipulationMode) => {
    setManipulationMode(mode);
    worldRef.current?.setManipulationMode(mode);
  };

  const openKnowledge = (concept: string) => {
    setKnowledgeConcept(concept);
    setKnowledgeOpen(true);
  };

  const replayPrompt = (prompt: PromptRecord) => {
    setLibraryOpen(false);
    runIntent(prompt.text);
  };

  const duplicatePromptText = (prompt: PromptRecord) => {
    setCommand(prompt.text);
    setLibraryOpen(false);
    requestAnimationFrame(() => commandRef.current?.focus());
  };

  const exportWorld = () => {
    const blob = new Blob([exportWorldJson(worldStore)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vibecoding-world-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    notify('World exported as portable JSON.', 'good');
  };

  const importWorld = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      worldStore.hydrate(importWorldJson(await file.text()));
      notify('World import validated and loaded.', 'good');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'That file is not a valid world save.', 'bad');
    } finally {
      event.target.value = '';
    }
  };

  const selected = snapshot.entities.find((entity) => entity.id === snapshot.selectedEntityId);
  const gateBehavior = snapshot.behaviors.find((behavior) => behavior.id === 'behavior-gate-lamp');
  const gateSignal = gateBehavior?.physical?.linkIds.at(-1)
    ? snapshot.relationships.find((item) => item.id === gateBehavior.physical!.linkIds.at(-1))?.signalValue
    : false;

  return (
    <main className="app-shell">
      <WorldCanvas ref={worldRef} onReady={onReady} onPerformance={onPerformance} />

      <header className="world-header">
        <div className="brand-lockup">
          <div className="brand-mark"><span /><span /><span /></div>
          <div><strong>Vibecoding</strong><small>Training Grounds</small></div>
          <span className="build-tag">FIELD BUILD 01</span>
        </div>
        <div className="world-vitals">
          <span title="Rendered frames per second">{performance.fps || '—'} FPS</span>
          <span title="World entities">{snapshot.entities.length} entities</span>
          <span className={`save-state save-state--${snapshot.saveState}`}><Save size={13} />{snapshot.saveState}</span>
        </div>
        <nav className="header-actions" aria-label="World tools">
          <button onClick={() => setLibraryOpen(true)} title="Prompt library"><History size={18} /><span>Intents</span></button>
          <button onClick={() => openKnowledge('if')} title="Knowledge graph"><BookOpen size={18} /><span>Learn</span></button>
          <button onClick={() => setBinaryOpen(true)} title="Binary decipher"><Binary size={18} /><span>Binary</span></button>
          <button className={settingsOpen ? 'is-active' : ''} onClick={() => setSettingsOpen((value) => !value)} title="Settings"><Settings size={18} /></button>
        </nav>
      </header>

      {settingsOpen && (
        <section className="settings-popover glass-panel">
          <header><span className="eyebrow">World settings</span><button className="icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={16} /></button></header>
          <label><span>Rendering quality</span><select value={snapshot.settings.quality} onChange={(event) => worldStore.setSettings({ quality: event.target.value as 'auto' | 'low' | 'high' })}><option value="auto">Auto</option><option value="low">Battery saver</option><option value="high">High fidelity</option></select></label>
          <label className="toggle-row"><span><strong>Transform snapping</strong><small>{snapshot.settings.snapSize} meter grid · 15° rotation</small></span><button className={`switch-control ${snapshot.settings.snapEnabled ? 'is-on' : ''}`} onClick={() => worldStore.setSettings({ snapEnabled: !snapshot.settings.snapEnabled })}><span /></button></label>
          <div className="settings-actions"><button onClick={exportWorld}><Download size={15} /> Export world</button><button onClick={() => importRef.current?.click()}><Import size={15} /> Import world</button></div>
          {!confirmReset ? <button className="reset-world-button" onClick={() => setConfirmReset(true)}><Undo2 size={15} /> Reset starting world</button> : <div className="reset-confirm"><span>This replaces the current local world.</span><button onClick={() => setConfirmReset(false)}>Cancel</button><button onClick={() => { worldStore.reset(); setConfirmReset(false); setSettingsOpen(false); notify('Starting world restored.', 'warn'); }}>Reset</button></div>}
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importWorld} />
        </section>
      )}

      <div className={`world-status-chip ${gateSignal ? 'is-on' : ''}`}>
        <span className="world-status-chip__pulse" /><div><small>GATE CIRCUIT</small><strong>sensor → logic → lamp</strong></div><b>{gateSignal ? 1 : 0}</b>
      </div>

      {selected && (
        <div className="manipulation-toolbar glass-panel" role="toolbar" aria-label={`Manipulate ${selected.name}`}>
          <div className="selection-name"><BoxSelect size={16} /><span>{selected.name}</span></div>
          <div className="toolbar-divider" />
          <button className={manipulationMode === 'select' ? 'is-active' : ''} onClick={() => changeManipulationMode('select')} title="Select"><MousePointer2 size={17} /><span>Select</span></button>
          <button className={manipulationMode === 'translate' ? 'is-active' : ''} onClick={() => changeManipulationMode('translate')} title="Move"><Move3d size={17} /><span>Move</span></button>
          <button className={manipulationMode === 'rotate' ? 'is-active' : ''} onClick={() => changeManipulationMode('rotate')} title="Rotate"><Rotate3d size={17} /><span>Rotate</span></button>
          <button className={manipulationMode === 'scale' ? 'is-active' : ''} onClick={() => changeManipulationMode('scale')} title="Scale"><Maximize2 size={17} /><span>Scale</span></button>
          <div className="toolbar-divider" />
          <button className={snapshot.settings.snapEnabled ? 'is-active' : ''} onClick={() => worldStore.setSettings({ snapEnabled: !snapshot.settings.snapEnabled })} title="Toggle snapping"><Grip size={17} /><span>Snap</span></button>
          <button onClick={() => worldRef.current?.focusSelected()} title="Look at object"><Focus size={17} /><span>Focus</span></button>
          <button onClick={() => { worldStore.duplicateEntity(selected.id); notify(`Duplicated ${selected.name}.`); }} title="Duplicate"><Copy size={17} /><span>Copy</span></button>
          <button onClick={() => setInspectorOpen(true)} title="Open inspector"><Braces size={17} /><span>Inspect</span></button>
        </div>
      )}

      <form className="command-dock glass-panel" onSubmit={submitCommand}>
        <div className="command-dock__prompt"><Sparkles size={17} /><input ref={commandRef} value={command} onChange={(event) => setCommand(event.target.value)} placeholder={selected ? `Tell ${selected.name} what you want…` : 'Describe something to create or change…'} aria-label="Describe what you want the world to do" /><kbd>/</kbd><button type="submit" disabled={!command.trim()} aria-label="Run instruction"><Play size={17} /></button></div>
        <div className="command-suggestions" role="group" aria-label="Example world instructions">
          {INTENT_EXAMPLES.slice(selected ? 1 : 0, selected ? 5 : 4).map((example) => <button type="button" key={example} onClick={() => setCommand(example)}>{example}</button>)}
        </div>
      </form>

      <InspectorPanel open={inspectorOpen} onClose={() => setInspectorOpen(false)} onKnowledge={openKnowledge} onToast={notify} />

      {helpOpen && (
        <section className="field-guide glass-panel">
          <header><div className="field-guide__icon"><Zap size={18} /></div><div><span className="eyebrow">Welcome to the grounds</span><h1>Code is worldcraft.</h1></div><button className="icon-button" onClick={() => setHelpOpen(false)} aria-label="Close welcome guide"><X size={17} /></button></header>
          <p>Walk into the workshop grove. Select anything you can reach, then describe, code, wire, move, inspect, or debug it.</p>
          <div className="field-guide__steps"><span><b>1</b>Select Rivet</span><ChevronDown size={13} /><span><b>2</b>Ask it to follow</span><ChevronDown size={13} /><span><b>3</b>Open “Inside”</span></div>
          <button className="primary-button" onClick={() => { setHelpOpen(false); setCommand('Make this lamp turn on when I walk over here.'); commandRef.current?.focus(); }}><Sparkles size={15} /> Try a physical signal</button>
        </section>
      )}

      <div className="desktop-controls" aria-hidden="true"><span><kbd>WASD</kbd> move</span><span><kbd>drag</kbd> look</span><span><kbd>E</kbd> interact</span><span><kbd>shift</kbd> sprint</span></div>
      <button className="help-button" onClick={() => setHelpOpen((value) => !value)} aria-label="Toggle field guide"><CircleHelp size={18} /></button>

      {!ready && <div className="loading-world"><div className="loading-world__mark"><span /><span /><span /></div><strong>Assembling the training grounds</strong><small>world model → Three.js renderer</small></div>}
      {toast && <div className={`toast toast--${toast.tone}`} role="status"><span>{toast.tone === 'good' ? <Check size={15} /> : <Info size={15} />}</span>{toast.message}<button onClick={() => setToast(undefined)} aria-label="Dismiss"><X size={14} /></button></div>}

      <KnowledgeOverlay open={knowledgeOpen} initialConcept={knowledgeConcept} onClose={() => setKnowledgeOpen(false)} />
      <BinaryOverlay open={binaryOpen} onClose={() => setBinaryOpen(false)} onRunInstruction={(instruction) => { setCommand(instruction); requestAnimationFrame(() => commandRef.current?.focus()); }} />
      <PromptLibrary open={libraryOpen} prompts={[...snapshot.prompts].reverse()} onClose={() => setLibraryOpen(false)} onReplay={replayPrompt} onDuplicateText={duplicatePromptText} />

      <a className="repo-link" href="https://github.com/JaronKBragg7337/vibecoding-training-grounds-" target="_blank" rel="noreferrer" aria-label="View source repository"><Code2 size={16} /></a>
    </main>
  );
}
