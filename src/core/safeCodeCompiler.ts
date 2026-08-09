import { createId } from './id';
import type { BehaviorAction, BehaviorProgram, ParsedIntent, WorldEntity } from './model';
import { behaviorToPlainLanguage } from './representations';

const FORBIDDEN = /\b(?:eval|Function|window|document|globalThis|fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|import|require|__proto__|constructor|prototype)\b/;

export interface CompileResult<T> {
  value?: T;
  errors: string[];
}

export interface SafeCodeContext {
  selectedEntity?: WorldEntity;
  entities?: Map<string, WorldEntity>;
}

function safeRef(identifier: string, context: SafeCodeContext): string {
  if (!context.selectedEntity) return identifier;
  const selectedCodeName = context.selectedEntity.name
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word, index) => (index === 0 ? word.toLowerCase() : `${word[0]?.toUpperCase() ?? ''}${word.slice(1).toLowerCase()}`))
    .join('');
  return identifier === selectedCodeName || ['object', 'box', 'cube', 'robot', 'ball', 'lamp', 'it'].includes(identifier)
    ? context.selectedEntity.id
    : identifier;
}

const parseActionCall = (source: string, context: SafeCodeContext): BehaviorAction | undefined => {
  const call = source.match(/([a-zA-Z_$][\w$]*)\.(follow|fleeFrom|moveForward|bounce|wave|turnOn|turnOff|open|close|spin|regrow)\s*\(([^)]*)\)/);
  if (!call) return undefined;
  const [, rawSubject = '', method = '', rawArgument = ''] = call;
  const subjectRef = safeRef(rawSubject, context);
  const argument = rawArgument.trim();
  switch (method) {
    case 'fleeFrom':
      return { action: 'flee', subjectRef, targetRef: safeRef(argument || 'monster', context) };
    case 'follow':
      return { action: 'follow', subjectRef, targetRef: safeRef(argument || 'player', context) };
    case 'moveForward':
      return { action: 'moveForward', subjectRef, amount: Number(argument || 1) };
    case 'bounce':
      return { action: 'bounce', subjectRef, amount: Number(argument || 0.78) };
    case 'spin':
      return { action: 'spin', subjectRef, amount: Number(argument || 1.3), axis: 'y' };
    default:
      return { action: method, subjectRef } as BehaviorAction;
  }
};

export function compileCodeToIntent(code: string, context: SafeCodeContext = {}): CompileResult<ParsedIntent> {
  const errors: string[] = [];
  if (FORBIDDEN.test(code)) {
    return { errors: ['This code requests browser or application authority that world scripts do not have. Use approved entity capabilities instead.'] };
  }

  const instructions: ParsedIntent['instructions'] = [];
  const interpretation: ParsedIntent['interpretation'] = [];
  const concepts = new Set<string>();

  const positionChange = code.match(/([a-zA-Z_$][\w$]*)\.position\.([xyz])\s*\+=\s*(-?\d+(?:\.\d+)?)/);
  if (positionChange) {
    instructions.push({
      type: 'perform-action',
      action: {
        action: 'moveBy',
        subjectRef: safeRef(positionChange[1] ?? 'selected', context),
        axis: (positionChange[2] ?? 'x') as 'x' | 'y' | 'z',
        amount: Number(positionChange[3]),
      },
    });
    interpretation.push({ label: 'PROPERTY MUTATION', value: `position.${positionChange[2]} += ${positionChange[3]}` });
    ['property', 'assignment', 'Vector3', 'number'].forEach((concept) => concepts.add(concept));
  }

  const conditional = code.match(/if\s*\(\s*([\w$]+)\.distanceTo\(\s*([\w$]+)\s*\)\s*(<|<=|>|>=)\s*(\d+(?:\.\d+)?)\s*\)\s*\{([\s\S]*?)\}(?:\s*else\s*\{([\s\S]*?)\})?/);
  if (conditional) {
    const trueAction = parseActionCall(conditional[5] ?? '', context);
    const falseAction = parseActionCall(conditional[6] ?? '', context);
    if (!trueAction) errors.push('The if branch does not contain a supported world capability call.');
    else {
      instructions.push({
        type: 'add-behavior',
        subjectRef: trueAction.subjectRef,
        behavior: {
          name: 'Behavior compiled from code',
          trigger: 'tick',
          condition: {
            type: 'distance',
            subjectRef: safeRef(conditional[1] ?? '', context),
            targetRef: safeRef(conditional[2] ?? '', context),
            operator: (conditional[3] ?? '<') as '<' | '<=' | '>' | '>=',
            value: Number(conditional[4]),
          },
          whenTrue: [trueAction],
          whenFalse: falseAction ? [falseAction] : [],
          enabled: true,
          generatedCode: code,
          plainLanguage: 'Evaluate the distance comparison and choose the matching world action.',
          concepts: ['if', 'comparison', 'distanceTo', 'method', 'reference'],
        },
      });
      interpretation.push({ label: 'CONDITION', value: `${conditional[1]}.distanceTo(${conditional[2]}) ${conditional[3]} ${conditional[4]}` });
      ['if', 'comparison', 'distanceTo', 'method', 'reference'].forEach((concept) => concepts.add(concept));
    }
  } else if (!positionChange) {
    const action = parseActionCall(code, context);
    if (action) {
      instructions.push({ type: 'perform-action', action });
      interpretation.push({ label: 'CAPABILITY CALL', value: `${action.subjectRef}.${action.action}` });
      concepts.add('method');
      concepts.add('argument');
    }
  }

  if (instructions.length === 0 && errors.length === 0) {
    errors.push('This safe compiler currently supports entity methods, position axis changes, and distance-based if/else behaviors.');
  }

  return {
    value: instructions.length
      ? {
          id: createId('code'),
          raw: code,
          normalized: code,
          instructions,
          interpretation,
          generatedCode: code,
          explanation: 'This code was parsed into validated world instructions. It was not evaluated with browser authority.',
          concepts: [...concepts],
          confidence: errors.length ? 0.62 : 0.9,
          unresolved: errors,
        }
      : undefined,
    errors,
  };
}

export function compileBehaviorCode(
  code: string,
  original: BehaviorProgram,
  entities: Map<string, WorldEntity>,
): CompileResult<BehaviorProgram> {
  if (FORBIDDEN.test(code)) {
    return { errors: ['World behaviors cannot access browser globals, storage, networking, dynamic imports, or eval().'] };
  }
  const behavior = structuredClone(original);
  const errors: string[] = [];

  const distance = code.match(/\.distanceTo\([^)]*\)\s*(<|<=|>|>=)\s*(\d+(?:\.\d+)?)/);
  if (distance && behavior.condition?.type === 'distance') {
    behavior.condition.operator = (distance[1] ?? '<') as '<' | '<=' | '>' | '>=';
    behavior.condition.value = Number(distance[2]);
  }
  const sensorRadius = code.match(/\.contains\(\s*player\s*,\s*(\d+(?:\.\d+)?)\s*\)/);
  if (sensorRadius && behavior.physical && behavior.condition?.type === 'distance') {
    behavior.condition.value = Number(sensorRadius[1]);
  }

  const blocks = code.match(/if\s*\([\s\S]*?\)\s*\{([\s\S]*?)\}(?:\s*else\s*\{([\s\S]*?)\})?/);
  if (blocks) {
    const trueAction = parseActionCall(blocks[1] ?? '', { entities });
    const falseAction = parseActionCall(blocks[2] ?? '', { entities });
    if (trueAction && behavior.whenTrue[0]) {
      behavior.whenTrue[0] = { ...trueAction, subjectRef: behavior.subjectId };
    }
    if (falseAction && behavior.whenFalse[0]) {
      behavior.whenFalse[0] = { ...falseAction, subjectRef: behavior.subjectId };
    }
  } else {
    const action = parseActionCall(code, { entities });
    if (action && behavior.whenTrue[0]) behavior.whenTrue[0] = { ...action, subjectRef: behavior.subjectId };
  }

  const containsKnownShape = Boolean(distance || sensorRadius || blocks || parseActionCall(code, { entities }) || /\.contains\(\s*player\s*\)/.test(code));
  if (!containsKnownShape) errors.push('The edit is outside this behavior’s currently reversible JavaScript subset. No changes were applied.');
  if (errors.length) return { errors };

  behavior.generatedCode = code;
  behavior.plainLanguage = behaviorToPlainLanguage(behavior, entities);
  return { value: behavior, errors: [] };
}
