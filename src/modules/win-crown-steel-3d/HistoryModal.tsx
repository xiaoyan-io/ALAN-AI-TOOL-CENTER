import React from 'react';
import { Clock, Download, RotateCcw, X } from 'lucide-react';
import type { VersionSnapshot } from './types';

interface HistoryModalProps {
  open: boolean;
  versions: VersionSnapshot[];
  onClose: () => void;
  onRollback: (version: VersionSnapshot) => void;
  onExportModuleJson: () => void;
}

const SOURCE_LABELS: Record<VersionSnapshot['source'], string> = {
  init: '初始基线',
  manual: '手动快照',
  import: '实测导入',
  rollback: '版本回滚',
};

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  versions,
  onClose,
  onRollback,
  onExportModuleJson,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#111916] border border-[#263C34] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1E2E28] bg-[#0D1512]">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm sm:text-base font-semibold text-[#E6EFEA]">
              历史测量版本管理与 JSON 备份导出
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportModuleJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-emerald-300 border border-[#2A4239] rounded transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出全模块 JSON 备份</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#8DA399] hover:text-[#E6EFEA] hover:bg-[#1A2822] rounded transition-colors"
              aria-label="关闭弹窗"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {versions.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8DA399]">
              暂无历史版本记录。点击顶部「保存版本快照」或执行「导入实测数据」后将自动归档。
            </div>
          ) : (
            versions.map((ver, idx) => (
              <div
                key={ver.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#0D1512] border border-[#1E2E28] rounded"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-emerald-300">
                      #{versions.length - idx}
                    </span>
                    <span className="font-medium text-[#E6EFEA]">{ver.label}</span>
                    <span className="text-[#566C63]">·</span>
                    <span className="text-[#9FB3AA]">{SOURCE_LABELS[ver.source]}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#8DA399]">
                    <span>{new Date(ver.timestamp).toLocaleString('zh-CN')}</span>
                    <span>已立柱 {ver.stats.erectedCount}/21</span>
                    <span className="text-emerald-400">正常 {ver.stats.normalCount}</span>
                    <span className="text-amber-400">轻微 {ver.stats.warningCount}</span>
                    <span className="text-red-400">超差 {ver.stats.alertCount}</span>
                    <span>零件总数 {ver.stats.totalParts}</span>
                    {typeof ver.stats.totalWeightKg === 'number' && (
                      <span className="text-amber-300">
                        估算钢重 {(ver.stats.totalWeightKg / 1000).toFixed(2)} t
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onRollback(ver);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-emerald-600/20 text-[#D6E4DD] hover:text-emerald-300 border border-[#2A4239] hover:border-emerald-500/45 rounded transition-colors shrink-0 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>回滚到此版本</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
