import type {
  ModuleLifecycleStatus,
  ModuleSDK,
  ModuleStorageNamespaceSummary,
  PlatformSettings,
  SyncQueueItem,
} from './types';

const MODULE_PREFIX = 'alan_atc:mod:';
const SYS_STATES_KEY = 'alan_atc:sys:module_states';
const SYS_SYNC_QUEUE_KEY = 'alan_atc:sys:sync_queue';
const SYS_LAST_SYNC_KEY = 'alan_atc:sys:last_sync';
const SYS_SETTINGS_KEY = 'alan_atc:sys:settings';

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribePlatformStore(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitChange(): void {
  listeners.forEach((fn) => fn());
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getModuleStates(): Record<string, ModuleLifecycleStatus> {
  return safeParse<Record<string, ModuleLifecycleStatus>>(
    localStorage.getItem(SYS_STATES_KEY),
    {}
  );
}

export function setModuleState(moduleId: string, status: ModuleLifecycleStatus): void {
  const states = getModuleStates();
  states[moduleId] = status;
  localStorage.setItem(SYS_STATES_KEY, JSON.stringify(states));
  // CRITICAL ISOLATION RULE:
  // Changing lifecycle status (including 'uninstalled') NEVER deletes `alan_atc:mod:${moduleId}:*`.
  emitChange();
}

export function getModuleStatus(moduleId: string): ModuleLifecycleStatus {
  const states = getModuleStates();
  return states[moduleId] ?? 'enabled';
}

export function getSyncQueue(): SyncQueueItem[] {
  return safeParse<SyncQueueItem[]>(localStorage.getItem(SYS_SYNC_QUEUE_KEY), []);
}

export function getLastSyncTime(): string | null {
  return localStorage.getItem(SYS_LAST_SYNC_KEY);
}

export function enqueueSyncItem(
  moduleId: string,
  key: string,
  summary: string,
  action: SyncQueueItem['action'],
  bytes: number
): void {
  const queue = getSyncQueue();
  const entry: SyncQueueItem = {
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    moduleId,
    action,
    key,
    summary,
    timestamp: new Date().toISOString(),
    status: 'pending',
    bytes,
  };
  const updated = [entry, ...queue].slice(0, 120);
  localStorage.setItem(SYS_SYNC_QUEUE_KEY, JSON.stringify(updated));
  emitChange();
}

export function flushCloudSyncQueue(): { syncedCount: number; timestamp: string } {
  const queue = getSyncQueue();
  let syncedCount = 0;
  const now = new Date().toISOString();
  const updated: SyncQueueItem[] = queue.map((item) => {
    if (item.status === 'pending') {
      syncedCount += 1;
      return { ...item, status: 'synced' };
    }
    return item;
  });
  localStorage.setItem(SYS_SYNC_QUEUE_KEY, JSON.stringify(updated));
  localStorage.setItem(SYS_LAST_SYNC_KEY, now);
  emitChange();
  return { syncedCount, timestamp: now };
}

export function getPlatformSettings(): PlatformSettings {
  return safeParse<PlatformSettings>(localStorage.getItem(SYS_SETTINGS_KEY), {
    cloudAdapterEndpoint: 'local-first://cloud-adapter/default',
    autoQueueSync: true,
    preserveDataOnUninstall: true,
    compactTables: false,
  });
}

export function savePlatformSettings(next: PlatformSettings): void {
  localStorage.setItem(SYS_SETTINGS_KEY, JSON.stringify(next));
  emitChange();
}

export function listAllModuleNamespaces(): ModuleStorageNamespaceSummary[] {
  const map = new Map<string, { keys: string[]; totalBytes: number; lastUpdated: string | null }>();
  for (let i = 0; i < localStorage.length; i += 1) {
    const fullKey = localStorage.key(i);
    if (!fullKey || !fullKey.startsWith(MODULE_PREFIX)) continue;
    const rest = fullKey.slice(MODULE_PREFIX.length);
    const sepIdx = rest.indexOf(':');
    if (sepIdx <= 0) continue;
    const modId = rest.slice(0, sepIdx);
    const shortKey = rest.slice(sepIdx + 1);
    const raw = localStorage.getItem(fullKey) ?? '';
    const bytes = new Blob([raw]).size;
    let updatedAt: string | null = null;
    try {
      const parsed = JSON.parse(raw) as { __updatedAt?: string };
      if (parsed && typeof parsed.__updatedAt === 'string') {
        updatedAt = parsed.__updatedAt;
      }
    } catch {
      // ignore
    }
    const existing = map.get(modId) ?? { keys: [], totalBytes: 0, lastUpdated: null };
    existing.keys.push(shortKey);
    existing.totalBytes += bytes;
    if (updatedAt && (!existing.lastUpdated || updatedAt > existing.lastUpdated)) {
      existing.lastUpdated = updatedAt;
    }
    map.set(modId, existing);
  }
  return Array.from(map.entries()).map(([moduleId, info]) => ({
    moduleId,
    keyCount: info.keys.length,
    totalBytes: info.totalBytes,
    lastUpdated: info.lastUpdated,
    keys: info.keys.sort(),
  }));
}

export function exportFullPlatformBackup(): Record<string, unknown> {
  const modulesData: Record<string, Record<string, unknown>> = {};
  const namespaces = listAllModuleNamespaces();
  for (const ns of namespaces) {
    const sdk = createModuleSDK(ns.moduleId);
    modulesData[ns.moduleId] = sdk.storage.exportNamespace();
  }
  return {
    platform: 'ALAN AI TOOL CENTER',
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    moduleStates: getModuleStates(),
    settings: getPlatformSettings(),
    syncQueue: getSyncQueue(),
    modules: modulesData,
  };
}

export function importFullPlatformBackup(payload: Record<string, unknown>): { restoredModules: number } {
  let restoredModules = 0;
  if (payload.modules && typeof payload.modules === 'object') {
    for (const [modId, nsData] of Object.entries(payload.modules as Record<string, unknown>)) {
      if (nsData && typeof nsData === 'object') {
        const sdk = createModuleSDK(modId);
        sdk.storage.importNamespace(nsData as Record<string, unknown>);
        restoredModules += 1;
      }
    }
  }
  emitChange();
  return { restoredModules };
}

export function createModuleSDK(moduleId: string): ModuleSDK {
  const nsPrefix = `${MODULE_PREFIX}${moduleId}:`;

  return {
    moduleId,
    storage: {
      get<T>(key: string, fallback: T): T {
        const raw = localStorage.getItem(`${nsPrefix}${key}`);
        if (!raw) return fallback;
        try {
          const envelope = JSON.parse(raw) as { __v?: number; data?: T };
          if (envelope && envelope.__v === 1 && 'data' in envelope) {
            return envelope.data as T;
          }
          return envelope as unknown as T;
        } catch {
          return fallback;
        }
      },
      set<T>(
        key: string,
        value: T,
        syncSummary?: string,
        action: SyncQueueItem['action'] = 'upsert'
      ): void {
        const envelope = {
          __v: 1,
          __updatedAt: new Date().toISOString(),
          data: value,
        };
        const serialized = JSON.stringify(envelope);
        localStorage.setItem(`${nsPrefix}${key}`, serialized);
        const settings = getPlatformSettings();
        if (settings.autoQueueSync) {
          enqueueSyncItem(
            moduleId,
            key,
            syncSummary ?? `更新模块数据 (${key})`,
            action,
            new Blob([serialized]).size
          );
        } else {
          emitChange();
        }
      },
      remove(key: string): void {
        localStorage.removeItem(`${nsPrefix}${key}`);
        emitChange();
      },
      listKeys(): string[] {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const fullKey = localStorage.key(i);
          if (fullKey && fullKey.startsWith(nsPrefix)) {
            keys.push(fullKey.slice(nsPrefix.length));
          }
        }
        return keys.sort();
      },
      exportNamespace(): Record<string, unknown> {
        const out: Record<string, unknown> = {};
        for (let i = 0; i < localStorage.length; i += 1) {
          const fullKey = localStorage.key(i);
          if (fullKey && fullKey.startsWith(nsPrefix)) {
            const shortKey = fullKey.slice(nsPrefix.length);
            out[shortKey] = this.get(shortKey, null);
          }
        }
        return out;
      },
      importNamespace(data: Record<string, unknown>): void {
        for (const [k, v] of Object.entries(data)) {
          this.set(k, v, `从备份恢复模块数据 (${k})`, 'rollback');
        }
      },
    },
    sync: {
      getPendingCount(): number {
        return getSyncQueue().filter((q) => q.moduleId === moduleId && q.status === 'pending').length;
      },
      getLastSyncTime(): string | null {
        return getLastSyncTime();
      },
      notifyUpdate(summary: string, action: SyncQueueItem['action'] = 'upsert'): void {
        enqueueSyncItem(moduleId, 'manual_event', summary, action, 0);
      },
    },
  };
}
