import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  Archive,
  Box,
  Cloud,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { ModuleCategory, ModuleLifecycleStatus, SystemPageId } from './types';
import { REGISTERED_MODULES } from './ModuleRegistry';
import {
  createModuleSDK,
  exportFullPlatformBackup,
  flushCloudSyncQueue,
  getLastSyncTime,
  getModuleStatus,
  getPlatformSettings,
  getSyncQueue,
  importFullPlatformBackup,
  listAllModuleNamespaces,
  savePlatformSettings,
  setModuleState,
  subscribePlatformStore,
} from './ModuleSDK';

interface PlatformShellProps {
  initialPage?: SystemPageId;
  onLaunchModule: (moduleId: string) => void;
}

const SYSTEM_NAV_ITEMS: Array<{
  id: SystemPageId;
  labelEn: string;
  labelZh: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', labelEn: 'Dashboard', labelZh: '平台总览', icon: LayoutDashboard },
  { id: 'app-library', labelEn: 'App Library', labelZh: '工具应用库', icon: AppWindow },
  { id: 'module-manager', labelEn: 'Module Manager', labelZh: '模块管理', icon: Package },
  { id: 'data-center', labelEn: 'Data Center', labelZh: '数据中心', icon: Database },
  { id: 'cloud-sync', labelEn: 'Cloud Sync', labelZh: '云端同步', icon: Cloud },
  { id: 'backup-center', labelEn: 'Backup Center', labelZh: '备份中心', icon: Archive },
  { id: 'settings', labelEn: 'Settings', labelZh: '系统设置', icon: Settings },
  { id: 'security-center', labelEn: 'Security Center', labelZh: '安全中心', icon: ShieldCheck },
];

const CATEGORY_LABELS: Record<'all' | ModuleCategory, string> = {
  all: '全部模块',
  calc: '工程计算 (calc)',
  data: '数据处理 (data)',
  ops: '现场运维 (ops)',
  utility: '效率工具 (utility)',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PlatformShell: React.FC<PlatformShellProps> = ({
  initialPage = 'app-library',
  onLaunchModule,
}) => {
  const [activePage, setActivePage] = useState<SystemPageId>(initialPage);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ModuleCategory>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storeTick, setStoreTick] = useState(0);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return subscribePlatformStore(() => setStoreTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (!feedbackBanner) return;
    const t = window.setTimeout(() => setFeedbackBanner(null), 3500);
    return () => window.clearTimeout(t);
  }, [feedbackBanner]);

  const moduleEntries = useMemo(() => {
    return REGISTERED_MODULES.map((manifest) => ({
      manifest,
      status: getModuleStatus(manifest.id),
    }));
  }, [storeTick]);

  const namespaces = useMemo(() => listAllModuleNamespaces(), [storeTick]);
  const syncQueue = useMemo(() => getSyncQueue(), [storeTick]);
  const lastSyncTime = useMemo(() => getLastSyncTime(), [storeTick]);
  const settings = useMemo(() => getPlatformSettings(), [storeTick]);

  const pendingSyncCount = syncQueue.filter((item) => item.status === 'pending').length;
  const enabledModules = moduleEntries.filter((e) => e.status === 'enabled');
  const filteredLibraryModules = enabledModules.filter(
    (e) => categoryFilter === 'all' || e.manifest.category === categoryFilter
  );

  const handleLifecycleChange = (moduleId: string, nextStatus: ModuleLifecycleStatus) => {
    setModuleState(moduleId, nextStatus);
    const labelMap: Record<ModuleLifecycleStatus, string> = {
      enabled: '已启用模块，可从工具应用库直接启动。',
      disabled: '已停用模块（独立存储空间中的历史数据已完整保留）。',
      uninstalled: '已卸载模块入口（严格遵循数据隔离红线，历史测量数据未被删除，重新启用后立即恢复）。',
    };
    setFeedbackBanner(`${moduleId}：${labelMap[nextStatus]}`);
  };

  const handleTriggerSync = () => {
    const res = flushCloudSyncQueue();
    setFeedbackBanner(
      res.syncedCount > 0
        ? `Cloud Adapter 已完成同步：处理 ${res.syncedCount} 条模块变更记录。`
        : '当前所有本地模块记录均为最新同步状态。'
    );
  };

  const handleExportFullBackup = () => {
    const data = exportFullPlatformBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alan-ai-tool-center-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedbackBanner('已导出 ALAN AI TOOL CENTER 全平台与独立模块数据 JSON 备份。');
  };

  const handleRestoreBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as Record<string, unknown>;
        const { restoredModules } = importFullPlatformBackup(parsed);
        setFeedbackBanner(`备份恢复成功：已还原 ${restoredModules} 个模块命名空间数据。`);
      } catch {
        setFeedbackBanner('备份文件解析失败，请确认上传有效的 JSON 备份文件。');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleExportSingleNamespace = (moduleId: string) => {
    const sdk = createModuleSDK(moduleId);
    const data = {
      moduleId,
      exportedAt: new Date().toISOString(),
      namespace: sdk.storage.exportNamespace(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${moduleId}-namespace-export.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedbackBanner(`已导出模块 ${moduleId} 独立数据空间 JSON。`);
  };

  const activeNavMeta = SYSTEM_NAV_ITEMS.find((i) => i.id === activePage)!;

  return (
    <div className="min-h-screen flex bg-[#0B1210] text-[#E6EFEA]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col bg-[#111916] border-r border-[#1E2E28]">
        <div className="px-5 py-4 border-b border-[#1E2E28]">
          <div className="text-sm font-bold tracking-tight text-[#E6EFEA] whitespace-nowrap">
            ALAN AI TOOL CENTER
          </div>
          <div className="text-[11px] text-[#7E958B] mt-0.5">个人工程与工具平台底座</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {SYSTEM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded transition-colors ${
                  active
                    ? 'bg-[#192A24] text-emerald-300 font-medium border border-[#274037]'
                    : 'text-[#9FB3AA] hover:text-[#E6EFEA] hover:bg-[#15201C] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.labelEn}</span>
                </span>
                <span className="text-[11px] text-[#6B8278] shrink-0">{item.labelZh}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-[#1E2E28] text-[11px] text-[#7E958B] space-y-1">
          <div>Local-First 独立命名空间</div>
          <div className="font-mono tabular-nums text-[#9FB3AA]">
            待同步队列：{pendingSyncCount} 条
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-[#111916] border-r border-[#1E2E28] flex flex-col">
            <div className="px-4 py-3.5 border-b border-[#1E2E28] flex items-center justify-between">
              <span className="text-sm font-bold text-[#E6EFEA]">ALAN AI TOOL CENTER</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-[#8DA399]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {SYSTEM_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded ${
                      active
                        ? 'bg-[#192A24] text-emerald-300 font-medium'
                        : 'text-[#9FB3AA] hover:bg-[#15201C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.labelEn}</span>
                    </span>
                    <span className="text-[11px] text-[#6B8278]">{item.labelZh}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-[#1E2E28] bg-[#111916] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 text-[#9FB3AA] hover:text-[#E6EFEA]"
              aria-label="打开菜单"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-[#E6EFEA] whitespace-nowrap">
                {activeNavMeta.labelEn}
              </span>
              <span className="text-[#52685F]">/</span>
              <span className="text-[#8DA399] truncate">{activeNavMeta.labelZh}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {enabledModules.some((m) => m.manifest.id === 'win-crown-steel-3d') && (
              <button
                type="button"
                onClick={() => onLaunchModule('win-crown-steel-3d')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors whitespace-nowrap"
              >
                <Box className="w-3.5 h-3.5" />
                <span>打开 WIN_CROWN 3D 工作台</span>
              </button>
            )}
          </div>
        </header>

        {feedbackBanner && (
          <div className="px-6 py-2 bg-emerald-950/70 border-b border-emerald-500/35 text-xs text-emerald-200 flex items-center justify-between">
            <span>{feedbackBanner}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-emerald-400 hover:text-emerald-200"
            >
              关闭
            </button>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 overflow-y-auto p-5 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* 1. DASHBOARD */}
          {activePage === 'dashboard' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">平台总览</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  ALAN AI TOOL CENTER 模块注册中心、Local-First 存储与同步队列实时状态。
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-4">
                  <div className="text-xs text-[#8DA399]">已注册模块</div>
                  <div className="font-mono text-2xl font-semibold text-[#E6EFEA] mt-1 tabular-nums">
                    {moduleEntries.length}
                  </div>
                  <div className="text-[11px] text-emerald-400 mt-1">
                    当前启用 {enabledModules.length} 个
                  </div>
                </div>
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-4">
                  <div className="text-xs text-[#8DA399]">隔离数据空间</div>
                  <div className="font-mono text-2xl font-semibold text-[#E6EFEA] mt-1 tabular-nums">
                    {namespaces.length}
                  </div>
                  <div className="text-[11px] text-[#8DA399] mt-1 font-mono tabular-nums">
                    总占用 {formatBytes(namespaces.reduce((a, b) => a + b.totalBytes, 0))}
                  </div>
                </div>
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-4">
                  <div className="text-xs text-[#8DA399]">待同步队列</div>
                  <div className="font-mono text-2xl font-semibold text-amber-300 mt-1 tabular-nums">
                    {pendingSyncCount}
                  </div>
                  <div className="text-[11px] text-[#8DA399] mt-1">
                    Cloud Adapter Local-First
                  </div>
                </div>
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-4">
                  <div className="text-xs text-[#8DA399]">卸载数据保护</div>
                  <div className="text-lg font-semibold text-emerald-400 mt-2">已强制开启</div>
                  <div className="text-[11px] text-[#8DA399] mt-1">卸载模块绝不清除历史数据</div>
                </div>
              </div>

              <div className="bg-[#111916] border border-[#1E2E28] rounded p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#E6EFEA]">已接入工作台快捷入口</h2>
                  <button
                    type="button"
                    onClick={() => setActivePage('app-library')}
                    className="text-xs text-emerald-400 hover:text-emerald-300"
                  >
                    前往工具应用库
                  </button>
                </div>
                {enabledModules.length === 0 ? (
                  <p className="text-xs text-[#8DA399] py-4">
                    当前无已启用模块，可前往 Module Manager 重新启用。
                  </p>
                ) : (
                  enabledModules.map(({ manifest }) => (
                    <div
                      key={manifest.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-[#0D1512] border border-[#1E2E28] rounded"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#E6EFEA]">
                          {manifest.nameZh}
                        </div>
                        <div className="text-xs text-[#8DA399]">
                          {manifest.nameEn} · 分类 {manifest.category} · ID {manifest.id}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunchModule(manifest.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>一键打开全屏工作台</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 2. APP LIBRARY */}
          {activePage === 'app-library' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold text-[#E6EFEA]">工具应用库 (App Library)</h1>
                  <p className="text-xs text-[#8DA399] mt-1">
                    展示当前已启用的独立隔离模块，支持一键进入全屏专业工作台。
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#111916] border border-[#1E2E28] rounded">
                  {(['all', 'calc'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-[#1A2D26] text-emerald-300'
                          : 'text-[#8DA399] hover:text-[#E6EFEA]'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              {filteredLibraryModules.length === 0 ? (
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-8 text-center space-y-3">
                  <p className="text-sm text-[#C4D6CE]">当前分类下暂无已启用的工具模块</p>
                  <button
                    type="button"
                    onClick={() => setActivePage('module-manager')}
                    className="px-4 py-2 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-emerald-300 border border-[#2A4239] rounded"
                  >
                    前往 Module Manager 启用或恢复模块
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {filteredLibraryModules.map(({ manifest }) => (
                    <article
                      key={manifest.id}
                      className="bg-[#111916] border border-[#1E2E28] hover:border-emerald-500/45 rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#8DA399]">
                          <span className="font-mono">{manifest.id}</span>
                          <span>分类 {manifest.category} · v{manifest.version}</span>
                        </div>
                        <div>
                          <h2 className="text-base font-semibold text-[#E6EFEA]">
                            {manifest.nameZh}
                          </h2>
                          <p className="text-xs text-[#8DA399] mt-0.5">{manifest.nameEn}</p>
                        </div>
                        <p className="text-xs text-[#C4D6CE] leading-relaxed">{manifest.summaryZh}</p>
                        <ul className="space-y-1 text-xs text-[#9FB3AA] border-t border-[#1E2E28] pt-3">
                          {manifest.highlights.map((h, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-mono text-emerald-400">0{i + 1}.</span>
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 flex items-center justify-between gap-3 border-t border-[#1E2E28]">
                        <span className="text-[11px] text-amber-400">
                          顶部含 FOR DISCUSSION ONLY 固定警示水印
                        </span>
                        <button
                          type="button"
                          onClick={() => onLaunchModule(manifest.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>打开全屏工作台</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. MODULE MANAGER */}
          {activePage === 'module-manager' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">模块管理 (Module Manager)</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  管理已注册模块的启用、停用与卸载状态。卸载模块仅移除应用入口，严禁删除独立数据空间中的历史记录。
                </p>
              </div>

              <div className="space-y-3">
                {moduleEntries.map(({ manifest, status }) => (
                  <div
                    key={manifest.id}
                    className="bg-[#111916] border border-[#1E2E28] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#E6EFEA]">
                          {manifest.nameZh}
                        </span>
                        <span className="font-mono text-xs text-[#8DA399]">{manifest.id}</span>
                        <span className="text-[#52685F]">·</span>
                        <span
                          className={`text-xs font-medium ${
                            status === 'enabled'
                              ? 'text-emerald-400'
                              : status === 'disabled'
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }`}
                        >
                          {status === 'enabled'
                            ? '已启用'
                            : status === 'disabled'
                              ? '已停用'
                              : '已卸载（历史数据已保留）'}
                        </span>
                      </div>
                      <p className="text-xs text-[#8DA399]">
                        隔离目录：src/modules/{manifest.id}/ · 分类：{manifest.category}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {status !== 'enabled' && (
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(manifest.id, 'enabled')}
                          className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-[#05140E] rounded transition-colors"
                        >
                          {status === 'uninstalled' ? '重新安装并启用' : '启用模块'}
                        </button>
                      )}
                      {status === 'enabled' && (
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(manifest.id, 'disabled')}
                          className="px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-amber-300 border border-[#2A4239] rounded transition-colors"
                        >
                          停用
                        </button>
                      )}
                      {status !== 'uninstalled' && (
                        <button
                          type="button"
                          onClick={() => handleLifecycleChange(manifest.id, 'uninstalled')}
                          className="px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-red-950/50 text-red-300 border border-red-500/35 rounded transition-colors"
                        >
                          卸载（保留数据）
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. DATA CENTER */}
          {activePage === 'data-center' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">数据中心 (Data Center)</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  检查各功能模块通过 ModuleSDK 写入的独立 Local-First 数据命名空间与存储占用。
                </p>
              </div>

              {namespaces.length === 0 ? (
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-6 text-xs text-[#8DA399]">
                  暂无模块数据空间记录。打开任意模块工作台后将自动创建专属隔离空间。
                </div>
              ) : (
                <div className="border border-[#1E2E28] rounded overflow-hidden bg-[#111916]">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#0D1512] text-[#8DA399]">
                      <tr className="border-b border-[#1E2E28]">
                        <th className="py-2.5 px-4 font-medium">模块命名空间</th>
                        <th className="py-2.5 px-4 font-medium">存储键名</th>
                        <th className="py-2.5 px-4 font-medium text-right">占用空间</th>
                        <th className="py-2.5 px-4 font-medium">最近更新</th>
                        <th className="py-2.5 px-4 font-medium text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A2822]">
                      {namespaces.map((ns) => (
                        <tr key={ns.moduleId} className="hover:bg-[#15221D]">
                          <td className="py-3 px-4 font-mono font-semibold text-emerald-300">
                            {ns.moduleId}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#C4D6CE]">
                            {ns.keys.join(', ')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#E6EFEA]">
                            {formatBytes(ns.totalBytes)}
                          </td>
                          <td className="py-3 px-4 font-mono text-[#9FB3AA] tabular-nums">
                            {ns.lastUpdated ? new Date(ns.lastUpdated).toLocaleString('zh-CN') : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleExportSingleNamespace(ns.moduleId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-[#182621] hover:bg-[#21352E] text-emerald-300 border border-[#2A4239] rounded"
                            >
                              <Download className="w-3 h-3" />
                              <span>导出 JSON</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 5. CLOUD SYNC */}
          {activePage === 'cloud-sync' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold text-[#E6EFEA]">云端同步 (Cloud Sync)</h1>
                  <p className="text-xs text-[#8DA399] mt-1">
                    Local-First 变更队列与 Cloud Adapter 同步审计日志。上次同步：
                    {lastSyncTime ? new Date(lastSyncTime).toLocaleString('zh-CN') : '尚未执行'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTriggerSync}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>立即同步待处理队列 ({pendingSyncCount})</span>
                </button>
              </div>

              <div className="border border-[#1E2E28] rounded overflow-hidden bg-[#111916]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#0D1512] text-[#8DA399]">
                    <tr className="border-b border-[#1E2E28]">
                      <th className="py-2.5 px-4 font-medium">时间</th>
                      <th className="py-2.5 px-4 font-medium">模块 ID</th>
                      <th className="py-2.5 px-4 font-medium">操作摘要</th>
                      <th className="py-2.5 px-4 font-medium text-right">载荷</th>
                      <th className="py-2.5 px-4 font-medium text-right">同步状态</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2822]">
                    {syncQueue.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#8DA399]">
                          暂无同步队列事件
                        </td>
                      </tr>
                    ) : (
                      syncQueue.slice(0, 30).map((item) => (
                        <tr key={item.id} className="hover:bg-[#15221D]">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-[#8DA399] whitespace-nowrap">
                            {new Date(item.timestamp).toLocaleString('zh-CN')}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-emerald-300">{item.moduleId}</td>
                          <td className="py-2.5 px-4 text-[#E6EFEA]">{item.summary}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#9FB3AA]">
                            {formatBytes(item.bytes)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium">
                            <span
                              className={
                                item.status === 'synced' ? 'text-emerald-400' : 'text-amber-400'
                              }
                            >
                              {item.status === 'synced' ? '已同步' : '待同步'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. BACKUP CENTER */}
          {activePage === 'backup-center' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">备份中心 (Backup Center)</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  导出或恢复全平台配置与所有独立模块命名空间数据。
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#111916] border border-[#1E2E28] rounded p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#E6EFEA]">
                    <HardDrive className="w-4 h-4 text-emerald-400" />
                    <span>全量 JSON 备份导出</span>
                  </div>
                  <p className="text-xs text-[#9FB3AA] leading-relaxed">
                    将模块注册状态、系统设置、同步队列及 win-crown-steel-3d 全部历史版本打包为单份 JSON 文件。
                  </p>
                  <button
                    type="button"
                    onClick={handleExportFullBackup}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>下载全量 JSON 备份</span>
                  </button>
                </div>

                <div className="bg-[#111916] border border-[#1E2E28] rounded p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#E6EFEA]">
                    <Upload className="w-4 h-4 text-emerald-400" />
                    <span>从 JSON 备份恢复</span>
                  </div>
                  <p className="text-xs text-[#9FB3AA] leading-relaxed">
                    选择历史导出的全平台备份文件，按模块命名空间还原实测坐标与版本快照。
                  </p>
                  <input
                    ref={backupFileRef}
                    type="file"
                    accept=".json"
                    onChange={handleRestoreBackupFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => backupFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-emerald-300 border border-[#2A4239] rounded transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>选择备份文件恢复</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 7. SETTINGS */}
          {activePage === 'settings' && (
            <div className="space-y-5 max-w-2xl">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">系统设置 (Settings)</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  配置 Local-First 持久化与 Cloud Adapter 同步队列行为。
                </p>
              </div>
              <div className="bg-[#111916] border border-[#1E2E28] rounded p-5 space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#C4D6CE]">Cloud Adapter 端点标识</span>
                  <input
                    type="text"
                    value={settings.cloudAdapterEndpoint}
                    onChange={(e) =>
                      savePlatformSettings({ ...settings, cloudAdapterEndpoint: e.target.value })
                    }
                    className="w-full bg-[#0B1210] border border-[#1E2E28] rounded px-3 py-2 font-mono text-xs text-[#E6EFEA]"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 py-2 border-t border-[#1E2E28]">
                  <div>
                    <div className="text-xs font-medium text-[#E6EFEA]">自动写入同步队列</div>
                    <div className="text-[11px] text-[#8DA399]">
                      模块调用 sdk.storage.set 时自动登记一条待同步变更
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoQueueSync}
                    onChange={(e) =>
                      savePlatformSettings({ ...settings, autoQueueSync: e.target.checked })
                    }
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 py-2 border-t border-[#1E2E28]">
                  <div>
                    <div className="text-xs font-medium text-[#E6EFEA]">卸载模块强制保留历史数据</div>
                    <div className="text-[11px] text-[#8DA399]">
                      平台保护红线：卸载任意模块时不清理其命名空间历史记录
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={true}
                    readOnly
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>
              </div>
            </div>
          )}

          {/* 8. SECURITY CENTER */}
          {activePage === 'security-center' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#E6EFEA]">安全中心 (Security Center)</h1>
                <p className="text-xs text-[#8DA399] mt-1">
                  模块沙箱隔离、命名空间前缀边界及数据完整性审计策略。
                </p>
              </div>
              <div className="bg-[#111916] border border-[#1E2E28] rounded p-5 space-y-3 text-xs">
                {[
                  {
                    title: '存储命名空间强隔离',
                    detail: '所有模块通过 ModuleSDK 仅能读写 alan_atc:mod:<moduleId>:* 键空间，禁止跨模块越权读写。',
                    status: '已生效',
                  },
                  {
                    title: '卸载数据零丢失保护',
                    detail: 'ModuleManager 执行卸载仅更新系统注册表状态，严禁调用删除模块业务数据的接口。',
                    status: '已生效',
                  },
                  {
                    title: '局部合并防覆盖校验',
                    detail: '实测数据导入必须经严格字段与柱号白名单校验，未包含柱位保持原值不被清空。',
                    status: '已生效',
                  },
                ].map((rule) => (
                  <div
                    key={rule.title}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-[#0D1512] border border-[#1E2E28] rounded"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-[#E6EFEA]">{rule.title}</div>
                      <div className="text-[#9FB3AA]">{rule.detail}</div>
                    </div>
                    <span className="font-mono text-emerald-400 shrink-0">{rule.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
