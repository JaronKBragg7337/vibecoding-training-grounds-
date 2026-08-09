import { useSyncExternalStore } from 'react';
import { worldStore } from '../core/worldStore';

export function useWorldSnapshot() {
  return useSyncExternalStore(worldStore.subscribe, worldStore.getSnapshot, worldStore.getSnapshot);
}
