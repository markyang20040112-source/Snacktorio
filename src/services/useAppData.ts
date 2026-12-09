import { useSyncExternalStore } from 'react';
import { dataService, DataSnapshot } from './dataService';

/**
 * 訂閱 dataService 單一狀態來源，任何頁面存檔、匯入、重置或衝突解決都會即時同步到所有 UI。
 */
export function useAppData(): DataSnapshot {
  return useSyncExternalStore(dataService.subscribe, dataService.getSnapshot);
}
