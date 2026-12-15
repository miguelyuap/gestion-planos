import * as THREE from 'three';
import type { RoomEnvironmentConfig } from '../blueprint-engine/design-schema';
import type { GeneratedBlueprint } from '../blueprint-engine/types';
import { mToMm, mmToM } from '../blueprint-engine/units';

export interface ClampedFurniturePlacement {
  offsetM: [number, number, number];
  offsetMm: [number, number, number];
  clearancesMm: {
    back: number;
    left: number;
    right: number;
    floor: number;
  };
  collidedWall: boolean;
}

/**
 * Clamps furniture offset inside room boundaries (walls & floor) when room mode is active.
 */
export function clampFurnitureToRoom(
  room: RoomEnvironmentConfig,
  boundingBoxM: GeneratedBlueprint['boundingBoxM']
): ClampedFurniturePlacement {
  const reqX = mmToM(room.furnitureOffsetMm[0]);
  const reqY = mmToM(room.furnitureOffsetMm[1]);
  const reqZ = mmToM(room.furnitureOffsetMm[2]);

  if (room.mode !== 'room') {
    return {
      offsetM: [0, 0, 0],
      offsetMm: [0, 0, 0],
      clearancesMm: { back: 0, left: 0, right: 0, floor: 0 },
      collidedWall: false,
    };
  }

  const roomW = mmToM(room.widthMm);
  const roomD = mmToM(room.depthMm);
  const halfRoomW = roomW / 2;
  const halfRoomD = roomD / 2;
  const halfFurnW = boundingBoxM.widthX / 2;
  const halfFurnD = boundingBoxM.depthZ / 2;

  const minX = -halfRoomW + halfFurnW;
  const maxX = halfRoomW - halfFurnW;
  const minZ = -halfRoomD + halfFurnD;
  const maxZ = halfRoomD - halfFurnD;

  let x = reqX;
  let y = room.snapToFloor ? Math.max(0, reqY) : reqY;
  let z = reqZ;
  let collidedWall = false;

  if (room.snapToWalls) {
    if (minX <= maxX) {
      if (x < minX) {
        x = minX;
        collidedWall = true;
      } else if (x > maxX) {
        x = maxX;
        collidedWall = true;
      }
    } else {
      x = 0;
      collidedWall = true;
    }

    if (minZ <= maxZ) {
      if (z < minZ) {
        z = minZ;
        collidedWall = true;
      } else if (z > maxZ) {
        z = maxZ;
        collidedWall = true;
      }
    } else {
      z = 0;
      collidedWall = true;
    }
  }

  if (room.snapToFloor && y < 0) {
    y = 0;
  }

  const leftClearance = Math.max(0, x - halfFurnW - -halfRoomW);
  const rightClearance = Math.max(0, halfRoomW - (x + halfFurnW));
  const backClearance = Math.max(0, z - halfFurnD - -halfRoomD);

  return {
    offsetM: [x, y, z],
    offsetMm: [mToMm(x), mToMm(y), mToMm(z)],
    clearancesMm: {
      back: Math.round(mToMm(backClearance)),
      left: Math.round(mToMm(leftClearance)),
      right: Math.round(mToMm(rightClearance)),
      floor: Math.round(mToMm(Math.max(0, y))),
    },
    collidedWall,
  };
}

/**
 * Recursively disposes geometries and materials of a Three.js Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

/**
 * Populates a Three.js Group with configurable room floor, walls, baseboards, and alignment guides.
 */
export function populateRoomEnvironmentGroup(
  group: THREE.Group,
  room: RoomEnvironmentConfig,
  boundingBoxM: GeneratedBlueprint['boundingBoxM'],
  placement: ClampedFurniturePlacement
): void {
  disposeObject3D(group);
  group.clear();

  if (room.mode !== 'room') return;

  const wM = mmToM(room.widthMm);
  const dM = mmToM(room.depthMm);
  const hM = mmToM(room.heightMm);
  const wallThickM = 0.08;

  // 1. Floor Slab
  const floorGeo = new THREE.BoxGeometry(wM + wallThickM * 2, 0.04, dM + wallThickM * 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(room.floorColorHex),
    roughness: 0.78,
    metalness: 0.05,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -0.021, 0);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Subtle floor grid inside room
  const roomGrid = new THREE.GridHelper(
    Math.max(wM, dM),
    Math.max(6, Math.round(Math.max(wM, dM) * 2)),
    '#64748b',
    '#94a3b8'
  );
  roomGrid.position.y = 0.001;
  (roomGrid.material as THREE.Material).opacity = 0.22;
  (roomGrid.material as THREE.Material).transparent = true;
  group.add(roomGrid);

  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(room.wallColorHex),
    roughness: 0.88,
    metalness: 0.02,
  });

  const baseboardMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cbd5e1'),
    roughness: 0.55,
    metalness: 0.05,
  });

  // 2. Back Wall (Z = -dM/2)
  if (room.showBackWall) {
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(wM + wallThickM * 2, hM, wallThickM),
      wallMat
    );
    backWall.position.set(0, hM / 2, -dM / 2 - wallThickM / 2);
    backWall.receiveShadow = true;
    group.add(backWall);

    const backBaseboard = new THREE.Mesh(
      new THREE.BoxGeometry(wM, 0.09, 0.014),
      baseboardMat
    );
    backBaseboard.position.set(0, 0.045, -dM / 2 + 0.007);
    group.add(backBaseboard);
  }

  // 3. Left Wall (X = -wM/2)
  if (room.showLeftWall) {
    const leftWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickM, hM, dM),
      wallMat
    );
    leftWall.position.set(-wM / 2 - wallThickM / 2, hM / 2, 0);
    leftWall.receiveShadow = true;
    group.add(leftWall);

    const leftBaseboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.09, dM),
      baseboardMat
    );
    leftBaseboard.position.set(-wM / 2 + 0.007, 0.045, 0);
    group.add(leftBaseboard);
  }

  // 4. Right Wall (X = +wM/2)
  if (room.showRightWall) {
    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickM, hM, dM),
      wallMat
    );
    rightWall.position.set(wM / 2 + wallThickM / 2, hM / 2, 0);
    rightWall.receiveShadow = true;
    group.add(rightWall);

    const rightBaseboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.09, dM),
      baseboardMat
    );
    rightBaseboard.position.set(wM / 2 - 0.007, 0.045, 0);
    group.add(rightBaseboard);
  }

  // 5. Alignment Guides from furniture footprint to walls
  if (room.showAlignmentGuides) {
    const [ox, , oz] = placement.offsetM;
    const halfW = boundingBoxM.widthX / 2;
    const halfD = boundingBoxM.depthZ / 2;
    const guideY = 0.015;

    const guideMat = new THREE.LineDashedMaterial({
      color: placement.collidedWall ? '#f59e0b' : '#38bdf8',
      dashSize: 0.08,
      gapSize: 0.05,
    });

    // Guide to back wall
    const backPts = [
      new THREE.Vector3(ox, guideY, oz - halfD),
      new THREE.Vector3(ox, guideY, -dM / 2),
    ];
    const backLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(backPts),
      guideMat
    );
    backLine.computeLineDistances();
    group.add(backLine);

    // Guide to left wall
    const leftPts = [
      new THREE.Vector3(ox - halfW, guideY, oz),
      new THREE.Vector3(-wM / 2, guideY, oz),
    ];
    const leftLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(leftPts),
      guideMat
    );
    leftLine.computeLineDistances();
    group.add(leftLine);
  }
}
