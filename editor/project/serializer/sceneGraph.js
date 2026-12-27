import {
  Fog,
  Color,
  Mat4,
  Geometry,
  PerspectiveCamera,
  Object3D,
  Mesh,
  StandardMaterial,
  DirectionalLight,
  PointLight,
  SpotLight,
  ParticleEmitter,
} from '../../../made3d.module.js';
import {
  Bone,
  Skeleton,
  SkinnedMesh,
  SkeletonHelper,
  serializeIkRigData,
  deserializeIkRigData,
  serializeConstraintsData,
  deserializeConstraintsData,
} from '../../../src/modules/rigging.js';
import {
  syncMeshSubsurf,
  isUntouchedDefaultSubsurf,
  serializeModifiersArray,
  deserializeModifiersArray,
} from '../../../src/modules/modeling.js';
import { CameraHelper } from '../../../src/modules/helpers.js';
import {
  AnimationClip,
  VectorKeyframeTrack,
  QuaternionKeyframeTrack,
  NumberArrayKeyframeTrack,
  NumberKeyframeTrack,
  ColorKeyframeTrack,
  BooleanKeyframeTrack,
  ObjectKeyframeTrack,
} from '../../../src/modules/animation.js';
import {
  createEnvironmentFromImage,
  createEnvironmentFromLinearImage,
} from '../../../src/modules/environment.js';
import { syncAllRanges } from '../../ui/rangeControls.js';
import {
  PROJECT_FORMAT_VERSION,
  isInternalHelperNode,
  encodeTypedArray,
  decodeTypedArray,
} from './buffers.js';
import {
  textureImageToDataUrl,
  loadImageAsync,
  serializeTexturePool,
  deserializeTextureEntry,
} from './textures.js';
import {
  serializeEditableMesh,
  deserializeEditableMesh,
  serializeGeometry,
  deserializeGeometry,
} from './geometry.js';
import { serializeMaterialPool, deserializeMaterialEntry } from './materials.js';
import { restoreMediaNodeRuntime } from '../../media/videoRuntime.js';
import { restoreAudioMediaRuntime } from '../../media/audioRuntime.js';
import { normalizeVideoSegments } from '../../media/videoSegments.js';
import {
  exportShaderLibraryData,
  restoreShaderLibraryData,
  ensureShaderAssetForMaterial,
} from '../../shader/shaderLibrary.js';
import {
  isDefaultMaterial,
  registerSharedMaterial,
  registerImportedTexture,
  syncMaterialLibraryFromScene,
} from '../../ui/inspector/materialLibrary.js';
import { physicsSystem } from '../../../src/physics/PhysicsSystem.js';
import {
  encodeBakedFluidBinary,
  decodeBakedFluidBinary,
} from '../../../src/physics/FluidBaker.js';

function clonePhysicsEntry(item) {
  try {
    return JSON.parse(JSON.stringify(item));
  } catch (_) {
    return { ...item };
  }
}

export function serializeStudioScene({
  viewport,
  sceneStore,
  lighting,
  cameraView,
  timeline,
  getCameraMeta,
  binaryTypedArrays = false,
}) {
  const uidMap = new WeakMap();
  let nextUid = 1;
  const getUid = (node) => {
    if (!node) return null;
    if (node === viewport.scene) return '__SCENE__';
    let uid = uidMap.get(node);
    if (!uid) {
      uid = `n${nextUid++}`;
      uidMap.set(node, uid);
    }
    return uid;
  };

  // Pre-asignar UIDs para referencias cruzadas (huesos, animaciones, parent tracks)
  const assignRecursive = (node) => {
    if (!node || isInternalHelperNode(node)) return;
    getUid(node);
    if (Array.isArray(node.children)) {
      for (const ch of node.children) assignRecursive(ch);
    }
  };
  for (const root of sceneStore.userObjects || []) assignRecursive(root);

  const textures = [];
  const texMap = new WeakMap();
  const materials = [];
  const matMap = new WeakMap();

  const serializeNode = (node) => {
    if (!node || isInternalHelperNode(node)) return null;
    const uid = getUid(node);
    const out = {
      uid,
      kind: node.isSkinnedMesh
        ? 'skinnedMesh'
        : node.isParticleEmitter
        ? 'particleEmitter'
        : node.isMesh
        ? 'mesh'
        : node.isBone
        ? 'bone'
        : node.isCamera
        ? 'camera'
        : node.isDirectionalLight
        ? 'dirLight'
        : node.isSpotLight
        ? 'spotLight'
        : node.isPointLight
        ? 'pointLight'
        : 'group',
      name: node.name || '',
      visible: node.isLight && node.userData?.enabled !== undefined
        ? Boolean(node.userData.enabled)
        : node.visible !== false,
      ...(node.userData?.editorHidden ? { editorHidden: true } : {}),
      castShadow: Boolean(node.castShadow),
      receiveShadow: node.receiveShadow !== false,
      pickable: node.pickable !== false,
      exportable: node.exportable !== false,
      outline: node.outline !== false,
      isFolder: Boolean(node.isFolder),
      isGroup: Boolean(node.isGroup),
      ...(node.isHydraulicWaypoint
        ? {
            isHydraulicWaypoint: true,
            ...(node.userData?.waypointRole ? { waypointRole: String(node.userData.waypointRole) } : {}),
          }
        : {}),
      selectChildrenAsGroup: node.selectChildrenAsGroup !== false,
      isSpinning: Boolean(sceneStore.spinObjects?.has(node)),
      position: [node.position.x, node.position.y, node.position.z],
      pivot: node.pivot ? [node.pivot.x, node.pivot.y, node.pivot.z] : [0, 0, 0],
      quaternion: [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w],
      scale: [node.scale.x, node.scale.y, node.scale.z],
      children: [],
    };

    if (out.kind === 'bone') {
      out.length = node.length || 0;
      if (node.userData && node.userData.rigType === 'ik') {
        out.ikMeta = {
          rigType: 'ik',
          ikId: node.userData.ikId || null,
          ikRole: node.userData.ikRole || null,
          ikSide: node.userData.ikSide || null,
          ikChainId: node.userData.ikChainId || null,
          ikColor: node.userData.ikColor || null,
        };
      }
    } else if (out.kind === 'camera') {
      const meta = typeof getCameraMeta === 'function' ? getCameraMeta(node) : {};
      out.filters = node.userData.filters || [];
      out.fov = node.fov ?? 50;
      out.near = node.near ?? 0.1;
      out.far = node.far ?? 400;
      out.renderWidth = node.renderWidth || 1920;
      out.renderHeight = node.renderHeight || 1080;
      out.showThirds = meta?.showThirds !== false;
      out.includeGrid = Boolean(meta?.includeGrid);
    } else if (out.kind === 'dirLight') {
      out.color = node.color ? node.color.getHex() : 0xfff5e4;
      out.intensity = node.intensity ?? 1.1;
      out.target = node.target ? [node.target.x, node.target.y, node.target.z] : [0, -1, 0];
      out.shadow = {
        mapSize: node.shadow?.mapSize ?? 1024,
        bias: node.shadow?.bias ?? 0.002,
        radius: node.shadow?.radius ?? 1.25,
        autoQuality: Boolean(node.shadow?.autoQuality),
      };
    } else if (out.kind === 'pointLight') {
      out.color = node.color ? node.color.getHex() : 0xffe4b5;
      out.intensity = node.intensity ?? 8;
      out.distance = node.distance ?? 10;
      out.decay = node.decay ?? 2;
      out.shadow = {
        mapSize: node.shadow?.mapSize ?? 1024,
        bias: node.shadow?.bias ?? 0.002,
        radius: node.shadow?.radius ?? 1.25,
        autoQuality: node.shadow?.autoQuality !== false,
      };
    } else if (out.kind === 'spotLight') {
      out.color = node.color ? node.color.getHex() : 0xfff1d6;
      out.intensity = node.intensity ?? 14;
      out.distance = node.distance ?? 18;
      out.angle = node.angle ?? Math.PI / 6;
      out.penumbra = node.penumbra ?? 0.3;
      out.decay = node.decay ?? 2;
      out.shadow = {
        mapSize: node.shadow?.mapSize ?? 1024,
        bias: node.shadow?.bias ?? 0.002,
        radius: node.shadow?.radius ?? 1.25,
        autoQuality: node.shadow?.autoQuality !== false,
      };
    } else if (out.kind === 'mesh' || out.kind === 'skinnedMesh') {
      const omitUntouchedSubsurf = isUntouchedDefaultSubsurf(node);
      const hasExtraGeoData = Boolean(
        node.geometry?.isTextGeometry ||
          node.geometry?._customUnwrappedUvs ||
          node.material?.map?.userData?.isPaintTexture ||
          node.geometry?.attributes?.color ||
          (node.geometry?.morphAttributes &&
            Object.values(node.geometry.morphAttributes).some(
              (list) => Array.isArray(list) && list.length > 0
            ))
      );
      const hasAuthoritativeBase =
        !omitUntouchedSubsurf &&
        out.kind === 'mesh' &&
        Boolean(node._subsurf?.baseMesh) &&
        !node._subsurfDirtyFromGeometry &&
        !node.geometry?._modifiedBySculpt &&
        !hasExtraGeoData;
      out.geometry = hasAuthoritativeBase
        ? null
        : serializeGeometry(node.geometry, { binaryTypedArrays });
      out.material = serializeMaterialPool(materials, matMap, textures, texMap, node.material);
      if (node._subsurf && !omitUntouchedSubsurf) {
        out.subsurf = {
          level: node._subsurf.level | 0,
          smoothness: node._subsurf.smoothness ?? 1,
          smoothShading: node._subsurf.smoothShading !== false,
          showCage: node._subsurf.showCage !== false,
          alwaysShowCage: Boolean(node._subsurf.alwaysShowCage),
          baseMesh: node._subsurf.baseMesh
            ? serializeEditableMesh(node._subsurf.baseMesh, { binaryTypedArrays })
            : null,
        };
      }
      const serializedMods = serializeModifiersArray(node._modifiers);
      if (serializedMods) {
        out.modifiers = serializedMods;
      }
      if (out.kind === 'skinnedMesh' && node.skeleton) {
        out.gpuSkinning = node.gpuSkinning !== false;
        out.skeleton = {
          boneUids: node.skeleton.bones.map((b) => getUid(b)),
          boneInverses: node.skeleton.boneInverses.map((m) => (m?.elements ? Array.from(m.elements) : null)),
          autoInverses: Boolean(node.skeleton.autoInverses),
          bindMatrix: node.bindMatrix?.elements ? Array.from(node.bindMatrix.elements) : null,
        };
      }
    } else if (out.kind === 'particleEmitter') {
      out.particle = typeof node.toData === 'function' ? node.toData() : {};
      out.usesDefaultMaterial = Boolean(node.material?.userData?.isParticleDefaultMaterial);
      if (!out.usesDefaultMaterial && node.material) {
        out.material = serializeMaterialPool(materials, matMap, textures, texMap, node.material);
      }
    }

    if (node.userData?.paintSpaceId) {
      out.paintSpaceId = String(node.userData.paintSpaceId);
    }
    if (node.userData?.primitiveType) {
      out.primitiveType = String(node.userData.primitiveType);
    }
    if (
      node.isMesh &&
      Array.isArray(node.geometry?.morphAttributes?.position) &&
      node.geometry.morphAttributes.position.length > 0
    ) {
      const mCount = node.geometry.morphAttributes.position.length;
      const mNames = new Array(mCount);
      for (const [k, v] of Object.entries(node.morphTargetDictionary || {})) {
        const i = Number(v);
        if (Number.isInteger(i) && i >= 0 && i < mCount) mNames[i] = k;
      }
      for (let i = 0; i < mCount; i++) {
        if (!mNames[i]) mNames[i] = `Forma ${i + 1}`;
      }
      out.morphTargetNames = mNames;
      out.morphTargetInfluences = Array.isArray(node.morphTargetInfluences)
        ? node.morphTargetInfluences.slice(0, mCount)
        : new Array(mCount).fill(0);
    }
    if (node.userData && node.userData.ikRig) {
      const serIk = serializeIkRigData(node.userData.ikRig, getUid);
      if (serIk) out.ikRig = serIk;
    }
    if (node.userData && Array.isArray(node.userData.constraints) && node.userData.constraints.length) {
      const serConstraints = serializeConstraintsData(node.userData.constraints, getUid);
      if (serConstraints) out.constraints = serConstraints;
    }
    if (node.userData && Array.isArray(node.userData.physics) && node.userData.physics.length) {
      out.physics = node.userData.physics
        .filter((item) => item && typeof item === 'object' && typeof item.type === 'string')
        .map(clonePhysicsEntry);
    }
    if (node.userData && typeof node.userData.domainConfirmed === 'boolean') {
      out.domainConfirmed = node.userData.domainConfirmed;
    }
    if (node.userData && node.userData.physicsUiState && typeof node.userData.physicsUiState === 'object') {
      out.physicsUiState = clonePhysicsEntry(node.userData.physicsUiState);
    }
    if (node.userData?.imageMedia) {
      const im = node.userData.imageMedia;
      out.imageMedia = {
        ...im,
        chroma: im.chroma ? { ...im.chroma } : null,
        opacity: im.opacity ?? node.material?.opacity ?? 1,
        segments: Array.isArray(im.segments) ? im.segments.map((s) => ({ ...s })) : [],
      };
    }
    if (node.userData?.videoMedia) {
      const vm = node.userData.videoMedia;
      out.videoMedia = {
        ...vm,
        chroma: vm.chroma ? { ...vm.chroma } : null,
        opacity: node.material?.opacity ?? vm.opacity ?? 1,
        segments: Array.isArray(vm.segments) ? vm.segments.map((s) => ({ ...s })) : [],
      };
    }
    if (node.userData?.audioMedia) {
      const am = node.userData.audioMedia;
      out.isAudio = true;
      out.audioMedia = {
        ...am,
        peaks: Array.isArray(am.peaks) ? am.peaks.slice() : [],
        segments: Array.isArray(am.segments) ? am.segments.map((s) => ({ ...s })) : [],
      };
    }

    if (Array.isArray(node.children)) {
      for (const ch of node.children) {
        const ser = serializeNode(ch);
        if (ser) out.children.push(ser);
      }
    }
    return out;
  };

  const nodes = [];
  for (const root of sceneStore.userObjects || []) {
    const ser = serializeNode(root);
    if (ser) nodes.push(ser);
  }

  // Serializar animaciones del timeline
  const allClips = timeline ? timeline.getAllClips(sceneStore.animations) : (sceneStore.animations || []);
  const clips = allClips.map((clip) => {
    const owner = timeline?.getClipOwner(clip) || null;
    return {
      name: clip.name || 'Animación',
      duration: clip.duration ?? 3.0,
      ownerUid: owner ? getUid(owner) : null,
      tracks: (clip.tracks || []).map((tr) => {
        let trackType = 'vector';
        if (tr.isQuaternionTrack || tr.property === 'quaternion') trackType = 'quaternion';
        else if (tr.isColorTrack) trackType = 'color';
        else if (tr.isBooleanTrack) trackType = 'boolean';
        else if (tr.isObjectTrack) trackType = 'object';
        else if (tr.valueSize === 1) trackType = 'number';
        else if (tr.valueSize && tr.valueSize !== 3) trackType = 'numberArray';

        let valuesOut = null;
        if (trackType === 'object') {
          valuesOut = (tr.values || []).map((v) => {
            if (!v) return null;
            if (v.isObject3D) return { ref: 'node', uid: getUid(v) };
            if (v.isTexture) return { ref: 'texture', idx: serializeTexturePool(textures, texMap, v) };
            return null;
          });
        } else {
          valuesOut = Array.from(tr.values || []);
        }

        return {
          trackType,
          name: tr.name || '',
          property: tr.property || null,
          targetUid: tr.target ? getUid(tr.target) : null,
          interpolation: tr.interpolation || 'linear',
          valueSize: tr.valueSize || 3,
          times: Array.from(tr.times || []),
          values: valuesOut,
          ...(trackType === 'quaternion' && tr.preserveSign ? { preserveSign: true } : {}),
          ...(trackType === 'quaternion' && tr.preserveSign && Array.isArray(tr.axisHints) && tr.axisHints.some(Boolean)
            ? { axisHints: tr.axisHints.map((a) => (Array.isArray(a) ? [a[0], a[1], a[2]] : null)) }
            : {}),
        };
      }),
    };
  });

  const activeClipIdx = timeline?.currentClip ? allClips.indexOf(timeline.currentClip) : -1;

  // Cámara del visor ("lo último que viste")
  const activeCam = viewport.camera || viewport.perspCam;
  const isOrtho = Boolean(activeCam && viewport.orthoCam && activeCam === viewport.orthoCam);
  const envTex = viewport.scene?.environment;
  const envPreset = viewport.scene?.environmentPreset || 'none';
  const envCustomDataUrl =
    envPreset === 'custom' && envTex ? textureImageToDataUrl(envTex) : null;
  const envCustomName =
    envPreset === 'custom' && envTex ? (envTex.userData?.customName || envTex.name || '') : '';

  return {
    version: PROJECT_FORMAT_VERSION,
    savedAt: Date.now(),
    counters: {
      objectCounter: sceneStore.objectCounter || 0,
      folderCounter: sceneStore.folderCounter || 0,
      cameraCounter: sceneStore.cameraCounter || 0,
      lightCounter: sceneStore.lightCounter || 0,
      particleCounter: sceneStore.particleCounter || 0,
    },
    viewportCamera: {
      type: isOrtho ? 'orthographic' : 'perspective',
      fov: viewport.perspCam?.fov ?? 50,
      orthoHalfH: viewport.orthoHalfH ?? 5.5,
      position: activeCam ? [activeCam.position.x, activeCam.position.y, activeCam.position.z] : [6.5, 4.8, 8.2],
      target: viewport.controls?.target
        ? [viewport.controls.target.x, viewport.controls.target.y, viewport.controls.target.z]
        : [0, 0, 0],
      activeSceneCameraUid: cameraView?.activeSceneCam ? getUid(cameraView.activeSceneCam) : null,
    },
    environment: {
      preset: envPreset,
      intensity: viewport.scene?.environmentIntensity ?? 0.65,
      customDataUrl: envCustomDataUrl,
      iblGain: envPreset === 'custom' ? (envTex?.userData?.ibl?.gain ?? null) : null,
      isLinear: envPreset === 'custom' ? envTex?.colorSpace === 'linear' : null,
      customName: envCustomName,
    },
    stage: {
      bgMode: viewport.scene?.backgroundMode === 'solid' ? 'solid' : (lighting.bgMode === 'solid' ? 'solid' : 'sky'),
      bgColor: lighting.fogColorHex || '#000000',
      fogEnabled: Boolean(lighting.fogEnabled),
      fogFar: lighting.fogFar ?? 38,
      gridVisible: sceneStore.grid ? sceneStore.grid.visible !== false : true,
      floorVisible: sceneStore.floor ? sceneStore.floor.visible !== false : true,
      referenceBackground: sceneStore.referenceBackground?.dataUrl
        ? {
            dataUrl: sceneStore.referenceBackground.dataUrl,
            name: sceneStore.referenceBackground.name || 'Fondo de referencia',
            prevFloorVisible:
              sceneStore.referenceBackground.prevFloorVisible !== undefined
                ? sceneStore.referenceBackground.prevFloorVisible
                : null,
          }
        : null,
      neutralMode: Boolean(lighting.neutralMode),
      shadowsEnabled: Boolean(lighting.shadowsEnabled),
      orbitLight: Boolean(lighting.orbitLight),
      ambientIntensity: lighting.ambientLight?.intensity ?? 0,
      dirLight: lighting.dirLight
        ? {
            visible: lighting.dirLight.userData?.enabled !== undefined
              ? Boolean(lighting.dirLight.userData.enabled)
              : lighting.dirLight.visible !== false,
            intensity: lighting.dirLight.intensity ?? 0,
            color: lighting.dirLight.color ? lighting.dirLight.color.getHex() : 0xfff3df,
            castShadow: Boolean(lighting.dirLight.castShadow),
            mapSize: lighting.dirLight.shadow?.mapSize ?? 1024,
            autoQuality: lighting.dirLight.shadow?.autoQuality !== false,
            radius: lighting.dirLight.shadow?.radius ?? 1.25,
            position: [
              lighting.dirLight.position.x,
              lighting.dirLight.position.y,
              lighting.dirLight.position.z,
            ],
          }
        : null,
      pointLight: lighting.pointLight
        ? {
            visible: lighting.pointLight.userData?.enabled !== undefined
              ? Boolean(lighting.pointLight.userData.enabled)
              : lighting.pointLight.visible !== false,
            intensity: lighting.pointLight.intensity ?? 0,
            color: lighting.pointLight.color ? lighting.pointLight.color.getHex() : 0xffffff,
            castShadow: Boolean(lighting.pointLight.castShadow),
            mapSize: lighting.pointLight.shadow?.mapSize ?? 1024,
            autoQuality: lighting.pointLight.shadow?.autoQuality !== false,
            radius: lighting.pointLight.shadow?.radius ?? 1.25,
            position: [
              lighting.pointLight.position.x,
              lighting.pointLight.position.y,
              lighting.pointLight.position.z,
            ],
          }
        : null,
    },
    textures,
    textureSpaces: (() => {
      const out = {};
      const spaces = sceneStore.textureSpaces || {};
      for (const [spaceId, sp] of Object.entries(spaces)) {
        if (!sp) continue;
        out[spaceId] = {
          folderCounter: Number(sp.folderCounter) || 0,
          folders: Array.isArray(sp.folders)
            ? sp.folders.map((f) => ({
                id: String(f.id),
                name: String(f.name || 'Carpeta'),
                collapsed: Boolean(f.collapsed),
              }))
            : [],
        };
      }
      return out;
    })(),
    paintTextureEntries: (Array.isArray(sceneStore.paintTextures) ? sceneStore.paintTextures : [])
      .map((t) => serializeTexturePool(textures, texMap, t))
      .filter((idx) => idx != null),
    importedTextureEntries: (Array.isArray(sceneStore.importedTextures) ? sceneStore.importedTextures : [])
      .map((t) => serializeTexturePool(textures, texMap, t))
      .filter((idx) => idx != null),
    materialLibraryEntries: (Array.isArray(sceneStore.materials) ? sceneStore.materials : [])
      .map((m) => serializeMaterialPool(materials, matMap, textures, texMap, m))
      .filter((idx) => idx != null),
    materials,
    shaderLibrary: exportShaderLibraryData(),
    nodes,
    timeline: timeline
      ? {
          currentTime: timeline.currentTime || 0,
          defaultDuration: timeline.defaultDuration || 3.0,
          loopMode: timeline.loopMode || 'repeat',
          speed: timeline.speed ?? 1,
          autoKeyframe: timeline.autoKeyframe !== false,
          snap: timeline.snap !== false,
          activeClipIndex: activeClipIdx,
        }
      : null,
    physics: (() => {
      const out = {
        gravity: Number.isFinite(Number(physicsSystem.gravity)) ? Number(physicsSystem.gravity) : -9.8,
        timeScale: Number.isFinite(Number(physicsSystem.timeScale)) ? Number(physicsSystem.timeScale) : 1.0,
        floorEnabled: Boolean(physicsSystem.floorEnabled),
        floorY: Number.isFinite(Number(physicsSystem.floorY)) ? Number(physicsSystem.floorY) : 0,
        quality: physicsSystem.quality || 'medium',
        bakedFluid: null,
      };
      try {
        const bd = physicsSystem.getBakedFluidData?.();
        if (bd && Array.isArray(bd.frames) && bd.frames.length > 0) {
          const bin = encodeBakedFluidBinary(bd);
          out.bakedFluid = {
            data: encodeTypedArray(bin, { binary: binaryTypedArrays }),
            ownerUid: bd.owner ? getUid(bd.owner) : null,
            sourceMeshUids: Array.isArray(bd.sourceMeshes)
              ? bd.sourceMeshes.map((n) => getUid(n)).filter(Boolean)
              : [],
            coveredFlowUids: Array.isArray(bd.coveredFlows)
              ? bd.coveredFlows.map((n) => getUid(n)).filter(Boolean)
              : [],
            keepSourceVisible: Boolean(bd.keepSourceVisible),
            meshEnabled: bd.meshEnabled !== false,
            domainType: bd.domainType || 'liquid',
            backend: bd.backend || null,
            materialHint: bd.materialHint ? { ...bd.materialHint } : null,
            fps: bd.fps || 24,
            resolution: bd.resolution || 38,
            avgTriangles: bd.avgTriangles || 0,
            frameCount: bd.frames.length,
          };
        }
      } catch (bakeSerErr) {
        console.warn('[serializeStudioScene] No se pudo guardar el horneado de fluido:', bakeSerErr);
      }
      return out;
    })(),
    clips,
  };
}

export async function restoreProjectSceneData(sceneData, {
  viewport,
  sceneStore,
  lighting,
  cameraView,
  timeline,
  dom,
  clearUserObjects,
  setCameraMeta,
  markUserNode,
  applyEnvironmentPreset,
  setNeutralLightingMode,
  syncSelectedUI,
  syncShadowResolutionUI,
  syncAnimationUI,
  renderObjectList,
  selectObject,
  enterCameraView,
  history,
  projectSizeBytes = 0,
} = {}) {
  if (!sceneData || !viewport?.scene) return false;

  clearUserObjects?.({ dispose: true });
  physicsSystem.clearAllBakedFluids(viewport.scene);
  history?.clear?.();
  restoreShaderLibraryData(sceneData.shaderLibrary || null);

  const nowMs = () =>
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  let lastYield = nowMs();
  const maybeYield = async (budgetMs = 10) => {
    const t = nowMs();
    if (t - lastYield >= budgetMs && typeof setTimeout === 'function') {
      await new Promise((r) => setTimeout(r, 0));
      lastYield = nowMs();
    }
  };

  const texEntries = sceneData.textures || [];
  let approxTexBytes = 0;
  for (let i = 0; i < texEntries.length; i++) {
    const du = texEntries[i]?.dataUrl;
    if (typeof du === 'string') approxTexBytes += (du.length * 0.75) | 0;
  }
  const textures = new Array(texEntries.length);
  const TEX_BATCH = 4;
  for (let i = 0; i < texEntries.length; i += TEX_BATCH) {
    const end = Math.min(i + TEX_BATCH, texEntries.length);
    const jobs = [];
    for (let j = i; j < end; j++) {
      jobs.push(
        Promise.resolve()
          .then(() => deserializeTextureEntry(texEntries[j]))
          .catch((texErr) => {
            console.warn('[restoreProjectSceneData] Textura omitida por error:', texErr);
            return null;
          })
      );
    }
    const batch = await Promise.all(jobs);
    for (let k = 0; k < batch.length; k++) textures[i + k] = batch[k];
    if (end < texEntries.length) await maybeYield(8);
  }
  const materials = (sceneData.materials || []).map((mEntry) => {
    try {
      const mat = deserializeMaterialEntry(mEntry, textures);
      if (mat?.isNodeShaderMaterial) {
        ensureShaderAssetForMaterial(mat);
      }
      return mat;
    } catch (matErr) {
      console.warn('[restoreProjectSceneData] Material restaurado con fallback:', matErr);
      return new StandardMaterial({ color: 0x4f86f7 });
    }
  });

  const resolveMaterial = (matRef) => {
    if (matRef == null) return new StandardMaterial({ color: 0x4f86f7 });
    if (typeof matRef === 'object' && matRef.isArray) {
      return matRef.items.map((idx) => materials[idx] || new StandardMaterial({ color: 0x4f86f7 }));
    }
    return materials[matRef] || new StandardMaterial({ color: 0x4f86f7 });
  };

  const uidToNode = new Map();
  uidToNode.set('__SCENE__', viewport.scene);
  const skinnedBindings = [];
  const ikRigRestores = [];
  const constraintRestores = [];
  const mediaRestores = [];
  let totalTriangles = 0;
  let totalVertices = 0;
  let meshCount = 0;
  let approxGeoBytes = 0;

  const buildNode = async (nd) => {
    if (!nd) return null;
    let obj;
    if (nd.kind === 'mesh' || nd.kind === 'skinnedMesh') {
      const geo = nd.geometry ? await deserializeGeometry(nd.geometry) : null;
      if (geo) {
        meshCount++;
        const posAttr = geo.attributes?.position;
        const vCount = posAttr?.count || (posAttr?.array ? ((posAttr.array.length / (posAttr.itemSize || 3)) | 0) : 0);
        const iCount = geo.index ? (geo.index.count || geo.index.array?.length || 0) : 0;
        totalVertices += vCount;
        totalTriangles += ((iCount > 0 ? iCount : vCount) / 3) | 0;
        if (geo.attributes) {
          for (const aKey in geo.attributes) {
            approxGeoBytes += geo.attributes[aKey]?.array?.byteLength || 0;
          }
        }
        if (geo.index?.array) approxGeoBytes += geo.index.array.byteLength || 0;
      }
      const mat = resolveMaterial(nd.material);
      obj = nd.kind === 'skinnedMesh' ? new SkinnedMesh(geo, mat) : new Mesh(geo, mat);
      if (Array.isArray(nd.modifiers) && nd.modifiers.length > 0) {
        obj._modifiers = deserializeModifiersArray(nd.modifiers);
      }
      if (nd.subsurf) {
        const baseMesh = nd.subsurf.baseMesh ? deserializeEditableMesh(nd.subsurf.baseMesh) : null;
        obj._subsurf = {
          level: nd.subsurf.level | 0,
          smoothness: nd.subsurf.smoothness ?? 1,
          smoothShading: nd.subsurf.smoothShading !== false,
          showCage: nd.subsurf.showCage !== false,
          alwaysShowCage: Boolean(nd.subsurf.alwaysShowCage),
          baseMesh,
        };
        obj._subsurfDirtyFromGeometry = false;
        if (baseMesh && !geo) {
          syncMeshSubsurf(obj);
        }
      }
      if (!obj.geometry) {
        obj.geometry = new Geometry();
      }
      if (nd.kind === 'skinnedMesh' && nd.skeleton) {
        obj.gpuSkinning = nd.gpuSkinning !== false;
        skinnedBindings.push({ mesh: obj, skeletonData: nd.skeleton });
      }
      await maybeYield(10);
    } else if (nd.kind === 'bone') {
      obj = new Bone();
      obj.length = nd.length || 0;
      if (nd.ikMeta && nd.ikMeta.rigType === 'ik') {
        if (!obj.userData) obj.userData = {};
        obj.userData.rigType = 'ik';
        if (nd.ikMeta.ikId) obj.userData.ikId = nd.ikMeta.ikId;
        if (nd.ikMeta.ikRole) obj.userData.ikRole = nd.ikMeta.ikRole;
        if (nd.ikMeta.ikSide) obj.userData.ikSide = nd.ikMeta.ikSide;
        if (nd.ikMeta.ikChainId) obj.userData.ikChainId = nd.ikMeta.ikChainId;
        if (nd.ikMeta.ikColor) obj.userData.ikColor = nd.ikMeta.ikColor;
      }
    } else if (nd.kind === 'camera') {
      obj = new PerspectiveCamera(nd.fov ?? 50, (nd.renderWidth || 1920) / (nd.renderHeight || 1080), nd.near ?? 0.1, nd.far ?? 400);
      obj.userData.filters = nd.filters || [];
      obj.renderWidth = nd.renderWidth || 1920;
      obj.renderHeight = nd.renderHeight || 1080;
      obj.updateProjection();
      const helper = new CameraHelper(obj);
      obj.add(helper);
      setCameraMeta?.(obj, {
        showThirds: nd.showThirds !== false,
        includeGrid: Boolean(nd.includeGrid),
        helper,
      });
    } else if (nd.kind === 'dirLight') {
      obj = new DirectionalLight(nd.color ?? 0xfff5e4, nd.intensity ?? 1.1);
      if (nd.target) obj.target.set(nd.target[0], nd.target[1], nd.target[2]);
      if (nd.shadow) {
        obj.shadow.mapSize = nd.shadow.mapSize ?? 1024;
        obj.shadow.bias = nd.shadow.bias ?? 0.002;
        obj.shadow.radius = nd.shadow.radius ?? 1.25;
        obj.shadow.autoQuality = Boolean(nd.shadow.autoQuality);
      }
    } else if (nd.kind === 'pointLight') {
      obj = new PointLight(nd.color ?? 0xffe4b5, nd.intensity ?? 8, nd.distance ?? 10, nd.decay ?? 2);
      if (nd.shadow && obj.shadow) {
        obj.shadow.mapSize = nd.shadow.mapSize ?? 1024;
        obj.shadow.bias = nd.shadow.bias ?? 0.002;
        obj.shadow.radius = nd.shadow.radius ?? 1.25;
        obj.shadow.autoQuality = nd.shadow.autoQuality !== false;
      }
    } else if (nd.kind === 'spotLight') {
      obj = new SpotLight(
        nd.color ?? 0xfff1d6,
        nd.intensity ?? 14,
        nd.distance ?? 18,
        nd.angle ?? Math.PI / 6,
        nd.penumbra ?? 0.3,
        nd.decay ?? 2
      );
      if (nd.shadow && obj.shadow) {
        obj.shadow.mapSize = nd.shadow.mapSize ?? 1024;
        obj.shadow.bias = nd.shadow.bias ?? 0.002;
        obj.shadow.radius = nd.shadow.radius ?? 1.25;
        obj.shadow.autoQuality = nd.shadow.autoQuality !== false;
      }
    } else if (nd.kind === 'particleEmitter') {
      const customMat = !nd.usesDefaultMaterial && nd.material != null ? resolveMaterial(nd.material) : null;
      obj = new ParticleEmitter({
        ...(nd.particle || {}),
        name: nd.name || 'Partículas',
        material: customMat,
        prewarm: false,
      });
      obj.syncShapeAndMaterial();
      if (obj.enabled && obj.prewarm) {
        obj.prewarmSimulation();
      }
    } else {
      obj = new Object3D();
    }

    obj.name = nd.name || '';
    obj.visible = nd.visible !== false;
    if (nd.editorHidden && !obj.isLight) {
      obj.userData = obj.userData || {};
      obj.userData.editorHidden = true;
      obj.visible = false;
    }
    if (obj.isLight) {
      if (!obj.userData) obj.userData = {};
      obj.userData.enabled = obj.visible;
    }
    obj.castShadow = Boolean(nd.castShadow);
    obj.receiveShadow = nd.receiveShadow !== false;
    obj.pickable = nd.pickable !== false;
    obj.exportable = obj.isLight && !obj.isAmbientLight ? true : nd.exportable !== false;
    obj.outline = nd.outline !== false;
    obj.isFolder = Boolean(nd.isFolder);
    obj.isGroup = Boolean(nd.isGroup);
    if (nd.isHydraulicWaypoint) {
      obj.isHydraulicWaypoint = true;
      if (!obj.userData) obj.userData = {};
      obj.userData.isHydraulicWaypoint = true;
      if (nd.waypointRole) obj.userData.waypointRole = String(nd.waypointRole);
    }
    obj.selectChildrenAsGroup = nd.selectChildrenAsGroup !== false;
    const numOr = (v, fb) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    if (Array.isArray(nd.position) && nd.position.length === 3) {
      obj.position.set(numOr(nd.position[0], 0), numOr(nd.position[1], 0), numOr(nd.position[2], 0));
    }
    if (Array.isArray(nd.pivot) && nd.pivot.length === 3 && obj.pivot) {
      obj.pivot.set(numOr(nd.pivot[0], 0), numOr(nd.pivot[1], 0), numOr(nd.pivot[2], 0));
    }
    if (Array.isArray(nd.quaternion) && nd.quaternion.length === 4) {
      obj.quaternion.set(
        numOr(nd.quaternion[0], 0),
        numOr(nd.quaternion[1], 0),
        numOr(nd.quaternion[2], 0),
        numOr(nd.quaternion[3], 1)
      );
    }
    if (Array.isArray(nd.scale) && nd.scale.length === 3) {
      obj.scale.set(numOr(nd.scale[0], 1), numOr(nd.scale[1], 1), numOr(nd.scale[2], 1));
    }
    markUserNode?.(obj);
    if (nd.isSpinning) sceneStore.spinObjects.add(obj);
    if (nd.uid) uidToNode.set(nd.uid, obj);
    if (nd.paintSpaceId) {
      if (!obj.userData) obj.userData = {};
      obj.userData.paintSpaceId = String(nd.paintSpaceId);
    }
    if (nd.primitiveType) {
      if (!obj.userData) obj.userData = {};
      obj.userData.primitiveType = String(nd.primitiveType);
    }
    if (
      obj.isMesh &&
      Array.isArray(nd.morphTargetNames) &&
      Array.isArray(obj.geometry?.morphAttributes?.position) &&
      obj.geometry.morphAttributes.position.length > 0
    ) {
      const dict = {};
      nd.morphTargetNames.forEach((name, idx) => {
        if (idx < obj.geometry.morphAttributes.position.length) {
          dict[String(name || `Forma ${idx + 1}`)] = idx;
        }
      });
      obj.morphTargetDictionary = dict;
      obj.morphTargetInfluences = obj.geometry.morphAttributes.position.map((_, idx) =>
        Number.isFinite(nd.morphTargetInfluences?.[idx]) ? nd.morphTargetInfluences[idx] : 0
      );
    }
    if (nd.ikRig) {
      ikRigRestores.push({ node: obj, rawIkRig: nd.ikRig });
    }
    if (Array.isArray(nd.constraints) && nd.constraints.length) {
      constraintRestores.push({ node: obj, rawConstraints: nd.constraints });
    }
    if (Array.isArray(nd.physics) && nd.physics.length) {
      if (!obj.userData) obj.userData = {};
      obj.userData.physics = nd.physics
        .filter((item) => item && typeof item === 'object' && typeof item.type === 'string')
        .map(clonePhysicsEntry);
    }
    if (typeof nd.domainConfirmed === 'boolean') {
      if (!obj.userData) obj.userData = {};
      obj.userData.domainConfirmed = nd.domainConfirmed;
    }
    if (nd.physicsUiState && typeof nd.physicsUiState === 'object') {
      if (!obj.userData) obj.userData = {};
      obj.userData.physicsUiState = clonePhysicsEntry(nd.physicsUiState);
    }
    if (nd.imageMedia) {
      if (!obj.userData) obj.userData = {};
      const segs = Array.isArray(nd.imageMedia.segments) && nd.imageMedia.segments.length
        ? normalizeVideoSegments(nd.imageMedia.segments, Infinity)
        : undefined;
      obj.userData.imageMedia = {
        ...nd.imageMedia,
        chroma: nd.imageMedia.chroma ? { ...nd.imageMedia.chroma } : undefined,
        ...(segs
          ? {
              segments: segs,
              selectedSegmentId:
                nd.imageMedia.selectedSegmentId && segs.some((s) => s.id === nd.imageMedia.selectedSegmentId)
                  ? nd.imageMedia.selectedSegmentId
                  : (segs[0]?.id || null),
            }
          : {}),
      };
      mediaRestores.push(obj);
    }
    if (nd.videoMedia) {
      if (!obj.userData) obj.userData = {};
      const segs = normalizeVideoSegments(nd.videoMedia.segments || [], nd.videoMedia.duration);
      obj.userData.videoMedia = {
        ...nd.videoMedia,
        chroma: nd.videoMedia.chroma ? { ...nd.videoMedia.chroma } : undefined,
        segments: segs,
        selectedSegmentId:
          nd.videoMedia.selectedSegmentId && segs.some((s) => s.id === nd.videoMedia.selectedSegmentId)
            ? nd.videoMedia.selectedSegmentId
            : (segs[0]?.id || null),
      };
      mediaRestores.push(obj);
    }
    if (nd.audioMedia) {
      if (!obj.userData) obj.userData = {};
      const segs = normalizeVideoSegments(nd.audioMedia.segments || [], nd.audioMedia.duration);
      obj.isAudio = true;
      obj.pickable = false;
      obj.exportable = false;
      obj.outline = false;
      obj.userData.audioMedia = {
        ...nd.audioMedia,
        peaks: Array.isArray(nd.audioMedia.peaks) ? nd.audioMedia.peaks.slice() : [],
        segments: segs,
        selectedSegmentId:
          nd.audioMedia.selectedSegmentId && segs.some((s) => s.id === nd.audioMedia.selectedSegmentId)
            ? nd.audioMedia.selectedSegmentId
            : (segs[0]?.id || null),
      };
      mediaRestores.push(obj);
    }

    for (const ch of nd.children || []) {
      const childObj = await buildNode(ch);
      if (childObj) obj.add(childObj);
    }
    return obj;
  };

  for (const rootData of sceneData.nodes || []) {
    const rootObj = await buildNode(rootData);
    if (rootObj) {
      viewport.scene.add(rootObj);
      sceneStore.userObjects.push(rootObj);
    }
  }

  // Vincular Skeletons tras construir todo el árbol
  viewport.scene.updateMatrixWorld(true);
  const isValidMat16 = (arr) =>
    Array.isArray(arr) &&
    arr.length === 16 &&
    arr.every((v) => typeof v === 'number' && Number.isFinite(v));
  for (const { mesh, skeletonData } of skinnedBindings) {
    try {
      const rawBones = Array.isArray(skeletonData.boneUids) ? skeletonData.boneUids : [];
      const bones = rawBones.map((uid) => (uid ? uidToNode.get(uid) || null : null));
      // Mantener los índices alineados aunque falte algún hueso en un archivo antiguo; solo omitir si no queda ninguno.
      if (!bones.length || !bones.some(Boolean)) continue;
      const rawInverses = Array.isArray(skeletonData.boneInverses) ? skeletonData.boneInverses : null;
      const hasAnyValidInverse = Boolean(
        rawInverses &&
        rawInverses.length === bones.length &&
        rawInverses.some((arr) => isValidMat16(arr))
      );
      const inverses = hasAnyValidInverse
        ? rawInverses.map((arr, i) => {
            const m = new Mat4();
            if (isValidMat16(arr)) {
              m.elements.set(arr);
            } else if (bones[i]) {
              bones[i].updateWorldMatrix(true, false);
              m.copyInverse(bones[i].matrixWorld);
            }
            return m;
          })
        : null;
      const sk = new Skeleton(bones, inverses);
      // Si ya existen inversas guardadas válidas, no recalcularlas al ligar para mantener alineación tras mover o posar.
      sk.autoInverses = hasAnyValidInverse ? false : Boolean(skeletonData.autoInverses);
      let bindMat = null;
      if (isValidMat16(skeletonData.bindMatrix)) {
        bindMat = new Mat4();
        bindMat.elements.set(skeletonData.bindMatrix);
      } else if (skeletonData.autoInverses || !hasAnyValidInverse) {
        mesh.updateWorldMatrix(true, false);
        const refIdx = hasAnyValidInverse ? bones.findIndex((b, i) => b && inverses[i]) : -1;
        if (refIdx >= 0) {
          const refBone = bones[refIdx];
          refBone.updateWorldMatrix(true, false);
          const relBone = new Mat4().copyInverse(mesh.matrixWorld).multiply(refBone.matrixWorld);
          const relInv = new Mat4().copyInverse(relBone);
          const boneBindWorld = new Mat4().copyInverse(inverses[refIdx]);
          bindMat = new Mat4().multiplyMatrices(boneBindWorld, relInv);
        } else {
          bindMat = mesh.matrixWorld.clone();
        }
      }
      mesh.bind(sk, bindMat);
    } catch (skErr) {
      console.warn('[restoreProjectSceneData] Esqueleto omitido por error:', skErr);
    }
    await maybeYield(10);
  }
  for (const { node, rawIkRig } of ikRigRestores) {
    const ikData = deserializeIkRigData(rawIkRig, uidToNode);
    if (ikData) {
      if (!node.userData) node.userData = {};
      node.userData.ikRig = ikData;
    }
  }
  for (const { node, rawConstraints } of constraintRestores) {
    const cList = deserializeConstraintsData(rawConstraints, uidToNode);
    if (cList) {
      if (!node.userData) node.userData = {};
      node.userData.constraints = cList;
    }
  }
  SkeletonHelper.invalidateScene(viewport.scene, {
    gizmo: viewport.gizmo,
    picker: viewport.picker,
    mixer: sceneStore.mixer,
  });

  // Contadores y grupos de texturas
  if (sceneData.counters) {
    sceneStore.objectCounter = sceneData.counters.objectCounter || sceneStore.userObjects.length;
    sceneStore.folderCounter = sceneData.counters.folderCounter || 0;
    sceneStore.cameraCounter = sceneData.counters.cameraCounter || 0;
    sceneStore.lightCounter = sceneData.counters.lightCounter || 0;
    sceneStore.particleCounter = sceneData.counters.particleCounter || 0;
  }
  // Espacios y carpetas de texturas por objeto / grupo
  sceneStore.textureSpaces = {};
  if (sceneData.textureSpaces && typeof sceneData.textureSpaces === 'object') {
    for (const [spaceId, raw] of Object.entries(sceneData.textureSpaces)) {
      if (!raw || typeof raw !== 'object') continue;
      const folders = Array.isArray(raw.folders)
        ? raw.folders
            .filter((f) => f && f.id)
            .map((f) => ({
              id: String(f.id),
              name: String(f.name || 'Carpeta'),
              collapsed: Boolean(f.collapsed),
            }))
        : [];
      sceneStore.textureSpaces[String(spaceId)] = {
        folderCounter: Math.max(folders.length, Number(raw.folderCounter) || folders.length),
        folders,
      };
    }
  }
  sceneStore.paintTextures = [];
  if (Array.isArray(sceneData.paintTextureEntries)) {
    for (const idx of sceneData.paintTextureEntries) {
      const pt = textures[idx];
      if (pt && pt.isTexture && !sceneStore.paintTextures.includes(pt)) {
        sceneStore.paintTextures.push(pt);
      }
    }
  }
  sceneStore.importedTextures = [];
  if (Array.isArray(sceneData.importedTextureEntries)) {
    for (const idx of sceneData.importedTextureEntries) {
      const it = textures[idx];
      if (it && it.isTexture) registerImportedTexture(it);
    }
  }
  sceneStore.defaultMaterial = null;
  sceneStore.materials = [];
  sceneStore.materialCounter = 0;
  for (const m of materials) {
    if (m && isDefaultMaterial(m)) {
      sceneStore.defaultMaterial = m;
      break;
    }
  }
  if (Array.isArray(sceneData.materialLibraryEntries)) {
    for (const idx of sceneData.materialLibraryEntries) {
      const mat = materials[idx];
      if (mat) registerSharedMaterial(mat);
    }
  }
  syncMaterialLibraryFromScene();

  // Pre-condition renderer & governor BEFORE environment synthesis and frame 1
  // so reopening a heavy saved project never renders frame 1 at full resolution.
  const effectiveBytes = Math.max(approxGeoBytes + approxTexBytes, Number(projectSizeBytes) || 0);
  const texCount = textures.filter(Boolean).length;
  const sceneStats = {
    totalTriangles,
    uniqueTriangles: totalTriangles,
    totalVertices,
    meshCount,
    textureCount: texCount,
    estimatedBytes: effectiveBytes,
  };
  const isUltraLowDevice = viewport.renderer?.deviceTier === 'ultra-low';
  const isHeavyProject =
    totalTriangles >= 45_000 ||
    effectiveBytes >= 6 * 1024 * 1024 ||
    texCount >= 8 ||
    isUltraLowDevice;
  if (viewport.renderer) {
    if (totalTriangles >= 350_000 || effectiveBytes >= 35 * 1024 * 1024) {
      viewport.renderer.enableMegaModelMode?.(sceneStats);
    }
    if (isHeavyProject) {
      viewport.renderer.applySceneLoadBudget?.(sceneStats, effectiveBytes);
    }
  }
  if (isHeavyProject) await maybeYield(0);

  // Entorno
  const env = sceneData.environment || {};
  if (env.preset === 'custom' && env.customDataUrl) {
    const img = await loadImageAsync(env.customDataUrl);
    if (img) {
      const prevEnv = viewport.scene.environment;
      const gain = Number(env.iblGain);
      const tex =
        Number.isFinite(gain) && gain > 0 && env.isLinear !== false
          ? createEnvironmentFromLinearImage(img, gain, 'custom')
          : createEnvironmentFromImage(img, 'custom');
      if (env.customName) {
        tex.name = env.customName;
        tex.userData.customName = env.customName;
      }
      viewport.scene.environment = tex;
      viewport.scene.environmentPreset = 'custom';
      viewport.scene.environmentIntensity = env.intensity ?? 1.0;
      if (prevEnv && prevEnv !== tex && typeof prevEnv.dispose === 'function') {
        prevEnv.dispose();
      }
      if (dom?.envPreset) {
        const customOpt = dom.envPreset.querySelector('option[value="custom"]');
        if (customOpt) {
          customOpt.hidden = false;
          customOpt.textContent = env.customName
            ? `Archivo: ${env.customName.slice(0, 22)}`
            : 'Archivo personalizado';
        }
        dom.envPreset.value = 'custom';
      }
      if (dom?.envIntensity) dom.envIntensity.value = String(viewport.scene.environmentIntensity);
      if (dom?.envIntensityVal) dom.envIntensityVal.textContent = viewport.scene.environmentIntensity.toFixed(2);
    } else {
      applyEnvironmentPreset?.('none', { intensity: env.intensity ?? 0.65, preserveNeutral: true });
    }
  } else {
    applyEnvironmentPreset?.(env.preset || 'none', { intensity: env.intensity ?? 0.65, preserveNeutral: true });
  }

  // Escenario y Luces
  const st = sceneData.stage || {};
  const nextBgMode = st.bgMode === 'solid' ? 'solid' : 'sky';
  lighting.bgMode = nextBgMode;
  viewport.scene.backgroundMode = nextBgMode;
  if (dom?.bgMode) dom.bgMode.value = nextBgMode;
  if (dom?.bgColorRow) dom.bgColorRow.hidden = nextBgMode === 'sky';
  if (st.bgColor) {
    const normalizedBg = st.bgColor.toLowerCase() === '#121110' ? '#000000' : st.bgColor;
    lighting.fogColorHex = normalizedBg;
    viewport.scene.background = new Color(normalizedBg);
    if (dom?.bgColor) dom.bgColor.value = normalizedBg;
  }
  lighting.fogEnabled = st.fogEnabled !== undefined ? Boolean(st.fogEnabled) : true;
  lighting.fogFar = st.fogFar ?? 38;
  viewport.scene.fog = lighting.fogEnabled ? new Fog(lighting.fogColorHex, 8, lighting.fogFar) : null;
  if (dom?.fogEnabled) dom.fogEnabled.checked = lighting.fogEnabled;
  if (dom?.fogFar) dom.fogFar.value = String(lighting.fogFar);
  if (dom?.fogFarVal) dom.fogFarVal.textContent = String(lighting.fogFar);

  if (sceneStore.grid) {
    sceneStore.grid.visible = st.gridVisible !== false;
    if (dom?.gridVisible) dom.gridVisible.checked = sceneStore.grid.visible;
  }
  if (sceneStore.floor) {
    sceneStore.floor.visible = st.floorVisible !== false;
    if (dom?.floorVisible) dom.floorVisible.checked = sceneStore.floor.visible;
  }
  if (st.referenceBackground?.dataUrl) {
    sceneStore.referenceBackground = {
      dataUrl: st.referenceBackground.dataUrl,
      name: String(st.referenceBackground.name || 'Fondo de referencia'),
      prevFloorVisible:
        st.referenceBackground.prevFloorVisible !== undefined
          ? st.referenceBackground.prevFloorVisible
          : null,
    };
    viewport.scene.transparentBackground = true;
    if (typeof document !== 'undefined') {
      const wrap = dom?.viewportWrap || document.getElementById('viewport-wrap');
      if (wrap) {
        wrap.classList.add('has-ref-bg');
        let refBgEl = document.getElementById('viewport-ref-bg');
        if (!refBgEl) {
          refBgEl = document.createElement('img');
          refBgEl.id = 'viewport-ref-bg';
          refBgEl.className = 'viewport-ref-bg';
          refBgEl.alt = '';
          refBgEl.draggable = false;
          wrap.prepend(refBgEl);
        }
        refBgEl.src = sceneStore.referenceBackground.dataUrl;
        refBgEl.hidden = false;
      }
    }
  } else {
    sceneStore.referenceBackground = null;
    viewport.scene.transparentBackground = false;
    if (typeof document !== 'undefined') {
      const refBgEl = document.getElementById('viewport-ref-bg');
      if (refBgEl) {
        refBgEl.hidden = true;
        refBgEl.removeAttribute('src');
      }
      (dom?.viewportWrap || document.getElementById('viewport-wrap'))?.classList.remove('has-ref-bg');
    }
  }
  if (lighting.ambientLight) {
    const ambInt = st.ambientIntensity !== undefined ? st.ambientIntensity : 0;
    lighting.ambientLight.intensity = ambInt;
    if (!lighting.ambientLight.userData) lighting.ambientLight.userData = {};
    lighting.ambientLight.userData.enabled = true;
    lighting.ambientLight.visible = true;
    if (dom?.ambIntensity) dom.ambIntensity.value = String(ambInt);
    if (dom?.ambIntensityVal) dom.ambIntensityVal.textContent = Number(ambInt).toFixed(2);
  }
  const nextNeutral = st.neutralMode !== undefined ? Boolean(st.neutralMode) : true;
  if (lighting.dirLight) {
    const dCfg = st.dirLight || {};
    lighting.dirLight.intensity = dCfg.intensity ?? 0;
    const dirVis = dCfg.visible !== undefined ? Boolean(dCfg.visible) : Number(lighting.dirLight.intensity || 0) > 0;
    if (!lighting.dirLight.userData) lighting.dirLight.userData = {};
    lighting.dirLight.userData.enabled = dirVis;
    lighting.dirLight.visible = dirVis;
    lighting.dirLight.color.set(dCfg.color ?? 0xfff3df);
    lighting.dirLight.castShadow = Boolean(dCfg.castShadow);
    lighting.dirLight.shadow.mapSize = dCfg.mapSize ?? 1024;
    lighting.dirLight.shadow.autoQuality = dCfg.autoQuality !== false;
    lighting.dirLight.shadow.radius = dCfg.radius ?? 1.25;
    if (dCfg.position) {
      lighting.dirLight.position.set(dCfg.position[0], dCfg.position[1], dCfg.position[2]);
    }
    if (dom?.dirEnabled) {
      dom.dirEnabled.checked = Boolean(!nextNeutral && dirVis && Number(lighting.dirLight.intensity || 0) > 0);
    }
    if (dom?.dirIntensity) dom.dirIntensity.value = String(lighting.dirLight.intensity);
    if (dom?.dirIntensityVal) dom.dirIntensityVal.textContent = Number(lighting.dirLight.intensity).toFixed(1);
    if (dom?.dirColor) dom.dirColor.value = lighting.dirLight.color.getStyle();
    if (dom?.dirShadows) dom.dirShadows.checked = lighting.dirLight.castShadow;
    if (dom?.dirShadowSoft) dom.dirShadowSoft.value = String(lighting.dirLight.shadow.radius);
    if (dom?.dirShadowSoftVal) dom.dirShadowSoftVal.textContent = Number(lighting.dirLight.shadow.radius).toFixed(2);
    syncShadowResolutionUI?.();
  }
  if (lighting.pointLight) {
    const pCfg = st.pointLight || {};
    lighting.pointLight.intensity = pCfg.intensity ?? 0;
    const ptVis = pCfg.visible !== undefined ? Boolean(pCfg.visible) : Number(lighting.pointLight.intensity || 0) > 0;
    if (!lighting.pointLight.userData) lighting.pointLight.userData = {};
    lighting.pointLight.userData.enabled = ptVis;
    lighting.pointLight.visible = ptVis;
    lighting.pointLight.color.set(pCfg.color ?? 0xffffff);
    lighting.pointLight.castShadow = Boolean(pCfg.castShadow);
    if (lighting.pointLight.shadow) {
      lighting.pointLight.shadow.mapSize = pCfg.mapSize ?? 1024;
      lighting.pointLight.shadow.autoQuality = pCfg.autoQuality !== false;
      lighting.pointLight.shadow.radius = pCfg.radius ?? 1.25;
    }
    if (pCfg.position) {
      lighting.pointLight.position.set(pCfg.position[0], pCfg.position[1], pCfg.position[2]);
    }
    if (dom?.pointIntensity) dom.pointIntensity.value = String(lighting.pointLight.intensity);
    if (dom?.pointIntensityVal) dom.pointIntensityVal.textContent = Number(lighting.pointLight.intensity).toFixed(1);
    if (dom?.pointColor) dom.pointColor.value = lighting.pointLight.color.getStyle();
    if (dom?.pointShadows) dom.pointShadows.checked = lighting.pointLight.castShadow;
  }
  lighting.orbitLight = Boolean(st.orbitLight);
  if (dom?.dirOrbit) dom.dirOrbit.checked = lighting.orbitLight;
  let hasRestoredShadowCaster = Boolean(
    lighting.dirLight?.castShadow || lighting.pointLight?.castShadow
  );
  if (!hasRestoredShadowCaster && Array.isArray(sceneStore.userObjects)) {
    for (const uo of sceneStore.userObjects) {
      uo?.traverse?.((n) => {
        if (n?.isLight && n.castShadow) hasRestoredShadowCaster = true;
      });
      if (hasRestoredShadowCaster) break;
    }
  }
  const nextShadows = st.shadowsEnabled !== undefined
    ? Boolean(st.shadowsEnabled)
    : hasRestoredShadowCaster;
  lighting.shadowsEnabled = nextShadows;
  if (viewport.renderer) {
    viewport.renderer.shadowsEnabled = nextShadows;
  }
  if (dom?.dirShadows && lighting.dirLight) {
    dom.dirShadows.checked = Boolean(nextShadows && lighting.dirLight.castShadow);
    syncShadowResolutionUI?.();
  }
  if (dom?.pointShadows && lighting.pointLight) {
    dom.pointShadows.checked = Boolean(nextShadows && lighting.pointLight.castShadow);
  }
  setNeutralLightingMode?.(nextNeutral, { silent: true });

  // Restaurar animaciones
  if (timeline) {
    timeline.clearAllClips();
    const tlState = sceneData.timeline || {};
    timeline.defaultDuration = tlState.defaultDuration || 3.0;
    timeline.loopMode = tlState.loopMode || 'repeat';
    timeline.speed = tlState.speed ?? 1;
    timeline.autoKeyframe = tlState.autoKeyframe !== false;
    timeline.snap = tlState.snap !== false;

    const restoredClips = [];
    for (const cData of sceneData.clips || []) {
      const clip = new AnimationClip(cData.name || 'Animación', cData.duration ?? 3.0);
      for (const tData of cData.tracks || []) {
        try {
          if (!tData || !Array.isArray(tData.times)) continue;
          let track = null;
          if (tData.trackType === 'quaternion') {
            track = new QuaternionKeyframeTrack(tData.name, tData.times, tData.values, tData.interpolation);
            if (tData.preserveSign) track.preserveSign = true;
            if (Array.isArray(tData.axisHints)) {
              track.axisHints = tData.axisHints.map((a) =>
                Array.isArray(a) && a.length === 3 ? [Number(a[0]) || 0, Number(a[1]) || 0, Number(a[2]) || 0] : null
              );
            }
          } else if (tData.trackType === 'color') {
            track = new ColorKeyframeTrack(tData.name, tData.times, tData.values, tData.interpolation);
          } else if (tData.trackType === 'boolean') {
            track = new BooleanKeyframeTrack(tData.name, tData.times, tData.values, 'step');
          } else if (tData.trackType === 'object') {
            const vals = (tData.values || []).map((ref) => {
              if (!ref) return null;
              if (ref.ref === 'node') return uidToNode.get(ref.uid) || null;
              if (ref.ref === 'texture') return textures[ref.idx] || null;
              return null;
            });
            track = new ObjectKeyframeTrack(tData.name, tData.times, vals, 'step');
          } else if (tData.trackType === 'number') {
            track = new NumberKeyframeTrack(tData.name, tData.times, tData.values, tData.interpolation);
          } else if (tData.trackType === 'numberArray') {
            track = new NumberArrayKeyframeTrack(tData.name, tData.times, tData.values, tData.valueSize || 1, tData.interpolation);
          } else {
            track = new VectorKeyframeTrack(tData.name, tData.times, tData.values, tData.interpolation);
          }
          if (tData.property) track.property = tData.property;
          if (tData.targetUid && uidToNode.has(tData.targetUid)) {
            track.target = uidToNode.get(tData.targetUid);
          }
          clip.addTrack(track);
        } catch (trackErr) {
          console.warn('[restoreProjectSceneData] Pista de animación omitida:', trackErr);
        }
      }
      const owner = cData.ownerUid ? uidToNode.get(cData.ownerUid) || null : null;
      if (owner) {
        timeline.registerImportedClips(owner, [clip]);
      } else {
        timeline.allClips.push(clip);
      }
      restoredClips.push(clip);
    }

    const activeIdx = tlState.activeClipIndex ?? -1;
    if (activeIdx >= 0 && restoredClips[activeIdx]) {
      timeline.currentClip = restoredClips[activeIdx];
    } else {
      timeline.currentClip = restoredClips[0] || null;
    }
    timeline.currentTime = tlState.currentTime || 0;
    sceneStore.animations = timeline.getAllClips();
    if (mediaRestores.length) {
      await Promise.allSettled(
        mediaRestores.map((n) =>
          n.userData?.audioMedia
            ? restoreAudioMediaRuntime(n, viewport.scene)
            : restoreMediaNodeRuntime(n, timeline.currentTime || 0)
        )
      );
    }
    if (timeline.currentTime > 0 && restoredClips.length) {
      timeline.evaluateAt(timeline.currentTime, sceneStore.userObjects, viewport.scene);
    }
  } else if (mediaRestores.length) {
    await Promise.allSettled(
      mediaRestores.map((n) =>
        n.userData?.audioMedia ? restoreAudioMediaRuntime(n, viewport.scene) : restoreMediaNodeRuntime(n, 0)
      )
    );
  }

  // Restaurar cámara del visor
  const vc = sceneData.viewportCamera;
  if (vc) {
    const useOrtho = vc.type === 'orthographic';
    if (vc.fov && viewport.perspCam) {
      viewport.perspCam.fov = vc.fov;
      viewport.perspCam.updateProjection();
      if (dom?.cameraFov) dom.cameraFov.value = String(vc.fov);
      if (dom?.cameraFovVal) dom.cameraFovVal.textContent = `${vc.fov}°`;
    }
    if (vc.orthoHalfH) viewport.orthoHalfH = vc.orthoHalfH;
    const cam = useOrtho ? viewport.orthoCam : viewport.perspCam;
    if (cam) {
      viewport.camera = cam;
      if (vc.position) cam.position.set(vc.position[0], vc.position[1], vc.position[2]);
      if (viewport.controls) {
        viewport.controls.camera = cam;
        if (vc.target) viewport.controls.target.set(vc.target[0], vc.target[1], vc.target[2]);
        viewport.controls.syncFromCamera();
      }
      if (viewport.gizmo) viewport.gizmo.camera = cam;
      if (dom?.cameraType) dom.cameraType.value = useOrtho ? 'orthographic' : 'perspective';
      if (dom?.fovRow) dom.fovRow.hidden = useOrtho;
    }
    if (vc.activeSceneCameraUid && uidToNode.has(vc.activeSceneCameraUid)) {
      const sceneCam = uidToNode.get(vc.activeSceneCameraUid);
      if (sceneCam?.isCamera) enterCameraView?.(sceneCam);
    }
  }

  if (sceneData.physics && typeof sceneData.physics === 'object') {
    const ph = sceneData.physics;
    if (Number.isFinite(Number(ph.gravity))) physicsSystem.gravity = Number(ph.gravity);
    if (Number.isFinite(Number(ph.timeScale))) {
      physicsSystem.timeScale = Math.max(0.1, Math.min(3.0, Number(ph.timeScale)));
    }
    if (typeof ph.floorEnabled === 'boolean') physicsSystem.floorEnabled = ph.floorEnabled;
    if (Number.isFinite(Number(ph.floorY))) physicsSystem.floorY = Number(ph.floorY);
    if (typeof ph.quality === 'string') physicsSystem.setQuality?.(ph.quality);
  } else {
    physicsSystem.gravity = -9.8;
    physicsSystem.timeScale = 1.0;
    physicsSystem.floorEnabled = true;
    physicsSystem.floorY = 0;
    physicsSystem.setQuality?.('medium');
  }

  viewport.scene.traverse((n) => {
    const list = n?.userData?.physics;
    if (Array.isArray(list) && list.some((e) => e?.type === 'fluid' && e.role === 'domain')) {
      physicsSystem.syncDomainPreview(n);
    }
  });

  if (sceneData.physics?.bakedFluid?.data) {
    try {
      const bfMeta = sceneData.physics.bakedFluid;
      const bytes = decodeTypedArray(bfMeta.data);
      if (bytes && bytes.byteLength >= 20) {
        const decoded = decodeBakedFluidBinary(bytes);
        decoded.owner = bfMeta.ownerUid ? (uidToNode.get(bfMeta.ownerUid) || null) : null;
        decoded.sourceMeshes = Array.isArray(bfMeta.sourceMeshUids)
          ? bfMeta.sourceMeshUids.map((uid) => uidToNode.get(uid)).filter(Boolean)
          : [];
        decoded.coveredFlows = Array.isArray(bfMeta.coveredFlowUids)
          ? bfMeta.coveredFlowUids.map((uid) => uidToNode.get(uid)).filter(Boolean)
          : [];
        decoded.keepSourceVisible = Boolean(bfMeta.keepSourceVisible);
        decoded.meshEnabled = bfMeta.meshEnabled !== false;
        decoded.domainType = bfMeta.domainType || 'liquid';
        decoded.backend = bfMeta.backend || null;
        decoded.materialHint = bfMeta.materialHint ? { ...bfMeta.materialHint } : null;
        if (Number.isFinite(Number(bfMeta.fps))) decoded.fps = Number(bfMeta.fps);
        if (Number.isFinite(Number(bfMeta.resolution))) decoded.resolution = Number(bfMeta.resolution);
        physicsSystem.setBakedFluid(decoded, viewport.scene);
      }
    } catch (bakeErr) {
      console.warn('[restoreProjectSceneData] No se pudo restaurar el horneado de fluido:', bakeErr);
    }
  }

  if (isHeavyProject) await maybeYield(0);
  selectObject?.(null);
  syncSelectedUI?.();
  syncAnimationUI?.();
  renderObjectList?.();
  syncAllRanges();
  return true;
}
