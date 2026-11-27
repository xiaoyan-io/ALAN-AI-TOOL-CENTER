import type {
  AddablePartCategory,
  AxisNum,
  ColumnConfig,
  ColumnId,
  ColumnType,
  CustomPartRecord,
  DeviationMetrics,
  ImportDiffRow,
  ImportValidationResult,
  ImportedSurveyRow,
  PartCategory,
  PartCategoryMeta,
  PartInstance,
  ProjectDesignMeta,
  RowId,
  SectionDimensions,
  Vec3,
  VersionSnapshot,
} from './types';

export const ROWS: RowId[] = ['A', 'B', 'C'];
export const AXES: AxisNum[] = [1, 2, 3, 4, 5, 6, 7];

export const ALL_COLUMN_IDS: ColumnId[] = ROWS.flatMap((row) =>
  AXES.map((axis) => `${row}${axis}` as ColumnId)
);

export const COLUMN_ID_SET = new Set<string>(ALL_COLUMN_IDS);

export const GRID_SPACING_X_MM = 6000; // 1~7轴间距 6000mm
export const GRID_SPACING_Y_MM = 8000; // A~C排跨度 8000mm
export const STEEL_DENSITY_KG_M3 = 7850; // 结构钢理论密度 7850 kg/m³

export const DEFAULT_PROJECT_META: ProjectDesignMeta = {
  roofSlopePercent: 5.0, // 默认 5% (1:20) 双坡屋面，待核实暂估值
};

export const PART_CATEGORIES: PartCategory[] = [
  'HC',
  'BP',
  'ST',
  'CP',
  'EP',
  'SP',
  'HB',
  'NT',
  'WS',
  'AB',
];

export const PART_CATEGORY_META: Record<PartCategory, PartCategoryMeta> = {
  HC: {
    code: 'HC',
    nameZh: 'H型钢柱',
    nameEn: 'H-Column',
    fabricationType: 'factory-welded',
    colorHex: '#647A75',
    descriptionZh: '主体承重H型钢柱身（含下段与上段拼接）',
  },
  BP: {
    code: 'BP',
    nameZh: '柱脚底板',
    nameEn: 'Column Base Plate',
    fabricationType: 'factory-welded',
    colorHex: '#10B981',
    descriptionZh: '柱脚承压底板，实时映射三色偏差预警状态',
  },
  ST: {
    code: 'ST',
    nameZh: '加劲肋',
    nameEn: 'Stiffener',
    fabricationType: 'factory-welded',
    colorHex: '#4E8078',
    descriptionZh: '柱脚垂直加劲肋与梁柱节点水平加劲肋',
  },
  CP: {
    code: 'CP',
    nameZh: '连接板',
    nameEn: 'Connection Plate',
    fabricationType: 'factory-welded',
    colorHex: '#5B8A9A',
    descriptionZh: '系杆/支撑节点板与次梁剪切连接板',
  },
  EP: {
    code: 'EP',
    nameZh: '端板',
    nameEn: 'End Plate',
    fabricationType: 'factory-welded',
    colorHex: '#3B9B8E',
    descriptionZh: '边柱单侧梁柱端板 / 中柱双侧对称端板',
  },
  SP: {
    code: 'SP',
    nameZh: '拼接板',
    nameEn: 'Splice Plate',
    fabricationType: 'field-bolted',
    colorHex: '#8AA6A0',
    descriptionZh: '柱身中段翼缘与腹板高强螺栓拼接盖板',
  },
  HB: {
    code: 'HB',
    nameZh: '高强螺栓',
    nameEn: 'High Strength Bolt',
    fabricationType: 'field-bolted',
    colorHex: '#D4A853',
    descriptionZh: '10.9级大六角高强螺栓（每套配1螺母+2垫片）',
  },
  NT: {
    code: 'NT',
    nameZh: '螺母',
    nameEn: 'Nut',
    fabricationType: 'field-bolted',
    colorHex: '#C59A45',
    descriptionZh: '高强螺栓配套六角螺母（1:1匹配高强螺栓）',
  },
  WS: {
    code: 'WS',
    nameZh: '垫片',
    nameEn: 'Washer',
    fabricationType: 'field-bolted',
    colorHex: '#9EB3AE',
    descriptionZh: '高强螺栓配套硬化平垫圈（2:1匹配高强螺栓）',
  },
  AB: {
    code: 'AB',
    nameZh: '地脚螺栓',
    nameEn: 'Anchor Bolt',
    fabricationType: 'field-bolted',
    colorHex: '#E07A5F',
    descriptionZh: 'F1短柱预埋地脚锚栓（边柱4颗 / 中柱6颗）',
  },
};

export const DEFAULT_EDGE_DIMENSIONS: SectionDimensions = {
  height: 6400,
  depth: 400,
  flangeWidth: 200,
  webThickness: 8,
  flangeThickness: 13,
  basePlateLength: 560,
  basePlateWidth: 360,
  basePlateThickness: 24,
  boltPitch: 90,
};

export const DEFAULT_CENTER_DIMENSIONS: SectionDimensions = {
  height: 6800,
  depth: 500,
  flangeWidth: 250,
  webThickness: 10,
  flangeThickness: 16,
  basePlateLength: 680,
  basePlateWidth: 440,
  basePlateThickness: 30,
  boltPitch: 100,
};

export function getDefaultDimensionsForType(type: ColumnType): SectionDimensions {
  if (type === 'center-heavy-h') {
    return { ...DEFAULT_CENTER_DIMENSIONS };
  }
  return { ...DEFAULT_EDGE_DIMENSIONS };
}

/** 兼容旧版本地存储数据，自动补全新增可选字段（boltPitch / partOffsets / customParts 等） */
export function normalizeColumns(rawCols: ColumnConfig[]): ColumnConfig[] {
  return rawCols.map((c) => {
    const fallbackDims = getDefaultDimensionsForType(c.columnType);
    return {
      ...c,
      dimensions: {
        ...fallbackDims,
        ...c.dimensions,
        boltPitch:
          typeof c.dimensions?.boltPitch === 'number' && c.dimensions.boltPitch > 0
            ? c.dimensions.boltPitch
            : fallbackDims.boltPitch,
      },
      partOffsets: c.partOffsets ? { ...c.partOffsets } : {},
      deletedPartIds: Array.isArray(c.deletedPartIds) ? [...c.deletedPartIds] : [],
      customParts: Array.isArray(c.customParts) ? [...c.customParts] : [],
    };
  });
}

export function getColumnTypeLabel(type: ColumnType): string {
  switch (type) {
    case 'edge-h':
      return '边柱 H 型钢';
    case 'center-heavy-h':
      return '中柱重型 H 型钢';
    case 'pedestal-only':
      return '仅短柱基础（暂未装钢柱）';
  }
}

export function calculateDeviation(designPos: Vec3, measuredPos: Vec3): DeviationMetrics {
  const dx = Number((measuredPos.x - designPos.x).toFixed(1));
  const dy = Number((measuredPos.y - designPos.y).toFixed(1));
  const dz = Number((measuredPos.z - designPos.z).toFixed(1));
  const horizontal = Number(Math.hypot(dx, dy).toFixed(1));
  const vertical = Number(Math.abs(dz).toFixed(1));
  const combined = Number(Math.max(horizontal, vertical).toFixed(1));

  if (combined <= 3) {
    return {
      dx,
      dy,
      dz,
      horizontal,
      vertical,
      combined,
      level: 'normal',
      shortLabel: '正常',
      statusText: '正常范围（<=3mm），可直接安装',
      colorHex: '#10B981',
    };
  }
  if (combined <= 10) {
    return {
      dx,
      dy,
      dz,
      horizontal,
      vertical,
      combined,
      level: 'warning',
      shortLabel: '轻微偏差',
      statusText: '轻微偏差（3~10mm），提示调整平垫铁',
      colorHex: '#F59E0B',
    };
  }
  return {
    dx,
    dy,
    dz,
    horizontal,
    vertical,
    combined,
    level: 'alert',
    shortLabel: '超差预警',
    statusText: '超差预警（>10mm），提示工厂提前调整底板孔位',
    colorHex: '#EF4444',
  };
}

/** 生成 21 个柱位（A1~C7）的初始工程核对数据集 */
export function createInitialColumns(): ColumnConfig[] {
  const initialOffsets: Partial<Record<ColumnId, { dx: number; dy: number; dz: number; status: string; note: string }>> = {
    A1: { dx: 1.2, dy: -0.8, dz: 1.0, status: '已初测', note: 'F1短柱轴线与标高正常' },
    A2: { dx: -1.5, dy: 1.0, dz: -0.5, status: '已初测', note: '预埋锚栓丝扣完好' },
    A3: { dx: 4.5, dy: -3.2, dz: 2.0, status: '待复核', note: '水平综合偏差5.5mm，建议配平垫铁' },
    A4: { dx: 0.8, dy: 1.1, dz: -1.2, status: '已初测', note: '正常范围' },
    A5: { dx: -2.0, dy: 0.5, dz: 1.8, status: '已初测', note: '正常范围' },
    A6: { dx: 11.4, dy: -5.8, dz: 3.0, status: '需处理', note: '锚栓偏位超差，建议工厂提前扩孔或偏心制孔' },
    A7: { dx: -1.0, dy: -1.4, dz: 0.6, status: '已初测', note: '角柱定位正常' },
    B1: { dx: 1.5, dy: 0.9, dz: -1.0, status: '已初测', note: '中柱6锚栓核对通过' },
    B2: { dx: -0.6, dy: 1.8, dz: 0.5, status: '已初测', note: '正常范围' },
    B3: { dx: 2.1, dy: -1.2, dz: -1.5, status: '已初测', note: '正常范围' },
    B4: { dx: -5.4, dy: 4.8, dz: -2.5, status: '待复核', note: '中心柱轻微偏位，需加设调平垫铁' },
    B5: { dx: 0.4, dy: -1.5, dz: 1.1, status: '已初测', note: '正常范围' },
    B6: { dx: 1.8, dy: 1.2, dz: -0.8, status: '已初测', note: '正常范围' },
    B7: { dx: -12.6, dy: 6.4, dz: -4.2, status: '需处理', note: '中柱基座水平偏位14.1mm，通知深化调整底板孔' },
    C1: { dx: -1.2, dy: 0.7, dz: 0.9, status: '已初测', note: '正常范围' },
    C2: { dx: 3.8, dy: 3.4, dz: -1.5, status: '待复核', note: '轻微偏差5.1mm，现场复核顶面平整度' },
    C3: { dx: 0.5, dy: -1.9, dz: 1.2, status: '已初测', note: '正常范围' },
    C4: { dx: -1.1, dy: 1.3, dz: -0.6, status: '已初测', note: '正常范围' },
    C5: { dx: 8.8, dy: -7.4, dz: 2.5, status: '需处理', note: '综合偏位11.5mm，待与工厂确认底板预偏心方案' },
    C6: { dx: 1.4, dy: -0.9, dz: 0.4, status: '已初测', note: '正常范围' },
    C7: { dx: -1.6, dy: 1.1, dz: -1.0, status: '已初测', note: '正常范围' },
  };

  return ALL_COLUMN_IDS.map((id) => {
    const row = id[0] as RowId;
    const axis = Number(id.slice(1)) as AxisNum;
    const rowIdx = ROWS.indexOf(row);
    const columnType: ColumnType = row === 'B' ? 'center-heavy-h' : 'edge-h';
    const designPos: Vec3 = {
      x: (axis - 1) * GRID_SPACING_X_MM,
      y: rowIdx * GRID_SPACING_Y_MM,
      z: 0,
    };
    const off = initialOffsets[id] ?? { dx: 0, dy: 0, dz: 0, status: '待核对', note: '' };
    const measuredPos: Vec3 = {
      x: Number((designPos.x + off.dx).toFixed(1)),
      y: Number((designPos.y + off.dy).toFixed(1)),
      z: Number((designPos.z + off.dz).toFixed(1)),
    };

    return {
      id,
      row,
      axis,
      columnType,
      dimensions: getDefaultDimensionsForType(columnType),
      designPos,
      measuredPos,
      verifyStatus: off.status,
      notes: off.note,
      partOffsets: {},
      deletedPartIds: [],
      customParts: [],
    };
  });
}

/** 一键补全 21 根主钢柱（将所有仅短柱基础柱位恢复为对应边柱/中柱主钢柱，保留已有实测坐标） */
export function restoreAll21MainColumns(columns: ColumnConfig[]): ColumnConfig[] {
  return columns.map((col) => {
    if (col.columnType !== 'pedestal-only') return col;
    const nextType: ColumnType = col.row === 'B' ? 'center-heavy-h' : 'edge-h';
    return {
      ...col,
      columnType: nextType,
      dimensions: getDefaultDimensionsForType(nextType),
      deletedPartIds: [],
    };
  });
}

/** 计算单个钢构零件的理论估算重量 (kg) */
function estimatePartWeightKg(
  category: PartCategory,
  size: Vec3,
  dims: SectionDimensions
): number {
  if (category === 'HC') {
    // 真实 H 型钢截面积 = 2*b*tf + (h - 2*tf)*tw
    const h = dims.depth / 1000;
    const b = dims.flangeWidth / 1000;
    const tw = dims.webThickness / 1000;
    const tf = dims.flangeThickness / 1000;
    const H = dims.height / 1000;
    const areaM2 = Math.max(0.001, 2 * b * tf + Math.max(0.01, h - 2 * tf) * tw);
    return Number((areaM2 * H * STEEL_DENSITY_KG_M3).toFixed(2));
  }
  if (category === 'HB') {
    // 大六角高强螺栓估算单重（杆体 + 螺栓头）
    const d = size.x / 1.65;
    const vol = Math.PI * (d / 2) * (d / 2) * size.y * 1.45;
    return Number(Math.max(0.18, vol * STEEL_DENSITY_KG_M3).toFixed(2));
  }
  if (category === 'NT') {
    const r = size.x / 2;
    const vol = 2.6 * r * r * size.y * 0.65;
    return Number(Math.max(0.08, vol * STEEL_DENSITY_KG_M3).toFixed(2));
  }
  if (category === 'WS') {
    const r = size.x / 2;
    const vol = Math.PI * r * r * size.y * 0.72;
    return Number(Math.max(0.02, vol * STEEL_DENSITY_KG_M3).toFixed(3));
  }
  if (category === 'AB') {
    // 含埋入混凝土锚固全长 (约 650mm~750mm)
    const r = size.x / 2;
    const fullLen = size.x >= 0.029 ? 0.75 : 0.65;
    const vol = Math.PI * r * r * fullLen;
    return Number((vol * STEEL_DENSITY_KG_M3).toFixed(2));
  }
  // 钢板类零件 (BP, ST, CP, EP, SP)
  const vol = size.x * size.y * size.z;
  return Number(Math.max(0.05, vol * STEEL_DENSITY_KG_M3).toFixed(2));
}

/**
 * 统一零件自动组装引擎（支持手动设计模式的零件自由移动偏移、自定义新增/删除与实时重量估算）：
 * 3D 渲染场景、4 类工程图纸与动态 BOM 统计引擎严格共享本函数输出。
 */
export function generateColumnParts(col: ColumnConfig): PartInstance[] {
  if (col.columnType === 'pedestal-only') {
    return [];
  }

  const rawParts: PartInstance[] = [];
  const d = col.dimensions;
  const isCenter = col.columnType === 'center-heavy-h';
  const offsetsMap = col.partOffsets ?? {};
  const deletedSet = new Set(col.deletedPartIds ?? []);

  const H = d.height / 1000;
  const h = d.depth / 1000;
  const b = d.flangeWidth / 1000;
  const tw = d.webThickness / 1000;
  const tf = d.flangeThickness / 1000;
  const bpL = d.basePlateLength / 1000;
  const bpW = d.basePlateWidth / 1000;
  const bpT = d.basePlateThickness / 1000;
  const pitchM = Math.min(Math.max((d.boltPitch || (isCenter ? 100 : 90)) / 1000, 0.045), 0.22);

  const inwardDirZ = col.row === 'C' ? -1 : 1;

  const counters: Record<PartCategory, number> = {
    HC: 0,
    BP: 0,
    ST: 0,
    CP: 0,
    EP: 0,
    SP: 0,
    HB: 0,
    NT: 0,
    WS: 0,
    AB: 0,
  };

  const pushPart = (
    category: PartCategory,
    spec: string,
    baseLocalPos: Vec3,
    localRot: Vec3,
    size: Vec3,
    explodeOffset: Vec3,
    subRole: string,
    extra?: { customRecordId?: string; boltGroupKey?: string }
  ) => {
    counters[category] += 1;
    const seq = String(counters[category]).padStart(2, '0');
    const partId = `${category}-${seq}`;

    // 若用户手动删除了该基础零件，则跳过输出（但保持编号序列稳定，避免其它零件编号漂移）
    if (!extra?.customRecordId && deletedSet.has(partId)) {
      return;
    }

    const manualOffsetMm = offsetsMap[partId] ?? { x: 0, y: 0, z: 0 };
    const localPos: Vec3 = {
      x: baseLocalPos.x + manualOffsetMm.x / 1000,
      y: baseLocalPos.y + manualOffsetMm.y / 1000,
      z: baseLocalPos.z + manualOffsetMm.z / 1000,
    };

    const meta = PART_CATEGORY_META[category];
    rawParts.push({
      uid: `${col.id}-${partId}`,
      partId,
      columnId: col.id,
      category,
      nameZh: meta.nameZh,
      nameEn: meta.nameEn,
      fabricationType: meta.fabricationType,
      spec,
      localPos,
      baseLocalPos,
      manualOffsetMm,
      localRot,
      size,
      explodeOffset,
      subRole,
      weightKg: estimatePartWeightKg(category, size, d),
      customRecordId: extra?.customRecordId,
      boltGroupKey: extra?.boltGroupKey,
    });
  };

  // 添加一套高强螺栓副（严格：1 高强螺栓 + 1 螺母 + 2 垫片）
  let boltSetSeq = 0;
  const pushFastenerSet = (
    centerPos: Vec3,
    normalAxis: 'x' | 'z',
    dirSign: number,
    boltLen: number,
    boltSpec: string,
    nutSpec: string,
    washerSpec: string,
    explodeVec: Vec3,
    subRole: string,
    customRecordId?: string
  ) => {
    boltSetSeq += 1;
    const groupKey = customRecordId ? `custom_${customRecordId}` : `set_${boltSetSeq}`;
    const rot: Vec3 =
      normalAxis === 'z'
        ? { x: Math.PI / 2, y: 0, z: 0 }
        : { x: 0, y: 0, z: Math.PI / 2 };
    const dia = isCenter ? 0.024 : 0.020;
    const headDia = dia * 1.65;
    const washerDia = dia * 2.05;
    const washerT = 0.004;
    const nutH = dia * 0.85;

    const shiftVec = (offsetAlongAxis: number): Vec3 => ({
      x: centerPos.x + (normalAxis === 'x' ? offsetAlongAxis * dirSign : 0),
      y: centerPos.y,
      z: centerPos.z + (normalAxis === 'z' ? offsetAlongAxis * dirSign : 0),
    });

    pushPart(
      'HB',
      boltSpec,
      shiftVec(0),
      rot,
      { x: headDia, y: boltLen, z: headDia },
      { x: explodeVec.x * 1.55, y: explodeVec.y, z: explodeVec.z * 1.55 },
      `${subRole}·螺栓`,
      { customRecordId, boltGroupKey: groupKey }
    );
    pushPart(
      'NT',
      nutSpec,
      shiftVec(-boltLen * 0.36),
      rot,
      { x: headDia, y: nutH, z: headDia },
      { x: explodeVec.x * 0.65, y: explodeVec.y, z: explodeVec.z * 0.65 },
      `${subRole}·螺母`,
      { customRecordId, boltGroupKey: groupKey }
    );
    pushPart(
      'WS',
      washerSpec,
      shiftVec(boltLen * 0.24),
      rot,
      { x: washerDia, y: washerT, z: washerDia },
      { x: explodeVec.x * 1.32, y: explodeVec.y, z: explodeVec.z * 1.32 },
      `${subRole}·外侧垫片`,
      { customRecordId, boltGroupKey: groupKey }
    );
    pushPart(
      'WS',
      washerSpec,
      shiftVec(-boltLen * 0.24),
      rot,
      { x: washerDia, y: washerT, z: washerDia },
      { x: explodeVec.x * 0.88, y: explodeVec.y, z: explodeVec.z * 0.88 },
      `${subRole}·内侧垫片`,
      { customRecordId, boltGroupKey: groupKey }
    );
  };

  // 1. HC — H型钢柱
  pushPart(
    'HC',
    `H${d.depth}×${d.flangeWidth}×${d.webThickness}×${d.flangeThickness} L=${d.height} (待核实暂估值)`,
    { x: 0, y: bpT + H / 2, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: b, y: H, z: h },
    { x: 0, y: 0.45, z: 0 },
    isCenter ? '中柱重型H型钢柱身' : '边柱H型钢柱身'
  );

  // 2. BP — 柱脚底板
  pushPart(
    'BP',
    `PL${d.basePlateLength}×${d.basePlateWidth}×${d.basePlateThickness} Q355B (待核实暂估值)`,
    { x: 0, y: bpT / 2, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: bpW, y: bpT, z: bpL },
    { x: 0, y: -0.18, z: 0 },
    '柱脚承压底板'
  );

  // 3. ST — 加劲肋
  const stBaseH = isCenter ? 0.34 : 0.28;
  const stBaseD = Math.max(0.06, (bpL - h) / 2 - 0.015);
  const stT = isCenter ? 0.014 : 0.012;
  const stBaseSpec = `PL${Math.round(stBaseH * 1000)}×${Math.round(stBaseD * 1000)}×${Math.round(stT * 1000)} (待核实暂估值)`;

  for (const sx of [-b * 0.32, b * 0.32]) {
    for (const szSign of [-1, 1]) {
      pushPart(
        'ST',
        stBaseSpec,
        { x: sx, y: bpT + stBaseH / 2, z: szSign * (h / 2 + stBaseD / 2) },
        { x: 0, y: 0, z: 0 },
        { x: stT, y: stBaseH, z: stBaseD },
        { x: sx * 0.8, y: 0.05, z: szSign * 0.42 },
        '柱脚翼缘垂直加劲肋'
      );
    }
  }

  if (isCenter) {
    const webStW = Math.max(0.07, (bpW - tw) / 2 - 0.02);
    for (const sxSign of [-1, 1]) {
      pushPart(
        'ST',
        `PL${Math.round(stBaseH * 1000)}×${Math.round(webStW * 1000)}×${Math.round(stT * 1000)} (待核实暂估值)`,
        { x: sxSign * (tw / 2 + webStW / 2), y: bpT + stBaseH / 2, z: 0 },
        { x: 0, y: 0, z: 0 },
        { x: webStW, y: stBaseH, z: stT },
        { x: sxSign * 0.48, y: 0.05, z: 0 },
        '柱脚腹板垂直加劲肋'
      );
    }
  }

  const beamZoneY = bpT + H - 0.72;
  const horizLevels = isCenter
    ? [beamZoneY + 0.24, beamZoneY - 0.24]
    : [beamZoneY + 0.22, beamZoneY - 0.22];
  const hStiffW = Math.max(0.04, (b - tw) / 2 - 0.004);
  const hStiffD = Math.max(0.1, h - 2 * tf - 0.004);
  const hStiffSpec = `PL${Math.round(hStiffD * 1000)}×${Math.round(hStiffW * 1000)}×${Math.round(stT * 1000)} (待核实暂估值)`;

  if (isCenter) {
    for (const sy of horizLevels) {
      for (const sxSign of [-1, 1]) {
        pushPart(
          'ST',
          hStiffSpec,
          { x: sxSign * (tw / 2 + hStiffW / 2), y: sy, z: 0 },
          { x: 0, y: 0, z: 0 },
          { x: hStiffW, y: stT, z: hStiffD },
          { x: sxSign * 0.55, y: 0.55, z: 0 },
          '梁柱节点水平加劲肋'
        );
      }
    }
  } else {
    for (const sy of horizLevels) {
      pushPart(
        'ST',
        hStiffSpec,
        { x: tw / 2 + hStiffW / 2, y: sy, z: 0 },
        { x: 0, y: 0, z: 0 },
        { x: hStiffW, y: stT, z: hStiffD },
        { x: 0.52, y: 0.55, z: 0 },
        '梁柱节点水平加劲肋'
      );
    }
  }

  // 4. CP — 连接板
  const cpYShear = bpT + H - 1.55;
  const cpYBrace = bpT + 1.45;
  const cpT = isCenter ? 0.014 : 0.012;
  const cpSides = isCenter ? [-1, 1] : [1];

  for (const xSign of cpSides) {
    pushPart(
      'CP',
      `PL260×140×${Math.round(cpT * 1000)} (待核实暂估值)`,
      { x: xSign * (tw / 2 + 0.075), y: cpYShear, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0.14, y: 0.26, z: cpT },
      { x: xSign * 0.65, y: 0.35, z: 0 },
      '次梁剪切连接板'
    );
    pushPart(
      'CP',
      `PL320×180×${Math.round(cpT * 1000)} (待核实暂估值)`,
      { x: xSign * (tw / 2 + 0.095), y: cpYBrace, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: 0.18, y: 0.32, z: cpT },
      { x: xSign * 0.68, y: 0.12, z: 0 },
      '柱间支撑节点板'
    );
  }

  // 5. EP — 端板
  const epH = isCenter ? 0.62 : 0.54;
  const epW = b + 0.04;
  const epT = isCenter ? 0.024 : 0.020;
  const epSpec = `PL${Math.round(epH * 1000)}×${Math.round(epW * 1000)}×${Math.round(epT * 1000)} Q355B (待核实暂估值)`;
  const epDirs = isCenter ? [-1, 1] : [inwardDirZ];

  for (const zSign of epDirs) {
    pushPart(
      'EP',
      epSpec,
      { x: 0, y: beamZoneY, z: zSign * (h / 2 + epT / 2 + 0.002) },
      { x: 0, y: 0, z: 0 },
      { x: epW, y: epH, z: epT },
      { x: 0, y: 0.55, z: zSign * 0.72 },
      isCenter ? '中柱双侧梁柱连接端板' : '边柱单侧梁柱连接端板'
    );
  }

  // 6. SP — 拼接板
  const spliceY = bpT + H * 0.5;
  const spFlangeH = isCenter ? 0.54 : 0.44;
  const spFlangeW = b * 0.92;
  const spT = isCenter ? 0.016 : 0.014;
  const spFlangeSpec = `PL${Math.round(spFlangeH * 1000)}×${Math.round(spFlangeW * 1000)}×${Math.round(spT * 1000)} (待核实暂估值)`;

  for (const zSign of [-1, 1]) {
    pushPart(
      'SP',
      spFlangeSpec,
      { x: 0, y: spliceY, z: zSign * (h / 2 + spT / 2 + 0.002) },
      { x: 0, y: 0, z: 0 },
      { x: spFlangeW, y: spFlangeH, z: spT },
      { x: 0, y: 0.28, z: zSign * 0.62 },
      '翼缘外侧拼接板'
    );
  }

  if (isCenter) {
    const innerSpW = Math.max(0.04, (b - tw) / 2 - 0.016);
    for (const zSign of [-1, 1]) {
      pushPart(
        'SP',
        `PL${Math.round(spFlangeH * 1000)}×${Math.round(innerSpW * 1000)}×${Math.round(spT * 1000)} (待核实暂估值)`,
        { x: tw / 2 + innerSpW / 2 + 0.006, y: spliceY, z: zSign * (h / 2 - tf - spT / 2 - 0.002) },
        { x: 0, y: 0, z: 0 },
        { x: innerSpW, y: spFlangeH, z: spT },
        { x: 0.25, y: 0.28, z: zSign * 0.42 },
        '翼缘内侧拼接板'
      );
    }
  }

  const spWebH = isCenter ? 0.46 : 0.36;
  const spWebD = Math.max(0.12, h - 2 * tf - 0.06);
  const spWebT = isCenter ? 0.012 : 0.010;
  const spWebSpec = `PL${Math.round(spWebH * 1000)}×${Math.round(spWebD * 1000)}×${Math.round(spWebT * 1000)} (待核实暂估值)`;
  for (const xSign of [-1, 1]) {
    pushPart(
      'SP',
      spWebSpec,
      { x: xSign * (tw / 2 + spWebT / 2 + 0.002), y: spliceY, z: 0 },
      { x: 0, y: 0, z: 0 },
      { x: spWebT, y: spWebH, z: spWebD },
      { x: xSign * 0.56, y: 0.28, z: 0 },
      '腹板双侧拼接板'
    );
  }

  // 7, 8, 9. HB / NT / WS — 高强螺栓副（孔距联动 boltPitch）
  const boltGrade = isCenter
    ? `M24×90 10.9S @${d.boltPitch}mm (待核实暂估值)`
    : `M20×75 10.9S @${d.boltPitch}mm (待核实暂估值)`;
  const nutGrade = isCenter ? 'M24 10H (待核实暂估值)' : 'M20 10H (待核实暂估值)';
  const washerGrade = isCenter ? 'Φ24 45HRC (待核实暂估值)' : 'Φ20 45HRC (待核实暂估值)';

  const flangeBoltHalfX = Math.min(b * 0.34, pitchM * 0.65);
  const flangeBoltXs = [-flangeBoltHalfX, flangeBoltHalfX];

  for (const zSign of [-1, 1]) {
    const yRows = isCenter
      ? [-pitchM * 1.6, 0, pitchM * 1.6]
      : [-pitchM * 1.2, pitchM * 1.2];
    for (const dy of yRows) {
      for (const bx of flangeBoltXs) {
        pushFastenerSet(
          { x: bx, y: spliceY + dy, z: zSign * (h / 2 + spT * 0.35) },
          'z',
          zSign,
          isCenter ? 0.09 : 0.075,
          boltGrade,
          nutGrade,
          washerGrade,
          { x: bx * 0.3, y: 0.28, z: zSign * 0.72 },
          '翼缘拼接高强螺栓副'
        );
      }
    }
  }

  const webBoltYs = isCenter ? [-pitchM * 1.2, 0, pitchM * 1.2] : [-pitchM * 0.9, pitchM * 0.9];
  const webBoltHalfZ = Math.min(spWebD * 0.3, pitchM * 0.6);
  const webBoltZs = [-webBoltHalfZ, webBoltHalfZ];
  for (const dy of webBoltYs) {
    for (const bz of webBoltZs) {
      pushFastenerSet(
        { x: 0, y: spliceY + dy, z: bz },
        'x',
        1,
        0.07,
        boltGrade,
        nutGrade,
        washerGrade,
        { x: 0.68, y: 0.28, z: bz * 0.3 },
        '腹板拼接高强螺栓副'
      );
    }
  }

  const epBoltYs = isCenter
    ? [-pitchM * 1.8, -pitchM * 0.6, pitchM * 0.6, pitchM * 1.8]
    : [-pitchM * 1.4, 0, pitchM * 1.4];
  const epBoltHalfX = Math.min(epW * 0.34, pitchM * 0.72);
  const epBoltXs = [-epBoltHalfX, epBoltHalfX];
  for (const zSign of epDirs) {
    for (const dy of epBoltYs) {
      for (const bx of epBoltXs) {
        pushFastenerSet(
          { x: bx, y: beamZoneY + dy, z: zSign * (h / 2 + epT * 0.5) },
          'z',
          zSign,
          0.085,
          boltGrade,
          nutGrade,
          washerGrade,
          { x: bx * 0.25, y: 0.55, z: zSign * 0.85 },
          '端板节点高强螺栓副'
        );
      }
    }
  }

  for (const xSign of cpSides) {
    for (const dy of [-pitchM * 0.55, pitchM * 0.55]) {
      pushFastenerSet(
        { x: xSign * (tw / 2 + 0.10), y: cpYShear + dy, z: 0 },
        'z',
        1,
        0.06,
        boltGrade,
        nutGrade,
        washerGrade,
        { x: xSign * 0.78, y: 0.35, z: 0.22 },
        '连接板剪切螺栓副'
      );
    }
  }

  // 10. AB — 地脚螺栓
  const abDia = isCenter ? 0.030 : 0.027;
  const abLen = 0.26;
  const abSpec = isCenter
    ? 'M30×750 Q355B 双螺母 (待核实暂估值)'
    : 'M27×650 Q355B 双螺母 (待核实暂估值)';
  const abX = Math.max(0.07, bpW / 2 - 0.06);
  const abZs = isCenter
    ? [-(bpL / 2 - 0.065), 0, bpL / 2 - 0.065]
    : [-(bpL / 2 - 0.065), bpL / 2 - 0.065];

  for (const bz of abZs) {
    for (const bxSign of [-1, 1]) {
      const bx = bxSign * abX;
      pushPart(
        'AB',
        abSpec,
        { x: bx, y: bpT + 0.03, z: bz },
        { x: 0, y: 0, z: 0 },
        { x: abDia, y: abLen, z: abDia },
        { x: bxSign * 0.26, y: -0.32, z: bz * 0.45 },
        'F1基础预埋地脚螺栓'
      );
    }
  }

  // =========================================================================
  // 11. 手动设计模式新增构件 (Custom Parts)
  // =========================================================================
  const customParts = col.customParts ?? [];
  customParts.forEach((cp, idx) => {
    const ox = cp.offsetMm.x / 1000;
    const oy = cp.offsetMm.y / 1000;
    const oz = cp.offsetMm.z / 1000;
    const labelSuffix = cp.subRole || `手动新增#${idx + 1}`;

    switch (cp.category) {
      case 'ST':
        pushPart(
          'ST',
          `PL${Math.round(stBaseH * 1000)}×100×${Math.round(stT * 1000)} (手动新增)`,
          { x: ox, y: oy, z: oz },
          { x: 0, y: 0, z: 0 },
          { x: stT, y: 0.26, z: 0.12 },
          { x: 0.35, y: 0.15, z: 0.35 },
          `手动加劲肋·${labelSuffix}`,
          { customRecordId: cp.id }
        );
        break;
      case 'CP':
        pushPart(
          'CP',
          `PL280×160×${Math.round(cpT * 1000)} (手动新增)`,
          { x: ox, y: oy, z: oz },
          { x: 0, y: 0, z: 0 },
          { x: 0.16, y: 0.28, z: cpT },
          { x: 0.65, y: 0.22, z: 0 },
          `手动连接板·${labelSuffix}`,
          { customRecordId: cp.id }
        );
        break;
      case 'EP':
        pushPart(
          'EP',
          epSpec.replace('待核实暂估值', '手动新增'),
          { x: ox, y: oy, z: oz },
          { x: 0, y: 0, z: 0 },
          { x: epW, y: epH * 0.85, z: epT },
          { x: 0, y: 0.45, z: 0.72 },
          `手动端板·${labelSuffix}`,
          { customRecordId: cp.id }
        );
        break;
      case 'SP':
        pushPart(
          'SP',
          spFlangeSpec.replace('待核实暂估值', '手动新增'),
          { x: ox, y: oy, z: oz },
          { x: 0, y: 0, z: 0 },
          { x: spFlangeW, y: spFlangeH * 0.85, z: spT },
          { x: 0, y: 0.28, z: 0.62 },
          `手动拼接板·${labelSuffix}`,
          { customRecordId: cp.id }
        );
        break;
      case 'HB':
        // 手动添加高强螺栓组自动配套 1 HB + 1 NT + 2 WS
        pushFastenerSet(
          { x: ox, y: oy, z: oz },
          'z',
          1,
          isCenter ? 0.09 : 0.075,
          boltGrade.replace('待核实暂估值', '手动新增'),
          nutGrade.replace('待核实暂估值', '手动新增'),
          washerGrade.replace('待核实暂估值', '手动新增'),
          { x: 0.25, y: 0.35, z: 0.75 },
          `手动高强螺栓副·${labelSuffix}`,
          cp.id
        );
        break;
      case 'AB':
        pushPart(
          'AB',
          abSpec.replace('待核实暂估值', '手动新增'),
          { x: ox, y: oy, z: oz },
          { x: 0, y: 0, z: 0 },
          { x: abDia, y: abLen, z: abDia },
          { x: 0.28, y: -0.32, z: 0.28 },
          `手动地脚螺栓·${labelSuffix}`,
          { customRecordId: cp.id }
        );
        break;
    }
  });

  return rawParts;
}

/** 为柱位手动添加一件标准构件（带合理默认三维装配坐标，随后可自由拖拽移动） */
export function addCustomPartToColumn(
  col: ColumnConfig,
  category: AddablePartCategory
): ColumnConfig {
  if (col.columnType === 'pedestal-only') return col;
  const existing = col.customParts ?? [];
  const countSame = existing.filter((p) => p.category === category).length;
  const d = col.dimensions;

  let offsetMm: Vec3;
  switch (category) {
    case 'ST':
      offsetMm = {
        x: (countSame % 2 === 0 ? 1 : -1) * Math.round(d.flangeWidth * 0.3),
        y: Math.round(d.basePlateThickness + 180 + countSame * 140),
        z: Math.round(d.depth / 2 + 55),
      };
      break;
    case 'CP':
      offsetMm = {
        x: Math.round(d.webThickness / 2 + 90),
        y: Math.round(2200 + countSame * 420),
        z: 0,
      };
      break;
    case 'EP':
      offsetMm = {
        x: 0,
        y: Math.round(d.height - 1400 - countSame * 650),
        z: Math.round(d.depth / 2 + 20),
      };
      break;
    case 'SP':
      offsetMm = {
        x: 0,
        y: Math.round(d.height * 0.5 + 520 + countSame * 460),
        z: Math.round(d.depth / 2 + 18),
      };
      break;
    case 'HB':
      offsetMm = {
        x: (countSame % 2 === 0 ? 1 : -1) * Math.round(d.flangeWidth * 0.28),
        y: Math.round(d.height * 0.5 + 320 + countSame * 90),
        z: Math.round(d.depth / 2 + 26),
      };
      break;
    case 'AB':
      offsetMm = {
        x: (countSame % 2 === 0 ? 1 : -1) * Math.round(d.basePlateWidth / 2 - 50),
        y: Math.round(d.basePlateThickness + 30),
        z: Math.round((countSame - 1) * 90),
      };
      break;
  }

  const record: CustomPartRecord = {
    id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category,
    offsetMm,
    subRole: `设计新增-${countSame + 1}`,
  };

  return {
    ...col,
    customParts: [...existing, record],
  };
}

/** 删除柱位上的指定零件（若是高强螺栓副成员则同步清理同套螺栓+螺母+垫片保持1:1:2工程一致） */
export function deletePartFromColumn(col: ColumnConfig, part: PartInstance): ColumnConfig {
  if (part.customRecordId) {
    const nextCustom = (col.customParts ?? []).filter((c) => c.id !== part.customRecordId);
    const nextOffsets = { ...(col.partOffsets ?? {}) };
    delete nextOffsets[part.partId];
    return {
      ...col,
      customParts: nextCustom,
      partOffsets: nextOffsets,
    };
  }

  // 基础零件：若属于高强螺栓副 (HB/NT/WS)，联动删除整套以维持 1:1:2 螺栓副规则
  const allParts = generateColumnParts(col);
  const toDeleteIds = part.boltGroupKey
    ? allParts.filter((p) => p.boltGroupKey === part.boltGroupKey).map((p) => p.partId)
    : [part.partId];

  const deletedSet = new Set([...(col.deletedPartIds ?? []), ...toDeleteIds]);
  return {
    ...col,
    deletedPartIds: Array.from(deletedSet),
  };
}

/** 批量删除柱位某类最后一个构件（优先删手动新增，否则删该类最后一个基础件） */
export function removeLastPartOfCategory(
  col: ColumnConfig,
  category: AddablePartCategory
): ColumnConfig {
  if (col.columnType === 'pedestal-only') return col;
  const parts = generateColumnParts(col).filter((p) => p.category === category);
  if (parts.length === 0) return col;
  const target = parts[parts.length - 1];
  return deletePartFromColumn(col, target);
}

export interface CoreEightBomCounts {
  basePlates: number;
  stiffeners: number;
  connectionPlates: number;
  endAndSplicePlates: number;
  highStrengthBolts: number;
  nuts: number;
  washers: number;
  anchorBolts: number;
}

export interface ColumnBomRow {
  columnId: ColumnId;
  columnType: ColumnType;
  columnTypeLabel: string;
  deviation: DeviationMetrics;
  counts: Record<PartCategory, number>;
  totalParts: number;
  totalWeightKg: number;
}

export interface CategoryBomRow {
  category: PartCategory;
  nameZh: string;
  nameEn: string;
  fabricationType: 'factory-welded' | 'field-bolted';
  count: number;
  weightKg: number;
  columnCoverage: number;
}

export interface SingleColumnGroupedPart {
  partIds: string[];
  partIdRange: string;
  category: PartCategory;
  nameZh: string;
  spec: string;
  fabricationType: 'factory-welded' | 'field-bolted';
  qty: number;
  weightKg: number;
}

export interface DynamicBomResult {
  allParts: PartInstance[];
  coreEight: CoreEightBomCounts;
  categoryTotals: Record<PartCategory, number>;
  categoryWeightsKg: Record<PartCategory, number>;
  categoryRows: CategoryBomRow[];
  columnRows: ColumnBomRow[];
  selectedColumnParts: PartInstance[];
  selectedColumnGrouped: SingleColumnGroupedPart[];
  selectedColumnWeightKg: number;
  factoryWeldedRows: CategoryBomRow[];
  fieldBoltedRows: CategoryBomRow[];
  factoryWeldedTotal: number;
  fieldBoltedTotal: number;
  factoryWeldedWeightKg: number;
  fieldBoltedWeightKg: number;
  totalWeightKg: number;
  erectedColumns: number;
  pedestalOnlyColumns: number;
  normalCount: number;
  warningCount: number;
  alertCount: number;
}

/** 实时遍历当前 21 柱位配置与 3D 手动设计组装树，动态生成全维度 BOM 数量与估算重量 */
export function computeDynamicBOM(
  columns: ColumnConfig[],
  selectedColumnId: ColumnId
): DynamicBomResult {
  const allParts: PartInstance[] = [];
  const categoryTotals: Record<PartCategory, number> = {
    HC: 0, BP: 0, ST: 0, CP: 0, EP: 0, SP: 0, HB: 0, NT: 0, WS: 0, AB: 0,
  };
  const categoryWeightsKg: Record<PartCategory, number> = {
    HC: 0, BP: 0, ST: 0, CP: 0, EP: 0, SP: 0, HB: 0, NT: 0, WS: 0, AB: 0,
  };
  const categoryColumnCoverage: Record<PartCategory, number> = {
    HC: 0, BP: 0, ST: 0, CP: 0, EP: 0, SP: 0, HB: 0, NT: 0, WS: 0, AB: 0,
  };

  let erectedColumns = 0;
  let pedestalOnlyColumns = 0;
  let normalCount = 0;
  let warningCount = 0;
  let alertCount = 0;
  let totalWeightKg = 0;
  let selectedColumnWeightKg = 0;

  let selectedColumnParts: PartInstance[] = [];
  const columnRows: ColumnBomRow[] = [];

  for (const col of columns) {
    const dev = calculateDeviation(col.designPos, col.measuredPos);
    if (dev.level === 'normal') normalCount += 1;
    else if (dev.level === 'warning') warningCount += 1;
    else alertCount += 1;

    if (col.columnType === 'pedestal-only') pedestalOnlyColumns += 1;
    else erectedColumns += 1;

    const colParts = generateColumnParts(col);
    const colCounts: Record<PartCategory, number> = {
      HC: 0, BP: 0, ST: 0, CP: 0, EP: 0, SP: 0, HB: 0, NT: 0, WS: 0, AB: 0,
    };
    let colWeight = 0;

    for (const part of colParts) {
      allParts.push(part);
      colCounts[part.category] += 1;
      categoryTotals[part.category] += 1;
      categoryWeightsKg[part.category] += part.weightKg;
      colWeight += part.weightKg;
      totalWeightKg += part.weightKg;
    }

    if (col.id === selectedColumnId) {
      selectedColumnParts = colParts;
      selectedColumnWeightKg = Number(colWeight.toFixed(1));
    }

    for (const cat of PART_CATEGORIES) {
      if (colCounts[cat] > 0) {
        categoryColumnCoverage[cat] += 1;
      }
    }

    columnRows.push({
      columnId: col.id,
      columnType: col.columnType,
      columnTypeLabel: getColumnTypeLabel(col.columnType),
      deviation: dev,
      counts: colCounts,
      totalParts: colParts.length,
      totalWeightKg: Number(colWeight.toFixed(1)),
    });
  }

  for (const cat of PART_CATEGORIES) {
    categoryWeightsKg[cat] = Number(categoryWeightsKg[cat].toFixed(1));
  }

  const coreEight: CoreEightBomCounts = {
    basePlates: categoryTotals.BP,
    stiffeners: categoryTotals.ST,
    connectionPlates: categoryTotals.CP,
    endAndSplicePlates: categoryTotals.EP + categoryTotals.SP,
    highStrengthBolts: categoryTotals.HB,
    nuts: categoryTotals.NT,
    washers: categoryTotals.WS,
    anchorBolts: categoryTotals.AB,
  };

  const categoryRows: CategoryBomRow[] = PART_CATEGORIES.map((cat) => {
    const meta = PART_CATEGORY_META[cat];
    return {
      category: cat,
      nameZh: meta.nameZh,
      nameEn: meta.nameEn,
      fabricationType: meta.fabricationType,
      count: categoryTotals[cat],
      weightKg: categoryWeightsKg[cat],
      columnCoverage: categoryColumnCoverage[cat],
    };
  });

  const factoryWeldedRows = categoryRows.filter((r) => r.fabricationType === 'factory-welded');
  const fieldBoltedRows = categoryRows.filter((r) => r.fabricationType === 'field-bolted');

  const factoryWeldedTotal = factoryWeldedRows.reduce((acc, r) => acc + r.count, 0);
  const fieldBoltedTotal = fieldBoltedRows.reduce((acc, r) => acc + r.count, 0);
  const factoryWeldedWeightKg = Number(
    factoryWeldedRows.reduce((acc, r) => acc + r.weightKg, 0).toFixed(1)
  );
  const fieldBoltedWeightKg = Number(
    fieldBoltedRows.reduce((acc, r) => acc + r.weightKg, 0).toFixed(1)
  );

  const groupMap = new Map<string, SingleColumnGroupedPart>();
  for (const part of selectedColumnParts) {
    const key = `${part.category}__${part.spec}`;
    const existing = groupMap.get(key);
    if (existing) {
      existing.partIds.push(part.partId);
      existing.qty += 1;
      existing.weightKg = Number((existing.weightKg + part.weightKg).toFixed(2));
      existing.partIdRange = `${existing.partIds[0]} ~ ${existing.partIds[existing.partIds.length - 1]}`;
    } else {
      groupMap.set(key, {
        partIds: [part.partId],
        partIdRange: part.partId,
        category: part.category,
        nameZh: part.nameZh,
        spec: part.spec,
        fabricationType: part.fabricationType,
        qty: 1,
        weightKg: Number(part.weightKg.toFixed(2)),
      });
    }
  }

  return {
    allParts,
    coreEight,
    categoryTotals,
    categoryWeightsKg,
    categoryRows,
    columnRows,
    selectedColumnParts,
    selectedColumnGrouped: Array.from(groupMap.values()),
    selectedColumnWeightKg,
    factoryWeldedRows,
    fieldBoltedRows,
    factoryWeldedTotal,
    fieldBoltedTotal,
    factoryWeldedWeightKg,
    fieldBoltedWeightKg,
    totalWeightKg: Number(totalWeightKg.toFixed(1)),
    erectedColumns,
    pedestalOnlyColumns,
    normalCount,
    warningCount,
    alertCount,
  };
}

export function createSnapshot(
  columns: ColumnConfig[],
  label: string,
  source: VersionSnapshot['source'],
  projectMeta: ProjectDesignMeta = DEFAULT_PROJECT_META
): VersionSnapshot {
  const bom = computeDynamicBOM(columns, 'A1');
  return {
    id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    label,
    source,
    projectMeta: { ...projectMeta },
    columns: columns.map((c) => ({
      ...c,
      dimensions: { ...c.dimensions },
      designPos: { ...c.designPos },
      measuredPos: { ...c.measuredPos },
      partOffsets: c.partOffsets ? { ...c.partOffsets } : {},
      deletedPartIds: c.deletedPartIds ? [...c.deletedPartIds] : [],
      customParts: c.customParts ? c.customParts.map((p) => ({ ...p, offsetMm: { ...p.offsetMm } })) : [],
    })),
    stats: {
      erectedCount: bom.erectedColumns,
      pedestalOnlyCount: bom.pedestalOnlyColumns,
      normalCount: bom.normalCount,
      warningCount: bom.warningCount,
      alertCount: bom.alertCount,
      totalParts: bom.allParts.length,
      totalWeightKg: bom.totalWeightKg,
    },
  };
}

// =========================================================================
// 实测数据模板生成、CSV/JSON 严格解析与局部合并差异预览引擎
// =========================================================================

export const CSV_TEMPLATE_HEADERS = [
  '柱号',
  '设计X',
  '设计Y',
  '设计Z',
  '实测X',
  '实测Y',
  '实测Z',
  '核对状态',
  '现场备注',
];

export function generateCsvTemplate(columns: ColumnConfig[], subsetIds?: ColumnId[]): string {
  const list = subsetIds
    ? columns.filter((c) => subsetIds.includes(c.id))
    : columns;
  const lines = [CSV_TEMPLATE_HEADERS.join(',')];
  for (const c of list) {
    const safeNote = (c.notes || '').replace(/,/g, '；');
    lines.push(
      [
        c.id,
        c.designPos.x,
        c.designPos.y,
        c.designPos.z,
        c.measuredPos.x,
        c.measuredPos.y,
        c.measuredPos.z,
        c.verifyStatus || '已复测',
        safeNote,
      ].join(',')
    );
  }
  return lines.join('\n');
}

export function generatePartialSampleCsv(): string {
  return [
    CSV_TEMPLATE_HEADERS.join(','),
    'A1,0,0,0,1.5,-1.0,0.5,复测通过,A1实测正常',
    'A2,6000,0,0,6004.5,-2.0,1.0,待调平,A2轻微偏差5.0mm加平垫铁',
    'A3,12000,0,0,12001.2,0.8,-0.5,复测通过,复测已纠偏至正常',
    'A4,18000,0,0,18013.2,-4.5,2.0,超差预警,A4实测超差13.9mm通知工厂调孔',
    'A5,24000,0,0,23998.5,1.2,0.0,复测通过,正常',
    'A6,30000,0,0,30006.0,-3.5,1.5,待调平,复测偏差6.9mm调整垫铁',
    'A7,36000,0,0,36001.0,-1.0,0.5,复测通过,正常',
  ].join('\n');
}

function parseNumberStrict(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function parseSurveyImportText(rawText: string): ImportValidationResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { valid: false, errors: ['导入内容为空，请上传 CSV/JSON 文件或粘贴实测数据。'], rows: [] };
  }

  const errors: string[] = [];
  const rows: ImportedSurveyRow[] = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.columns)
          ? parsed.columns
          : Array.isArray(parsed.rows)
            ? parsed.rows
            : null;
      if (!list) {
        return {
          valid: false,
          errors: ['JSON 格式无法识别：请提供包含柱位记录的数组（或包含 rows / columns 字段的对象）。'],
          rows: [],
        };
      }
      if (list.length === 0) {
        return { valid: false, errors: ['JSON 数据数组为空，未包含任何柱位记录。'], rows: [] };
      }

      list.forEach((item: Record<string, unknown>, idx: number) => {
        const line = idx + 1;
        const rawId = String(item['柱号'] ?? item.columnId ?? item.id ?? '').trim().toUpperCase();
        if (!COLUMN_ID_SET.has(rawId)) {
          errors.push(`第 ${line} 条记录：非法柱号 "${rawId || '(空)'}"，仅允许 A1~A7、B1~B7、C1~C7。`);
          return;
        }

        const mx = parseNumberStrict(item['实测X'] ?? item.measuredX ?? (item.measuredPos as Vec3 | undefined)?.x);
        const my = parseNumberStrict(item['实测Y'] ?? item.measuredY ?? (item.measuredPos as Vec3 | undefined)?.y);
        const mz = parseNumberStrict(item['实测Z'] ?? item.measuredZ ?? (item.measuredPos as Vec3 | undefined)?.z);

        if (mx === null || my === null || mz === null) {
          errors.push(`第 ${line} 条记录（柱号 ${rawId}）：实测X / 实测Y / 实测Z 必须为有效数字(mm)。`);
          return;
        }

        const dxVal = item['设计X'] ?? item.designX ?? (item.designPos as Vec3 | undefined)?.x;
        const dyVal = item['设计Y'] ?? item.designY ?? (item.designPos as Vec3 | undefined)?.y;
        const dzVal = item['设计Z'] ?? item.designZ ?? (item.designPos as Vec3 | undefined)?.z;

        const dx = dxVal !== undefined && dxVal !== '' ? parseNumberStrict(dxVal) : undefined;
        const dy = dyVal !== undefined && dyVal !== '' ? parseNumberStrict(dyVal) : undefined;
        const dz = dzVal !== undefined && dzVal !== '' ? parseNumberStrict(dzVal) : undefined;

        if (dx === null || dy === null || dz === null) {
          errors.push(`第 ${line} 条记录（柱号 ${rawId}）：设计坐标存在非数字内容。`);
          return;
        }

        rows.push({
          columnId: rawId as ColumnId,
          designX: dx,
          designY: dy,
          designZ: dz,
          measuredX: mx,
          measuredY: my,
          measuredZ: mz,
          verifyStatus: item['核对状态'] !== undefined ? String(item['核对状态']) : item.verifyStatus !== undefined ? String(item.verifyStatus) : undefined,
          notes: item['现场备注'] !== undefined ? String(item['现场备注']) : item.notes !== undefined ? String(item.notes) : undefined,
        });
      });

      return { valid: errors.length === 0 && rows.length > 0, errors, rows };
    } catch {
      return { valid: false, errors: ['JSON 语法解析失败，请检查括号、逗号与引号格式。'], rows: [] };
    }
  }

  const lines = trimmed
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      valid: false,
      errors: ['CSV 至少需要包含 1 行表头和 1 行柱位实测数据。'],
      rows: [],
    };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ',';
  const headers = lines[0].split(delimiter).map((h) => h.trim().replace(/^"|"$/g, ''));

  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.some((a) => h.toLowerCase() === a.toLowerCase()));

  const idxId = findCol(['柱号', '柱位', 'columnid', 'id', 'col']);
  const idxDX = findCol(['设计X', 'designx', '设计x(mm)']);
  const idxDY = findCol(['设计Y', 'designy', '设计y(mm)']);
  const idxDZ = findCol(['设计Z', 'designz', '设计z(mm)']);
  const idxMX = findCol(['实测X', 'measuredx', '实测x(mm)']);
  const idxMY = findCol(['实测Y', 'measuredy', '实测y(mm)']);
  const idxMZ = findCol(['实测Z', 'measuredz', '实测z(mm)']);
  const idxStatus = findCol(['核对状态', '状态', 'verifystatus', 'status']);
  const idxNotes = findCol(['现场备注', '备注', 'notes', 'remark']);

  const missingCols: string[] = [];
  if (idxId < 0) missingCols.push('柱号');
  if (idxMX < 0) missingCols.push('实测X');
  if (idxMY < 0) missingCols.push('实测Y');
  if (idxMZ < 0) missingCols.push('实测Z');

  if (missingCols.length > 0) {
    return {
      valid: false,
      errors: [`表头缺失必填列：${missingCols.join('、')}。标准表头为：${CSV_TEMPLATE_HEADERS.join(', ')}`],
      rows: [],
    };
  }

  const seenIds = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const cols = lines[i].split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''));
    const rawId = (cols[idxId] ?? '').toUpperCase();

    if (!COLUMN_ID_SET.has(rawId)) {
      errors.push(`第 ${lineNum} 行：非法柱号 "${rawId || '(空)'}"，有效范围为 A1~A7、B1~B7、C1~C7。`);
      continue;
    }
    if (seenIds.has(rawId)) {
      errors.push(`第 ${lineNum} 行：柱号 ${rawId} 重复出现，请去重后再导入。`);
      continue;
    }
    seenIds.add(rawId);

    const mx = parseNumberStrict(cols[idxMX]);
    const my = parseNumberStrict(cols[idxMY]);
    const mz = parseNumberStrict(cols[idxMZ]);

    if (mx === null || my === null || mz === null) {
      errors.push(`第 ${lineNum} 行（柱号 ${rawId}）：实测坐标包含空值或非数字字符，请检查 实测X/Y/Z。`);
      continue;
    }

    let dx: number | undefined;
    let dy: number | undefined;
    let dz: number | undefined;

    if (idxDX >= 0 && cols[idxDX] !== undefined && cols[idxDX] !== '') {
      const n = parseNumberStrict(cols[idxDX]);
      if (n === null) {
        errors.push(`第 ${lineNum} 行（柱号 ${rawId}）：设计X "${cols[idxDX]}" 不是有效数字。`);
        continue;
      }
      dx = n;
    }
    if (idxDY >= 0 && cols[idxDY] !== undefined && cols[idxDY] !== '') {
      const n = parseNumberStrict(cols[idxDY]);
      if (n === null) {
        errors.push(`第 ${lineNum} 行（柱号 ${rawId}）：设计Y "${cols[idxDY]}" 不是有效数字。`);
        continue;
      }
      dy = n;
    }
    if (idxDZ >= 0 && cols[idxDZ] !== undefined && cols[idxDZ] !== '') {
      const n = parseNumberStrict(cols[idxDZ]);
      if (n === null) {
        errors.push(`第 ${lineNum} 行（柱号 ${rawId}）：设计Z "${cols[idxDZ]}" 不是有效数字。`);
        continue;
      }
      dz = n;
    }

    rows.push({
      columnId: rawId as ColumnId,
      designX: dx,
      designY: dy,
      designZ: dz,
      measuredX: mx,
      measuredY: my,
      measuredZ: mz,
      verifyStatus: idxStatus >= 0 ? cols[idxStatus] : undefined,
      notes: idxNotes >= 0 ? cols[idxNotes] : undefined,
    });
  }

  return {
    valid: errors.length === 0 && rows.length > 0,
    errors,
    rows,
  };
}

export function buildImportDiffPreview(
  currentColumns: ColumnConfig[],
  importedRows: ImportedSurveyRow[]
): ImportDiffRow[] {
  const map = new Map(currentColumns.map((c) => [c.id, c]));
  return importedRows.map((row) => {
    const existing = map.get(row.columnId)!;
    const newDesign: Vec3 = {
      x: row.designX ?? existing.designPos.x,
      y: row.designY ?? existing.designPos.y,
      z: row.designZ ?? existing.designPos.z,
    };
    const newMeasured: Vec3 = {
      x: row.measuredX,
      y: row.measuredY,
      z: row.measuredZ,
    };
    return {
      columnId: row.columnId,
      oldDesign: existing.designPos,
      newDesign,
      oldMeasured: existing.measuredPos,
      newMeasured,
      oldDeviation: calculateDeviation(existing.designPos, existing.measuredPos),
      newDeviation: calculateDeviation(newDesign, newMeasured),
      verifyStatus: row.verifyStatus !== undefined && row.verifyStatus !== '' ? row.verifyStatus : '已实测导入',
      notes: row.notes !== undefined ? row.notes : existing.notes,
    };
  });
}

export function applyPartialSurveyMerge(
  currentColumns: ColumnConfig[],
  diffs: ImportDiffRow[]
): ColumnConfig[] {
  const diffMap = new Map(diffs.map((d) => [d.columnId, d]));
  return currentColumns.map((col) => {
    const patch = diffMap.get(col.id);
    if (!patch) return col;
    return {
      ...col,
      designPos: { ...patch.newDesign },
      measuredPos: { ...patch.newMeasured },
      verifyStatus: patch.verifyStatus,
      notes: patch.notes,
    };
  });
}

export function generateBomCsv(bom: DynamicBomResult): string {
  const lines: string[] = [
    'WIN_CROWN 21柱位钢结构3D拼装动态BOM清单（FOR DISCUSSION ONLY · 待核实暂估规格与估算重量）',
    `整栋估算总重,${bom.totalWeightKg} kg (${(bom.totalWeightKg / 1000).toFixed(3)} t)`,
    `工厂预制焊接件小计,${bom.factoryWeldedTotal} 件,${bom.factoryWeldedWeightKg} kg`,
    `现场螺栓安装件小计,${bom.fieldBoltedTotal} 件,${bom.fieldBoltedWeightKg} kg`,
    '',
    '一、整栋8项核心零件汇总',
    '零件项,数量,单位,估算重量(kg)',
    `柱脚底板 (BP),${bom.coreEight.basePlates},块,${bom.categoryWeightsKg.BP}`,
    `加劲肋 (ST),${bom.coreEight.stiffeners},块,${bom.categoryWeightsKg.ST}`,
    `连接板 (CP),${bom.coreEight.connectionPlates},块,${bom.categoryWeightsKg.CP}`,
    `端板及拼接板 (EP+SP),${bom.coreEight.endAndSplicePlates},块,${(bom.categoryWeightsKg.EP + bom.categoryWeightsKg.SP).toFixed(1)}`,
    `高强螺栓 (HB),${bom.coreEight.highStrengthBolts},套,${bom.categoryWeightsKg.HB}`,
    `螺母 (NT),${bom.coreEight.nuts},个,${bom.categoryWeightsKg.NT}`,
    `垫片 (WS),${bom.coreEight.washers},片,${bom.categoryWeightsKg.WS}`,
    `地脚螺栓 (AB),${bom.coreEight.anchorBolts},根,${bom.categoryWeightsKg.AB}`,
    '',
    '二、21柱位逐柱汇总表',
    '柱号,柱型配置,综合偏差(mm),预警状态,HC(柱),BP(底板),ST(加劲肋),CP(连接板),EP(端板),SP(拼接板),HB(高强螺栓),NT(螺母),WS(垫片),AB(地脚螺栓),小计(件),估算重量(kg)',
  ];

  for (const row of bom.columnRows) {
    lines.push(
      [
        row.columnId,
        row.columnTypeLabel,
        row.deviation.combined,
        row.deviation.shortLabel,
        row.counts.HC,
        row.counts.BP,
        row.counts.ST,
        row.counts.CP,
        row.counts.EP,
        row.counts.SP,
        row.counts.HB,
        row.counts.NT,
        row.counts.WS,
        row.counts.AB,
        row.totalParts,
        row.totalWeightKg,
      ].join(',')
    );
  }

  return '\uFEFF' + lines.join('\n');
}
