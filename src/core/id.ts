let fallbackCounter = 0;

export function createId(prefix: string): string {
  const cryptoId = globalThis.crypto?.randomUUID?.();
  if (cryptoId) return `${prefix}-${cryptoId.slice(0, 8)}`;
  fallbackCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackCounter.toString(36)}`;
}

export function resetIdCounterForTests(): void {
  fallbackCounter = 0;
}
