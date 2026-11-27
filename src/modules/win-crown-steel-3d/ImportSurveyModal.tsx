import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { ColumnConfig, ImportDiffRow } from './types';
import {
  CSV_TEMPLATE_HEADERS,
  buildImportDiffPreview,
  generateCsvTemplate,
  generatePartialSampleCsv,
  parseSurveyImportText,
} from './engineeringEngine';

interface ImportSurveyModalProps {
  open: boolean;
  columns: ColumnConfig[];
  onClose: () => void;
  onConfirmImport: (diffs: ImportDiffRow[], sourceLabel: string) => void;
}

export const ImportSurveyModal: React.FC<ImportSurveyModalProps> = ({
  open,
  columns,
  onClose,
  onConfirmImport,
}) => {
  const [rawText, setRawText] = useState('');
  const [sourceName, setSourceName] = useState('粘贴文本导入');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const validation = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseSurveyImportText(rawText);
  }, [rawText]);

  const diffRows = useMemo(() => {
    if (!validation || !validation.valid) return [];
    return buildImportDiffPreview(columns, validation.rows);
  }, [columns, validation]);

  if (!open) return null;

  const untouchedCount = columns.length - diffRows.length;

  const handleDownloadTemplate = () => {
    const csv = '\uFEFF' + generateCsvTemplate(columns);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'WIN_CROWN_21柱位实测导入模板.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyTemplate = async () => {
    const csv = generateCsvTemplate(columns);
    try {
      await navigator.clipboard.writeText(csv);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      setRawText(csv);
      setSourceName('当前21柱位模板');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result ?? ''));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleLoadPartialSample = () => {
    setRawText(generatePartialSampleCsv());
    setSourceName('A1~A7 局部复测示例数据');
  };

  const handleConfirm = () => {
    if (!validation?.valid || diffRows.length === 0) return;
    onConfirmImport(diffRows, sourceName);
    setRawText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#111916] border border-[#263C34] rounded-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1E2E28] bg-[#0D1512]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold text-[#E6EFEA] truncate">
              导入现场实测数据 · 局部合并与偏差预警对比工作台
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8DA399] hover:text-[#E6EFEA] hover:bg-[#1A2822] rounded transition-colors"
            aria-label="关闭弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Step 1: Template & Field Spec */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-emerald-400">
                  第 1 步 · 获取标准导入模板与字段规范（所有坐标单位均为 mm）
                </h3>
                <p className="text-xs text-[#9FB3AA] mt-0.5">
                  必填列：柱号（A1~C7）、实测X、实测Y、实测Z；可选列：设计X、设计Y、设计Z、核对状态、现场备注。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-[#E6EFEA] border border-[#2A4239] rounded transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>下载标准 CSV 模板</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#182621] hover:bg-[#21352E] text-[#E6EFEA] border border-[#2A4239] rounded transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{copiedNotice ? '已复制模板文本' : '复制模板文本'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadPartialSample}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#16221E] hover:bg-[#1E312A] text-amber-300 border border-amber-500/35 rounded transition-colors whitespace-nowrap"
                >
                  <span>填入 A1~A7 局部实测示例</span>
                </button>
              </div>
            </div>

            <div className="bg-[#0B1210] border border-[#1E2E28] rounded px-3 py-2 font-mono text-[11px] text-[#9FB3AA] overflow-x-auto whitespace-nowrap">
              {CSV_TEMPLATE_HEADERS.join(', ')}
            </div>
          </section>

          {/* Step 2: File Upload or Text Paste */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-emerald-400">
                第 2 步 · 上传本地 .csv / .json 文件或直接粘贴实测数据
              </h3>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>选择 .csv / .json 文件</span>
                </button>
                {rawText && (
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="px-2.5 py-1.5 text-xs text-[#8DA399] hover:text-[#E6EFEA] border border-[#1E2E28] rounded transition-colors"
                  >
                    清空
                  </button>
                )}
              </div>
            </div>

            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setSourceName('粘贴文本导入');
              }}
              rows={6}
              placeholder={`在此粘贴 CSV 或 JSON 实测数据，例如：\n柱号,设计X,设计Y,设计Z,实测X,实测Y,实测Z,核对状态,现场备注\nA1,0,0,0,1.5,-1.0,0.5,复测通过,F1短柱正常`}
              className="w-full bg-[#0B1210] border border-[#1E2E28] focus:border-emerald-500/60 focus:outline-none rounded p-3 font-mono text-xs text-[#E6EFEA] placeholder:text-[#52685F] resize-y"
            />
          </section>

          {/* Step 3: Validation Errors */}
          {validation && !validation.valid && (
            <section className="bg-red-950/35 border border-red-500/45 rounded p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>数据校验未通过（共 {validation.errors.length} 项错误，已拦截导入）</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs text-red-200/90">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Step 4 & 5: Diff Preview & Partial Merge Protection */}
          {validation?.valid && diffRows.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-950/30 border border-emerald-500/35 rounded px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-emerald-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    校验通过：匹配 <strong className="font-mono text-emerald-300">{diffRows.length}</strong> 个柱位。
                    {untouchedCount > 0
                      ? ` 局部合并保护生效：其余 ${untouchedCount} 个未包含柱位将完整保留原有实测记录，绝不覆盖或清空。`
                      : ' 将同步更新全部 21 个柱位实测记录。'}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#8DA399]">来源：{sourceName}</span>
              </div>

              <div className="border border-[#1E2E28] rounded overflow-hidden">
                <div className="bg-[#0D1512] px-3 py-2 text-xs font-medium text-[#C4D6CE] border-b border-[#1E2E28]">
                  导入前后数据变化对比预览表
                </div>
                <div className="overflow-x-auto max-h-60">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#0E1714] text-[#8DA399] sticky top-0">
                      <tr className="border-b border-[#1E2E28]">
                        <th className="py-2 px-3 font-medium">柱号</th>
                        <th className="py-2 px-3 font-medium text-right">原偏差 (mm)</th>
                        <th className="py-2 px-3 font-medium text-right">新偏差 (mm)</th>
                        <th className="py-2 px-3 font-medium">预警状态变化</th>
                        <th className="py-2 px-3 font-medium">新实测坐标 (X / Y / Z mm)</th>
                        <th className="py-2 px-3 font-medium">现场备注</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A2822] font-mono tabular-nums">
                      {diffRows.map((row) => (
                        <tr key={row.columnId} className="hover:bg-[#16221E]">
                          <td className="py-2 px-3 font-semibold text-[#E6EFEA]">{row.columnId}</td>
                          <td className="py-2 px-3 text-right" style={{ color: row.oldDeviation.colorHex }}>
                            {row.oldDeviation.combined.toFixed(1)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold" style={{ color: row.newDeviation.colorHex }}>
                            {row.newDeviation.combined.toFixed(1)}
                          </td>
                          <td className="py-2 px-3 font-sans">
                            <span style={{ color: row.oldDeviation.colorHex }}>{row.oldDeviation.shortLabel}</span>
                            <span className="mx-1.5 text-[#5D756B]">→</span>
                            <span className="font-medium" style={{ color: row.newDeviation.colorHex }}>
                              {row.newDeviation.shortLabel}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#C4D6CE]">
                            {row.newMeasured.x} / {row.newMeasured.y} / {row.newMeasured.z}
                          </td>
                          <td className="py-2 px-3 font-sans text-[#9FB3AA] max-w-[200px] truncate">
                            {row.notes || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#1E2E28] bg-[#0D1512]">
          <span className="text-xs text-[#8DA399]">
            确认更新后将即时刷新 3D 柱脚位置与三色预警，并自动写入时间戳历史版本至 ModuleSDK
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#C4D6CE] hover:text-white bg-[#17241F] hover:bg-[#1F302A] border border-[#263C34] rounded transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              disabled={!validation?.valid || diffRows.length === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#1B2B25] disabled:text-[#566C63] text-[#05110C] rounded transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>确认更新 ({diffRows.length} 柱位)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
