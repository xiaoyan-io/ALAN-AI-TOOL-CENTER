import React, { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type {
  BomTabId,
  ColumnConfig,
  ColumnId,
  ProjectDesignMeta,
} from './types';
import {
  ALL_COLUMN_IDS,
  AXES,
  GRID_SPACING_X_MM,
  GRID_SPACING_Y_MM,
  ROWS,
  calculateDeviation,
  generateBomCsv,
  generateColumnParts,
  getColumnTypeLabel,
  type DynamicBomResult,
} from './engineeringEngine';
import { exportSvgDrawingToWatermarkedPng } from './drawingExport';

interface CommonDrawingProps {
  columns: ColumnConfig[];
  bom: DynamicBomResult;
  selectedColumnId: ColumnId;
  projectMeta: ProjectDesignMeta;
  onSelectColumn: (id: ColumnId) => void;
  onUpdateRoofSlope: (slopePercent: number) => void;
  onNotify: (msg: string) => void;
}

/** 通用 3D 等轴测投影函数，用于综合施工图展示板的实时轴测视图 */
function isoProject(
  xMm: number,
  yMm: number,
  zMm: number,
  originX: number,
  originY: number,
  scale: number
): { sx: number; sy: number } {
  const cos30 = 0.866;
  const sin30 = 0.5;
  const sx = originX + (xMm - yMm) * cos30 * scale;
  const sy = originY + (xMm + yMm) * sin30 * scale - zMm * scale * 1.15;
  return { sx, sy };
}

// =========================================================================
// 视图二：综合施工图展示板 (General Arrangement Board)
// =========================================================================
export const GeneralArrangementBoardView: React.FC<CommonDrawingProps> = ({
  columns,
  bom,
  selectedColumnId,
  projectMeta,
  onSelectColumn,
  onNotify,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const selectedCol = columns.find((c) => c.id === selectedColumnId) ?? columns[0];
  const avgEdgeH = Math.round(
    columns
      .filter((c) => c.row !== 'B')
      .reduce((acc, c) => acc + c.dimensions.height, 0) / 14
  );
  const avgCenterH = Math.round(
    columns
      .filter((c) => c.row === 'B')
      .reduce((acc, c) => acc + c.dimensions.height, 0) / 7
  );
  const ridgeRiseMm = Math.round((GRID_SPACING_Y_MM * projectMeta.roofSlopePercent) / 100);
  const ridgeElevMm = Math.max(avgCenterH, avgEdgeH + ridgeRiseMm);

  const colMap = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportSvgDrawingToWatermarkedPng(
        svgRef.current,
        'WIN_CROWN_综合施工图展示板',
        '综合施工图展示板 GA-01'
      );
      onNotify('已导出高清综合施工图展示板 PNG（已自动加盖顶部与底部 FOR DISCUSSION ONLY 水印）');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B1210] overflow-hidden">
      {/* Sub-header toolbar */}
      <div className="shrink-0 px-4 py-2 bg-[#111916] border-b border-[#1E2E28] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-[#E6EFEA]">
            视图二 · 综合施工图展示板 (General Arrangement Board)
          </span>
          <span className="text-[#8DA399] font-mono hidden sm:inline">
            实时联动 3D 模型 · 总件数 {bom.allParts.length} · 估算钢重 {(bom.totalWeightKg / 1000).toFixed(2)} t
          </span>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#05140E] rounded transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exporting ? '正在生成高清图...' : '导出高清图纸 (PNG)'}</span>
        </button>
      </div>

      {/* Responsive Blueprint Canvas */}
      <div className="flex-1 overflow-auto p-3 sm:p-5 flex justify-center items-start">
        <div className="w-full max-w-[1440px] border border-[#243B32] bg-[#0C1411] rounded shadow-lg overflow-hidden">
          <svg
            ref={svgRef}
            viewBox="0 0 1600 1020"
            className="w-full h-auto block"
            role="img"
            aria-label="WIN_CROWN 21柱位综合施工图展示板"
          >
            {/* Blueprint outer frame */}
            <rect x="0" y="0" width="1600" height="1020" fill="#0B1210" />
            <rect x="16" y="16" width="1568" height="988" fill="none" stroke="#2D4A3F" strokeWidth="2" />
            <rect x="22" y="22" width="1556" height="976" fill="none" stroke="#1C3028" strokeWidth="1" />

            {/* ================= PANEL 1: 3D AXONOMETRIC VIEW (Top-Left) ================= */}
            <rect x="34" y="34" width="760" height="440" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="50" y="60" fill="#34D399" fontSize="14" fontWeight="700">
              01. 整栋 21 柱位 3D 轴测结构效果图 (AXONOMETRIC)
            </text>
            <text x="50" y="78" fill="#8DA399" fontSize="11">
              36,000mm (6×6000) × 16,000mm (2×8000) · 屋面双坡 {projectMeta.roofSlopePercent.toFixed(1)}% (待核实暂估值)
            </text>

            {/* Isometric ground grid */}
            {AXES.map((axis) => {
              const xMm = (axis - 1) * GRID_SPACING_X_MM;
              const p1 = isoProject(xMm, 0, 0, 320, 225, 0.0115);
              const p2 = isoProject(xMm, 16000, 0, 320, 225, 0.0115);
              return (
                <g key={`iso-x-${axis}`}>
                  <line x1={p1.sx} y1={p1.sy} x2={p2.sx} y2={p2.sy} stroke="#1F362D" strokeWidth="1" strokeDasharray="4 4" />
                  <text x={p2.sx - 10} y={p2.sy + 16} fill="#6EE7B7" fontSize="11" fontWeight="700">
                    {axis}
                  </text>
                </g>
              );
            })}
            {ROWS.map((row, rIdx) => {
              const yMm = rIdx * GRID_SPACING_Y_MM;
              const p1 = isoProject(0, yMm, 0, 320, 225, 0.0115);
              const p2 = isoProject(36000, yMm, 0, 320, 225, 0.0115);
              return (
                <g key={`iso-y-${row}`}>
                  <line x1={p1.sx} y1={p1.sy} x2={p2.sx} y2={p2.sy} stroke="#1F362D" strokeWidth="1" strokeDasharray="4 4" />
                  <text x={p1.sx - 18} y={p1.sy + 4} fill="#F59E0B" fontSize="11" fontWeight="700">
                    {row}
                  </text>
                </g>
              );
            })}

            {/* Isometric columns + roof ridge rafters */}
            {AXES.map((axis) => {
              const colA = colMap.get(`A${axis}` as ColumnId)!;
              const colB = colMap.get(`B${axis}` as ColumnId)!;
              const colC = colMap.get(`C${axis}` as ColumnId)!;
              const xMm = (axis - 1) * GRID_SPACING_X_MM;
              const topA = isoProject(xMm, 0, colA.dimensions.height, 320, 225, 0.0115);
              const topB = isoProject(xMm, 8000, Math.max(colB.dimensions.height, colA.dimensions.height + ridgeRiseMm), 320, 225, 0.0115);
              const topC = isoProject(xMm, 16000, colC.dimensions.height, 320, 225, 0.0115);
              const showFrame =
                colA.columnType !== 'pedestal-only' &&
                colB.columnType !== 'pedestal-only' &&
                colC.columnType !== 'pedestal-only';

              return (
                <g key={`iso-frame-${axis}`}>
                  {showFrame && (
                    <>
                      <line x1={topA.sx} y1={topA.sy} x2={topB.sx} y2={topB.sy} stroke="#386658" strokeWidth="1.5" strokeDasharray="3 2" />
                      <line x1={topB.sx} y1={topB.sy} x2={topC.sx} y2={topC.sy} stroke="#386658" strokeWidth="1.5" strokeDasharray="3 2" />
                    </>
                  )}
                  {[colA, colB, colC].map((c) => {
                    const dev = calculateDeviation(c.designPos, c.measuredPos);
                    const base = isoProject(c.designPos.x, c.designPos.y, 0, 320, 225, 0.0115);
                    const top = isoProject(c.designPos.x, c.designPos.y, c.dimensions.height, 320, 225, 0.0115);
                    return (
                      <g
                        key={c.id}
                        className="cursor-pointer"
                        onClick={() => onSelectColumn(c.id)}
                      >
                        <circle cx={base.sx} cy={base.sy} r={c.id === selectedColumnId ? 6 : 4.2} fill={dev.colorHex} />
                        {c.columnType !== 'pedestal-only' && (
                          <line
                            x1={base.sx}
                            y1={base.sy}
                            x2={top.sx}
                            y2={top.sy}
                            stroke={c.id === selectedColumnId ? '#6EE7B7' : c.row === 'B' ? '#95B5AC' : '#6A8A80'}
                            strokeWidth={c.row === 'B' ? 3.5 : 2.5}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Isometric ridge & eave purlin lines */}
            {(() => {
              const r1 = isoProject(0, 8000, ridgeElevMm, 320, 225, 0.0115);
              const r7 = isoProject(36000, 8000, ridgeElevMm, 320, 225, 0.0115);
              return (
                <line x1={r1.sx} y1={r1.sy} x2={r7.sx} y2={r7.sy} stroke="#10B981" strokeWidth="1.4" strokeDasharray="6 3" />
              );
            })()}

            {/* ================= PANEL 2: 21-COLUMN PLAN VIEW (Top-Right) ================= */}
            <rect x="808" y="34" width="758" height="440" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="824" y="60" fill="#34D399" fontSize="14" fontWeight="700">
              02. 21 柱位基础轴网平面图 (FOUNDATION & COLUMN PLAN)
            </text>
            <text x="824" y="78" fill="#8DA399" fontSize="11">
              21 处 F1 短柱基座 VERIFIED · 绿 ≤3mm / 黄 3~10mm / 红 &gt;10mm（点击柱位联动高亮）
            </text>

            {/* Plan grid lines */}
            {AXES.map((axis, idx) => {
              const x = 900 + idx * 96;
              return (
                <g key={`ga-plan-x-${axis}`}>
                  <line x1={x} y1={130} x2={x} y2={385} stroke="#233B32" strokeWidth="1" strokeDasharray="5 4" />
                  <circle cx={x} cy={112} r="13" fill="#0B1210" stroke="#10B981" strokeWidth="1.5" />
                  <text x={x} y={116} textAnchor="middle" fill="#E6EFEA" fontSize="12" fontWeight="700">
                    {axis}
                  </text>
                  {idx < 6 && (
                    <text x={x + 48} y={408} textAnchor="middle" fill="#8DA399" fontSize="10">
                      6000
                    </text>
                  )}
                </g>
              );
            })}
            {ROWS.map((row, rIdx) => {
              const y = 165 + rIdx * 95;
              return (
                <g key={`ga-plan-y-${row}`}>
                  <line x1={875} y1={y} x2={1505} y2={y} stroke="#233B32" strokeWidth="1" strokeDasharray="5 4" />
                  <circle cx={852} cy={y} r="13" fill="#0B1210" stroke="#F59E0B" strokeWidth="1.5" />
                  <text x={852} y={y + 4} textAnchor="middle" fill="#E6EFEA" fontSize="12" fontWeight="700">
                    {row}
                  </text>
                  {rIdx < 2 && (
                    <text x={1524} y={y + 50} textAnchor="middle" fill="#8DA399" fontSize="10">
                      8000
                    </text>
                  )}
                </g>
              );
            })}

            {/* Plan column symbols */}
            {columns.map((col) => {
              const cx = 900 + (col.axis - 1) * 96;
              const cy = 165 + ROWS.indexOf(col.row) * 95;
              const dev = calculateDeviation(col.designPos, col.measuredPos);
              const active = col.id === selectedColumnId;
              return (
                <g
                  key={`ga-col-${col.id}`}
                  className="cursor-pointer"
                  onClick={() => onSelectColumn(col.id)}
                >
                  <rect
                    x={cx - 14}
                    y={cy - 11}
                    width="28"
                    height="22"
                    fill={active ? '#18342A' : '#111B17'}
                    stroke={dev.colorHex}
                    strokeWidth={active ? 2.4 : 1.5}
                  />
                  {col.columnType !== 'pedestal-only' ? (
                    <path
                      d={`M${cx - 7} ${cy - 6} H${cx + 7} M${cx} ${cy - 6} V${cy + 6} M${cx - 7} ${cy + 6} H${cx + 7}`}
                      stroke="#E6EFEA"
                      strokeWidth="2"
                    />
                  ) : (
                    <text x={cx} y={cy + 3} textAnchor="middle" fill="#8DA399" fontSize="8">
                      F1
                    </text>
                  )}
                  <text x={cx} y={cy + 24} textAnchor="middle" fill="#C4D6CE" fontSize="10" fontWeight="600">
                    {col.id} (Δ{dev.combined})
                  </text>
                </g>
              );
            })}
            <line x1="900" y1="420" x2="1476" y2="420" stroke="#3B6153" strokeWidth="1" />
            <text x="1188" y="438" textAnchor="middle" fill="#9FB3AA" fontSize="11">
              总长 36,000 mm（6 跨 × 6,000 mm） · 总宽 16,000 mm（2 跨 × 8,000 mm）
            </text>

            {/* ================= PANEL 3: ELEVATIONS (Bottom-Left) ================= */}
            <rect x="34" y="488" width="540" height="340" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="50" y="514" fill="#34D399" fontSize="14" fontWeight="700">
              03. 正立面与侧立面剖面示意 (ELEVATION)
            </text>
            <text x="50" y="532" fill="#8DA399" fontSize="11">
              檐口标高 +{(avgEdgeH / 1000).toFixed(2)}m · 屋脊标高 +{(ridgeElevMm / 1000).toFixed(2)}m · 坡度 i={projectMeta.roofSlopePercent.toFixed(1)}%
            </text>

            {/* Side Elevation A-B-C */}
            <line x1="70" y1="775" x2="535" y2="775" stroke="#456B5E" strokeWidth="1.5" />
            <text x="72" y="793" fill="#8DA399" fontSize="10">±0.000 (F1短柱顶)</text>
            {/* Columns A, B, C */}
            {[
              { label: 'A排(边柱)', x: 120, h: 160 },
              { label: 'B排(中柱)', x: 300, h: 185 },
              { label: 'C排(边柱)', x: 480, h: 160 },
            ].map((colEl) => (
              <g key={colEl.label}>
                <rect x={colEl.x - 16} y="775" width="32" height="16" fill="#2A3531" stroke="#537267" />
                <rect x={colEl.x - 6} y={775 - colEl.h} width="12" height={colEl.h} fill="#365349" stroke="#9EB5AE" strokeWidth="1.2" />
                <text x={colEl.x} y="810" textAnchor="middle" fill="#E6EFEA" fontSize="11" fontWeight="600">
                  {colEl.label}
                </text>
              </g>
            ))}
            {/* Roof rafters */}
            <line x1="120" y1="615" x2="300" y2="575" stroke="#34D399" strokeWidth="3" />
            <line x1="300" y1="575" x2="480" y2="615" stroke="#34D399" strokeWidth="3" />
            <text x="200" y="582" fill="#FBBF24" fontSize="11" fontWeight="600">
              i = {projectMeta.roofSlopePercent.toFixed(1)}% (待核实)
            </text>
            <text x="300" y="563" textAnchor="middle" fill="#6EE7B7" fontSize="11" fontWeight="700">
              +{(ridgeElevMm / 1000).toFixed(3)} m
            </text>
            <text x="210" y="758" textAnchor="middle" fill="#9FB3AA" fontSize="10">8,000 mm</text>
            <text x="390" y="758" textAnchor="middle" fill="#9FB3AA" fontSize="10">8,000 mm</text>

            {/* ================= PANEL 4: KEY DETAIL ENLARGEMENT (Bottom-Center) ================= */}
            <rect x="588" y="488" width="440" height="340" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="604" y="514" fill="#34D399" fontSize="14" fontWeight="700">
              04. 柱脚与端板节点放大详图 ({selectedCol.id})
            </text>
            <text x="604" y="532" fill="#8DA399" fontSize="11">
              {getColumnTypeLabel(selectedCol.columnType)} · H{selectedCol.dimensions.depth}×{selectedCol.dimensions.flangeWidth}×{selectedCol.dimensions.webThickness}×{selectedCol.dimensions.flangeThickness}
            </text>

            {/* Mini Base Plate Plan Detail */}
            <rect x="625" y="565" width="160" height="190" fill="#13221D" stroke="#10B981" strokeWidth="1.8" />
            {/* H-Section inside BP */}
            <path d="M665 595 H745 V610 H712 V710 H745 V725 H665 V710 H698 V610 H665 Z" fill="#46685E" stroke="#E6EFEA" strokeWidth="1.2" />
            {/* Stiffeners */}
            <rect x="678" y="572" width="6" height="23" fill="#34D399" />
            <rect x="726" y="572" width="6" height="23" fill="#34D399" />
            <rect x="678" y="725" width="6" height="23" fill="#34D399" />
            <rect x="726" y="725" width="6" height="23" fill="#34D399" />
            {/* Anchor bolts */}
            {(selectedCol.columnType === 'center-heavy-h'
              ? [
                  [642, 582], [768, 582], [642, 660], [768, 660], [642, 738], [768, 738],
                ]
              : [
                  [642, 582], [768, 582], [642, 738], [768, 738],
                ]
            ).map(([ax, ay], i) => (
              <circle key={i} cx={ax} cy={ay} r="6" fill="#E07A5F" stroke="#FDE68A" strokeWidth="1.2" />
            ))}
            <text x="705" y="778" textAnchor="middle" fill="#C4D6CE" fontSize="11">
              BP-01 ({selectedCol.dimensions.basePlateLength}×{selectedCol.dimensions.basePlateWidth}×{selectedCol.dimensions.basePlateThickness})
            </text>

            {/* Mini Beam-Column End Plate Side Detail */}
            <rect x="838" y="565" width="64" height="190" fill="#2A3E38" stroke="#9EB5AE" strokeWidth="1.4" />
            <rect x="902" y="592" width="14" height="128" fill="#3B9B8E" stroke="#6EE7B7" strokeWidth="1.2" />
            {[612, 656, 700].map((by, idx) => (
              <g key={idx}>
                <line x1="894" y1={by} x2="928" y2={by} stroke="#D4A853" strokeWidth="4" />
                <rect x="922" y={by - 5} width="8" height="10" fill="#FBBF24" />
              </g>
            ))}
            <text x="900" y="778" textAnchor="middle" fill="#C4D6CE" fontSize="11">
              EP-01 / HB 孔距 @{selectedCol.dimensions.boltPitch}
            </text>

            {/* ================= PANEL 5: REAL-TIME BOM SUMMARY TABLE (Bottom-Right) ================= */}
            <rect x="1042" y="488" width="524" height="340" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="1058" y="514" fill="#34D399" fontSize="14" fontWeight="700">
              05. 实时动态 BOM 汇总表 (LIVE BOM SCHEDULE)
            </text>
            <text x="1058" y="532" fill="#8DA399" fontSize="11">
              已立钢柱 {bom.erectedColumns}/21 · 估算总重 {bom.totalWeightKg.toFixed(1)} kg ({(bom.totalWeightKg / 1000).toFixed(2)} t)
            </text>

            {[
              ['HC 钢柱', bom.categoryTotals.HC, bom.categoryWeightsKg.HC],
              ['BP 柱脚底板', bom.categoryTotals.BP, bom.categoryWeightsKg.BP],
              ['ST 加劲肋', bom.categoryTotals.ST, bom.categoryWeightsKg.ST],
              ['CP 连接板', bom.categoryTotals.CP, bom.categoryWeightsKg.CP],
              ['EP+SP 端板/拼接板', bom.coreEight.endAndSplicePlates, Number((bom.categoryWeightsKg.EP + bom.categoryWeightsKg.SP).toFixed(1))],
              ['HB 高强螺栓', bom.coreEight.highStrengthBolts, bom.categoryWeightsKg.HB],
              ['NT 螺母', bom.coreEight.nuts, bom.categoryWeightsKg.NT],
              ['WS 垫片', bom.coreEight.washers, bom.categoryWeightsKg.WS],
              ['AB 地脚螺栓', bom.coreEight.anchorBolts, bom.categoryWeightsKg.AB],
            ].map(([name, qty, wt], idx) => {
              const rowY = 562 + idx * 28;
              return (
                <g key={String(name)}>
                  <line x1="1058" y1={rowY + 8} x2="1550" y2={rowY + 8} stroke="#1B2C26" strokeWidth="1" />
                  <text x="1062" y={rowY} fill="#D6E4DD" fontSize="12">
                    {name}
                  </text>
                  <text x="1370" y={rowY} textAnchor="end" fill="#34D399" fontSize="12" fontWeight="700">
                    {qty} 件
                  </text>
                  <text x="1544" y={rowY} textAnchor="end" fill="#9FB3AA" fontSize="12">
                    {wt} kg
                  </text>
                </g>
              );
            })}

            {/* ================= PANEL 6: TITLE BLOCK / 图签栏 ================= */}
            <rect x="34" y="842" width="1532" height="142" fill="#101B17" stroke="#F59E0B" strokeWidth="1.8" />
            <rect x="34" y="842" width="1532" height="34" fill="#F59E0B" />
            <text x="800" y="864" textAnchor="middle" fill="#1A1204" fontSize="14" fontWeight="700">
              FOR DISCUSSION ONLY · 仅供内部讨论与现场核对（21柱位基础布局 VERIFIED · 构件规格与实测微调 PENDING）
            </text>

            <line x1="560" y1="876" x2="560" y2="984" stroke="#243B32" strokeWidth="1.2" />
            <line x1="1060" y1="876" x2="1060" y2="984" stroke="#243B32" strokeWidth="1.2" />
            <line x1="1340" y1="876" x2="1340" y2="984" stroke="#243B32" strokeWidth="1.2" />

            <text x="54" y="908" fill="#8DA399" fontSize="11">工程项目名称 / PROJECT</text>
            <text x="54" y="936" fill="#E6EFEA" fontSize="18" fontWeight="700">
              WIN_CROWN 21柱位钢结构拼装工程
            </text>
            <text x="54" y="962" fill="#9FB3AA" fontSize="12">
              ALAN AI TOOL CENTER · win-crown-steel-3d 综合施工图展示板
            </text>

            <text x="580" y="908" fill="#8DA399" fontSize="11">图名 / DRAWING TITLE</text>
            <text x="580" y="936" fill="#34D399" fontSize="16" fontWeight="700">
              综合布置与节点总图 (GA-01)
            </text>
            <text x="580" y="962" fill="#9FB3AA" fontSize="12">
              正常 {bom.normalCount} 处 · 轻微偏差 {bom.warningCount} 处 · 超差预警 {bom.alertCount} 处
            </text>

            <text x="1080" y="908" fill="#8DA399" fontSize="11">钢材估算总重 / EST. WEIGHT</text>
            <text x="1080" y="938" fill="#FBBF24" fontSize="18" fontWeight="700">
              {(bom.totalWeightKg / 1000).toFixed(3)} t
            </text>
            <text x="1080" y="962" fill="#9FB3AA" fontSize="12">
              ({bom.totalWeightKg.toFixed(1)} kg · 暂估值)
            </text>

            <text x="1360" y="908" fill="#8DA399" fontSize="11">图号 / SHEET</text>
            <text x="1360" y="938" fill="#E6EFEA" fontSize="18" fontWeight="700">
              S-GA-01
            </text>
            <text x="1360" y="962" fill="#9FB3AA" fontSize="11">
              {new Date().toISOString().slice(0, 10)} · REV-D
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 视图三：平面布置图与立面剖面图 (Plan & Elevation / Section View)
// =========================================================================
export const PlanElevationView: React.FC<CommonDrawingProps> = ({
  columns,
  selectedColumnId,
  projectMeta,
  onSelectColumn,
  onUpdateRoofSlope,
  onNotify,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const avgEdgeH = Math.round(
    columns.filter((c) => c.row !== 'B').reduce((a, c) => a + c.dimensions.height, 0) / 14
  );
  const avgCenterH = Math.round(
    columns.filter((c) => c.row === 'B').reduce((a, c) => a + c.dimensions.height, 0) / 7
  );
  const ridgeRiseMm = Math.round((GRID_SPACING_Y_MM * projectMeta.roofSlopePercent) / 100);
  const ridgeElevMm = Math.max(avgCenterH, avgEdgeH + ridgeRiseMm);

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportSvgDrawingToWatermarkedPng(
        svgRef.current,
        'WIN_CROWN_平面布置图与立面剖面图',
        '平面与立面剖面图 S-PE-02'
      );
      onNotify('已导出高清平面与立面剖面图 PNG（已加盖 FOR DISCUSSION ONLY 水印）');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B1210] overflow-hidden">
      <div className="shrink-0 px-4 py-2 bg-[#111916] border-b border-[#1E2E28] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-[#E6EFEA]">
            视图三 · 平面布置图与立面剖面图 (2D CAD Plan & Elevation)
          </span>
          <label className="inline-flex items-center gap-1.5 bg-[#0D1512] border border-[#1E2E28] rounded px-2.5 py-1">
            <span className="text-[#9FB3AA]">屋面坡度 (待核实暂估值):</span>
            <input
              type="number"
              step="0.5"
              min="1"
              max="25"
              value={projectMeta.roofSlopePercent}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 0.5 && v <= 30) {
                  onUpdateRoofSlope(v);
                }
              }}
              className="w-14 bg-[#111916] border border-[#2A4239] rounded px-1.5 py-0.5 font-mono text-xs text-amber-300 text-right tabular-nums"
            />
            <span className="font-mono text-amber-300">%</span>
          </label>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#05140E] rounded transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exporting ? '正在生成高清图...' : '导出高清图纸 (PNG)'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-5 flex justify-center items-start">
        <div className="w-full max-w-[1440px] border border-[#243B32] bg-[#0C1411] rounded overflow-hidden">
          <svg
            ref={svgRef}
            viewBox="0 0 1600 1040"
            className="w-full h-auto block"
            role="img"
            aria-label="平面布置图与立面剖面图"
          >
            <rect x="0" y="0" width="1600" height="1040" fill="#0B1210" />
            <rect x="16" y="16" width="1568" height="1008" fill="none" stroke="#2D4A3F" strokeWidth="2" />

            {/* ================= TOP: STANDARD 2D CAD PLAN VIEW ================= */}
            <text x="44" y="54" fill="#34D399" fontSize="16" fontWeight="700">
              A. 21 柱位结构平面布置图 (1~7轴 × A/B/C排) · 比例 1:150
            </text>
            <text x="44" y="74" fill="#8DA399" fontSize="12">
              柱距 6,000 mm × 6 跨 = 36,000 mm · 钢梁跨度 8,000 mm × 2 跨 = 16,000 mm · 虚线为屋面钢梁投影
            </text>

            {/* Axis 1~7 lines & top/bottom dimension chain */}
            {AXES.map((axis, idx) => {
              const x = 180 + idx * 205;
              return (
                <g key={`cad-x-${axis}`}>
                  <line x1={x} y1={130} x2={x} y2={485} stroke="#234237" strokeWidth="1.2" strokeDasharray="10 4 2 4" />
                  <circle cx={x} cy={106} r="17" fill="#0D1714" stroke="#10B981" strokeWidth="1.8" />
                  <text x={x} y={111} textAnchor="middle" fill="#E6EFEA" fontSize="14" fontWeight="700">
                    {axis}
                  </text>
                  {/* Dimension tick on bottom line */}
                  <line x1={x} y1={476} x2={x} y2={504} stroke="#5D8777" strokeWidth="1.2" />
                  <line x1={x - 5} y1={495} x2={x + 5} y2={485} stroke="#6EE7B7" strokeWidth="1.6" />
                  {idx < 6 && (
                    <text x={x + 102.5} y={484} textAnchor="middle" fill="#C4D6CE" fontSize="12" fontWeight="600">
                      6,000
                    </text>
                  )}
                </g>
              );
            })}
            <line x1="180" y1="490" x2="1410" y2="490" stroke="#5D8777" strokeWidth="1.2" />
            <line x1="180" y1="516" x2="1410" y2="516" stroke="#3E6254" strokeWidth="1.2" />
            <text x="795" y="511" textAnchor="middle" fill="#34D399" fontSize="13" fontWeight="700">
              总长度 L = 36,000 mm
            </text>

            {/* Row A, B, C lines & side dimension chain */}
            {ROWS.map((row, rIdx) => {
              const y = 175 + rIdx * 130;
              return (
                <g key={`cad-y-${row}`}>
                  <line x1={130} y1={y} x2={1470} y2={y} stroke="#234237" strokeWidth="1.2" strokeDasharray="10 4 2 4" />
                  <circle cx={104} cy={y} r="17" fill="#0D1714" stroke="#F59E0B" strokeWidth="1.8" />
                  <text x={104} y={y + 5} textAnchor="middle" fill="#E6EFEA" fontSize="14" fontWeight="700">
                    {row}
                  </text>
                  <line x1={1460} y1={y} x2={1500} y2={y} stroke="#5D8777" strokeWidth="1.2" />
                  {rIdx < 2 && (
                    <text x={1512} y={y + 68} fill="#C4D6CE" fontSize="12" fontWeight="600">
                      8,000
                    </text>
                  )}
                </g>
              );
            })}
            <line x1="1484" y1="175" x2="1484" y2="435" stroke="#5D8777" strokeWidth="1.2" />
            <text x="1512" y="162" fill="#34D399" fontSize="12" fontWeight="700">跨度(mm)</text>

            {/* Steel Beam Projection Lines & 21 Columns */}
            {AXES.map((axis, idx) => {
              const x = 180 + idx * 205;
              return (
                <line key={`beam-span-${axis}`} x1={x} y1={175} x2={x} y2={435} stroke="#2C6253" strokeWidth="2.5" strokeDasharray="6 3" />
              );
            })}
            {columns.map((col) => {
              const cx = 180 + (col.axis - 1) * 205;
              const cy = 175 + ROWS.indexOf(col.row) * 130;
              const dev = calculateDeviation(col.designPos, col.measuredPos);
              const isSel = col.id === selectedColumnId;
              return (
                <g
                  key={`cad-col-${col.id}`}
                  className="cursor-pointer"
                  onClick={() => onSelectColumn(col.id)}
                >
                  <rect
                    x={cx - 22}
                    y={cy - 17}
                    width="44"
                    height="34"
                    fill={isSel ? '#18382D' : '#101A16'}
                    stroke={dev.colorHex}
                    strokeWidth={isSel ? 2.6 : 1.6}
                  />
                  {col.columnType !== 'pedestal-only' ? (
                    <path
                      d={`M${cx - 10} ${cy - 9} H${cx + 10} M${cx} ${cy - 9} V${cy + 9} M${cx - 10} ${cy + 9} H${cx + 10}`}
                      stroke="#E6EFEA"
                      strokeWidth="2.6"
                    />
                  ) : (
                    <text x={cx} y={cy + 4} textAnchor="middle" fill="#F59E0B" fontSize="10">
                      仅F1
                    </text>
                  )}
                  <text x={cx + 28} y={cy - 4} fill="#E6EFEA" fontSize="12" fontWeight="700">
                    {col.id}
                  </text>
                  <text x={cx + 28} y={cy + 12} fill={dev.colorHex} fontSize="10">
                    Δ{dev.combined}mm
                  </text>
                </g>
              );
            })}

            {/* ================= BOTTOM-LEFT: FRONT ELEVATION (1~7 AXIS) ================= */}
            <rect x="34" y="555" width="900" height="445" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="54" y="584" fill="#34D399" fontSize="15" fontWeight="700">
              B. 正立面图 (1~7 轴纵向立面 · A排边柱立面)
            </text>
            <line x1="80" y1="910" x2="890" y2="910" stroke="#537A6C" strokeWidth="2" />
            <text x="82" y="930" fill="#8DA399" fontSize="11">±0.000 (F1混凝土短柱顶面)</text>

            {/* Eave beam & ridge line */}
            <line x1="130" y1="680" x2="850" y2="680" stroke="#34D399" strokeWidth="3.5" />
            <line x1="130" y1="635" x2="850" y2="635" stroke="#F59E0B" strokeWidth="1.6" strokeDasharray="8 4" />
            <text x="855" y="684" fill="#6EE7B7" fontSize="11" fontWeight="700">
              +{(avgEdgeH / 1000).toFixed(3)}m
            </text>
            <text x="855" y="639" fill="#FBBF24" fontSize="11" fontWeight="700">
              +{(ridgeElevMm / 1000).toFixed(3)}m (屋脊)
            </text>

            {AXES.map((axis, idx) => {
              const x = 130 + idx * 120;
              const colA = columns.find((c) => c.id === (`A${axis}` as ColumnId))!;
              const dev = calculateDeviation(colA.designPos, colA.measuredPos);
              return (
                <g key={`front-el-${axis}`}>
                  {/* F1 pedestal */}
                  <rect x={x - 16} y="910" width="32" height="26" fill="#2A3531" stroke={dev.colorHex} strokeWidth="1.4" />
                  {/* Steel Column */}
                  {colA.columnType !== 'pedestal-only' && (
                    <>
                      <rect x={x - 7} y="680" width="14" height="230" fill="#3C5E53" stroke="#C4D6CE" strokeWidth="1.2" />
                      {/* Mid-height splice plate indicator */}
                      <rect x={x - 10} y="786" width="20" height="18" fill="#8AA6A0" stroke="#E6EFEA" strokeWidth="0.8" />
                    </>
                  )}
                  <circle cx={x} cy="968" r="13" fill="#0B1210" stroke="#10B981" strokeWidth="1.4" />
                  <text x={x} y="972" textAnchor="middle" fill="#E6EFEA" fontSize="11" fontWeight="700">
                    {axis}
                  </text>
                  {idx < 6 && (
                    <text x={x + 60} y="952" textAnchor="middle" fill="#9FB3AA" fontSize="11">
                      6000
                    </text>
                  )}
                </g>
              );
            })}

            {/* ================= BOTTOM-RIGHT: CROSS SECTION (A-B-C) ================= */}
            <rect x="948" y="555" width="618" height="445" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="968" y="584" fill="#34D399" fontSize="15" fontWeight="700">
              C. 横向剖面图 (A - B - C 排双跨门式刚架剖面)
            </text>
            <line x1="990" y1="910" x2="1520" y2="910" stroke="#537A6C" strokeWidth="2" />

            {/* Columns A, B, C in cross section */}
            {[
              { row: 'A', x: 1060, hPx: 220, label: 'A排 边柱' },
              { row: 'B', x: 1260, hPx: 255, label: 'B排 重型中柱' },
              { row: 'C', x: 1460, hPx: 220, label: 'C排 边柱' },
            ].map((item) => (
              <g key={item.row}>
                <rect x={item.x - 18} y="910" width="36" height="26" fill="#2A3531" stroke="#6EE7B7" strokeWidth="1.2" />
                <rect
                  x={item.x - (item.row === 'B' ? 10 : 8)}
                  y={910 - item.hPx}
                  width={item.row === 'B' ? 20 : 16}
                  height={item.hPx}
                  fill="#3C5E53"
                  stroke="#E6EFEA"
                  strokeWidth="1.4"
                />
                <circle cx={item.x} cy="968" r="14" fill="#0B1210" stroke="#F59E0B" strokeWidth="1.5" />
                <text x={item.x} y="972" textAnchor="middle" fill="#E6EFEA" fontSize="12" fontWeight="700">
                  {item.row}
                </text>
              </g>
            ))}

            {/* Sloped roof beams */}
            <line x1="1060" y1="690" x2="1260" y2="635" stroke="#34D399" strokeWidth="5" />
            <line x1="1260" y1="635" x2="1460" y2="690" stroke="#34D399" strokeWidth="5" />
            {/* Slope callout */}
            <text x="1150" y="644" textAnchor="middle" fill="#FBBF24" fontSize="12" fontWeight="700">
              坡度 i = {projectMeta.roofSlopePercent.toFixed(1)}% (待核实)
            </text>
            <text x="1370" y="644" textAnchor="middle" fill="#FBBF24" fontSize="12" fontWeight="700">
              i = {projectMeta.roofSlopePercent.toFixed(1)}%
            </text>
            <text x="1260" y="620" textAnchor="middle" fill="#6EE7B7" fontSize="12" fontWeight="700">
              屋脊标高 +{(ridgeElevMm / 1000).toFixed(3)} m
            </text>
            <text x="1032" y="694" textAnchor="end" fill="#C4D6CE" fontSize="11">
              +{(avgEdgeH / 1000).toFixed(2)}m
            </text>

            {/* Span dimension callouts */}
            <line x1="1060" y1="882" x2="1460" y2="882" stroke="#5D8777" strokeWidth="1.2" />
            <text x="1160" y="874" textAnchor="middle" fill="#C4D6CE" fontSize="12">
              钢梁跨度 8,000 mm
            </text>
            <text x="1360" y="874" textAnchor="middle" fill="#C4D6CE" fontSize="12">
              钢梁跨度 8,000 mm
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 视图四：节点组装详图 (Connection Details View)
// =========================================================================
export const ConnectionDetailsView: React.FC<CommonDrawingProps> = ({
  columns,
  selectedColumnId,
  onSelectColumn,
  onNotify,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const col = columns.find((c) => c.id === selectedColumnId) ?? columns[0];
  const parts = useMemo(() => generateColumnParts(col), [col]);
  const dev = useMemo(() => calculateDeviation(col.designPos, col.measuredPos), [col]);

  const countOf = (cat: string) => parts.filter((p) => p.category === cat).length;
  const firstId = (cat: string) => parts.find((p) => p.category === cat)?.partId ?? `${cat}-01`;
  const isCenter = col.columnType === 'center-heavy-h';
  const d = col.dimensions;

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportSvgDrawingToWatermarkedPng(
        svgRef.current,
        `WIN_CROWN_${col.id}_节点组装详图`,
        `柱位 ${col.id} 节点组装详图 S-DT-03`
      );
      onNotify(`已导出柱位 ${col.id} 高清节点组装详图 PNG（已加盖 FOR DISCUSSION ONLY 水印）`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B1210] overflow-hidden">
      <div className="shrink-0 px-4 py-2 bg-[#111916] border-b border-[#1E2E28] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-[#E6EFEA]">
            视图四 · 节点组装详图 (Connection Details)
          </span>
          <select
            value={selectedColumnId}
            onChange={(e) => onSelectColumn(e.target.value as ColumnId)}
            className="bg-[#0D1512] border border-[#263C34] rounded px-2.5 py-1 font-mono text-xs text-emerald-300"
            aria-label="选择详图柱位"
          >
            {ALL_COLUMN_IDS.map((id) => (
              <option key={id} value={id}>
                柱位 {id}
              </option>
            ))}
          </select>
          <span className="text-[#9FB3AA] hidden md:inline">
            {getColumnTypeLabel(col.columnType)} · 统一 Part ID 实时联动
          </span>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#05140E] rounded transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exporting ? '正在生成高清图...' : '导出高清图纸 (PNG)'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-5 flex justify-center items-start">
        <div className="w-full max-w-[1440px] border border-[#243B32] bg-[#0C1411] rounded overflow-hidden">
          <svg
            ref={svgRef}
            viewBox="0 0 1600 1000"
            className="w-full h-auto block"
            role="img"
            aria-label={`柱位 ${col.id} 节点组装详图`}
          >
            <rect x="0" y="0" width="1600" height="1000" fill="#0B1210" />
            <rect x="16" y="16" width="1568" height="968" fill="none" stroke="#2D4A3F" strokeWidth="2" />

            {/* Header strip */}
            <text x="40" y="54" fill="#34D399" fontSize="16" fontWeight="700">
              节点组装详图 · 当前柱位 {col.id} ({getColumnTypeLabel(col.columnType)}) · 实测偏差 Δ{dev.combined} mm ({dev.shortLabel})
            </text>
            <text x="40" y="74" fill="#8DA399" fontSize="12">
              截面 H{d.depth}×{d.flangeWidth}×{d.webThickness}×{d.flangeThickness} · 底板 PL{d.basePlateLength}×{d.basePlateWidth}×{d.basePlateThickness} · 螺栓孔距 @{d.boltPitch}mm (待核实暂估值)
            </text>

            {/* ================= DETAIL 1: BASE PLATE & ANCHOR BOLTS ================= */}
            <rect x="34" y="92" width="756" height="430" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="52" y="120" fill="#34D399" fontSize="14" fontWeight="700">
              大样 D-01 · 柱脚底板、垂直加劲肋与地脚螺栓组装详图
            </text>
            <text x="52" y="138" fill="#8DA399" fontSize="11">
              包含零件：{col.id}-{firstId('BP')} ({countOf('BP')}块) · {col.id}-ST ({countOf('ST')}块) · {col.id}-AB ({countOf('AB')}根)
            </text>

            {/* Base plate plan */}
            <rect x="130" y="175" width="230" height="285" fill="#13221D" stroke={dev.colorHex} strokeWidth="2.2" />
            {/* H column cross section */}
            <path d="M180 215 H310 V236 H258 V399 H310 V420 H180 V399 H232 V236 H180 Z" fill="#46685E" stroke="#E6EFEA" strokeWidth="1.6" />
            {/* Vertical stiffeners */}
            <rect x="198" y="182" width="10" height="33" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
            <rect x="282" y="182" width="10" height="33" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
            <rect x="198" y="420" width="10" height="33" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
            <rect x="282" y="420" width="10" height="33" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
            {isCenter && (
              <>
                <rect x="145" y="313" width="87" height="10" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
                <rect x="258" y="313" width="87" height="10" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1" />
              </>
            )}
            {/* Anchor bolts */}
            {(isCenter
              ? [[152, 198], [338, 198], [152, 318], [338, 318], [152, 438], [338, 438]]
              : [[152, 198], [338, 198], [152, 438], [338, 438]]
            ).map(([bx, by], i) => (
              <g key={`d1-ab-${i}`}>
                <circle cx={bx} cy={by} r="10" fill="none" stroke="#E07A5F" strokeWidth="1.8" />
                <circle cx={bx} cy={by} r="5" fill="#E07A5F" />
                <text x={bx + (bx < 240 ? -16 : 14)} y={by + 4} textAnchor={bx < 240 ? 'end' : 'start'} fill="#FDBA74" fontSize="10" fontWeight="700">
                  AB-0{i + 1}
                </text>
              </g>
            ))}

            {/* Leader callouts for D-01 */}
            <line x1="360" y1="225" x2="430" y2="205" stroke="#6EE7B7" strokeWidth="1" />
            <text x="436" y="209" fill="#E6EFEA" fontSize="12" fontWeight="600">
              {col.id}-BP-01 柱脚底板 (PL{d.basePlateLength}×{d.basePlateWidth}×{d.basePlateThickness})
            </text>
            <line x1="292" y1="196" x2="430" y2="250" stroke="#6EE7B7" strokeWidth="1" />
            <text x="436" y="254" fill="#E6EFEA" fontSize="12" fontWeight="600">
              {col.id}-ST-01~0{isCenter ? 6 : 4} 柱脚垂直加劲肋
            </text>
            <line x1="245" y1="315" x2="430" y2="298" stroke="#6EE7B7" strokeWidth="1" />
            <text x="436" y="302" fill="#E6EFEA" fontSize="12" fontWeight="600">
              {col.id}-HC-01 H型钢柱 (H{d.depth}×{d.flangeWidth}×{d.webThickness}×{d.flangeThickness})
            </text>
            <text x="436" y="352" fill="#9FB3AA" fontSize="11">装配层级：F1短柱找平 → 二次灌浆层(50mm)</text>
            <text x="436" y="372" fill="#9FB3AA" fontSize="11">→ BP-01柱脚底板 → AB地脚双螺母初拧</text>
            <text x="436" y="392" fill="#9FB3AA" fontSize="11">→ HC-01与ST垂直加劲肋工厂全熔透焊</text>
            <text x="245" y="484" textAnchor="middle" fill="#9FB3AA" fontSize="11">
              宽 W = {d.basePlateWidth} mm · 长 L = {d.basePlateLength} mm · 厚 t = {d.basePlateThickness} mm
            </text>

            {/* ================= DETAIL 2: BEAM-COLUMN END PLATE ================= */}
            <rect x="810" y="92" width="756" height="430" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="828" y="120" fill="#34D399" fontSize="14" fontWeight="700">
              大样 D-02 · 梁柱端板 (EP) 与水平加劲肋节点详图
            </text>
            <text x="828" y="138" fill="#8DA399" fontSize="11">
              {isCenter ? '中柱配置双侧对称端板 (EP-01 / EP-02)' : '边柱配置单侧内向端板 (EP-01)'} · 孔距 @{d.boltPitch}mm
            </text>

            {/* Column vertical shaft */}
            <rect x="1030" y="165" width="120" height="310" fill="#2A3E38" stroke="#C4D6CE" strokeWidth="1.6" />
            {/* Horizontal stiffeners inside web */}
            <rect x="1042" y="232" width="96" height="10" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1.2" />
            <rect x="1042" y="388" width="96" height="10" fill="#4E8078" stroke="#6EE7B7" strokeWidth="1.2" />

            {/* Right End Plate */}
            <rect x="1150" y="205" width="18" height="220" fill="#3B9B8E" stroke="#6EE7B7" strokeWidth="1.4" />
            {/* Left End Plate for Center Column */}
            {isCenter && (
              <rect x="1012" y="205" width="18" height="220" fill="#3B9B8E" stroke="#6EE7B7" strokeWidth="1.4" />
            )}

            {/* Bolt rows on End Plate */}
            {(isCenter ? [228, 282, 342, 396] : [245, 315, 385]).map((by, idx) => (
              <g key={`d2-b-${idx}`}>
                <line x1="1134" y1={by} x2="1192" y2={by} stroke="#D4A853" strokeWidth="5" />
                <rect x="1174" y={by - 7} width="10" height="14" fill="#FBBF24" />
                <rect x="1168" y={by - 9} width="4" height="18" fill="#CBD5E1" />
                <rect x="1136" y={by - 9} width="4" height="18" fill="#CBD5E1" />
                {isCenter && (
                  <>
                    <line x1="988" y1={by} x2="1046" y2={by} stroke="#D4A853" strokeWidth="5" />
                    <rect x="996" y={by - 7} width="10" height="14" fill="#FBBF24" />
                  </>
                )}
              </g>
            ))}

            <text x="1225" y="218" fill="#E6EFEA" fontSize="12" fontWeight="600">
              {col.id}-EP-01 梁柱端板 ({countOf('EP')} 块)
            </text>
            <text x="1225" y="255" fill="#FBBF24" fontSize="12" fontWeight="600">
              HB / NT / WS 10.9S 高强螺栓副
            </text>
            <text x="1225" y="278" fill="#9FB3AA" fontSize="11">
              单套严格配比：1 螺栓 + 1 螺母 + 2 硬化垫片
            </text>
            <text x="1225" y="318" fill="#6EE7B7" fontSize="12" fontWeight="600">
              ST 节点水平加劲肋（与梁翼缘对齐）
            </text>
            <text x="1225" y="358" fill="#9FB3AA" fontSize="11">
              螺栓垂直间距：@{d.boltPitch} mm (待核实暂估值)
            </text>
            <text x="1225" y="382" fill="#9FB3AA" fontSize="11">
              连接方式：端板与钢梁工厂焊 + 现场摩擦型终拧
            </text>

            {/* ================= DETAIL 3: COLUMN MID-HEIGHT SPLICE PLATE ================= */}
            <rect x="34" y="540" width="756" height="425" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="52" y="568" fill="#34D399" fontSize="14" fontWeight="700">
              大样 D-03 · 柱身中段拼接板 (SP) 与高强螺栓副组装详图
            </text>
            <text x="52" y="586" fill="#8DA399" fontSize="11">
              柱身拼接缝位于 H/2 = +{Math.round(d.height / 2)}mm · SP 拼接板共 {countOf('SP')} 块 · 螺栓副共 {countOf('HB')} 套
            </text>

            {/* Lower & Upper column shafts with 4mm splice seam */}
            <rect x="170" y="615" width="160" height="145" fill="#2A3E38" stroke="#C4D6CE" strokeWidth="1.4" />
            <rect x="170" y="766" width="160" height="145" fill="#2A3E38" stroke="#C4D6CE" strokeWidth="1.4" />
            <line x1="150" y1="763" x2="350" y2="763" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="5 3" />
            <text x="90" y="767" fill="#FBBF24" fontSize="11">拼接缝</text>

            {/* Flange outer splice plates + web cover plate */}
            <rect x="154" y="655" width="16" height="216" fill="#8AA6A0" stroke="#E6EFEA" strokeWidth="1.2" />
            <rect x="330" y="655" width="16" height="216" fill="#8AA6A0" stroke="#E6EFEA" strokeWidth="1.2" />
            <rect x="200" y="672" width="100" height="182" fill="#5D7D75" stroke="#A7F3D0" strokeWidth="1.2" />

            {/* Splice bolts */}
            {[694, 734, 792, 832].map((by, idx) => (
              <g key={`d3-sb-${idx}`}>
                <circle cx="225" cy={by} r="6.5" fill="#D4A853" stroke="#1A1204" strokeWidth="1.2" />
                <circle cx="275" cy={by} r="6.5" fill="#D4A853" stroke="#1A1204" strokeWidth="1.2" />
                <line x1="142" y1={by} x2="178" y2={by} stroke="#D4A853" strokeWidth="4" />
                <line x1="322" y1={by} x2="358" y2={by} stroke="#D4A853" strokeWidth="4" />
              </g>
            ))}

            <text x="405" y="658" fill="#E6EFEA" fontSize="12" fontWeight="600">
              {col.id}-SP-01~0{countOf('SP')} 翼缘/腹板拼接板
            </text>
            <text x="405" y="690" fill="#FBBF24" fontSize="12" fontWeight="600">
              {col.id}-HB / NT / WS 拼接高强螺栓副
            </text>
            <text x="405" y="726" fill="#9FB3AA" fontSize="11">
              装配层级（由外向内）：
            </text>
            <text x="405" y="748" fill="#C4D6CE" fontSize="11">
              ① 螺栓头 (HB) → ② 外侧硬化垫片 (WS-外)
            </text>
            <text x="405" y="770" fill="#C4D6CE" fontSize="11">
              ③ 外侧拼接盖板 (SP) → ④ H型钢柱身 (HC)
            </text>
            <text x="405" y="792" fill="#C4D6CE" fontSize="11">
              ⑤ 内侧拼接板 → ⑥ 内侧垫片 (WS-内) → ⑦ 螺母 (NT)
            </text>
            <text x="405" y="832" fill="#6EE7B7" fontSize="11">
              整柱高强螺栓副校验：HB({countOf('HB')}) : NT({countOf('NT')}) : WS({countOf('WS')}) = 1 : 1 : 2
            </text>

            {/* ================= DETAIL 4: CONNECTION PLATE & ASSEMBLY SUMMARY ================= */}
            <rect x="810" y="540" width="756" height="425" fill="#0E1714" stroke="#1E2E28" strokeWidth="1.2" />
            <text x="828" y="568" fill="#34D399" fontSize="14" fontWeight="700">
              大样 D-04 · 剪切连接板 / 支撑节点板 (CP) 与单柱零件总表
            </text>
            <text x="828" y="586" fill="#8DA399" fontSize="11">
              {col.id}-CP 共 {countOf('CP')} 块 · 单柱钢构件总计 {parts.length} 件 · 估算总重 {parts.reduce((a, p) => a + p.weightKg, 0).toFixed(1)} kg
            </text>

            {/* Connection Plate Gusset Sketch */}
            <rect x="860" y="625" width="52" height="270" fill="#2A3E38" stroke="#C4D6CE" strokeWidth="1.4" />
            <polygon points="912,665 1030,665 1030,750 912,750" fill="#5B8A9A" stroke="#A7F3D0" strokeWidth="1.4" />
            <circle cx="990" cy="692" r="6" fill="#D4A853" />
            <circle cx="990" cy="724" r="6" fill="#D4A853" />
            <polygon points="912,795 1045,845 1045,885 912,885" fill="#5B8A9A" stroke="#A7F3D0" strokeWidth="1.4" />
            <text x="970" y="655" textAnchor="middle" fill="#E6EFEA" fontSize="11">CP-01 剪切板</text>
            <text x="980" y="908" textAnchor="middle" fill="#E6EFEA" fontSize="11">CP-02 支撑节点板</text>

            {/* Live part ID summary box for selected column */}
            <rect x="1080" y="620" width="462" height="315" fill="#0B1210" stroke="#1E2E28" strokeWidth="1" />
            <text x="1096" y="646" fill="#34D399" fontSize="12" fontWeight="700">
              柱位 {col.id} 统一零件编号 (Part ID) 清单
            </text>
            {[
              ['HC', 'H型钢柱'],
              ['BP', '柱脚底板'],
              ['ST', '加劲肋'],
              ['CP', '连接板'],
              ['EP', '端板'],
              ['SP', '拼接板'],
              ['HB', '高强螺栓'],
              ['NT', '螺母'],
              ['WS', '垫片'],
              ['AB', '地脚螺栓'],
            ].map(([code, name], i) => {
              const list = parts.filter((p) => p.category === code);
              const wt = list.reduce((a, p) => a + p.weightKg, 0);
              const y = 674 + i * 25;
              const range =
                list.length === 0
                  ? '—'
                  : list.length === 1
                    ? `${col.id}-${list[0].partId}`
                    : `${col.id}-${list[0].partId}~${list[list.length - 1].partId}`;
              return (
                <g key={code}>
                  <text x="1096" y={y} fill="#6EE7B7" fontSize="11" fontWeight="600">
                    {range}
                  </text>
                  <text x="1285" y={y} fill="#C4D6CE" fontSize="11">
                    {name}
                  </text>
                  <text x="1425" y={y} textAnchor="end" fill="#E6EFEA" fontSize="11" fontWeight="700">
                    {list.length} 件
                  </text>
                  <text x="1528" y={y} textAnchor="end" fill="#8DA399" fontSize="11">
                    {wt.toFixed(1)} kg
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 视图五：全屏自动材料清单视图 (Full BOM Schedule View)
// =========================================================================
export const BomScheduleFullView: React.FC<CommonDrawingProps> = ({
  bom,
  selectedColumnId,
  onSelectColumn,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<BomTabId>('all-columns');

  const handleExportCsv = () => {
    const csv = generateBomCsv(bom);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WIN_CROWN_21柱位自动材料清单_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('已导出最新动态 BOM 材料清单 CSV（含件数与估算钢重 kg）');
  };

  const tabs: Array<{ id: BomTabId; label: string }> = [
    { id: 'single-detail', label: `单柱明细 (${selectedColumnId})` },
    { id: 'all-columns', label: '21柱逐柱汇总' },
    { id: 'building-summary', label: '整栋核心汇总' },
    { id: 'by-category', label: '10类零件分类与估算重量' },
    { id: 'fab-vs-field', label: '工厂预制 vs 现场安装' },
    { id: 'install-guide', label: '现场安装顺序指引' },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B1210] overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 py-2.5 bg-[#111916] border-b border-[#1E2E28] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold text-[#E6EFEA]">
            视图五 · 自动材料清单 (BOM Schedule · 实时联动手动设计模型)
          </span>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#05140E] rounded transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>一键导出 CSV 表格</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="shrink-0 px-4 py-3 border-b border-[#1E2E28] bg-[#0D1512] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">有效钢柱 / 总柱位</div>
          <div className="font-mono text-base font-semibold text-[#E6EFEA] tabular-nums mt-0.5">
            {bom.erectedColumns} / 21
          </div>
        </div>
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">整栋零件总件数</div>
          <div className="font-mono text-base font-semibold text-emerald-300 tabular-nums mt-0.5">
            {bom.allParts.length} 件
          </div>
        </div>
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">估算钢材总重 (暂估)</div>
          <div className="font-mono text-base font-semibold text-amber-300 tabular-nums mt-0.5">
            {(bom.totalWeightKg / 1000).toFixed(3)} t
          </div>
        </div>
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">工厂预制焊接件</div>
          <div className="font-mono text-sm font-semibold text-[#E6EFEA] tabular-nums mt-0.5">
            {bom.factoryWeldedTotal} 件 · {bom.factoryWeldedWeightKg} kg
          </div>
        </div>
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">现场螺栓安装件</div>
          <div className="font-mono text-sm font-semibold text-[#E6EFEA] tabular-nums mt-0.5">
            {bom.fieldBoltedTotal} 件 · {bom.fieldBoltedWeightKg} kg
          </div>
        </div>
        <div className="bg-[#111916] border border-[#1E2E28] rounded px-3 py-2">
          <div className="text-[11px] text-[#8DA399]">高强螺栓副 (1:1:2)</div>
          <div className="font-mono text-sm font-semibold text-emerald-300 tabular-nums mt-0.5">
            {bom.coreEight.highStrengthBolts} / {bom.coreEight.nuts} / {bom.coreEight.washers}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="shrink-0 px-4 py-2 bg-[#111916] border-b border-[#1E2E28] flex items-center gap-1.5 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/45'
                : 'text-[#8DA399] hover:text-[#E6EFEA] border border-transparent'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Schedule Table Body */}
      <div className="flex-1 overflow-auto p-4">
        {activeTab === 'single-detail' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#9FB3AA]">切换柱位：</span>
                <select
                  value={selectedColumnId}
                  onChange={(e) => onSelectColumn(e.target.value as ColumnId)}
                  className="bg-[#111916] border border-[#263C34] rounded px-2.5 py-1 font-mono text-emerald-300"
                >
                  {ALL_COLUMN_IDS.map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
              </div>
              <span className="font-mono text-amber-300 tabular-nums">
                单柱估算钢重：{bom.selectedColumnWeightKg.toFixed(1)} kg
              </span>
            </div>
            <div className="border border-[#1E2E28] rounded overflow-hidden bg-[#111916]">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-[#0D1512] text-[#8DA399]">
                  <tr className="border-b border-[#1E2E28]">
                    <th className="py-2 px-3">统一零件编号</th>
                    <th className="py-2 px-3">零件名称</th>
                    <th className="py-2 px-3">分类</th>
                    <th className="py-2 px-3">规格（待核实暂估值）</th>
                    <th className="py-2 px-3 text-right">数量</th>
                    <th className="py-2 px-3 text-right">估算重量 (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A2822]">
                  {bom.selectedColumnGrouped.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#16221E]">
                      <td className="py-2 px-3 font-mono text-emerald-300">
                        {selectedColumnId}-{row.partIdRange}
                      </td>
                      <td className="py-2 px-3 text-[#E6EFEA]">{row.nameZh}</td>
                      <td className="py-2 px-3 text-[#9FB3AA]">
                        {row.fabricationType === 'factory-welded' ? '工厂预制焊接件' : '现场螺栓安装件'}
                      </td>
                      <td className="py-2 px-3 font-mono text-[#C4D6CE]">{row.spec}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">{row.qty}</td>
                      <td className="py-2 px-3 text-right font-mono text-amber-300 tabular-nums">
                        {row.weightKg.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'all-columns' && (
          <div className="border border-[#1E2E28] rounded overflow-auto bg-[#111916]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#0D1512] text-[#8DA399]">
                <tr className="border-b border-[#1E2E28]">
                  <th className="py-2 px-2.5">柱位</th>
                  <th className="py-2 px-2.5">柱型配置</th>
                  <th className="py-2 px-2.5 text-right">偏差(mm)</th>
                  <th className="py-2 px-2 text-right">HC</th>
                  <th className="py-2 px-2 text-right">BP</th>
                  <th className="py-2 px-2 text-right">ST</th>
                  <th className="py-2 px-2 text-right">CP</th>
                  <th className="py-2 px-2 text-right">EP</th>
                  <th className="py-2 px-2 text-right">SP</th>
                  <th className="py-2 px-2 text-right">HB</th>
                  <th className="py-2 px-2 text-right">NT</th>
                  <th className="py-2 px-2 text-right">WS</th>
                  <th className="py-2 px-2 text-right">AB</th>
                  <th className="py-2 px-2.5 text-right">总件数</th>
                  <th className="py-2 px-2.5 text-right">估算重(kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A2822] font-mono tabular-nums">
                {bom.columnRows.map((row) => (
                  <tr
                    key={row.columnId}
                    onClick={() => onSelectColumn(row.columnId)}
                    className={`cursor-pointer ${
                      row.columnId === selectedColumnId
                        ? 'bg-emerald-950/45 text-emerald-200'
                        : 'hover:bg-[#16221E] text-[#C4D6CE]'
                    }`}
                  >
                    <td className="py-2 px-2.5 font-semibold text-[#E6EFEA]">{row.columnId}</td>
                    <td className="py-2 px-2.5 font-sans text-[#9FB3AA] whitespace-nowrap">
                      {row.columnTypeLabel}
                    </td>
                    <td className="py-2 px-2.5 text-right font-semibold" style={{ color: row.deviation.colorHex }}>
                      {row.deviation.combined.toFixed(1)}
                    </td>
                    <td className="py-2 px-2 text-right">{row.counts.HC}</td>
                    <td className="py-2 px-2 text-right">{row.counts.BP}</td>
                    <td className="py-2 px-2 text-right">{row.counts.ST}</td>
                    <td className="py-2 px-2 text-right">{row.counts.CP}</td>
                    <td className="py-2 px-2 text-right">{row.counts.EP}</td>
                    <td className="py-2 px-2 text-right">{row.counts.SP}</td>
                    <td className="py-2 px-2 text-right">{row.counts.HB}</td>
                    <td className="py-2 px-2 text-right">{row.counts.NT}</td>
                    <td className="py-2 px-2 text-right">{row.counts.WS}</td>
                    <td className="py-2 px-2 text-right">{row.counts.AB}</td>
                    <td className="py-2 px-2.5 text-right font-semibold text-emerald-300">
                      {row.totalParts}
                    </td>
                    <td className="py-2 px-2.5 text-right text-amber-300">
                      {row.totalWeightKg.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'building-summary' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: '柱脚底板 (BP)', qty: bom.coreEight.basePlates, unit: '块', wt: bom.categoryWeightsKg.BP },
              { label: '加劲肋 (ST)', qty: bom.coreEight.stiffeners, unit: '块', wt: bom.categoryWeightsKg.ST },
              { label: '连接板 (CP)', qty: bom.coreEight.connectionPlates, unit: '块', wt: bom.categoryWeightsKg.CP },
              {
                label: '端板及拼接板 (EP+SP)',
                qty: bom.coreEight.endAndSplicePlates,
                unit: '块',
                wt: Number((bom.categoryWeightsKg.EP + bom.categoryWeightsKg.SP).toFixed(1)),
              },
              { label: '高强螺栓 (HB)', qty: bom.coreEight.highStrengthBolts, unit: '套', wt: bom.categoryWeightsKg.HB },
              { label: '螺母 (NT)', qty: bom.coreEight.nuts, unit: '个', wt: bom.categoryWeightsKg.NT },
              { label: '垫片 (WS)', qty: bom.coreEight.washers, unit: '片', wt: bom.categoryWeightsKg.WS },
              { label: '地脚螺栓 (AB)', qty: bom.coreEight.anchorBolts, unit: '根', wt: bom.categoryWeightsKg.AB },
            ].map((item) => (
              <div key={item.label} className="bg-[#111916] border border-[#1E2E28] rounded p-4 space-y-1.5">
                <div className="text-xs text-[#9FB3AA]">{item.label}</div>
                <div className="font-mono text-2xl font-semibold text-emerald-300 tabular-nums">
                  {item.qty} <span className="text-xs font-sans text-[#7E958B]">{item.unit}</span>
                </div>
                <div className="font-mono text-xs text-amber-300 tabular-nums">
                  估算重量：{item.wt} kg
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'by-category' && (
          <div className="border border-[#1E2E28] rounded overflow-hidden bg-[#111916]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#0D1512] text-[#8DA399]">
                <tr className="border-b border-[#1E2E28]">
                  <th className="py-2 px-3">代号</th>
                  <th className="py-2 px-3">中文名称</th>
                  <th className="py-2 px-3">英文名称</th>
                  <th className="py-2 px-3">制造/安装属性</th>
                  <th className="py-2 px-3 text-right">覆盖柱位</th>
                  <th className="py-2 px-3 text-right">整栋总计</th>
                  <th className="py-2 px-3 text-right">估算重量 (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A2822]">
                {bom.categoryRows.map((r) => (
                  <tr key={r.category} className="hover:bg-[#16221E]">
                    <td className="py-2 px-3 font-mono font-semibold text-emerald-300">{r.category}</td>
                    <td className="py-2 px-3 text-[#E6EFEA]">{r.nameZh}</td>
                    <td className="py-2 px-3 text-[#9FB3AA]">{r.nameEn}</td>
                    <td className="py-2 px-3 text-[#9FB3AA]">
                      {r.fabricationType === 'factory-welded' ? '工厂预制焊接件' : '现场螺栓安装件'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.columnCoverage} / 21</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">{r.count}</td>
                    <td className="py-2 px-3 text-right font-mono text-amber-300 tabular-nums">
                      {r.weightKg.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'fab-vs-field' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#111916] border border-[#1E2E28] rounded p-4 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-[#1E2E28]">
                <span className="text-sm font-semibold text-emerald-300">工厂预制焊接件</span>
                <span className="font-mono text-xs text-[#E6EFEA] tabular-nums">
                  {bom.factoryWeldedTotal} 件 · {bom.factoryWeldedWeightKg} kg
                </span>
              </div>
              {bom.factoryWeldedRows.map((r) => (
                <div key={r.category} className="flex items-center justify-between text-xs py-1">
                  <span className="text-[#C4D6CE]">
                    <span className="font-mono text-[#7E958B] mr-2">{r.category}</span>
                    {r.nameZh}
                  </span>
                  <span className="font-mono tabular-nums text-[#E6EFEA]">
                    {r.count} 件 · <span className="text-amber-300">{r.weightKg} kg</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="bg-[#111916] border border-[#1E2E28] rounded p-4 space-y-2.5">
              <div className="flex items-center justify-between pb-2 border-b border-[#1E2E28]">
                <span className="text-sm font-semibold text-amber-300">现场螺栓安装件</span>
                <span className="font-mono text-xs text-[#E6EFEA] tabular-nums">
                  {bom.fieldBoltedTotal} 件 · {bom.fieldBoltedWeightKg} kg
                </span>
              </div>
              {bom.fieldBoltedRows.map((r) => (
                <div key={r.category} className="flex items-center justify-between text-xs py-1">
                  <span className="text-[#C4D6CE]">
                    <span className="font-mono text-[#7E958B] mr-2">{r.category}</span>
                    {r.nameZh}
                  </span>
                  <span className="font-mono tabular-nums text-[#E6EFEA]">
                    {r.count} 件 · <span className="text-amber-300">{r.weightKg} kg</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'install-guide' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                step: '01',
                title: '短柱复测调平',
                desc: `复核 21 处 F1 短柱轴线与标高：正常 ${bom.normalCount} 处可直接安装；轻微偏差 ${bom.warningCount} 处需调整平垫铁；超差预警 ${bom.alertCount} 处须提前通知工厂调孔。`,
              },
              {
                step: '02',
                title: '钢柱吊装初拧',
                desc: `按柱号吊装 ${bom.erectedColumns} 根主钢柱，核对 ${bom.coreEight.anchorBolts} 根地脚螺栓及 ${bom.coreEight.basePlates} 块底板，双螺母初拧定位。`,
              },
              {
                step: '03',
                title: '灌浆固定',
                desc: '柱脚轴线、标高与垂直度复测合格后，支设模板进行高强无收缩二次灌浆并养护达标。',
              },
              {
                step: '04',
                title: '钢梁及拼接板高强螺栓终拧',
                desc: `完成 ${bom.categoryTotals.SP} 块拼接板与 ${bom.categoryTotals.EP} 块端板拼装，对 ${bom.coreEight.highStrengthBolts} 套高强螺栓副按对称顺序初拧与终拧验收。`,
              },
            ].map((s) => (
              <div key={s.step} className="bg-[#111916] border border-[#1E2E28] rounded p-4 space-y-2">
                <div className="text-xs font-semibold text-emerald-300">
                  {s.step}. {s.title}
                </div>
                <p className="text-xs text-[#9FB3AA] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
