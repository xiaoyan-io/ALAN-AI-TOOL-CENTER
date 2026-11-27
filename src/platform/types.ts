import type { ComponentType } from 'react';

export type SystemPageId =
  | 'dashboard'
  | 'app-library'
  | 'module-manager'
  | 'data-center'
  | 'cloud-sync'
  | 'backup-center'
  | 'settings'
  | 'security-center';

export type ModuleCategory = 'calc' | 'data' | 'ops' | 'utility';

export type ModuleLifecycleStatus = 'enabled' | 'disabled' | 'uninstalled';

export interface SyncQueueItem {
  id: string;
  moduleId: string;
  action: 'upsert' | 'snapshot' | 'rollback' | 'import';
  key: string;
  summary: string;
  timestamp: string;
  status: 'pending' | 'synced';
  bytes: number;
}

export interface ModuleStorageNamespaceSummary {
  moduleId: string;
  keyCount: number;
  totalBytes: number;
  lastUpdated: string | null;
  keys: string[];
}

export interface ModuleSDK {
  moduleId: string;
  storage: {
    get<T>(key: string, fallback: T): T;
    set<T>(key: string, value: T, syncSummary?: string, action?: SyncQueueItem['action']): void;
    remove(key: string): void;
    listKeys(): string[];
    exportNamespace(): Record<string, unknown>;
    importNamespace(data: Record<string, unknown>): void;
  };
  sync: {
    getPendingCount(): number;
    getLastSyncTime(): string | null;
    notifyUpdate(summary: string, action?: SyncQueueItem['action']): void;
  };
}

export interface ModuleWorkbenchProps {
  sdk: ModuleSDK;
  onExitToPlatform: () => void;
}

export interface ModuleManifest {
  id: string;
  nameZh: string;
  nameEn: string;
  category: ModuleCategory;
  version: string;
  summaryZh: string;
  highlights: string[];
  badgeLabel: string;
  component: ComponentType<ModuleWorkbenchProps>;
}

export interface PlatformSettings {
  cloudAdapterEndpoint: string;
  autoQueueSync: boolean;
  preserveDataOnUninstall: boolean;
  compactTables: boolean;
}
