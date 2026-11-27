import type { ModuleManifest } from './types';
import { winCrownSteel3dManifest } from '../modules/win-crown-steel-3d/manifest';

/**
 * ALAN AI TOOL CENTER — 模块注册中心 (ModuleRegistry)
 * 采用严格模块隔离架构，所有业务模块仅通过清单注册接入。
 */
export const REGISTERED_MODULES: ModuleManifest[] = [
  winCrownSteel3dManifest,
];

export function getRegisteredModuleById(id: string): ModuleManifest | undefined {
  return REGISTERED_MODULES.find((m) => m.id === id);
}
