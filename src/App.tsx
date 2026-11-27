/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { getRegisteredModuleById } from './platform/ModuleRegistry';
import { createModuleSDK, getModuleStatus } from './platform/ModuleSDK';
import { PlatformShell } from './platform/PlatformShell';

export default function App() {
  // 默认打开已注册且启用的 WIN_CROWN 21柱位钢结构3D拼装预览工作台；点击“返回底座”即进入 ALAN AI TOOL CENTER 完整 8 页底座
  const [activeModuleId, setActiveModuleId] = useState<string | null>(() =>
    getModuleStatus('win-crown-steel-3d') === 'enabled' ? 'win-crown-steel-3d' : null
  );

  const activeModule = useMemo(
    () => (activeModuleId ? getRegisteredModuleById(activeModuleId) : undefined),
    [activeModuleId]
  );

  const activeSdk = useMemo(
    () => (activeModule ? createModuleSDK(activeModule.id) : null),
    [activeModule]
  );

  if (activeModule && activeSdk) {
    const Workbench = activeModule.component;
    return (
      <Workbench
        sdk={activeSdk}
        onExitToPlatform={() => setActiveModuleId(null)}
      />
    );
  }

  return (
    <PlatformShell
      initialPage="app-library"
      onLaunchModule={(id) => {
        if (getModuleStatus(id) === 'enabled') {
          setActiveModuleId(id);
        }
      }}
    />
  );
}
