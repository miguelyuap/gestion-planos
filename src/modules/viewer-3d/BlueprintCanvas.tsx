'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  DEFAULT_ROOM_CONFIG,
  type RoomEnvironmentConfig,
} from '../blueprint-engine/design-schema';
import type { GeneratedBlueprint, Part3D } from '../blueprint-engine/types';
import {
  clampFurnitureToRoom,
  disposeObject3D,
  populateRoomEnvironmentGroup,
} from './room-environment';

export type CameraViewPreset = 'perspective' | 'front' | 'side' | 'top';
export type PrintCaptureView = CameraViewPreset | 'exploded';

export interface BlueprintCanvasHandle {
  captureViews: (
    views: PrintCaptureView[],
    options?: { whiteBackground?: boolean; includeRoom?: boolean }
  ) => Promise<Partial<Record<PrintCaptureView, string>>>;
}

export interface BlueprintCanvasProps {
  blueprint: GeneratedBlueprint;
  cameraView: CameraViewPreset;
  xrayMode: boolean;
  openFronts: boolean;
  explosionFactor: number;
  showDimensions: boolean;
  selectedPartIds: string[];
  onSelectPart: (part: Part3D | null, multiSelect?: boolean) => void;
  roomConfig?: RoomEnvironmentConfig;
}

interface ProjectedLabel {
  id: string;
  label: string;
  valueFormatted: string;
  colorHex: string;
  x: number;
  y: number;
  visible: boolean;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

function buildPartsMeshes(
  partsGroup: THREE.Group,
  meshMap: Map<string, Part3D>,
  blueprint: GeneratedBlueprint,
  options: {
    xrayMode: boolean;
    openFronts: boolean;
    explosionFactor: number;
    selectedPartIds: string[];
    printPaperMode?: boolean;
  }
) {
  disposeObject3D(partsGroup);
  partsGroup.clear();
  meshMap.clear();

  const {
    xrayMode,
    openFronts,
    explosionFactor,
    selectedPartIds,
    printPaperMode = false,
  } = options;
  const selectedSet = new Set(printPaperMode ? [] : selectedPartIds);
  const centerY = blueprint.boundingBoxM.heightY / 2;
  const modelCenter = new THREE.Vector3(0, centerY, 0);

  for (const part of blueprint.parts) {
    const [sx, sy, sz] = part.sizeM;
    const geometry =
      part.shape === 'cylinder'
        ? new THREE.CylinderGeometry(sx / 2, sx / 2, sy, 24)
        : new THREE.BoxGeometry(sx, sy, sz);

    const isSelected = selectedSet.has(part.id);
    const isOuterCoverOrFront =
      part.layer === 'cover' || part.layer === 'front';

    let effectiveOpacity = part.opacity;
    if (xrayMode && !printPaperMode) {
      effectiveOpacity = isOuterCoverOrFront ? 0.22 : 0.78;
    }

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(isSelected ? '#38bdf8' : part.colorHex),
      metalness: printPaperMode ? Math.min(0.45, part.metalness) : part.metalness,
      roughness: printPaperMode ? Math.max(0.4, part.roughness) : part.roughness,
      transparent: effectiveOpacity < 1,
      opacity: effectiveOpacity,
      emissive: new THREE.Color(isSelected ? '#0284c7' : '#000000'),
      emissiveIntensity: isSelected ? 0.35 : 0,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { partId: part.id };

    const pos = new THREE.Vector3(...part.positionM);
    const rx = part.rotationRad[0];
    let ry = part.rotationRad[1];
    const rz = part.rotationRad[2];

    if (openFronts && part.openTransform) {
      if (part.openTransform.pivotM && part.openTransform.rotateYRad) {
        const pivot = new THREE.Vector3(...part.openTransform.pivotM);
        pos.sub(pivot);
        pos.applyAxisAngle(Y_AXIS, part.openTransform.rotateYRad);
        pos.add(pivot);
        ry += part.openTransform.rotateYRad;
      } else {
        if (part.openTransform.translateM) {
          pos.x += part.openTransform.translateM[0];
          pos.y += part.openTransform.translateM[1];
          pos.z += part.openTransform.translateM[2];
        }
        if (part.openTransform.rotateYRad) {
          ry += part.openTransform.rotateYRad;
        }
      }
    }

    if (explosionFactor > 0.01) {
      const dir = pos.clone().sub(modelCenter);
      if (dir.lengthSq() > 0.0001) {
        dir.normalize();
        const maxSpan = Math.max(
          blueprint.boundingBoxM.widthX,
          blueprint.boundingBoxM.heightY,
          blueprint.boundingBoxM.depthZ
        );
        const dist = explosionFactor * maxSpan * 0.45;
        pos.x += dir.x * dist;
        pos.y += Math.max(0, dir.y * dist * 0.7);
        pos.z += dir.z * dist;
      }
    }

    mesh.position.copy(pos);
    mesh.rotation.set(rx, ry, rz);

    const edgesGeo = new THREE.EdgesGeometry(geometry);
    const edgeMat = new THREE.LineBasicMaterial({
      color: printPaperMode
        ? '#1e293b'
        : isSelected
          ? '#7dd3fc'
          : xrayMode
            ? '#60a5fa'
            : '#0f172a',
      transparent: true,
      opacity: printPaperMode
        ? 0.75
        : isSelected
          ? 1
          : xrayMode
            ? 0.85
            : 0.55,
    });
    const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
    mesh.add(edgeLines);

    partsGroup.add(mesh);
    meshMap.set(part.id, part);
  }
}

export const BlueprintCanvas = forwardRef<
  BlueprintCanvasHandle,
  BlueprintCanvasProps
>(function BlueprintCanvas(
  {
    blueprint,
    cameraView,
    xrayMode,
    openFronts,
    explosionFactor,
    showDimensions,
    selectedPartIds,
    onSelectPart,
    roomConfig = DEFAULT_ROOM_CONFIG,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const partsGroupRef = useRef<THREE.Group | null>(null);
  const dimsGroupRef = useRef<THREE.Group | null>(null);
  const roomGroupRef = useRef<THREE.Group | null>(null);
  const studioGridRef = useRef<THREE.GridHelper | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const mainLightRef = useRef<THREE.DirectionalLight | null>(null);
  const meshMapRef = useRef<Map<string, Part3D>>(new Map());
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const furnitureOffsetRef = useRef<[number, number, number]>([0, 0, 0]);

  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  const updateProjectedDimensionLabels = useCallback(() => {
    const container = containerRef.current;
    const camera = cameraRef.current;
    if (!container || !camera || !showDimensions) {
      setProjectedLabels([]);
      return;
    }

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    const [ox, oy, oz] = furnitureOffsetRef.current;
    const nextLabels: ProjectedLabel[] = blueprint.dimensions.map((dim) => {
      const mid = new THREE.Vector3(
        (dim.startM[0] + dim.endM[0]) / 2 + ox,
        (dim.startM[1] + dim.endM[1]) / 2 + oy,
        (dim.startM[2] + dim.endM[2]) / 2 + oz
      );
      mid.project(camera);

      const isBehind = mid.z > 1;
      const screenX = (mid.x * 0.5 + 0.5) * width;
      const screenY = (-(mid.y * 0.5) + 0.5) * height;

      return {
        id: dim.id,
        label: dim.label,
        valueFormatted: dim.valueFormatted,
        colorHex: dim.colorHex,
        x: screenX,
        y: screenY,
        visible:
          !isBehind &&
          screenX >= 16 &&
          screenX <= width - 16 &&
          screenY >= 16 &&
          screenY <= height - 16,
      };
    });

    setProjectedLabels(nextLabels);
  }, [blueprint.dimensions, showDimensions]);

  const setCameraForPreset = useCallback(
    (
      camera: THREE.PerspectiveCamera,
      controls: OrbitControls,
      preset: CameraViewPreset,
      offsetM: [number, number, number]
    ) => {
      const { widthX, heightY, depthZ } = blueprint.boundingBoxM;
      const maxDim = Math.max(widthX, heightY, depthZ, 1.2);
      const targetX = offsetM[0];
      const targetY = offsetM[1] + heightY * 0.48;
      const targetZ = offsetM[2];
      const dist = maxDim * 1.65;

      controls.target.set(targetX, targetY, targetZ);

      if (preset === 'front') {
        camera.position.set(targetX, targetY, targetZ + dist * 1.15);
      } else if (preset === 'side') {
        camera.position.set(targetX + dist * 1.15, targetY, targetZ);
      } else if (preset === 'top') {
        camera.position.set(targetX, targetY + dist * 1.35, targetZ + 0.01);
      } else {
        camera.position.set(
          targetX + dist * 0.85,
          targetY + dist * 0.55,
          targetZ + dist * 0.95
        );
      }

      camera.lookAt(targetX, targetY, targetZ);
      camera.updateProjectionMatrix();
      controls.update();
    },
    [blueprint.boundingBoxM]
  );

  // Imperative multi-view capture API for clean 3D Printing & PDF Export (Requirement 2)
  useImperativeHandle(
    ref,
    () => ({
      captureViews: async (views, options) => {
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const renderer = rendererRef.current;
        const controls = controlsRef.current;
        const partsGroup = partsGroupRef.current;
        const roomGroup = roomGroupRef.current;
        const studioGrid = studioGridRef.current;
        const ambientLight = ambientLightRef.current;
        const mainLight = mainLightRef.current;

        if (!scene || !camera || !renderer || !controls || !partsGroup) {
          return {};
        }

        const whiteBg = options?.whiteBackground ?? true;
        const includeRoom = options?.includeRoom ?? false;

        // Save current viewport state
        const prevBg = scene.background;
        const prevCamPos = camera.position.clone();
        const prevTarget = controls.target.clone();
        const prevAspect = camera.aspect;
        const prevSize = new THREE.Vector2();
        renderer.getSize(prevSize);
        const prevGridVis = studioGrid?.visible ?? true;
        const prevRoomVis = roomGroup?.visible ?? true;
        const prevAmbient = ambientLight?.intensity ?? 0.85;
        const prevMain = mainLight?.intensity ?? 1.25;

        const captureW = 1200;
        const captureH = 820;

        try {
          if (whiteBg) {
            scene.background = new THREE.Color('#ffffff');
            if (ambientLight) ambientLight.intensity = 1.25;
            if (mainLight) mainLight.intensity = 1.45;
          }
          if (studioGrid) studioGrid.visible = false;
          if (roomGroup) {
            roomGroup.visible = includeRoom && roomConfig.mode === 'room';
          }

          renderer.setSize(captureW, captureH, false);
          camera.aspect = captureW / captureH;
          camera.updateProjectionMatrix();

          const captures: Partial<Record<PrintCaptureView, string>> = {};
          const offsetM = includeRoom ? furnitureOffsetRef.current : ([0, 0, 0] as [number, number, number]);
          const prevPartsPos = partsGroup.position.clone();
          partsGroup.position.set(...offsetM);

          for (const view of views) {
            const isExploded = view === 'exploded';
            buildPartsMeshes(partsGroup, meshMapRef.current, blueprint, {
              xrayMode: false,
              openFronts: isExploded ? false : openFronts,
              explosionFactor: isExploded ? 0.55 : 0,
              selectedPartIds: [],
              printPaperMode: whiteBg,
            });

            const camPreset: CameraViewPreset = isExploded ? 'perspective' : view;
            setCameraForPreset(camera, controls, camPreset, offsetM);
            renderer.render(scene, camera);
            captures[view] = renderer.domElement.toDataURL('image/png');
          }

          // Restore parts meshes and position
          partsGroup.position.copy(prevPartsPos);
          buildPartsMeshes(partsGroup, meshMapRef.current, blueprint, {
            xrayMode,
            openFronts,
            explosionFactor,
            selectedPartIds,
            printPaperMode: false,
          });

          return captures;
        } finally {
          scene.background = prevBg;
          if (ambientLight) ambientLight.intensity = prevAmbient;
          if (mainLight) mainLight.intensity = prevMain;
          if (studioGrid) studioGrid.visible = prevGridVis;
          if (roomGroup) roomGroup.visible = prevRoomVis;
          renderer.setSize(prevSize.x, prevSize.y, false);
          camera.aspect = prevAspect;
          camera.position.copy(prevCamPos);
          controls.target.copy(prevTarget);
          camera.updateProjectionMatrix();
          controls.update();
          renderer.render(scene, camera);
        }
      },
    }),
    [
      blueprint,
      explosionFactor,
      openFronts,
      roomConfig.mode,
      selectedPartIds,
      setCameraForPreset,
      xrayMode,
    ]
  );

  // 1. Initialize Three.js WebGL Scene, Camera, Lights, Touch Controls & ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1120');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      150
    );
    camera.position.set(4.2, 3.2, 4.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 + 0.08;
    controls.minDistance = 0.5;
    controls.maxDistance = 60;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controlsRef.current = controls;

    // Studio & Technical CAD Lighting
    const ambientLight = new THREE.AmbientLight('#ffffff', 0.85);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const dirLightMain = new THREE.DirectionalLight('#f8fafc', 1.25);
    dirLightMain.position.set(10, 18, 12);
    dirLightMain.castShadow = true;
    scene.add(dirLightMain);
    mainLightRef.current = dirLightMain;

    const dirLightFill = new THREE.DirectionalLight('#93c5fd', 0.55);
    dirLightFill.position.set(-10, 8, -10);
    scene.add(dirLightFill);

    // Metric CAD Grid Floor (visible in Studio mode)
    const grid = new THREE.GridHelper(24, 48, '#1e3a8a', '#1e293b');
    grid.position.y = -0.002;
    scene.add(grid);
    studioGridRef.current = grid;

    const roomGroup = new THREE.Group();
    scene.add(roomGroup);
    roomGroupRef.current = roomGroup;

    const partsGroup = new THREE.Group();
    scene.add(partsGroup);
    partsGroupRef.current = partsGroup;

    const dimsGroup = new THREE.Group();
    scene.add(dimsGroup);
    dimsGroupRef.current = dimsGroup;

    let animFrameId = 0;
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleControlChange = () => {
      updateProjectedDimensionLabels();
    };
    controls.addEventListener('change', handleControlChange);

    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current)
        return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w === 0 || h === 0) return;
      cameraRef.current.aspect = w / Math.max(1, h);
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      updateProjectedDimensionLabels();
    };

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animFrameId);
      controls.removeEventListener('change', handleControlChange);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      disposeObject3D(partsGroup);
      disposeObject3D(dimsGroup);
      disposeObject3D(roomGroup);
      controls.dispose();
      renderer.dispose();
    };
  }, [updateProjectedDimensionLabels]);

  // 2. Rebuild 3D Parts, Room Environment & Dimension Lines
  useEffect(() => {
    const partsGroup = partsGroupRef.current;
    const dimsGroup = dimsGroupRef.current;
    const roomGroup = roomGroupRef.current;
    const studioGrid = studioGridRef.current;
    if (!partsGroup || !dimsGroup || !roomGroup) return;

    // Room Environment & Clamped Furniture Offset
    const placement = clampFurnitureToRoom(roomConfig, blueprint.boundingBoxM);
    furnitureOffsetRef.current = placement.offsetM;
    populateRoomEnvironmentGroup(
      roomGroup,
      roomConfig,
      blueprint.boundingBoxM,
      placement
    );

    if (studioGrid) {
      studioGrid.visible = roomConfig.mode !== 'room';
    }

    partsGroup.position.set(...placement.offsetM);
    dimsGroup.position.set(...placement.offsetM);

    buildPartsMeshes(partsGroup, meshMapRef.current, blueprint, {
      xrayMode,
      openFronts,
      explosionFactor,
      selectedPartIds,
      printPaperMode: false,
    });

    disposeObject3D(dimsGroup);
    dimsGroup.clear();

    if (showDimensions) {
      for (const dim of blueprint.dimensions) {
        const startVec = new THREE.Vector3(...dim.startM);
        const endVec = new THREE.Vector3(...dim.endM);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          startVec,
          endVec,
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: dim.colorHex,
          linewidth: 2,
        });
        const lineObj = new THREE.Line(lineGeo, lineMat);
        dimsGroup.add(lineObj);

        const markerGeo = new THREE.SphereGeometry(0.025, 10, 10);
        const markerMat = new THREE.MeshBasicMaterial({ color: dim.colorHex });

        const startMarker = new THREE.Mesh(markerGeo, markerMat);
        startMarker.position.copy(startVec);
        dimsGroup.add(startMarker);

        const endMarker = new THREE.Mesh(markerGeo, markerMat);
        endMarker.position.copy(endVec);
        dimsGroup.add(endMarker);
      }
    }

    updateProjectedDimensionLabels();
  }, [
    blueprint,
    xrayMode,
    openFronts,
    explosionFactor,
    showDimensions,
    selectedPartIds,
    roomConfig,
    updateProjectedDimensionLabels,
  ]);

  // 3. Position Camera when Blueprint size or CameraViewPreset changes
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    setCameraForPreset(camera, controls, cameraView, furnitureOffsetRef.current);
    updateProjectedDimensionLabels();
  }, [
    blueprint.category,
    blueprint.boundingBoxM.widthX,
    blueprint.boundingBoxM.heightY,
    blueprint.boundingBoxM.depthZ,
    cameraView,
    roomConfig.mode,
    setCameraForPreset,
    updateProjectedDimensionLabels,
  ]);

  // 4. Touch-safe & Drag-safe Pointer Tap Detection for Inspecting/Selecting 3D Parts
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const downPos = pointerDownPosRef.current;
    pointerDownPosRef.current = null;
    if (!downPos) return;

    const moveDist = Math.hypot(
      event.clientX - downPos.x,
      event.clientY - downPos.y
    );
    if (moveDist > 6) return;

    const container = containerRef.current;
    const camera = cameraRef.current;
    const partsGroup = partsGroupRef.current;
    if (!container || !camera || !partsGroup) return;

    const rect = container.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster.intersectObjects(partsGroup.children, false);
    if (intersects.length > 0) {
      const hitMesh = intersects[0].object;
      const partId = hitMesh.userData?.partId as string | undefined;
      if (partId) {
        const found = meshMapRef.current.get(partId) ?? null;
        onSelectPart(found, event.shiftKey);
        return;
      }
    }
    onSelectPart(null, false);
  };

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-slate-950">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {showDimensions && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {projectedLabels.map(
            (lbl) =>
              lbl.visible && (
                <div
                  key={lbl.id}
                  style={{
                    transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0) translate(-50%, -50%)`,
                    borderColor: lbl.colorHex,
                  }}
                  className="
                    absolute left-0 top-0 px-1.5 sm:px-2 py-0.5 rounded-md
                    bg-slate-900/90 backdrop-blur-sm border text-[10px] sm:text-[11px]
                    font-mono font-semibold text-slate-100 shadow-lg whitespace-nowrap
                  "
                >
                  <span className="text-slate-400 mr-1 font-sans font-normal hidden sm:inline">
                    {lbl.label}:
                  </span>
                  <span style={{ color: lbl.colorHex }}>
                    {lbl.valueFormatted}
                  </span>
                </div>
              )
          )}
        </div>
      )}
    </div>
  );
});
