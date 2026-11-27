import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  RotateCcw,
} from 'lucide-react';
import type { BomTabId, ColumnId, PartCategory } from './types';
import {
  PART_CATEGORIES,
  PART_CATEGORY_META,
  type DynamicBomResult,
  generateBomCsv,
} from './engineeringEngine';

interface BomBottomPanelProps {
  bom: DynamicBomResult;
  selectedColumnId: ColumnId;
  explodePercent: number;
  visibleCategories: Record<PartCategory, boolean>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeExplodePercent: (pct: number) => void;
  onToggleCategory: (cat: PartCategory) => void;
  onResetCategories: () => void;
  onSelectColumn: (id: ColumnId) => void;
}

const BOM_TABS: Array<{ id: BomTabId; label: string }> = [
  { id: 'single-detail', label: '1. 单柱明细' },
  { id: 'all-columns', label: '2. 21柱逐柱汇总' },
  { id: 'building-summary', label: '3. 整栋总汇总' },
  { id: 'by-category', label: '4. 10类零件分类' },
  { id: 'fab-vs-field', label: '5. 预制件 / 安装件' },
  { id: 'install-guide', label: '6. 现场安装指引' },
];

export const BomBottomPanel: React.FC<BomBottomPanelProps> = ({
  bom,
  selectedColumnId,
  explodePercent,
  visibleCategories,
  collapsed,
  onToggleCollapse,
  onChangeExplodePercent,
  onToggleCategory,
  onResetCategories,
  onSelectColumn,
}) => {
  const [activeTab, setActiveTab] = useState<BomTabId>('single-detail');

  const handleExportCsv = () => {
    const csv = generateBomCsv(bom);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WIN_CROWN_21柱位动态BOM_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const coreMetrics = [
    { label: '底板 BP', value: bom.coreEight.basePlates },
    { label: '加劲肋 ST', value: bom.coreEight.stiffeners },
    { label: '连接板 CP', value: bom.coreEight.connectionPlates },
    { label: '端板+拼接板', value: bom.coreEight.endAndSplicePlates },
    { label: '高强螺栓 HB', value: bom.coreEight.highStrengthBolts },
    { label: '螺母 NT', value: bom.coreEight.nuts },
    { label: '垫片 WS', value: bom.coreEight.washers },
    { label: '地脚螺栓 AB', value: bom.coreEight.anchorBolts },
  ];

  return (
    <div className="bg-[#111916] border-t border-[#1E2E28] flex flex-col shrink-0">
      {/* Compact Header / Collapse Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#0D1512] border-b border-[#1E2E28]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6EFEA] hover:text-emerald-300 transition-colors whitespace-nowrap"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5 text-emerald-400" /> : <ChevronDown className="w-3.5 h-3.5 text-emerald-400" />}
            <span>3D 爆炸拆解与实时动态 BOM 统计引擎</span>
          </button>
          <span className="hidden xl:inline text-[11px] font-mono tabular-nums text-[#8DA399]">
            已立钢柱 {bom.erectedColumns}/21 · 零件 {bom.allParts.length} 件 · 估算钢重{' '}
            <strong className="text-amber-300">{(bom.totalWeightKg / 1000).toFixed(2)} t</strong> ({bom.totalWeightKg} kg) · 爆炸 {explodePercent}%
          </span>
        </div>

        {/* 8 Core Counts Compact Strip */}
        <div className="flex items-center gap-2.5 overflow-x-auto text-[11px] font-mono tabular-nums">
          <div className="whitespace-nowrap xl:hidden">
            <span className="text-[#7E958B]">钢重: </span>
            <span className="font-semibold text-amber-300">{(bom.totalWeightKg / 1000).toFixed(2)}t</span>
          </div>
          {coreMetrics.map((m) => (
            <div key={m.label} className="whitespace-nowrap">
              <span className="text-[#7E958B]">{m.label}: </span>
              <span className="font-semibold text-emerald-300">{m.value}</span>
            </div>
          ))}
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium bg-[#182621] hover:bg-[#21352E] text-emerald-300 border border-[#2A4239] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3 h-3" />
            <span>导出 BOM CSV</span>
          </button>
        </div>
      </div>

      {/* Expanded Dual-Pane Control & BOM Body */}
      {!collapsed && (
        <div className="grid grid-cols-1 lg:grid-cols-12 h-[230px] sm:h-[245px] overflow-hidden">
          {/* Left: Explosion Slider + 10 Part Category Toggles */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#1E2E28] p-3 flex flex-col justify-between overflow-y-auto bg-[#0F1714]">
            {/* 0~100% Explosion Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#D6E4DD] inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  <span>3D 爆炸拆解视图</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                    {explodePercent}%
                  </span>
                  {explodePercent > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeExplodePercent(0)}
                      className="text-[11px] text-[#8DA399] hover:text-emerald-300"
                    >
                      归零
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={explodePercent}
                onChange={(e) => onChangeExplodePercent(Number(e.target.value))}
                className="w-full precision-slider"
                aria-label="3D爆炸拆解百分比"
              />
            </div>

            {/* 10 Part Categories Visibility Checkboxes */}
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#8DA399]">
                <span>10 类标准零件显示 / 隐藏</span>
                <button
                  type="button"
                  onClick={onResetCategories}
                  className="inline-flex items-center gap-1 text-[#8DA399] hover:text-emerald-300 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>全显</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-2 gap-1">
                {PART_CATEGORIES.map((cat) => {
                  const meta = PART_CATEGORY_META[cat];
                  const checked = visibleCategories[cat];
                  return (
                    <label
                      key={cat}
                      className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#15211D] border-[#263C34] text-[#E6EFEA]'
                          : 'bg-[#0C1311] border-[#182520] text-[#5F756C]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleCategory(cat)}
                          className="accent-emerald-500 w-3 h-3 shrink-0"
                        />
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        <span className="truncate">{meta.code} {meta.nameZh}</span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#8DA399]">
                        {bom.categoryTotals[cat]}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: 6-View Dynamic BOM Data Panel */}
          <div className="lg:col-span-8 flex flex-col min-h-0 overflow-hidden">
            {/* 6 View Tabs */}
            <div className="flex items-center gap-1 px-2.5 py-1.5 bg-[#0D1512] border-b border-[#1E2E28] overflow-x-auto shrink-0">
              {BOM_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab.id
                      ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-[#8DA399] hover:text-[#E6EFEA] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Active BOM View Content */}
            <div className="flex-1 overflow-auto p-2.5">
              {/* View 1: Single Column Detail */}
              {activeTab === 'single-detail' && (
                <div>
                  {bom.selectedColumnGrouped.length === 0 ? (
                    <div className="py-8 text-center text-xs text-amber-300">
                      当前选中柱位 {selectedColumnId} 已设为「仅短柱基础（暂未装钢柱）」，该柱位钢构件已同步扣减为 0。
                    </div>
                  ) : (
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-[#0D1512] text-[#8DA399] sticky top-0">
                        <tr className="border-b border-[#1E2E28]">
                          <th className="py-1.5 px-2.5 font-medium">统一零件编号 (Part ID)</th>
                          <th className="py-1.5 px-2.5 font-medium">零件名称</th>
                          <th className="py-1.5 px-2.5 font-medium">属性分类</th>
                          <th className="py-1.5 px-2.5 font-medium">规格（待核实暂估值）</th>
                          <th className="py-1.5 px-2.5 font-medium text-right">单柱数量</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#182621]">
                        {bom.selectedColumnGrouped.map((row, idx) => (
                          <tr key={`${row.category}-${idx}`} className="hover:bg-[#16221E]">
                            <td className="py-1.5 px-2.5 font-mono text-emerald-300 whitespace-nowrap">
                              {selectedColumnId}-{row.partIdRange}
                            </td>
                            <td className="py-1.5 px-2.5 text-[#E6EFEA] whitespace-nowrap">
                              {row.nameZh}
                            </td>
                            <td className="py-1.5 px-2.5 text-[#9FB3AA] whitespace-nowrap">
                              {row.fabricationType === 'factory-welded' ? '工厂预制焊接件' : '现场螺栓安装件'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-[#C4D6CE]">
                              {row.spec}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-[#E6EFEA] tabular-nums">
                              {row.qty}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* View 2: All 21 Columns Horizontal Summary */}
              {activeTab === 'all-columns' && (
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#0D1512] text-[#8DA399] sticky top-0">
                    <tr className="border-b border-[#1E2E28]">
                      <th className="py-1.5 px-2 font-medium">柱位</th>
                      <th className="py-1.5 px-2 font-medium">柱型配置</th>
                      <th className="py-1.5 px-2 font-medium text-right">偏差(mm)</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">HC</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">BP</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">ST</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">CP</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">EP</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">SP</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">HB</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">NT</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">WS</th>
                      <th className="py-1.5 px-1.5 font-medium text-right">AB</th>
                      <th className="py-1.5 px-2 font-medium text-right">小计</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182621] font-mono tabular-nums">
                    {bom.columnRows.map((row) => (
                      <tr
                        key={row.columnId}
                        onClick={() => onSelectColumn(row.columnId)}
                        className={`cursor-pointer transition-colors ${
                          row.columnId === selectedColumnId
                            ? 'bg-emerald-950/45 text-emerald-200'
                            : 'hover:bg-[#16221E] text-[#C4D6CE]'
                        }`}
                      >
                        <td className="py-1.5 px-2 font-semibold text-[#E6EFEA]">{row.columnId}</td>
                        <td className="py-1.5 px-2 font-sans text-[#9FB3AA] whitespace-nowrap">
                          {row.columnTypeLabel}
                        </td>
                        <td className="py-1.5 px-2 text-right font-semibold" style={{ color: row.deviation.colorHex }}>
                          {row.deviation.combined.toFixed(1)}
                        </td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.HC}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.BP}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.ST}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.CP}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.EP}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.SP}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.HB}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.NT}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.WS}</td>
                        <td className="py-1.5 px-1.5 text-right">{row.counts.AB}</td>
                        <td className="py-1.5 px-2 text-right font-semibold text-emerald-300">
                          {row.totalParts}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* View 3: Whole Building Total Summary (8 Core Items + Total) */}
              {activeTab === 'building-summary' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: '底板数量 (BP)', val: bom.coreEight.basePlates, unit: '块' },
                      { label: '加劲肋数量 (ST)', val: bom.coreEight.stiffeners, unit: '块' },
                      { label: '连接板数量 (CP)', val: bom.coreEight.connectionPlates, unit: '块' },
                      { label: '端板及拼接板 (EP+SP)', val: bom.coreEight.endAndSplicePlates, unit: '块' },
                      { label: '高强螺栓数量 (HB)', val: bom.coreEight.highStrengthBolts, unit: '套' },
                      { label: '螺母数量 (NT)', val: bom.coreEight.nuts, unit: '个' },
                      { label: '垫片数量 (WS)', val: bom.coreEight.washers, unit: '片' },
                      { label: '地脚螺栓数量 (AB)', val: bom.coreEight.anchorBolts, unit: '根' },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="bg-[#0D1512] border border-[#1E2E28] rounded px-3 py-2 flex items-baseline justify-between"
                      >
                        <span className="text-[11px] text-[#9FB3AA]">{item.label}</span>
                        <span className="font-mono text-base font-semibold text-emerald-300 tabular-nums">
                          {item.val}
                          <span className="text-[11px] font-sans font-normal text-[#6B8278] ml-1">
                            {item.unit}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-[#8DA399] flex flex-wrap items-center gap-4 px-1">
                    <span>当前有效立柱：{bom.erectedColumns} 根（未立钢柱仅短柱基础：{bom.pedestalOnlyColumns} 处）</span>
                    <span>高强螺栓副校验：HB({bom.coreEight.highStrengthBolts}) : NT({bom.coreEight.nuts}) : WS({bom.coreEight.washers}) = 1 : 1 : 2</span>
                  </div>
                </div>
              )}

              {/* View 4: 10 Part Categories Classification */}
              {activeTab === 'by-category' && (
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-[#0D1512] text-[#8DA399] sticky top-0">
                    <tr className="border-b border-[#1E2E28]">
                      <th className="py-1.5 px-2.5 font-medium">代号</th>
                      <th className="py-1.5 px-2.5 font-medium">中文名称</th>
                      <th className="py-1.5 px-2.5 font-medium">英文名称</th>
                      <th className="py-1.5 px-2.5 font-medium">制造/安装属性</th>
                      <th className="py-1.5 px-2.5 font-medium text-right">覆盖柱位数</th>
                      <th className="py-1.5 px-2.5 font-medium text-right">整栋总计</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#182621]">
                    {bom.categoryRows.map((r) => (
                      <tr key={r.category} className="hover:bg-[#16221E]">
                        <td className="py-1.5 px-2.5 font-mono font-semibold text-emerald-300">{r.category}</td>
                        <td className="py-1.5 px-2.5 text-[#E6EFEA]">{r.nameZh}</td>
                        <td className="py-1.5 px-2.5 text-[#9FB3AA]">{r.nameEn}</td>
                        <td className="py-1.5 px-2.5 text-[#9FB3AA]">
                          {r.fabricationType === 'factory-welded' ? '工厂预制焊接件' : '现场螺栓安装件'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#C4D6CE]">
                          {r.columnCoverage} / 21
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-semibold tabular-nums text-[#E6EFEA]">
                          {r.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* View 5: Factory Welded vs Field Bolted */}
              {activeTab === 'fab-vs-field' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-[#0D1512] border border-[#1E2E28] rounded p-3">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#1E2E28]">
                      <span className="text-xs font-semibold text-emerald-300">工厂预制焊接件</span>
                      <span className="font-mono text-xs font-semibold text-[#E6EFEA] tabular-nums">
                        合计 {bom.factoryWeldedTotal} 件
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {bom.factoryWeldedRows.map((r) => (
                        <div key={r.category} className="flex items-center justify-between">
                          <span className="text-[#C4D6CE]">
                            <span className="font-mono text-[#7E958B] mr-1.5">{r.category}</span>
                            {r.nameZh}
                          </span>
                          <span className="font-mono font-semibold text-[#E6EFEA] tabular-nums">
                            {r.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#0D1512] border border-[#1E2E28] rounded p-3">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#1E2E28]">
                      <span className="text-xs font-semibold text-amber-300">现场螺栓安装件</span>
                      <span className="font-mono text-xs font-semibold text-[#E6EFEA] tabular-nums">
                        合计 {bom.fieldBoltedTotal} 件
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {bom.fieldBoltedRows.map((r) => (
                        <div key={r.category} className="flex items-center justify-between">
                          <span className="text-[#C4D6CE]">
                            <span className="font-mono text-[#7E958B] mr-1.5">{r.category}</span>
                            {r.nameZh}
                          </span>
                          <span className="font-mono font-semibold text-[#E6EFEA] tabular-nums">
                            {r.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* View 6: Field Installation Sequence Guide */}
              {activeTab === 'install-guide' && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {[
                    {
                      step: '01',
                      title: '短柱复测调平',
                      desc: `全站仪复核 21 处 F1 短柱轴线与顶面标高。当前正常 ${bom.normalCount} 处可直接安装；轻微偏差 ${bom.warningCount} 处需提前配置平垫铁；超差预警 ${bom.alertCount} 处须先通知工厂调整底板孔位。`,
                    },
                    {
                      step: '02',
                      title: '钢柱吊装初拧',
                      desc: `按柱位编号吊装已配置钢柱（当前 ${bom.erectedColumns} 根，地脚螺栓共 ${bom.coreEight.anchorBolts} 根），校正垂直度后采用双螺母初拧固定柱脚底板（BP 共 ${bom.coreEight.basePlates} 块）。`,
                    },
                    {
                      step: '03',
                      title: '灌浆固定',
                      desc: '柱脚轴线、标高及垂直度三项复测合格后，支设无收缩高强灌浆料模板，进行 F1 柱脚二次灌浆并养护至设计强度。',
                    },
                    {
                      step: '04',
                      title: '钢梁及拼接板高强螺栓终拧',
                      desc: `装配柱身拼接板（SP ${bom.categoryTotals.SP} 块）与梁柱端板（EP ${bom.categoryTotals.EP} 块），按对称顺序完成 ${bom.coreEight.highStrengthBolts} 套高强螺栓副（1 螺栓 + 1 螺母 + 2 垫片）初拧与终拧验收。`,
                    },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className="bg-[#0D1512] border border-[#1E2E28] rounded p-3 space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                        <span className="font-mono text-[#7E958B]">{s.step}.</span>
                        <span>{s.title}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#9FB3AA]">{s.desc}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
