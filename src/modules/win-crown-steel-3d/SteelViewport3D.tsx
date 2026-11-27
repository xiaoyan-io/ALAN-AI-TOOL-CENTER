import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Crosshair, Maximize2, Move, RotateCcw } from 'lucide-react';
import type {
  ColumnConfig,
  ColumnId,
  InteractionMode,
  PartCategory,
  PartInstance,
  SnapStepMm,
  Vec3,
  ViewMode,
} from './types';
import {
  AXES,
  GRID_SPACING_X_MM,
  GRID_SPACING_Y_MM,
  ROWS,
  calculateDeviation,
  generateColumnParts,
} from './engineeringEngine';

interface SteelViewport3DProps {
  columns: ColumnConfig[];
  selectedColumnId: ColumnId;
  viewMode: ViewMode;
  interactionMode: InteractionMode;
  snapStepMm: SnapStepMm;
  explodeRatio: number; // 0..1
  visibleCategories: Record<PartCategory, boolean>;
  selectedPartUid: string | null;
  onSelectColumn: (id: ColumnId) => void;
  onSelectPart: (part: PartInstance | null) => void;
  onCommitPartOffset: (columnId: ColumnId, partId: string, offsetMm: Vec3) => void;
}

interface DynamicPartRecord {
  part: PartInstance;
  columnId: ColumnId;
  baseWorldPos: THREE.Vector3;
  explodeVec: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  instanceIndex: number;
}

interface ColumnRenderMeta {
  id: ColumnId;
  worldX: number;
  worldZ: number;
  pedestalTopY: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  heightM: number;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _tmpBox = new THREE.Box3();
const _tmpSize = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();

const INSTANCED_CATS: PartCategory[] = ['ST', 'CP', 'EP', 'SP', 'HB', 'NT', 'WS', 'AB'];

function engToWorldXZ(designXmm: number, designYmm: number): { x: number; z: number } {
  return {
    x: (designXmm - 3 * GRID_SPACING_X_MM) / 1000,
    z: (designYmm - 1 * GRID_SPACING_Y_MM) / 1000,
  };
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createTextBadgeTexture(
  text: string,
  subtext: string | null,
  bgHex: string,
  borderHex: string,
  textHex: string,
  width = 256,
  height = 128
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = bgHex;
  ctx.fillRect(6, 6, width - 12, height - 12);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (subtext) {
    ctx.font = '700 44px "IBM Plex Mono", monospace';
    ctx.fillText(text, width / 2, height * 0.4);
    ctx.fillStyle = '#9FB3AA';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtext, width / 2, height * 0.74);
  } else {
    ctx.font = '700 56px "IBM Plex Mono", monospace';
    ctx.fillText(text, width / 2, height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3B4240';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const shade = 48 + ((i * 29) % 34);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createAxisCircleTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 10, 0, Math.PI * 2);
  ctx.fillStyle = '#101A16';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = '#E6EFEA';
  ctx.font = '700 68px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2 + 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHBeamSegmentGeometry(
  depthZ: number,
  flangeWidthX: number,
  webThickX: number,
  flangeThickZ: number,
  segHeightY: number
): THREE.BufferGeometry {
  const hw = flangeWidthX / 2;
  const hd = depthZ / 2;
  const htw = Math.min(webThickX / 2, hw * 0.45);
  const tf = Math.min(flangeThickZ, hd * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, -hd + tf);
  shape.lineTo(htw, -hd + tf);
  shape.lineTo(htw, hd - tf);
  shape.lineTo(hw, hd - tf);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.lineTo(-hw, hd - tf);
  shape.lineTo(-htw, hd - tf);
  shape.lineTo(-htw, -hd + tf);
  shape.lineTo(-hw, -hd + tf);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: segHeightY,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -segHeightY / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function snapMm(valMm: number, step: SnapStepMm): number {
  return Math.round(valMm / step) * step;
}

export const SteelViewport3D: React.FC<SteelViewport3DProps> = ({
  columns,
  selectedColumnId,
  viewMode,
  interactionMode,
  snapStepMm,
  explodeRatio,
  visibleCategories,
  selectedPartUid,
  onSelectColumn,
  onSelectPart,
  onCommitPartOffset,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredPart, setHoveredPart] = useState<PartInstance | null>(null);
  const [selectedPartDetail, setSelectedPartDetail] = useState<PartInstance | null>(null);

  const propsRef = useRef({
    columns,
    selectedColumnId,
    viewMode,
    interactionMode,
    snapStepMm,
    explodeRatio,
    visibleCategories,
    selectedPartUid,
    onSelectColumn,
    onSelectPart,
    onCommitPartOffset,
  });
  propsRef.current = {
    columns,
    selectedColumnId,
    viewMode,
    interactionMode,
    snapStepMm,
    explodeRatio,
    visibleCategories,
    selectedPartUid,
    onSelectColumn,
    onSelectPart,
    onCommitPartOffset,
  };

  const engineRef = useRef<{
    rebuildScene: () => void;
    focusCamera: (mode: ViewMode, colId: ColumnId, immediate?: boolean) => void;
    requestRender: () => void;
    setTargetExplode: (val: number) => void;
    syncSelectionAndGizmo: () => void;
  } | null>(null);

  useEffect(() => {
    if (!selectedPartUid) {
      setSelectedPartDetail(null);
    } else {
      const col = columns.find((c) => selectedPartUid.startsWith(`${c.id}-`));
      if (col) {
        const found = generateColumnParts(col).find((p) => p.uid === selectedPartUid) ?? null;
        setSelectedPartDetail(found);
      }
    }
    engineRef.current?.syncSelectionAndGizmo();
  }, [selectedPartUid, columns, interactionMode, snapStepMm]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('当前浏览器环境暂不支持 WebGL 3D 渲染，请启用硬件加速或切换现代浏览器。');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x0b1210, 1);

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 260);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1210);
    scene.fog = new THREE.FogExp2(0x0b1210, 0.0068);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.08, 260);
    camera.position.set(24, 18, 24);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 0.8;
    controls.maxDistance = 85;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 2.8, 0);

    // 3D TransformControls Gizmo for Manual Design Mode
    const gizmoProxy = new THREE.Object3D();
    scene.add(gizmoProxy);
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setMode('translate');
    transformControls.setSpace('world');
    transformControls.setSize(0.85);
    const gizmoHelper = transformControls.getHelper();
    scene.add(gizmoHelper);

    const hemiLight = new THREE.HemisphereLight(0xd2ede4, 0x16221e, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
    keyLight.position.set(22, 34, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 24;
    keyLight.shadow.camera.bottom = -24;
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 95;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x52c4a8, 0.72);
    rimLight.position.set(-24, 16, -20);
    scene.add(rimLight);

    // Architectural Ground Plane & Axis Grid
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const groundY = -0.65;

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x0d1613,
      roughness: 0.92,
      metalness: 0.06,
    });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(140, 110), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = groundY;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const gridGroup = new THREE.Group();
    gridGroup.position.y = groundY + 0.015;
    scene.add(gridGroup);

    const axisLineMat = new THREE.LineBasicMaterial({
      color: 0x26443a,
      transparent: true,
      opacity: 0.85,
    });
    const subLineMat = new THREE.LineBasicMaterial({
      color: 0x162822,
      transparent: true,
      opacity: 0.65,
    });

    const minX = -18;
    const maxX = 18;
    const minZ = -8;
    const maxZ = 8;
    const padX = 4.2;
    const padZ = 4.2;

    const subPts: number[] = [];
    for (let x = minX - 4; x <= maxX + 4; x += 2) {
      subPts.push(x, 0, minZ - 4, x, 0, maxZ + 4);
    }
    for (let z = minZ - 4; z <= maxZ + 4; z += 2) {
      subPts.push(minX - 4, 0, z, maxX + 4, 0, z);
    }
    const subGeo = new THREE.BufferGeometry();
    subGeo.setAttribute('position', new THREE.Float32BufferAttribute(subPts, 3));
    gridGroup.add(new THREE.LineSegments(subGeo, subLineMat));

    const mainPts: number[] = [];
    const disposableTextures: THREE.Texture[] = [];
    const disposableStaticGeos: THREE.BufferGeometry[] = [subGeo];
    const disposableStaticMats: THREE.Material[] = [groundMat, axisLineMat, subLineMat];

    const badgeGeo = new THREE.PlaneGeometry(1.45, 1.45);
    disposableStaticGeos.push(badgeGeo);

    AXES.forEach((axis) => {
      const { x } = engToWorldXZ((axis - 1) * GRID_SPACING_X_MM, 0);
      mainPts.push(x, 0.005, minZ - padZ, x, 0.005, maxZ + padZ);

      const tex = createAxisCircleTexture(String(axis), '#10B981');
      tex.anisotropy = maxAniso;
      disposableTextures.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposableStaticMats.push(mat);

      for (const zPos of [minZ - padZ - 1.0, maxZ + padZ + 1.0]) {
        const marker = new THREE.Mesh(badgeGeo, mat);
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(x, 0.02, zPos);
        gridGroup.add(marker);
      }
    });

    ROWS.forEach((row, rIdx) => {
      const { z } = engToWorldXZ(0, rIdx * GRID_SPACING_Y_MM);
      mainPts.push(minX - padX, 0.005, z, maxX + padX, 0.005, z);

      const tex = createAxisCircleTexture(row, '#F59E0B');
      tex.anisotropy = maxAniso;
      disposableTextures.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposableStaticMats.push(mat);

      for (const xPos of [minX - padX - 1.0, maxX + padX + 1.0]) {
        const marker = new THREE.Mesh(badgeGeo, mat);
        marker.rotation.x = -Math.PI / 2;
        marker.position.set(xPos, 0.02, z);
        gridGroup.add(marker);
      }
    });

    const mainAxisGeo = new THREE.BufferGeometry();
    mainAxisGeo.setAttribute('position', new THREE.Float32BufferAttribute(mainPts, 3));
    disposableStaticGeos.push(mainAxisGeo);
    gridGroup.add(new THREE.LineSegments(mainAxisGeo, axisLineMat));

    const concreteTex = createConcreteTexture();
    concreteTex.anisotropy = maxAniso;
    disposableTextures.push(concreteTex);

    const concreteMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      color: 0x6b7773,
      roughness: 0.88,
      metalness: 0.05,
    });
    const steelColumnMat = new THREE.MeshStandardMaterial({
      color: 0x5c746e,
      metalness: 0.72,
      roughness: 0.36,
    });
    const steelColumnSelectedMat = new THREE.MeshStandardMaterial({
      color: 0x739890,
      metalness: 0.76,
      roughness: 0.28,
      emissive: 0x0b2a22,
      emissiveIntensity: 0.65,
    });
    const toleranceMats: Record<'normal' | 'warning' | 'alert', THREE.MeshStandardMaterial> = {
      normal: new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.55,
        roughness: 0.34,
        emissive: 0x064e3b,
        emissiveIntensity: 0.45,
      }),
      warning: new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.55,
        roughness: 0.34,
        emissive: 0x78350f,
        emissiveIntensity: 0.5,
      }),
      alert: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        metalness: 0.55,
        roughness: 0.34,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.6,
      }),
    };

    const instancedGeos: Record<PartCategory, THREE.BufferGeometry> = {
      HC: new THREE.BoxGeometry(1, 1, 1),
      BP: new THREE.BoxGeometry(1, 1, 1),
      ST: new THREE.BoxGeometry(1, 1, 1),
      CP: new THREE.BoxGeometry(1, 1, 1),
      EP: new THREE.BoxGeometry(1, 1, 1),
      SP: new THREE.BoxGeometry(1, 1, 1),
      HB: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
      NT: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
      WS: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
      AB: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
    };

    const instancedMats: Record<PartCategory, THREE.MeshStandardMaterial> = {
      HC: steelColumnMat,
      BP: toleranceMats.normal,
      ST: new THREE.MeshStandardMaterial({ color: 0x4b8078, metalness: 0.76, roughness: 0.34 }),
      CP: new THREE.MeshStandardMaterial({ color: 0x5c8c9c, metalness: 0.74, roughness: 0.35 }),
      EP: new THREE.MeshStandardMaterial({ color: 0x3b9b8e, metalness: 0.78, roughness: 0.3 }),
      SP: new THREE.MeshStandardMaterial({ color: 0x8ea9a2, metalness: 0.82, roughness: 0.28 }),
      HB: new THREE.MeshStandardMaterial({ color: 0xd4a853, metalness: 0.88, roughness: 0.22 }),
      NT: new THREE.MeshStandardMaterial({ color: 0xc29540, metalness: 0.86, roughness: 0.25 }),
      WS: new THREE.MeshStandardMaterial({ color: 0xb7cac4, metalness: 0.85, roughness: 0.24 }),
      AB: new THREE.MeshStandardMaterial({ color: 0xe07a5f, metalness: 0.82, roughness: 0.28 }),
    };

    const pedestalGeo = new THREE.BoxGeometry(0.92, 0.65, 0.74);
    const pedestalCollarGeo = new THREE.BoxGeometry(0.98, 0.045, 0.8);
    const f1LabelGeo = new THREE.PlaneGeometry(1.15, 0.56);
    const crosshairMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7 });
    const crosshairPts = new Float32Array([-0.42, 0.008, 0, 0.42, 0.008, 0, 0, 0.008, -0.35, 0, 0.008, 0.35]);
    const crosshairGeo = new THREE.BufferGeometry();
    crosshairGeo.setAttribute('position', new THREE.BufferAttribute(crosshairPts, 3));

    const highlightGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const highlightMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
    const highlightBox = new THREE.LineSegments(highlightGeo, highlightMat);
    highlightBox.visible = false;
    highlightBox.renderOrder = 20;
    scene.add(highlightBox);

    const dynamicRoot = new THREE.Group();
    scene.add(dynamicRoot);

    let dynamicDisposables: Array<{ dispose: () => void }> = [];
    let clickableObjects: THREE.Object3D[] = [];
    let instancedMeshes: Partial<Record<PartCategory, THREE.InstancedMesh>> = {};
    let instancedRecords: Partial<Record<PartCategory, DynamicPartRecord[]>> = {};
    let hcMeshRecords: Array<{
      meshLower: THREE.Mesh;
      meshUpper: THREE.Mesh;
      part: PartInstance;
      baseLowerPos: THREE.Vector3;
      baseUpperPos: THREE.Vector3;
    }> = [];
    let bpMeshRecords: Array<{
      mesh: THREE.Mesh;
      part: PartInstance;
      basePos: THREE.Vector3;
      explodeVec: THREE.Vector3;
    }> = [];
    const columnMetaMap = new Map<ColumnId, ColumnRenderMeta>();

    let currentExplode = propsRef.current.explodeRatio;
    let targetExplode = propsRef.current.explodeRatio;
    let camTransitionActive = false;
    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3();

    // Gizmo drag tracking state
    let isGizmoDragging = false;
    let suppressNextPointerUp = false;
    let activeGizmoPart: PartInstance | null = null;
    const dragStartProxyPos = new THREE.Vector3();
    let dragStartOffsetMm: Vec3 = { x: 0, y: 0, z: 0 };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function clearDynamicRoot() {
      while (dynamicRoot.children.length > 0) {
        dynamicRoot.remove(dynamicRoot.children[0]);
      }
      dynamicDisposables.forEach((d) => d.dispose());
      dynamicDisposables = [];
      clickableObjects = [];
      instancedMeshes = {};
      instancedRecords = {};
      hcMeshRecords = [];
      bpMeshRecords = [];
      columnMetaMap.clear();
    }

    function applyExplodeTransforms(ratio: number) {
      for (const rec of hcMeshRecords) {
        rec.meshLower.position.copy(rec.baseLowerPos);
        rec.meshUpper.position.set(
          rec.baseUpperPos.x,
          rec.baseUpperPos.y + ratio * 0.72,
          rec.baseUpperPos.z
        );
      }

      for (const rec of bpMeshRecords) {
        rec.mesh.position.set(
          rec.basePos.x + rec.explodeVec.x * ratio,
          rec.basePos.y + rec.explodeVec.y * ratio,
          rec.basePos.z + rec.explodeVec.z * ratio
        );
      }

      for (const cat of INSTANCED_CATS) {
        const mesh = instancedMeshes[cat];
        const recs = instancedRecords[cat];
        if (!mesh || !recs) continue;
        for (let i = 0; i < recs.length; i += 1) {
          const r = recs[i];
          _pos.set(
            r.baseWorldPos.x + r.explodeVec.x * ratio,
            r.baseWorldPos.y + r.explodeVec.y * ratio,
            r.baseWorldPos.z + r.explodeVec.z * ratio
          );
          _mat4.compose(_pos, r.quat, r.scale);
          mesh.setMatrixAt(i, _mat4);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }

      if (!isGizmoDragging) {
        syncSelectionAndGizmo();
      }
    }

    function findPartWorldPosition(uid: string): {
      part: PartInstance;
      worldPos: THREE.Vector3;
      size: THREE.Vector3;
      quat: THREE.Quaternion;
    } | null {
      const hc = hcMeshRecords.find((r) => r.part.uid === uid);
      if (hc) {
        _tmpBox.setFromObject(hc.meshLower);
        _tmpBox.expandByObject(hc.meshUpper);
        _tmpBox.getSize(_tmpSize);
        _tmpBox.getCenter(_tmpCenter);
        return {
          part: hc.part,
          worldPos: _tmpCenter.clone(),
          size: _tmpSize.clone(),
          quat: new THREE.Quaternion(),
        };
      }

      const bp = bpMeshRecords.find((r) => r.part.uid === uid);
      if (bp) {
        return {
          part: bp.part,
          worldPos: bp.mesh.position.clone(),
          size: new THREE.Vector3(bp.part.size.x, bp.part.size.y, bp.part.size.z),
          quat: new THREE.Quaternion(),
        };
      }

      for (const cat of INSTANCED_CATS) {
        const recs = instancedRecords[cat];
        if (!recs) continue;
        const found = recs.find((r) => r.part.uid === uid);
        if (found) {
          return {
            part: found.part,
            worldPos: new THREE.Vector3(
              found.baseWorldPos.x + found.explodeVec.x * currentExplode,
              found.baseWorldPos.y + found.explodeVec.y * currentExplode,
              found.baseWorldPos.z + found.explodeVec.z * currentExplode
            ),
            size: new THREE.Vector3(
              Math.max(found.scale.x, 0.04),
              Math.max(found.scale.y, 0.04),
              Math.max(found.scale.z, 0.04)
            ),
            quat: found.quat.clone(),
          };
        }
      }
      return null;
    }

    function syncSelectionAndGizmo() {
      const { selectedPartUid: uid, interactionMode: iMode, snapStepMm: snap } = propsRef.current;
      transformControls.setTranslationSnap(snap / 1000);

      if (!uid) {
        highlightBox.visible = false;
        activeGizmoPart = null;
        transformControls.detach();
        return;
      }

      const hit = findPartWorldPosition(uid);
      if (!hit) {
        highlightBox.visible = false;
        activeGizmoPart = null;
        transformControls.detach();
        return;
      }

      highlightBox.position.copy(hit.worldPos);
      highlightBox.quaternion.copy(hit.quat);
      highlightBox.scale.set(hit.size.x + 0.04, hit.size.y + 0.04, hit.size.z + 0.04);
      highlightBox.visible = true;

      if (iMode === 'design') {
        activeGizmoPart = hit.part;
        if (!isGizmoDragging) {
          gizmoProxy.position.copy(hit.worldPos);
          gizmoProxy.rotation.set(0, 0, 0);
          transformControls.attach(gizmoProxy);
        }
      } else {
        activeGizmoPart = null;
        transformControls.detach();
      }
    }

    // Live drag preview & commit on TransformControls events
    const onGizmoDraggingChanged = (event: { value: unknown }) => {
      const dragging = Boolean(event.value);
      controls.enabled = !dragging;
      isGizmoDragging = dragging;

      if (dragging && activeGizmoPart) {
        dragStartProxyPos.copy(gizmoProxy.position);
        dragStartOffsetMm = { ...activeGizmoPart.manualOffsetMm };
      } else if (!dragging && activeGizmoPart) {
        suppressNextPointerUp = true;
        window.setTimeout(() => {
          suppressNextPointerUp = false;
        }, 60);

        const step = propsRef.current.snapStepMm;
        const deltaXmm = (gizmoProxy.position.x - dragStartProxyPos.x) * 1000;
        const deltaYmm = (gizmoProxy.position.y - dragStartProxyPos.y) * 1000;
        const deltaZmm = (gizmoProxy.position.z - dragStartProxyPos.z) * 1000;

        const nextOffset: Vec3 = {
          x: snapMm(dragStartOffsetMm.x + deltaXmm, step),
          y: snapMm(dragStartOffsetMm.y + deltaYmm, step),
          z: snapMm(dragStartOffsetMm.z + deltaZmm, step),
        };
        propsRef.current.onCommitPartOffset(
          activeGizmoPart.columnId,
          activeGizmoPart.partId,
          nextOffset
        );
      }
      requestRender();
    };

    const onGizmoObjectChange = () => {
      if (!isGizmoDragging || !activeGizmoPart) return;
      const dx = gizmoProxy.position.x - dragStartProxyPos.x;
      const dy = gizmoProxy.position.y - dragStartProxyPos.y;
      const dz = gizmoProxy.position.z - dragStartProxyPos.z;

      // Move visual mesh live while dragging
      const uid = activeGizmoPart.uid;
      const hc = hcMeshRecords.find((r) => r.part.uid === uid);
      if (hc) {
        hc.meshLower.position.set(
          hc.baseLowerPos.x + dx,
          hc.baseLowerPos.y + dy,
          hc.baseLowerPos.z + dz
        );
        hc.meshUpper.position.set(
          hc.baseUpperPos.x + dx,
          hc.baseUpperPos.y + currentExplode * 0.72 + dy,
          hc.baseUpperPos.z + dz
        );
      } else {
        const bp = bpMeshRecords.find((r) => r.part.uid === uid);
        if (bp) {
          bp.mesh.position.set(
            bp.basePos.x + bp.explodeVec.x * currentExplode + dx,
            bp.basePos.y + bp.explodeVec.y * currentExplode + dy,
            bp.basePos.z + bp.explodeVec.z * currentExplode + dz
          );
        } else {
          const cat = activeGizmoPart.category;
          const recs = instancedRecords[cat];
          const mesh = instancedMeshes[cat];
          const found = recs?.find((r) => r.part.uid === uid);
          if (found && mesh) {
            _pos.set(
              found.baseWorldPos.x + found.explodeVec.x * currentExplode + dx,
              found.baseWorldPos.y + found.explodeVec.y * currentExplode + dy,
              found.baseWorldPos.z + found.explodeVec.z * currentExplode + dz
            );
            _mat4.compose(_pos, found.quat, found.scale);
            mesh.setMatrixAt(found.instanceIndex, _mat4);
            mesh.instanceMatrix.needsUpdate = true;
          }
        }
      }

      highlightBox.position.copy(gizmoProxy.position);
      requestRender();
    };

    transformControls.addEventListener('dragging-changed', onGizmoDraggingChanged);
    transformControls.addEventListener('objectChange', onGizmoObjectChange);
    transformControls.addEventListener('change', () => requestRender());

    function rebuildScene() {
      clearDynamicRoot();
      const {
        columns: cols,
        selectedColumnId: selColId,
        viewMode: mode,
        visibleCategories: visCats,
      } = propsRef.current;

      const tempInstancedBuckets: Record<PartCategory, DynamicPartRecord[]> = {
        HC: [], BP: [], ST: [], CP: [], EP: [], SP: [], HB: [], NT: [], WS: [], AB: [],
      };

      for (const col of cols) {
        const { x: wx, z: wz } = engToWorldXZ(col.designPos.x, col.designPos.y);
        const dev = calculateDeviation(col.designPos, col.measuredPos);
        const isSelectedCol = col.id === selColId;
        const isIsolatedOut = mode === 'single' && !isSelectedCol;

        const offsetX = dev.dx / 1000;
        const offsetZ = dev.dy / 1000;
        const offsetY = dev.dz / 1000;

        columnMetaMap.set(col.id, {
          id: col.id,
          worldX: wx,
          worldZ: wz,
          pedestalTopY: 0,
          offsetX,
          offsetY,
          offsetZ,
          heightM: col.dimensions.height / 1000,
        });

        const pedGroup = new THREE.Group();
        pedGroup.position.set(wx, 0, wz);
        if (isIsolatedOut) {
          pedGroup.visible = false;
        }
        dynamicRoot.add(pedGroup);

        const pedMesh = new THREE.Mesh(pedestalGeo, concreteMat);
        pedMesh.position.y = -0.325;
        pedMesh.castShadow = !isSoftwareGl;
        pedMesh.receiveShadow = true;
        pedMesh.userData = { columnId: col.id, isPedestal: true };
        pedGroup.add(pedMesh);
        if (!isIsolatedOut) clickableObjects.push(pedMesh);

        const collarMesh = new THREE.Mesh(pedestalCollarGeo, toleranceMats[dev.level]);
        collarMesh.position.y = -0.0225;
        collarMesh.userData = { columnId: col.id, isPedestal: true };
        pedGroup.add(collarMesh);

        const crosshair = new THREE.LineSegments(crosshairGeo, crosshairMat);
        pedGroup.add(crosshair);

        const labelTex = createTextBadgeTexture(
          col.id,
          col.columnType === 'pedestal-only' ? 'F1·仅短柱' : `F1 · Δ${dev.combined}mm`,
          isSelectedCol ? '#132A22' : '#0E1714',
          dev.colorHex,
          isSelectedCol ? '#6EE7B7' : '#E6EFEA'
        );
        labelTex.anisotropy = maxAniso;
        dynamicDisposables.push(labelTex);
        const labelMat = new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        dynamicDisposables.push(labelMat);
        const labelPlane = new THREE.Mesh(f1LabelGeo, labelMat);
        labelPlane.rotation.x = -Math.PI / 2;
        labelPlane.position.set(0, groundY + 0.03, 0.78);
        pedGroup.add(labelPlane);

        if (isIsolatedOut) {
          continue;
        }

        const parts = generateColumnParts(col);
        for (const part of parts) {
          if (!visCats[part.category]) continue;

          const baseWorldX = wx + offsetX + part.localPos.x;
          const baseWorldY = offsetY + part.localPos.y;
          const baseWorldZ = wz + offsetZ + part.localPos.z;

          if (part.category === 'HC') {
            const d = col.dimensions;
            const totalH = d.height / 1000;
            const halfH = totalH / 2 - 0.004;
            const bpT = d.basePlateThickness / 1000;
            const mox = part.manualOffsetMm.x / 1000;
            const moy = part.manualOffsetMm.y / 1000;
            const moz = part.manualOffsetMm.z / 1000;

            const segGeo = createHBeamSegmentGeometry(
              d.depth / 1000,
              d.flangeWidth / 1000,
              d.webThickness / 1000,
              d.flangeThickness / 1000,
              halfH
            );
            dynamicDisposables.push(segGeo);

            const colMat = isSelectedCol ? steelColumnSelectedMat : steelColumnMat;

            const meshLower = new THREE.Mesh(segGeo, colMat);
            const baseLowerPos = new THREE.Vector3(
              wx + offsetX + mox,
              offsetY + bpT + halfH / 2 + moy,
              wz + offsetZ + moz
            );
            meshLower.position.copy(baseLowerPos);
            meshLower.castShadow = !isSoftwareGl;
            meshLower.receiveShadow = true;
            meshLower.userData = { part, columnId: col.id };
            dynamicRoot.add(meshLower);
            clickableObjects.push(meshLower);

            const meshUpper = new THREE.Mesh(segGeo, colMat);
            const baseUpperPos = new THREE.Vector3(
              wx + offsetX + mox,
              offsetY + bpT + halfH + 0.008 + halfH / 2 + moy,
              wz + offsetZ + moz
            );
            meshUpper.position.copy(baseUpperPos);
            meshUpper.castShadow = !isSoftwareGl;
            meshUpper.receiveShadow = true;
            meshUpper.userData = { part, columnId: col.id };
            dynamicRoot.add(meshUpper);
            clickableObjects.push(meshUpper);

            hcMeshRecords.push({
              meshLower,
              meshUpper,
              part,
              baseLowerPos,
              baseUpperPos,
            });
          } else if (part.category === 'BP') {
            const bpGeo = new THREE.BoxGeometry(part.size.x, part.size.y, part.size.z);
            dynamicDisposables.push(bpGeo);

            const bpMesh = new THREE.Mesh(bpGeo, toleranceMats[dev.level]);
            const basePos = new THREE.Vector3(baseWorldX, baseWorldY, baseWorldZ);
            bpMesh.position.copy(basePos);
            bpMesh.castShadow = !isSoftwareGl;
            bpMesh.receiveShadow = true;
            bpMesh.userData = { part, columnId: col.id };
            dynamicRoot.add(bpMesh);
            clickableObjects.push(bpMesh);

            bpMeshRecords.push({
              mesh: bpMesh,
              part,
              basePos,
              explodeVec: new THREE.Vector3(
                part.explodeOffset.x,
                part.explodeOffset.y,
                part.explodeOffset.z
              ),
            });
          } else {
            _euler.set(part.localRot.x, part.localRot.y, part.localRot.z);
            const q = new THREE.Quaternion().setFromEuler(_euler);
            const bucket = tempInstancedBuckets[part.category];
            bucket.push({
              part,
              columnId: col.id,
              baseWorldPos: new THREE.Vector3(baseWorldX, baseWorldY, baseWorldZ),
              explodeVec: new THREE.Vector3(
                part.explodeOffset.x,
                part.explodeOffset.y,
                part.explodeOffset.z
              ),
              quat: q,
              scale: new THREE.Vector3(part.size.x, part.size.y, part.size.z),
              instanceIndex: bucket.length,
            });
          }
        }
      }

      for (const cat of INSTANCED_CATS) {
        const bucket = tempInstancedBuckets[cat];
        if (bucket.length === 0) continue;
        const iMesh = new THREE.InstancedMesh(instancedGeos[cat], instancedMats[cat], bucket.length);
        iMesh.frustumCulled = false;
        iMesh.castShadow = !isSoftwareGl && (cat === 'EP' || cat === 'SP' || cat === 'ST');
        iMesh.receiveShadow = true;
        iMesh.userData = { instancedCategory: cat };
        dynamicRoot.add(iMesh);
        clickableObjects.push(iMesh);
        instancedMeshes[cat] = iMesh;
        instancedRecords[cat] = bucket;
      }

      applyExplodeTransforms(currentExplode);
      syncSelectionAndGizmo();
      requestRender();
    }

    function focusCamera(mode: ViewMode, colId: ColumnId, immediate = false) {
      if (mode === 'building') {
        camTargetLook.set(0, 2.6, 0);
        camTargetPos.set(25, 17, 25);
      } else {
        const meta = columnMetaMap.get(colId);
        const wx = meta?.worldX ?? 0;
        const wz = meta?.worldZ ?? 0;
        const h = meta?.heightM ?? 6.4;
        camTargetLook.set(wx, h * 0.42, wz);
        camTargetPos.set(wx + 4.4, h * 0.56, wz + 5.2);
      }

      if (immediate) {
        camera.position.copy(camTargetPos);
        controls.target.copy(camTargetLook);
        controls.update();
        camTransitionActive = false;
      } else {
        camTransitionActive = true;
      }
      requestRender();
    }

    const onControlStart = () => {
      camTransitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;

        let needsFollowUp = false;

        if (Math.abs(currentExplode - targetExplode) > 0.0015) {
          currentExplode = isSoftwareGl
            ? targetExplode
            : THREE.MathUtils.damp(currentExplode, targetExplode, 9, dt);
          if (Math.abs(currentExplode - targetExplode) <= 0.002) {
            currentExplode = targetExplode;
          } else {
            needsFollowUp = true;
          }
          applyExplodeTransforms(currentExplode);
        }

        if (camTransitionActive) {
          if (isSoftwareGl) {
            camera.position.copy(camTargetPos);
            controls.target.copy(camTargetLook);
            camTransitionActive = false;
          } else {
            const factor = 1 - Math.exp(-7 * dt);
            camera.position.lerp(camTargetPos, factor);
            controls.target.lerp(camTargetLook, factor);
            if (
              camera.position.distanceTo(camTargetPos) < 0.04 &&
              controls.target.distanceTo(camTargetLook) < 0.04
            ) {
              camera.position.copy(camTargetPos);
              controls.target.copy(camTargetLook);
              camTransitionActive = false;
            } else {
              needsFollowUp = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsFollowUp) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTs = 0;

    function pickAtClientXY(clientX: number, clientY: number): {
      part: PartInstance | null;
      columnId: ColumnId | null;
    } {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return { part: null, columnId: null };
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickableObjects, false);
      if (hits.length === 0) return { part: null, columnId: null };

      const hit = hits[0];
      const obj = hit.object;

      if (obj instanceof THREE.InstancedMesh && hit.instanceId !== undefined) {
        const cat = obj.userData.instancedCategory as PartCategory | undefined;
        if (cat) {
          const rec = instancedRecords[cat]?.[hit.instanceId];
          if (rec) return { part: rec.part, columnId: rec.columnId };
        }
      }

      if (obj.userData?.part) {
        return {
          part: obj.userData.part as PartInstance,
          columnId: obj.userData.columnId as ColumnId,
        };
      }

      if (obj.userData?.columnId) {
        return {
          part: null,
          columnId: obj.userData.columnId as ColumnId,
        };
      }

      return { part: null, columnId: null };
    }

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isGizmoDragging || suppressNextPointerUp) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const result = pickAtClientXY(e.clientX, e.clientY);
      if (result.part) {
        propsRef.current.onSelectColumn(result.part.columnId);
        propsRef.current.onSelectPart(result.part);
        setSelectedPartDetail(result.part);
      } else if (result.columnId) {
        propsRef.current.onSelectColumn(result.columnId);
        propsRef.current.onSelectPart(null);
        setSelectedPartDetail(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || isGizmoDragging) return;
      const now = performance.now();
      if (now - lastHoverTs < 65) return;
      lastHoverTs = now;
      const result = pickAtClientXY(e.clientX, e.clientY);
      renderer.domElement.style.cursor = result.part || result.columnId ? 'pointer' : 'grab';
      setHoveredPart(result.part);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL 上下文暂时中断，正在等待自动恢复...');
    };
    const onContextRestored = () => {
      setWebglError(null);
      rebuildScene();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 200);
      const h = Math.max(Math.floor(entry.contentRect.height), 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    engineRef.current = {
      rebuildScene,
      focusCamera,
      requestRender,
      setTargetExplode: (val: number) => {
        targetExplode = val;
        requestRender();
      },
      syncSelectionAndGizmo: () => {
        syncSelectionAndGizmo();
        requestRender();
      },
    };

    rebuildScene();
    focusCamera(propsRef.current.viewMode, propsRef.current.selectedColumnId, true);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      transformControls.removeEventListener('dragging-changed', onGizmoDraggingChanged);
      transformControls.removeEventListener('objectChange', onGizmoObjectChange);
      transformControls.detach();
      transformControls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      clearDynamicRoot();
      envRT.dispose();
      disposableTextures.forEach((t) => t.dispose());
      disposableStaticGeos.forEach((g) => g.dispose());
      disposableStaticMats.forEach((m) => m.dispose());
      Object.values(instancedGeos).forEach((g) => g.dispose());
      Object.values(instancedMats).forEach((m) => m.dispose());
      concreteMat.dispose();
      steelColumnSelectedMat.dispose();
      Object.values(toleranceMats).forEach((m) => m.dispose());
      pedestalGeo.dispose();
      pedestalCollarGeo.dispose();
      f1LabelGeo.dispose();
      crosshairGeo.dispose();
      crosshairMat.dispose();
      highlightGeo.dispose();
      highlightMat.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.rebuildScene();
  }, [columns, selectedColumnId, viewMode, visibleCategories]);

  useEffect(() => {
    engineRef.current?.focusCamera(viewMode, selectedColumnId, false);
  }, [viewMode, selectedColumnId]);

  useEffect(() => {
    engineRef.current?.setTargetExplode(explodeRatio);
  }, [explodeRatio]);

  const activePart = hoveredPart ?? selectedPartDetail;
  const activeCol = columns.find((c) => c.id === (activePart?.columnId ?? selectedColumnId));
  const activeDev = activeCol ? calculateDeviation(activeCol.designPos, activeCol.measuredPos) : null;

  return (
    <div className="relative w-full h-full bg-[#0B1210] overflow-hidden select-none">
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1210]/95 p-6 z-20">
          <div className="max-w-md border border-[#1E2E28] bg-[#111916] p-5 text-sm text-[#D6E4DD]">
            <p className="font-semibold text-amber-400 mb-2">3D 渲染引擎提示</p>
            <p className="text-[#9FB3AA] leading-relaxed">{webglError}</p>
          </div>
        </div>
      )}

      {/* Top-Left Camera & Design Mode Gizmo Status */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => engineRef.current?.focusCamera('building', selectedColumnId, false)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#111916]/95 hover:bg-[#192621] text-[#D6E4DD] border border-[#1E2E28] rounded transition-colors whitespace-nowrap"
        >
          <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>整栋视角</span>
        </button>
        <button
          type="button"
          onClick={() => engineRef.current?.focusCamera('single', selectedColumnId, false)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#111916]/95 hover:bg-[#192621] text-[#D6E4DD] border border-[#1E2E28] rounded transition-colors whitespace-nowrap"
        >
          <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
          <span>聚焦 {selectedColumnId}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            onSelectPart(null);
            setSelectedPartDetail(null);
            engineRef.current?.focusCamera(viewMode, selectedColumnId, false);
          }}
          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium bg-[#111916]/95 hover:bg-[#192621] text-[#9FB3AA] hover:text-[#E6EFEA] border border-[#1E2E28] rounded transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>复位</span>
        </button>

        {interactionMode === 'design' && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#1A2922]/95 text-emerald-300 border border-emerald-500/50 rounded whitespace-nowrap">
            <Move className="w-3.5 h-3.5" />
            <span>
              3D Gizmo 已激活 · 吸附 {snapStepMm}mm
              {selectedPartUid ? '（拖拽坐标轴移动）' : '（点击构件显示手柄）'}
            </span>
          </div>
        )}
      </div>

      {/* Top-Right Selected / Hovered Part ID Floating Label */}
      {activeCol && activeDev && (
        <div className="absolute top-3 right-3 z-10 max-w-[310px] bg-[#111916]/95 border border-[#1E2E28] rounded px-3 py-2.5 text-xs pointer-events-auto">
          <div className="flex items-center justify-between gap-3 mb-1">
            <span className="font-mono font-semibold text-emerald-300 tabular-nums">
              {activePart ? activePart.uid : `柱位 ${activeCol.id}`}
            </span>
            <span
              className="font-mono font-semibold tabular-nums"
              style={{ color: activeDev.colorHex }}
            >
              Δ{activeDev.combined.toFixed(1)} mm · {activeDev.shortLabel}
            </span>
          </div>

          {activePart ? (
            <div className="space-y-0.5 text-[#C4D6CE]">
              <div className="font-medium text-[#E6EFEA]">
                {activePart.partId} · {activePart.nameZh} ({activePart.nameEn})
              </div>
              <div className="text-[11px] text-[#8DA399] font-mono">
                {activePart.subRole} · 约 {activePart.weightKg} kg
              </div>
              {(activePart.manualOffsetMm.x !== 0 ||
                activePart.manualOffsetMm.y !== 0 ||
                activePart.manualOffsetMm.z !== 0) && (
                <div className="text-[11px] font-mono text-amber-300 tabular-nums">
                  手动微调偏移: X {activePart.manualOffsetMm.x} / Y {activePart.manualOffsetMm.y} / Z{' '}
                  {activePart.manualOffsetMm.z} mm
                </div>
              )}
            </div>
          ) : (
            <div className="text-[11px] text-[#8DA399]">
              {interactionMode === 'design'
                ? '手动设计模式：点击任意构件即可激活三维坐标轴手柄自由移动'
                : '点击 3D 模型任意构件查看统一 Part ID 与明细'}
            </div>
          )}

          <div className="mt-2 pt-1.5 border-t border-[#1E2E28] grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums text-[#9FB3AA]">
            <div>
              <span className="text-[#6B8278]">ΔX </span>
              <span className="text-[#E6EFEA]">
                {activeDev.dx >= 0 ? `+${activeDev.dx}` : activeDev.dx}
              </span>
            </div>
            <div>
              <span className="text-[#6B8278]">ΔY </span>
              <span className="text-[#E6EFEA]">
                {activeDev.dy >= 0 ? `+${activeDev.dy}` : activeDev.dy}
              </span>
            </div>
            <div>
              <span className="text-[#6B8278]">ΔZ </span>
              <span className="text-[#E6EFEA]">
                {activeDev.dz >= 0 ? `+${activeDev.dz}` : activeDev.dz}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Subtle Legend */}
      <div className="absolute bottom-2.5 left-3 z-10 hidden sm:flex items-center gap-3 bg-[#111916]/90 border border-[#1E2E28] rounded px-2.5 py-1 text-[11px] text-[#9FB3AA]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#10B981]" />
          <span>≤3mm 正常</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#F59E0B]" />
          <span>3~10mm 调垫铁</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#EF4444]" />
          <span>&gt;10mm 调孔预警</span>
        </span>
        <span className="text-[#566C63]">|</span>
        <span className="text-[#7E958B]">
          {interactionMode === 'design'
            ? '点击零件激活 XYZ 手柄拖拽移动 · 右侧面板支持精确步长输入'
            : '左键旋转 · 右键平移 · 滚轮缩放 · 点击零件选定'}
        </span>
      </div>
    </div>
  );
};
