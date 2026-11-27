import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  CheckSquare,
  Clock,
  Columns3,
  Compass,
  Eye,
  FileSpreadsheet,
  Grid3X3,
  LayoutGrid,
  Layers,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import type { ModuleWorkbenchProps } from '../../platform/types';
import type {
  AddablePartCategory,
  ColumnConfig,
  ColumnId,
  ColumnType,
  DrawingViewId,
  ImportDiffRow,
  InteractionMode,
  PartCategory,
  PartInstance,
  ProjectDesignMeta,
  SectionDimensions,
  SnapStepMm,
  Vec3,
  VersionSnapshot,
  ViewMode,
} from './types';
import {
  ALL_COLUMN_IDS,
  AXES,
  DEFAULT_PROJECT_META,
  PART_CATEGORIES,
  ROWS,
  addCustomPartToColumn,
  applyPartialSurveyMerge,
  calculateDeviation,
  computeDynamicBOM,
  createInitialColumns,
  createSnapshot,
  deletePartFromColumn,
  generateColumnParts,
  getDefaultDimensionsForType,
  normalizeColumns,
  removeLastPartOfCategory,
  restoreAll21MainColumns,
} from './engineeringEngine';
import { SteelViewport3D } from './SteelViewport3D';
import { BomBottomPanel } from './BomBottomPanel';
import { ImportSurveyModal } from './ImportSurveyModal';
import { HistoryModal } from './HistoryModal';
import {
  BomScheduleFullView,
  ConnectionDetailsView,
  GeneralArrangementBoardView,
  PlanElevationView,
} from './EngineeringDrawings';

const STORAGE_KEY_COLUMNS = 'columns_v1';
const STORAGE_KEY_VERSIONS = 'versions_v1';
const STORAGE_KEY_META = 'project_meta_v1';

type MobileDrawerTab = 'viewport' | 'matrix' | 'inspector' | 'bom';

const DRAWING_VIEWS: Array<{
  id: DrawingViewId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'workbench-3d', label: '视图一 · 3D 拼装与手动设计', shortLabel: '3D 设计', icon: Box },
  { id: 'ga-board', label: '视图二 · 综合施工图展示板', shortLabel: '综合展示板', icon: LayoutGrid },
  { id: 'plan-elevation', label: '视图三 · 平面与立面剖面图', shortLabel: '平面立面图', icon: Compass },
  { id: 'connection-details', label: '视图四 · 节点组装详图', shortLabel: '节点详图', icon: Wrench },
  { id: 'bom-schedule', label: '视图五 · 自动材料清单', shortLabel: '材料清单', icon: FileSpreadsheet },
];

const ADDABLE_PARTS: Array<{ code: AddablePartCategory; label: string }> = [
  { code: 'ST', label: '加劲肋 ST' },
  { code: 'CP', label: '连接板 CP' },
  { code: 'EP', label: '端板 EP' },
  { code: 'SP', label: '拼接板 SP' },
  { code: 'HB', label: '螺栓组 (1+1+2)' },
  { code: 'AB', label: '地脚螺栓 AB' },
];

function buildAllVisibleMap(): Record<PartCategory, boolean> {
  return PART_CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = true;
      return acc;
    },
    {} as Record<PartCategory, boolean>
  );
}

export const WinCrownWorkbench: React.FC<ModuleWorkbenchProps> = ({
  sdk,
  onExitToPlatform,
}) => {
  // Load isolated Local-First state with graceful normalization for existing saved data
  const [columns, setColumns] = useState<ColumnConfig[]>(() => {
    const saved = sdk.storage.get<ColumnConfig[] | null>(STORAGE_KEY_COLUMNS, null);
    if (saved && Array.isArray(saved) && saved.length === 21) {
      return normalizeColumns(saved);
    }
    const init = createInitialColumns();
    sdk.storage.set(STORAGE_KEY_COLUMNS, init, '初始化 WIN_CROWN 21柱位基准工程模型', 'upsert');
    return init;
  });

  const [projectMeta, setProjectMeta] = useState<ProjectDesignMeta>(() => {
    const saved = sdk.storage.get<ProjectDesignMeta | null>(STORAGE_KEY_META, null);
    if (saved && typeof saved.roofSlopePercent === 'number') {
      return saved;
    }
    return { ...DEFAULT_PROJECT_META };
  });

  const [versions, setVersions] = useState<VersionSnapshot[]>(() => {
    const saved = sdk.storage.get<VersionSnapshot[] | null>(STORAGE_KEY_VERSIONS, null);
    if (saved && Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
    const initSnap = createSnapshot(
      normalizeColumns(sdk.storage.get<ColumnConfig[]>(STORAGE_KEY_COLUMNS, createInitialColumns())),
      '初始 21 柱位工程基线（VERIFIED 布局 / PENDING 规格）',
      'init',
      DEFAULT_PROJECT_META
    );
    sdk.storage.set(STORAGE_KEY_VERSIONS, [initSnap], '归档初始版本基线快照', 'snapshot');
    return [initSnap];
  });

  const [activeDrawingView, setActiveDrawingView] = useState<DrawingViewId>('workbench-3d');
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('view');
  const [snapStepMm, setSnapStepMm] = useState<SnapStepMm>(10);
  const [selectedColumnId, setSelectedColumnId] = useState<ColumnId>('B4');
  const [batchMode, setBatchMode] = useState<boolean>(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<ColumnId[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('building');
  const [explodePercent, setExplodePercent] = useState<number>(0);
  const [visibleCategories, setVisibleCategories] = useState<Record<PartCategory, boolean>>(
    buildAllVisibleMap
  );
  const [selectedPartUid, setSelectedPartUid] = useState<string | null>(null);
  const [bottomCollapsed, setBottomCollapsed] = useState<boolean>(false);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [historyModalOpen, setHistoryModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileDrawerTab>('viewport');

  const triggerToast = (msg: string) => setToastMessage(msg);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3400);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const bom = useMemo(
    () => computeDynamicBOM(columns, selectedColumnId),
    [columns, selectedColumnId]
  );

  const selectedColumn = useMemo(
    () => columns.find((c) => c.id === selectedColumnId) ?? columns[0],
    [columns, selectedColumnId]
  );

  const selectedDeviation = useMemo(
    () => calculateDeviation(selectedColumn.designPos, selectedColumn.measuredPos),
    [selectedColumn]
  );

  // Resolve live selected PartInstance from current columns so manual offsets & specs stay 100% synced
  const selectedPart = useMemo<PartInstance | null>(() => {
    if (!selectedPartUid) return null;
    const targetCol = columns.find((c) => selectedPartUid.startsWith(`${c.id}-`));
    if (!targetCol) return null;
    return generateColumnParts(targetCol).find((p) => p.uid === selectedPartUid) ?? null;
  }, [columns, selectedPartUid]);

  const targetDesignColumnIds: ColumnId[] = useMemo(() => {
    if (batchMode && batchSelectedIds.length > 0) {
      return batchSelectedIds;
    }
    return [selectedColumnId];
  }, [batchMode, batchSelectedIds, selectedColumnId]);

  const persistColumns = (
    nextCols: ColumnConfig[],
    summary: string,
    action: 'upsert' | 'import' | 'rollback' = 'upsert'
  ) => {
    setColumns(nextCols);
    sdk.storage.set(STORAGE_KEY_COLUMNS, nextCols, summary, action);
  };

  const persistProjectMeta = (nextMeta: ProjectDesignMeta, summary: string) => {
    setProjectMeta(nextMeta);
    sdk.storage.set(STORAGE_KEY_META, nextMeta, summary, 'upsert');
  };

  const appendVersionSnapshot = (
    nextCols: ColumnConfig[],
    label: string,
    source: VersionSnapshot['source'],
    metaOverride?: ProjectDesignMeta
  ) => {
    const snap = createSnapshot(nextCols, label, source, metaOverride ?? projectMeta);
    const nextVersions = [snap, ...versions].slice(0, 40);
    setVersions(nextVersions);
    sdk.storage.set(STORAGE_KEY_VERSIONS, nextVersions, `保存版本快照：${label}`, 'snapshot');
  };

  // =========================================================================
  // Top Toolbar Actions: One-Click Complete 21 Columns & Reset Default Layout
  // =========================================================================
  const handleCompleteAll21Columns = () => {
    const nextCols = restoreAll21MainColumns(columns);
    persistColumns(nextCols, '一键补全 21 根主钢柱');
    triggerToast('已一键补全全部 21 根主钢柱（A/C排边柱H型钢 · B排中柱重型H型钢），BOM 与图纸已同步刷新');
  };

  const handleResetDefaultLayout = () => {
    const freshCols = createInitialColumns();
    const freshMeta = { ...DEFAULT_PROJECT_META };
    persistColumns(freshCols, '恢复默认 21 柱位布局与初始暂估规格');
    persistProjectMeta(freshMeta, '恢复默认屋面坡度 5.0%');
    setSelectedPartUid(null);
    setBatchSelectedIds([]);
    setExplodePercent(0);
    setViewMode('building');
    triggerToast('已恢复 21 柱位默认工程布局（历史版本快照仍完整保留，可随时回滚）');
  };

  // =========================================================================
  // Manual Design Mode Actions: Move Part, Add/Delete Part, Edit Dimensions
  // =========================================================================
  const handleCommitPartOffset = (columnId: ColumnId, partId: string, offsetMm: Vec3) => {
    const nextCols = columns.map((c) => {
      if (c.id !== columnId) return c;
      return {
        ...c,
        partOffsets: {
          ...(c.partOffsets ?? {}),
          [partId]: {
            x: Math.round(offsetMm.x),
            y: Math.round(offsetMm.y),
            z: Math.round(offsetMm.z),
          },
        },
      };
    });
    persistColumns(
      nextCols,
      `手动移动零件 ${columnId}-${partId} 偏移(${Math.round(offsetMm.x)}, ${Math.round(offsetMm.y)}, ${Math.round(offsetMm.z)})mm`
    );
  };

  const handleResetPartOffset = (part: PartInstance) => {
    handleCommitPartOffset(part.columnId, part.partId, { x: 0, y: 0, z: 0 });
    triggerToast(`已复位零件 ${part.uid} 的三维偏移位置`);
  };

  const handleDeleteSelectedPart = (part: PartInstance) => {
    const nextCols = columns.map((c) =>
      c.id === part.columnId ? deletePartFromColumn(c, part) : c
    );
    setSelectedPartUid(null);
    persistColumns(nextCols, `手动删除构件 ${part.uid}`);
    triggerToast(
      part.boltGroupKey
        ? `已删除高强螺栓副（含配套 1 螺栓 + 1 螺母 + 2 垫片），BOM 已实时更新`
        : `已删除构件 ${part.uid}，BOM 数量与估算重量已实时更新`
    );
  };

  const handleBatchAddPart = (category: AddablePartCategory) => {
    const targetSet = new Set(targetDesignColumnIds);
    let addedCount = 0;
    const nextCols = columns.map((c) => {
      if (!targetSet.has(c.id) || c.columnType === 'pedestal-only') return c;
      addedCount += 1;
      return addCustomPartToColumn(c, category);
    });
    if (addedCount === 0) {
      triggerToast('目标柱位为「仅短柱基础」，请先切换为钢柱或点击「一键补全 21 根主钢柱」');
      return;
    }
    persistColumns(nextCols, `手动新增构件 ${category} 至 ${addedCount} 个柱位`);
    triggerToast(
      `已向 ${addedCount} 个柱位新增 ${category === 'HB' ? '高强螺栓副 (1+1+2)' : category}，BOM 数量与估算重量已实时刷新`
    );
  };

  const handleBatchRemoveLastPart = (category: AddablePartCategory) => {
    const targetSet = new Set(targetDesignColumnIds);
    const nextCols = columns.map((c) => {
      if (!targetSet.has(c.id)) return c;
      return removeLastPartOfCategory(c, category);
    });
    setSelectedPartUid(null);
    persistColumns(nextCols, `从 ${targetDesignColumnIds.length} 个柱位移除 ${category} 构件`);
    triggerToast(`已从选中柱位扣减 ${category} 构件，BOM 与图纸实时同步`);
  };

  const handleResetColumnManualParts = (colId: ColumnId) => {
    const nextCols = columns.map((c) =>
      c.id === colId
        ? { ...c, partOffsets: {}, deletedPartIds: [], customParts: [] }
        : c
    );
    setSelectedPartUid(null);
    persistColumns(nextCols, `还原柱位 ${colId} 默认零件组成与位置`);
    triggerToast(`已还原柱位 ${colId} 的默认零件组装配置`);
  };

  // =========================================================================
  // Standard Inspector Actions
  // =========================================================================
  const handleSelectColumnFromMatrix = (id: ColumnId) => {
    if (batchMode) {
      setBatchSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
      setSelectedColumnId(id);
      return;
    }
    setSelectedColumnId(id);
    setViewMode('single');
    setSelectedPartUid(null);
    if (mobileTab === 'matrix') {
      setMobileTab('viewport');
    }
  };

  const handleSwitchWholeBuilding = () => {
    setViewMode('building');
    setSelectedPartUid(null);
  };

  const handleUpdateColumnType = (nextType: ColumnType) => {
    const targetSet = new Set(targetDesignColumnIds);
    const nextCols = columns.map((c) => {
      if (!targetSet.has(c.id)) return c;
      const shouldResetDims =
        (c.columnType === 'edge-h' && nextType === 'center-heavy-h') ||
        (c.columnType === 'center-heavy-h' && nextType === 'edge-h');
      return {
        ...c,
        columnType: nextType,
        dimensions: shouldResetDims ? getDefaultDimensionsForType(nextType) : c.dimensions,
      };
    });
    if (nextType === 'pedestal-only') {
      setSelectedPartUid(null);
    }
    persistColumns(nextCols, `切换 ${targetDesignColumnIds.join(',')} 柱型为 ${nextType}`);
  };

  const handleUpdateDimension = (key: keyof SectionDimensions, rawVal: string) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num <= 0) return;
    const clamped = Math.min(Math.max(num, 4), 15000);
    const targetSet = new Set(targetDesignColumnIds);
    const nextCols = columns.map((c) =>
      targetSet.has(c.id)
        ? { ...c, dimensions: { ...c.dimensions, [key]: clamped } }
        : c
    );
    persistColumns(
      nextCols,
      `编辑 ${targetDesignColumnIds.length} 个柱位暂估尺寸 ${key}=${clamped}mm`
    );
  };

  const handleUpdateRoofSlope = (slopePercent: number) => {
    persistProjectMeta(
      { ...projectMeta, roofSlopePercent: slopePercent },
      `更新屋面坡度暂估值为 ${slopePercent}%`
    );
  };

  const handleUpdateMeasuredAxis = (axis: 'x' | 'y' | 'z', rawVal: string) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return;
    const nextCols = columns.map((c) =>
      c.id === selectedColumn.id
        ? { ...c, measuredPos: { ...c.measuredPos, [axis]: num } }
        : c
    );
    persistColumns(nextCols, `更新柱位 ${selectedColumn.id} 实测坐标 ${axis.toUpperCase()}=${num}mm`);
  };

  const handleUpdateNotesOrStatus = (field: 'verifyStatus' | 'notes', value: string) => {
    const nextCols = columns.map((c) =>
      c.id === selectedColumn.id ? { ...c, [field]: value } : c
    );
    persistColumns(nextCols, `更新柱位 ${selectedColumn.id} 现场记录`);
  };

  const handleConfirmImport = (diffs: ImportDiffRow[], sourceLabel: string) => {
    const mergedCols = applyPartialSurveyMerge(columns, diffs);
    const affectedIds = diffs.map((d) => d.columnId).join(', ');
    persistColumns(
      mergedCols,
      `局部合并导入 ${diffs.length} 个柱位实测数据 (${affectedIds})`,
      'import'
    );
    appendVersionSnapshot(
      mergedCols,
      `实测导入（${sourceLabel} · 更新 ${diffs.length} 柱位）`,
      'import'
    );
    triggerToast(`已成功合并更新 ${diffs.length} 个柱位，其余 ${21 - diffs.length} 个柱位保持原记录不变`);
  };

  const handleSaveManualSnapshot = () => {
    const label = `${interactionMode === 'design' ? '手动设计快照' : '核对快照'} · ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`;
    appendVersionSnapshot(columns, label, 'manual');
    triggerToast('已保存当前设计模型与 BOM 快照并加入底座同步队列');
  };

  const handleRollbackVersion = (ver: VersionSnapshot) => {
    const restored = normalizeColumns(ver.columns);
    const restoredMeta = ver.projectMeta ?? { ...DEFAULT_PROJECT_META };
    persistColumns(restored, `回滚至历史版本：${ver.label}`, 'rollback');
    persistProjectMeta(restoredMeta, `同步恢复版本屋面坡度 ${restoredMeta.roofSlopePercent}%`);
    appendVersionSnapshot(restored, `回滚恢复自：${ver.label}`, 'rollback', restoredMeta);
    setSelectedPartUid(null);
    triggerToast(`已回滚恢复至版本「${ver.label}」`);
  };

  const handleExportModuleJson = () => {
    const payload = {
      moduleId: sdk.moduleId,
      moduleName: 'WIN_CROWN 21柱位钢结构3D拼装预览',
      exportedAt: new Date().toISOString(),
      watermark: 'FOR DISCUSSION ONLY · 21柱位基础布局 VERIFIED · 构件规格与实测微调 PENDING',
      storageNamespace: sdk.storage.exportNamespace(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `win-crown-steel-3d-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerToast('已导出全模块独立数据 JSON 备份文件');
  };

  const handleToggleCategory = (cat: PartCategory) => {
    setVisibleCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const manualEditCountForSelected =
    Object.values(selectedColumn.partOffsets ?? {}).filter((v) => v.x !== 0 || v.y !== 0 || v.z !== 0)
      .length +
    (selectedColumn.customParts?.length ?? 0) +
    (selectedColumn.deletedPartIds?.length ?? 0);

  // =========================================================================
  // Left Panel: 21-Column Matrix (with Batch Multi-Select in Design Mode)
  // =========================================================================
  const renderMatrixPanel = () => (
    <div className="flex flex-col h-full bg-[#111916]">
      <div className="p-2.5 border-b border-[#1E2E28] space-y-2 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#E6EFEA]">21 柱位轴网矩阵</span>
          <span className="font-mono text-[11px] text-[#8DA399] tabular-nums">1~7 × A~C</span>
        </div>

        <button
          type="button"
          onClick={handleSwitchWholeBuilding}
          className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
            viewMode === 'building'
              ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/45'
              : 'bg-[#0D1512] text-[#C4D6CE] hover:bg-[#172520] border-[#1E2E28]'
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span>整栋 21 柱位全景</span>
        </button>

        {/* Batch Multi-Select Controls in Manual Design Mode */}
        {interactionMode === 'design' && (
          <div className="bg-[#0D1512] border border-emerald-500/35 rounded p-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setBatchMode((prev) => {
                    const next = !prev;
                    if (!next) setBatchSelectedIds([]);
                    else if (batchSelectedIds.length === 0) setBatchSelectedIds([selectedColumnId]);
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  batchMode ? 'text-emerald-300' : 'text-[#9FB3AA] hover:text-[#E6EFEA]'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{batchMode ? `批量多选 (${batchSelectedIds.length}柱)` : '开启批量多选编辑'}</span>
              </button>
              {batchMode && (
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds([])}
                  className="text-[10px] text-[#8DA399] hover:text-amber-300"
                >
                  清空
                </button>
              )}
            </div>
            {batchMode && (
              <div className="grid grid-cols-4 gap-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds(ALL_COLUMN_IDS.filter((id) => id.startsWith('A')))}
                  className="py-0.5 bg-[#15221D] hover:bg-[#1E332B] text-[#C4D6CE] rounded border border-[#243B32]"
                >
                  A排
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds(ALL_COLUMN_IDS.filter((id) => id.startsWith('B')))}
                  className="py-0.5 bg-[#15221D] hover:bg-[#1E332B] text-[#C4D6CE] rounded border border-[#243B32]"
                >
                  B排
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds(ALL_COLUMN_IDS.filter((id) => id.startsWith('C')))}
                  className="py-0.5 bg-[#15221D] hover:bg-[#1E332B] text-[#C4D6CE] rounded border border-[#243B32]"
                >
                  C排
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds([...ALL_COLUMN_IDS])}
                  className="py-0.5 bg-[#15221D] hover:bg-[#1E332B] text-emerald-300 rounded border border-emerald-500/40"
                >
                  全21
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 text-center font-mono text-[11px] tabular-nums">
          <div className="bg-[#0D1512] border border-[#1E2E28] rounded py-1 text-emerald-400">
            正常 {bom.normalCount}
          </div>
          <div className="bg-[#0D1512] border border-[#1E2E28] rounded py-1 text-amber-400">
            轻微 {bom.warningCount}
          </div>
          <div className="bg-[#0D1512] border border-[#1E2E28] rounded py-1 text-red-400">
            超差 {bom.alertCount}
          </div>
        </div>
      </div>

      {/* 7 Axes × 3 Rows Matrix */}
      <div className="flex-1 overflow-y-auto p-2.5">
        <div className="grid grid-cols-4 gap-1 mb-1.5 text-[11px] font-mono text-center text-[#7E958B]">
          <span>轴线</span>
          <span>A排(边)</span>
          <span>B排(中)</span>
          <span>C排(边)</span>
        </div>
        <div className="space-y-1.5">
          {AXES.map((axis) => (
            <div key={axis} className="grid grid-cols-4 gap-1 items-center">
              <div className="text-center font-mono text-xs font-semibold text-[#8DA399]">
                {axis}轴
              </div>
              {ROWS.map((row) => {
                const id = `${row}${axis}` as ColumnId;
                const col = columns.find((c) => c.id === id)!;
                const dev = calculateDeviation(col.designPos, col.measuredPos);
                const active = batchMode ? batchSelectedIds.includes(id) : selectedColumnId === id;
                const isPedestalOnly = col.columnType === 'pedestal-only';

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectColumnFromMatrix(id)}
                    title={`${id} · ${dev.statusText} (Δ${dev.combined}mm)`}
                    className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded border text-xs transition-colors ${
                      active
                        ? 'bg-[#192D26] border-emerald-400 text-[#E6EFEA]'
                        : 'bg-[#0D1512] border-[#1E2E28] text-[#C4D6CE] hover:bg-[#15221D] hover:border-[#2C453B]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: dev.colorHex }}
                      />
                      <span className="font-mono font-semibold text-[11px]">{id}</span>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-[#8DA399] leading-tight mt-0.5">
                      {isPedestalOnly ? '仅短柱' : `${dev.combined.toFixed(1)}`}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // Right Inspector Panel (with Manual Design Controls: Gizmo XYZ, Snap, Add/Del)
  // =========================================================================
  const renderInspectorPanel = () => (
    <div className="flex flex-col h-full bg-[#111916] overflow-y-auto p-3.5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[#1E2E28]">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-bold text-[#E6EFEA]">
              {batchMode && batchSelectedIds.length > 1
                ? `批量 (${batchSelectedIds.length}柱)`
                : selectedColumn.id}
            </span>
            <span className="text-xs text-[#8DA399]">
              {batchMode && batchSelectedIds.length > 1
                ? batchSelectedIds.slice(0, 4).join(',') + (batchSelectedIds.length > 4 ? '...' : '')
                : `${selectedColumn.axis} 轴 × ${selectedColumn.row} 排 · F1 短柱`}
            </span>
          </div>
          <p className="text-[11px] text-[#7E958B] mt-0.5">
            单柱估算钢重 {bom.selectedColumnWeightKg.toFixed(1)} kg · 整栋 {(bom.totalWeightKg / 1000).toFixed(2)} t
          </p>
        </div>
      </div>

      {/* MANUAL DESIGN MODE SECTION: 3D Gizmo XYZ Micro-Adjust & Snap Step */}
      {interactionMode === 'design' && (
        <div className="bg-[#0D1512] border border-emerald-500/45 rounded p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5" />
              <span>手动设计 · 零件自由移动与吸附</span>
            </span>
            {/* Grid Snap Selector */}
            <div className="inline-flex items-center bg-[#111916] border border-[#1E2E28] rounded p-0.5">
              {([1, 10, 50] as SnapStepMm[]).map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => setSnapStepMm(step)}
                  className={`px-1.5 py-0.5 font-mono text-[10px] rounded transition-colors ${
                    snapStepMm === step
                      ? 'bg-emerald-600/30 text-emerald-300 font-semibold'
                      : 'text-[#8DA399] hover:text-[#E6EFEA]'
                  }`}
                >
                  {step}mm
                </button>
              ))}
            </div>
          </div>

          {selectedPart ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-[#E6EFEA]">{selectedPart.uid}</span>
                <span className="text-[11px] text-[#9FB3AA]">{selectedPart.nameZh}</span>
              </div>

              {/* X / Y / Z Exact Offset Inputs (mm) synced with 3D Gizmo */}
              <div className="grid grid-cols-3 gap-1.5">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <label key={axis} className="space-y-1">
                    <span className="text-[10px] font-mono text-[#8DA399] uppercase">
                      {axis} 偏移 (mm)
                    </span>
                    <input
                      type="number"
                      step={snapStepMm}
                      value={selectedPart.manualOffsetMm[axis]}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isFinite(v)) return;
                        handleCommitPartOffset(selectedPart.columnId, selectedPart.partId, {
                          ...selectedPart.manualOffsetMm,
                          [axis]: v,
                        });
                      }}
                      className="w-full bg-[#111916] border border-[#263C34] focus:border-emerald-400 focus:outline-none rounded px-1.5 py-1 font-mono text-xs text-emerald-200 tabular-nums"
                    />
                  </label>
                ))}
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleResetPartOffset(selectedPart)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] bg-[#16221E] hover:bg-[#1E312A] text-[#C4D6CE] border border-[#263C34] rounded transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>复位位置</span>
                </button>
                {selectedPart.category !== 'HC' && selectedPart.category !== 'BP' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSelectedPart(selectedPart)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] bg-red-950/40 hover:bg-red-950/70 text-red-300 border border-red-500/40 rounded transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>删除此构件</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[#8DA399] leading-relaxed">
              在 3D 视图中点击任意钢构件（H型钢柱、底板、加劲肋、连接板、端板、拼接板、螺栓）即可显示红/绿/蓝三维拖拽手柄并微调 X/Y/Z 坐标。
            </p>
          )}

          {/* Manual Part Add / Delete Grid (Single or Batch Columns) */}
          <div className="pt-2.5 border-t border-[#1E2E28] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#C4D6CE]">
                手动增删构件（作用于 {targetDesignColumnIds.length} 柱）
              </span>
              {manualEditCountForSelected > 0 && (
                <button
                  type="button"
                  onClick={() => handleResetColumnManualParts(selectedColumn.id)}
                  className="text-amber-300 hover:text-amber-200"
                >
                  还原{selectedColumn.id}默认
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ADDABLE_PARTS.map((item) => (
                <div
                  key={item.code}
                  className="flex items-center justify-between bg-[#111916] border border-[#1E2E28] rounded px-2 py-1"
                >
                  <span className="text-[11px] text-[#D6E4DD] truncate">{item.label}</span>
                  <div className="flex items-center gap-1 shrink-0 ml-1">
                    <button
                      type="button"
                      onClick={() => handleBatchRemoveLastPart(item.code)}
                      title={`减少 ${item.label}`}
                      className="p-0.5 text-[#8DA399] hover:text-red-300 hover:bg-red-950/40 rounded"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBatchAddPart(item.code)}
                      title={`新增 ${item.label}`}
                      className="p-0.5 text-emerald-400 hover:text-emerald-200 hover:bg-emerald-950/60 rounded"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tolerance Conclusion Box */}
      <div
        className="rounded border p-3 space-y-2"
        style={{
          borderColor: `${selectedDeviation.colorHex}66`,
          backgroundColor: `${selectedDeviation.colorHex}14`,
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold" style={{ color: selectedDeviation.colorHex }}>
            综合偏差预警结论 ({selectedColumn.id})
          </span>
          <span
            className="font-mono text-sm font-bold tabular-nums"
            style={{ color: selectedDeviation.colorHex }}
          >
            {selectedDeviation.combined.toFixed(1)} mm
          </span>
        </div>
        <p className="text-xs text-[#E6EFEA] leading-relaxed">{selectedDeviation.statusText}</p>
        <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-white/10 font-mono text-[11px] tabular-nums">
          <div>
            <span className="text-[#8DA399]">ΔX: </span>
            <span className="text-[#E6EFEA]">
              {selectedDeviation.dx >= 0 ? `+${selectedDeviation.dx}` : selectedDeviation.dx}
            </span>
          </div>
          <div>
            <span className="text-[#8DA399]">ΔY: </span>
            <span className="text-[#E6EFEA]">
              {selectedDeviation.dy >= 0 ? `+${selectedDeviation.dy}` : selectedDeviation.dy}
            </span>
          </div>
          <div>
            <span className="text-[#8DA399]">ΔZ: </span>
            <span className="text-[#E6EFEA]">
              {selectedDeviation.dz >= 0 ? `+${selectedDeviation.dz}` : selectedDeviation.dz}
            </span>
          </div>
        </div>
      </div>

      {/* Selected Part Card in View Mode */}
      {interactionMode === 'view' && selectedPart && (
        <div className="bg-[#0D1512] border border-emerald-500/40 rounded p-3 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300">当前 3D 选中零件</span>
            <span className="font-mono text-emerald-200">{selectedPart.uid}</span>
          </div>
          <div className="text-xs text-[#E6EFEA]">
            {selectedPart.nameZh} ({selectedPart.nameEn}) · 约 {selectedPart.weightKg} kg
          </div>
          <div className="text-[11px] font-mono text-[#9FB3AA]">{selectedPart.spec}</div>
        </div>
      )}

      {/* Column Type Configuration */}
      <div className="space-y-1.5">
        <label className="block text-xs font-medium text-[#C4D6CE]">
          柱型配置（支持单柱或批量切换）
        </label>
        <div className="grid grid-cols-1 gap-1.5">
          {(
            [
              { val: 'edge-h', label: '边柱 H 型钢（单侧端板 · 4地脚螺栓）' },
              { val: 'center-heavy-h', label: '中柱重型 H 型钢（双侧端板 · 6地脚螺栓）' },
              { val: 'pedestal-only', label: '仅短柱基础 / 暂未装钢柱（同步扣减BOM）' },
            ] as Array<{ val: ColumnType; label: string }>
          ).map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() => handleUpdateColumnType(opt.val)}
              className={`text-left px-2.5 py-2 text-xs rounded border transition-colors ${
                selectedColumn.columnType === opt.val
                  ? 'bg-emerald-600/20 border-emerald-500/55 text-emerald-200 font-medium'
                  : 'bg-[#0D1512] border-[#1E2E28] text-[#9FB3AA] hover:border-[#2C453B] hover:text-[#E6EFEA]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Design vs Measured Coordinates */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#C4D6CE]">设计坐标与实测坐标 (mm)</span>
          <span className="text-[11px] font-mono text-[#7E958B]">
            水平 ΔXY {selectedDeviation.horizontal.toFixed(1)}mm
          </span>
        </div>

        <div className="bg-[#0D1512] border border-[#1E2E28] rounded p-2.5 space-y-2 text-xs">
          <div className="grid grid-cols-4 gap-1.5 items-center font-mono text-[11px] tabular-nums">
            <span className="font-sans text-[#7E958B]">设计值</span>
            <div className="text-[#C4D6CE]">X {selectedColumn.designPos.x}</div>
            <div className="text-[#C4D6CE]">Y {selectedColumn.designPos.y}</div>
            <div className="text-[#C4D6CE]">Z {selectedColumn.designPos.z}</div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 items-center">
            <span className="text-[11px] text-emerald-300">实测值</span>
            {(['x', 'y', 'z'] as const).map((axis) => (
              <input
                key={axis}
                type="number"
                step="0.5"
                value={selectedColumn.measuredPos[axis]}
                onChange={(e) => handleUpdateMeasuredAxis(axis, e.target.value)}
                className="w-full bg-[#111916] border border-[#243830] focus:border-emerald-500/60 focus:outline-none rounded px-1.5 py-1 font-mono text-[11px] text-[#E6EFEA] tabular-nums"
                aria-label={`实测${axis.toUpperCase()}坐标`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Editable Provisional Key Dimensions (including Bolt Pitch & Roof Slope) */}
      {selectedColumn.columnType !== 'pedestal-only' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#C4D6CE]">构件关键尺寸与屋面参数</span>
            <span className="text-[11px] text-amber-400">待核实暂估值</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: 'height', label: '柱总高 H (mm)' },
                { key: 'depth', label: '截面高 h (mm)' },
                { key: 'flangeWidth', label: '翼缘宽 b (mm)' },
                { key: 'webThickness', label: '腹板厚 tw (mm)' },
                { key: 'flangeThickness', label: '翼缘厚 tf (mm)' },
                { key: 'basePlateLength', label: '底板长 L (mm)' },
                { key: 'basePlateWidth', label: '底板宽 W (mm)' },
                { key: 'basePlateThickness', label: '底板厚 t (mm)' },
                { key: 'boltPitch', label: '螺栓孔距 (mm)' },
              ] as Array<{ key: keyof SectionDimensions; label: string }>
            ).map((field) => (
              <label key={field.key} className="block space-y-1">
                <span className="text-[11px] text-[#8DA399]">{field.label}</span>
                <input
                  type="number"
                  step={field.key.includes('Thickness') ? '1' : '10'}
                  value={selectedColumn.dimensions[field.key]}
                  onChange={(e) => handleUpdateDimension(field.key, e.target.value)}
                  className="w-full bg-[#0D1512] border border-[#1E2E28] focus:border-emerald-500/60 focus:outline-none rounded px-2 py-1 font-mono text-xs text-[#E6EFEA] tabular-nums"
                />
              </label>
            ))}

            {/* Global Roof Slope (%) */}
            <label className="block space-y-1">
              <span className="text-[11px] text-amber-300">屋面坡度 (%) 暂估</span>
              <input
                type="number"
                step="0.5"
                min="1"
                max="25"
                value={projectMeta.roofSlopePercent}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 0.5 && v <= 30) {
                    handleUpdateRoofSlope(v);
                  }
                }}
                className="w-full bg-[#0D1512] border border-amber-500/35 focus:border-amber-400 focus:outline-none rounded px-2 py-1 font-mono text-xs text-amber-200 tabular-nums"
              />
            </label>
          </div>
        </div>
      )}

      {/* Field Verification Status & Notes */}
      <div className="space-y-2 pb-2">
        <div className="space-y-1">
          <label className="text-[11px] text-[#8DA399]">现场核对状态</label>
          <input
            type="text"
            value={selectedColumn.verifyStatus}
            onChange={(e) => handleUpdateNotesOrStatus('verifyStatus', e.target.value)}
            className="w-full bg-[#0D1512] border border-[#1E2E28] focus:border-emerald-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EFEA]"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] text-[#8DA399]">现场复核备注</label>
          <textarea
            rows={2}
            value={selectedColumn.notes}
            onChange={(e) => handleUpdateNotesOrStatus('notes', e.target.value)}
            className="w-full bg-[#0D1512] border border-[#1E2E28] focus:border-emerald-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EFEA] resize-none"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#0B1210] text-[#E6EFEA] overflow-hidden">
      {/* =====================================================================
          PERMANENT NON-HIDEABLE AMBER SAFETY WATERMARK BANNER
         ===================================================================== */}
      <div className="shrink-0 bg-amber-500 text-[#1A1204] px-3 py-1.5 flex items-center justify-center gap-2 border-b border-amber-600/80">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 stroke-[2.4]" />
        <span className="text-[11px] sm:text-xs font-bold tracking-wide text-center leading-snug">
          FOR DISCUSSION ONLY · 仅供内部讨论与现场核对（21柱位基础布局 VERIFIED · 构件规格与实测微调 PENDING）
        </span>
      </div>

      {/* =====================================================================
          TOP PRECISION WORKBENCH TOOLBAR
         ===================================================================== */}
      <header className="shrink-0 bg-[#111916] border-b border-[#1E2E28] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Left: Back to Platform + Mode Switch (View vs Manual Design) */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExitToPlatform}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0D1512] hover:bg-[#192621] text-[#D6E4DD] border border-[#1E2E28] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>返回底座</span>
          </button>

          {/* View Mode / Manual Design Mode Toggle */}
          <div className="inline-flex items-center p-0.5 bg-[#0B1210] border border-[#1E2E28] rounded shrink-0">
            <button
              type="button"
              onClick={() => {
                setInteractionMode('view');
                setBatchMode(false);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                interactionMode === 'view'
                  ? 'bg-[#1A2D26] text-emerald-300'
                  : 'text-[#8DA399] hover:text-[#E6EFEA]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>查看模式</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInteractionMode('design');
                setActiveDrawingView('workbench-3d');
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                interactionMode === 'design'
                  ? 'bg-emerald-600/25 text-emerald-300'
                  : 'text-[#8DA399] hover:text-[#E6EFEA]'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span>手动设计模式</span>
            </button>
          </div>
        </div>

        {/* Right: Building/Single + Complete 21 + Reset Layout + Import CTA + Snapshot + History */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {activeDrawingView === 'workbench-3d' && (
            <div className="hidden xl:inline-flex items-center p-0.5 bg-[#0B1210] border border-[#1E2E28] rounded shrink-0">
              <button
                type="button"
                onClick={handleSwitchWholeBuilding}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  viewMode === 'building'
                    ? 'bg-[#1A2D26] text-emerald-300'
                    : 'text-[#8DA399] hover:text-[#E6EFEA]'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>整栋模型</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  viewMode === 'single'
                    ? 'bg-[#1A2D26] text-emerald-300'
                    : 'text-[#8DA399] hover:text-[#E6EFEA]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>单柱 ({selectedColumnId})</span>
              </button>
            </div>
          )}

          {/* One-Click Complete 21 Main Columns */}
          <button
            type="button"
            onClick={handleCompleteAll21Columns}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#14231D] hover:bg-[#1C3229] text-emerald-300 border border-emerald-500/35 rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>一键补全 21 根主钢柱</span>
          </button>

          {/* Reset Default Layout */}
          <button
            type="button"
            onClick={handleResetDefaultLayout}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0D1512] hover:bg-[#192621] text-[#C4D6CE] border border-[#1E2E28] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#8DA399]" />
            <span>恢复默认布局</span>
          </button>

          {/* Prominent Primary CTA: Import Measured Data */}
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入实测数据</span>
          </button>

          {/* Save Version Snapshot */}
          <button
            type="button"
            onClick={handleSaveManualSnapshot}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-[#E6EFEA] border border-[#2A4239] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">保存快照</span>
          </button>

          {/* History Versions */}
          <button
            type="button"
            onClick={() => setHistoryModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0D1512] hover:bg-[#192621] text-[#C4D6CE] border border-[#1E2E28] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-[#8DA399]" />
            <span className="font-mono tabular-nums">({versions.length})</span>
          </button>
        </div>
      </header>

      {/* =====================================================================
          5-VIEW ENGINEERING DRAWING & WORKBENCH SWITCHER BAR
         ===================================================================== */}
      <div className="shrink-0 bg-[#0D1512] border-b border-[#1E2E28] px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {DRAWING_VIEWS.map((view) => {
            const Icon = view.icon;
            const active = activeDrawingView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                onClick={() => setActiveDrawingView(view.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#192D26] text-emerald-300 border border-emerald-500/45'
                    : 'text-[#8DA399] hover:text-[#E6EFEA] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{view.label}</span>
                <span className="md:hidden">{view.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden lg:flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#8DA399] shrink-0">
          <span>估算总重 {(bom.totalWeightKg / 1000).toFixed(3)} t</span>
          <span className="text-[#456056]">·</span>
          <span>屋面坡度 {projectMeta.roofSlopePercent.toFixed(1)}%</span>
        </div>
      </div>

      {/* Transient Notification Strip */}
      {toastMessage && (
        <div className="shrink-0 bg-emerald-950/90 border-b border-emerald-500/40 px-4 py-1.5 text-xs text-emerald-200 flex items-center justify-between">
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-400 hover:text-emerald-200 ml-4"
          >
            关闭
          </button>
        </div>
      )}

      {/* =====================================================================
          MAIN ACTIVE VIEWPORT AREA (View 1: 3D Workbench | Views 2~5: Drawings/BOM)
         ===================================================================== */}
      {activeDrawingView === 'workbench-3d' ? (
        <>
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {/* Desktop Left Navigation: 21-Column Matrix */}
            <aside className="hidden lg:block w-[232px] shrink-0 border-r border-[#1E2E28] overflow-hidden">
              {renderMatrixPanel()}
            </aside>

            {/* Center 3D Viewport */}
            <main className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 min-h-0 relative">
                <SteelViewport3D
                  columns={columns}
                  selectedColumnId={selectedColumnId}
                  viewMode={viewMode}
                  interactionMode={interactionMode}
                  snapStepMm={snapStepMm}
                  explodeRatio={explodePercent / 100}
                  visibleCategories={visibleCategories}
                  selectedPartUid={selectedPartUid}
                  onSelectColumn={(id) => setSelectedColumnId(id)}
                  onSelectPart={(p) => setSelectedPartUid(p?.uid ?? null)}
                  onCommitPartOffset={handleCommitPartOffset}
                />

                {/* Mobile Drawer Overlays */}
                {mobileTab !== 'viewport' && (
                  <div className="lg:hidden absolute inset-0 z-20 bg-[#111916] overflow-y-auto">
                    {mobileTab === 'matrix' && renderMatrixPanel()}
                    {mobileTab === 'inspector' && renderInspectorPanel()}
                    {mobileTab === 'bom' && (
                      <BomBottomPanel
                        bom={bom}
                        selectedColumnId={selectedColumnId}
                        explodePercent={explodePercent}
                        visibleCategories={visibleCategories}
                        collapsed={false}
                        onToggleCollapse={() => setMobileTab('viewport')}
                        onChangeExplodePercent={setExplodePercent}
                        onToggleCategory={handleToggleCategory}
                        onResetCategories={() => setVisibleCategories(buildAllVisibleMap())}
                        onSelectColumn={(id) => {
                          setSelectedColumnId(id);
                          setViewMode('single');
                          setMobileTab('viewport');
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            </main>

            {/* Desktop Right Inspector & Manual Design Parameters */}
            <aside className="hidden lg:block w-[324px] shrink-0 border-l border-[#1E2E28] overflow-hidden">
              {renderInspectorPanel()}
            </aside>
          </div>

          {/* Desktop Bottom Control & Dynamic BOM Panel */}
          <div className="hidden lg:block shrink-0">
            <BomBottomPanel
              bom={bom}
              selectedColumnId={selectedColumnId}
              explodePercent={explodePercent}
              visibleCategories={visibleCategories}
              collapsed={bottomCollapsed}
              onToggleCollapse={() => setBottomCollapsed((v) => !v)}
              onChangeExplodePercent={setExplodePercent}
              onToggleCategory={handleToggleCategory}
              onResetCategories={() => setVisibleCategories(buildAllVisibleMap())}
              onSelectColumn={(id) => {
                setSelectedColumnId(id);
                setViewMode('single');
              }}
            />
          </div>

          {/* Mobile Bottom Tab Navigation Bar */}
          <nav className="lg:hidden shrink-0 bg-[#0D1512] border-t border-[#1E2E28] grid grid-cols-4">
            {(
              [
                { id: 'viewport', label: '3D 预览', icon: Box },
                { id: 'matrix', label: '21柱矩阵', icon: Grid3X3 },
                { id: 'inspector', label: `设计 ${selectedColumnId}`, icon: SlidersHorizontal },
                { id: 'bom', label: '爆炸/BOM', icon: Layers },
              ] as Array<{
                id: MobileDrawerTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }>
            ).map((item) => {
              const Icon = item.icon;
              const active = mobileTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMobileTab(item.id)}
                  className={`flex flex-col items-center justify-center py-2 text-[11px] font-medium transition-colors ${
                    active ? 'text-emerald-300 bg-[#15241F]' : 'text-[#8DA399]'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </>
      ) : activeDrawingView === 'ga-board' ? (
        <GeneralArrangementBoardView
          columns={columns}
          bom={bom}
          selectedColumnId={selectedColumnId}
          projectMeta={projectMeta}
          onSelectColumn={(id) => setSelectedColumnId(id)}
          onUpdateRoofSlope={handleUpdateRoofSlope}
          onNotify={triggerToast}
        />
      ) : activeDrawingView === 'plan-elevation' ? (
        <PlanElevationView
          columns={columns}
          bom={bom}
          selectedColumnId={selectedColumnId}
          projectMeta={projectMeta}
          onSelectColumn={(id) => setSelectedColumnId(id)}
          onUpdateRoofSlope={handleUpdateRoofSlope}
          onNotify={triggerToast}
        />
      ) : activeDrawingView === 'connection-details' ? (
        <ConnectionDetailsView
          columns={columns}
          bom={bom}
          selectedColumnId={selectedColumnId}
          projectMeta={projectMeta}
          onSelectColumn={(id) => setSelectedColumnId(id)}
          onUpdateRoofSlope={handleUpdateRoofSlope}
          onNotify={triggerToast}
        />
      ) : (
        <BomScheduleFullView
          columns={columns}
          bom={bom}
          selectedColumnId={selectedColumnId}
          projectMeta={projectMeta}
          onSelectColumn={(id) => setSelectedColumnId(id)}
          onUpdateRoofSlope={handleUpdateRoofSlope}
          onNotify={triggerToast}
        />
      )}

      {/* Modals */}
      <ImportSurveyModal
        open={importModalOpen}
        columns={columns}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleConfirmImport}
      />
      <HistoryModal
        open={historyModalOpen}
        versions={versions}
        onClose={() => setHistoryModalOpen(false)}
        onRollback={handleRollbackVersion}
        onExportModuleJson={handleExportModuleJson}
      />
    </div>
  );
};
