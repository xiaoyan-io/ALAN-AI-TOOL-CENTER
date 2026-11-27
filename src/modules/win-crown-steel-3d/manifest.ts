import type { ModuleManifest } from '../../platform/types';
import { WinCrownWorkbench } from './WinCrownWorkbench';

export const winCrownSteel3dManifest: ModuleManifest = {
  id: 'win-crown-steel-3d',
  nameZh: 'WIN_CROWN 21柱位钢结构3D拼装预览',
  nameEn: 'WIN_CROWN 21-Position Steel Structure 3D Assembly Preview',
  category: 'calc',
  version: '1.0.0',
  badgeLabel: 'CALC · 3D BIM',
  summaryZh:
    '21柱位（1~7轴 × A/B/C排）钢结构自动拼装 Three.js 3D 预览、10类统一零件编号动态 BOM 实时计算、实测数据局部合并导入与三色偏差预警工作台。',
  highlights: [
    '21 柱位 F1 短柱轴网与 10 类精细化钢构零件 3D 自动组装',
    '0%~100% 爆炸拆解与 6 视图实时动态 BOM 统计 + CSV 导出',
    '实测 CSV/JSON 严格校验、局部合并保护与三色偏差预警',
    '独立命名空间 Local-First 持久化与历史测量版本回滚',
  ],
  component: WinCrownWorkbench,
};
