export type RowId = 'A' | 'B' | 'C';
export type AxisNum = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type ColumnId =
  | 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7'
  | 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'B7'
  | 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6' | 'C7';

export type ColumnType = 'edge-h' | 'center-heavy-h' | 'pedestal-only';

export type PartCategory =
  | 'HC'
  | 'BP'
  | 'ST'
  | 'CP'
  | 'EP'
  | 'SP'
  | 'HB'
  | 'NT'
  | 'WS'
  | 'AB';

export type AddablePartCategory = 'ST' | 'CP' | 'EP' | 'SP' | 'HB' | 'AB';

export type FabricationType = 'factory-welded' | 'field-bolted';

export type ToleranceLevel = 'normal' | 'warning' | 'alert';

export type InteractionMode = 'view' | 'design';

export type SnapStepMm = 1 | 10 | 50;

export type DrawingViewId =
  | 'workbench-3d'
  | 'ga-board'
  | 'plan-elevation'
  | 'connection-details'
  | 'bom-schedule';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SectionDimensions {
  /** 钢柱总高度 (mm, 待核实暂估值) */
  height: number;
  /** H型钢截面高度 h (mm, 待核实暂估值) */
  depth: number;
  /** H型钢翼缘宽度 b (mm, 待核实暂估值) */
  flangeWidth: number;
  /** 腹板厚度 tw (mm, 待核实暂估值) */
  webThickness: number;
  /** 翼缘厚度 tf (mm, 待核实暂估值) */
  flangeThickness: number;
  /** 柱脚底板长度 L (mm, 待核实暂估值) */
  basePlateLength: number;
  /** 柱脚底板宽度 W (mm, 待核实暂估值) */
  basePlateWidth: number;
  /** 柱脚底板厚度 t (mm, 待核实暂估值) */
  basePlateThickness: number;
  /** 螺栓孔距 / 排距 (mm, 待核实暂估值) */
  boltPitch: number;
}

export interface CustomPartRecord {
  id: string;
  category: AddablePartCategory;
  /** 相对柱脚中心的手动设计初始偏移 (mm) */
  offsetMm: Vec3;
  subRole?: string;
}

export interface ColumnConfig {
  id: ColumnId;
  row: RowId;
  axis: AxisNum;
  columnType: ColumnType;
  dimensions: SectionDimensions;
  /** 设计坐标 (mm): X=1~7轴向, Y=A~C排向, Z=短柱顶设计标高 */
  designPos: Vec3;
  /** 实测坐标 (mm) */
  measuredPos: Vec3;
  verifyStatus: string;
  notes: string;
  /** 手动设计模式下各零件相对默认位置的微调偏移量 (mm, key=partId 如 BP-01, ST-02) */
  partOffsets?: Record<string, Vec3>;
  /** 手动删除的基础零件 partId 列表 */
  deletedPartIds?: string[];
  /** 手动新增的自定义构件列表 */
  customParts?: CustomPartRecord[];
}

export interface ProjectDesignMeta {
  /** 屋面双坡坡度 (%)，例如 5.0 表示 5% (1:20)，待核实暂估值 */
  roofSlopePercent: number;
}

export interface DeviationMetrics {
  dx: number;
  dy: number;
  dz: number;
  horizontal: number;
  vertical: number;
  combined: number;
  level: ToleranceLevel;
  shortLabel: string;
  statusText: string;
  colorHex: string;
}

export interface PartCategoryMeta {
  code: PartCategory;
  nameZh: string;
  nameEn: string;
  fabricationType: FabricationType;
  colorHex: string;
  descriptionZh: string;
}

export interface PartInstance {
  /** 全局唯一零件实例编号，例如 A1-BP-01 */
  uid: string;
  /** 柱内统一零件编号，例如 BP-01, HB-04 */
  partId: string;
  columnId: ColumnId;
  category: PartCategory;
  nameZh: string;
  nameEn: string;
  fabricationType: FabricationType;
  spec: string;
  /** 相对于柱脚中心(F1短柱顶面)的3D局部坐标(米): x=轴向, y=竖向, z=排向（已包含手动微调偏移） */
  localPos: Vec3;
  /** 未加手动微调的基准局部坐标(米) */
  baseLocalPos: Vec3;
  /** 当前应用的手动微调偏移(mm) */
  manualOffsetMm: Vec3;
  /** 欧拉旋转角(弧度) */
  localRot: Vec3;
  /** 尺寸(米): x, y, z */
  size: Vec3;
  /** 爆炸视图位移向量(米) */
  explodeOffset: Vec3;
  /** 子构件用途说明 */
  subRole: string;
  /** 估算单件重量 (kg, 钢材密度 7850 kg/m³) */
  weightKg: number;
  /** 若为手动新增构件则记录对应 customId */
  customRecordId?: string;
  /** 若为螺栓副成员则记录同组 ID 方便联动删除 */
  boltGroupKey?: string;
}

export interface VersionSnapshot {
  id: string;
  timestamp: string;
  label: string;
  source: 'init' | 'manual' | 'import' | 'rollback';
  columns: ColumnConfig[];
  projectMeta?: ProjectDesignMeta;
  stats: {
    erectedCount: number;
    pedestalOnlyCount: number;
    normalCount: number;
    warningCount: number;
    alertCount: number;
    totalParts: number;
    totalWeightKg?: number;
  };
}

export interface ImportedSurveyRow {
  columnId: ColumnId;
  designX?: number;
  designY?: number;
  designZ?: number;
  measuredX: number;
  measuredY: number;
  measuredZ: number;
  verifyStatus?: string;
  notes?: string;
}

export interface ImportDiffRow {
  columnId: ColumnId;
  oldMeasured: Vec3;
  newMeasured: Vec3;
  oldDesign: Vec3;
  newDesign: Vec3;
  oldDeviation: DeviationMetrics;
  newDeviation: DeviationMetrics;
  verifyStatus: string;
  notes: string;
}

export interface ImportValidationResult {
  valid: boolean;
  errors: string[];
  rows: ImportedSurveyRow[];
}

export type ViewMode = 'building' | 'single';

export type BomTabId =
  | 'single-detail'
  | 'all-columns'
  | 'building-summary'
  | 'by-category'
  | 'fab-vs-field'
  | 'install-guide';
