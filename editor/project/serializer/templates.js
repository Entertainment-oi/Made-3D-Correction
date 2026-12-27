import {
  Scene,
  Fog,
  Color,
  PerspectiveCamera,
  OrthographicCamera,
  Renderer,
  Mesh,
  Object3D,
  StandardMaterial,
  AmbientLight,
  DirectionalLight,
  PointLight,
  BoxGeometry,
  PlaneGeometry,
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  IcosahedronGeometry,
  CapsuleGeometry,
  TorusKnotGeometry,
  ParticleEmitter,
  autoScaleObject,
  loadGLTFLoader,
  loadOBJLoader,
  loadFBXLoader,
  loadDRACOLoader,
  loadPrismaLoader,
  loadZipLoader,
  loadGLTFExporter,
} from '../../../made3d.module.js';
import {
  extractZipFilesRecursive,
  inspectArchiveFiles,
  isZipFileLike,
} from '../../../src/loaders/zipModelIndex.js';
import { MatcapMaterial, HologramMaterial, ToonMaterial } from '../../../src/modules/stylized.js';
import { NodeShaderMaterial } from '../../../src/materials/NodeShaderMaterial.js';
import { createDefaultShaderGraph } from '../../../src/shaders/ShaderNodeRegistry.js';
import { AnimationClip } from '../../../src/modules/animation.js';
import { addNodeConstraint, solveCranks, evaluateSceneConstraints, Rigger, applyHydraulicAssembly } from '../../../src/modules/rigging.js';
import { createProceduralEnvironment } from '../../../src/modules/environment.js';
import {
  detectDeviceTier,
  detectMobile,
  getMaxTextureDimForTier,
} from '../../../src/render/rendererHelpers.js';
import { PROJECT_FORMAT_VERSION } from './buffers.js';
import { canvasToDataUrlAsync, prewarmSceneTextureCache } from './textures.js';
import { serializeStudioScene, restoreProjectSceneData } from './sceneGraph.js';
import { buildCinematic026Template } from './cinematicTemplate.js';
import { buildMadeBikerTemplate } from './madeBikerTemplate.js';

function getHubImportMaxTextureDim() {
  try {
    const isMobile = detectMobile();
    const tier = detectDeviceTier(null);
    return getMaxTextureDimForTier(tier, 'auto', isMobile, 4096);
  } catch (_) {
    return 2048;
  }
}

export function captureViewportThumbnail(viewport, sceneStore, cameraView, { width = 360, height = 202 } = {}) {
  if (!viewport?.renderer || !viewport?.scene) return null;
  const activeCam = cameraView?.activeSceneCam || viewport.camera || viewport.perspCam;
  if (!activeCam) return null;
  try {
    const cv = viewport.renderer.renderToCanvas(viewport.scene, activeCam, width, height, {
      hideHelpers: true,
      includeGrid: false,
      opaque: true,
      viewportCamera: activeCam,
    });
    if (!cv) return null;
    const webp = cv.toDataURL('image/webp', 0.72);
    if (webp && webp.startsWith('data:image/webp')) return webp;
    return cv.toDataURL('image/jpeg', 0.76);
  } catch (_) {
    try {
      const domCv = viewport.renderer.domElement;
      if (domCv && domCv.width > 0 && domCv.height > 0) {
        const thumb = document.createElement('canvas');
        thumb.width = width;
        thumb.height = height;
        const ctx = thumb.getContext('2d');
        if (ctx) {
          ctx.drawImage(domCv, 0, 0, width, height);
          return thumb.toDataURL('image/jpeg', 0.76);
        }
      }
    } catch (_) {
      /* ignore */
    }
    return null;
  }
}

export async function captureViewportThumbnailAsync(viewport, sceneStore, cameraView, { width = 360, height = 202 } = {}) {
  if (!viewport?.renderer || !viewport?.scene) return null;
  const activeCam = cameraView?.activeSceneCam || viewport.camera || viewport.perspCam;
  if (!activeCam) return null;
  try {
    const cv = viewport.renderer.renderToCanvas(viewport.scene, activeCam, width, height, {
      hideHelpers: true,
      includeGrid: false,
      opaque: true,
      viewportCamera: activeCam,
    });
    if (!cv) return null;
    const webp = await canvasToDataUrlAsync(cv, 'image/webp', 0.72);
    if (webp && webp.startsWith('data:image/webp')) return webp;
    return await canvasToDataUrlAsync(cv, 'image/jpeg', 0.76);
  } catch (_) {
    return captureViewportThumbnail(viewport, sceneStore, cameraView, { width, height });
  }
}

export function createBlankProjectSceneData(template = 'empty') {
  const base = {
    version: PROJECT_FORMAT_VERSION,
    savedAt: Date.now(),
    counters: { objectCounter: 0, folderCounter: 0, cameraCounter: 0, lightCounter: 0 },
    viewportCamera: {
      type: 'perspective',
      fov: 50,
      orthoHalfH: 5.5,
      position: [6.5, 4.8, 8.2],
      target: [0, 0, 0],
      activeSceneCameraUid: null,
    },
    environment: { preset: 'none', intensity: 0.65, customDataUrl: null },
    stage: {
      bgMode: 'sky',
      bgColor: '#000000',
      fogEnabled: true,
      fogFar: 38,
      gridVisible: true,
      floorVisible: true,
      neutralMode: true,
      shadowsEnabled: false,
      orbitLight: false,
      ambientIntensity: 0,
      dirLight: {
        visible: false,
        intensity: 0,
        color: 0xfff3df,
        castShadow: false,
        mapSize: 1024,
        autoQuality: true,
        radius: 1.25,
        position: [7, 10, 6],
      },
      pointLight: {
        visible: false,
        intensity: 0,
        color: 0xffffff,
        castShadow: false,
        mapSize: 1024,
        autoQuality: true,
        radius: 1.25,
        position: [-4.5, 3.2, -3.5],
      },
    },
    textures: [],
    materials: [],
    nodes: [],
    timeline: null,
    clips: [],
  };

  if (template === 'empty') return base;

  const scene = new Scene();
  const userObjects = [];
  const spinObjects = new Set();
  let showcaseClip = null;
  let emblem = null;
  let motorClip = null;
  let motorGroup = null;
  let cinematicResult = null;
  let madeBikerResult = null;

  if (template === 'cinematic_026') {
    cinematicResult = buildCinematic026Template({ scene, base, userObjects });
  } else if (template === 'made_biker' || template === 'made_biker_mom') {
    madeBikerResult = buildMadeBikerTemplate({ scene, base, userObjects, mom: template === 'made_biker_mom' });
  } else if (template === 'cube') {
    const mesh = new Mesh(
      new BoxGeometry(1.4, 1.4, 1.4),
      new StandardMaterial({ color: 0xf59e0b, shininess: 40 })
    );
    mesh.name = 'Cubo 1';
    mesh.position.set(0, 0.7, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    userObjects.push(mesh);
    base.viewportCamera.position = [4.2, 3.1, 5.2];
    base.viewportCamera.target = [0, 0.7, 0];
  } else if (template === 'sculpt') {
    const mesh = new Mesh(
      new SphereGeometry(1.1, 40, 28),
      new MatcapMaterial({ color: 0xd99b78, glossiness: 0.55, metalness: 0.1 })
    );
    mesh.name = 'Arcilla 1';
    mesh.position.set(0, 1.1, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    userObjects.push(mesh);
    base.viewportCamera.position = [3.8, 2.5, 4.6];
    base.viewportCamera.target = [0, 1.1, 0];
  } else if (template === 'rig') {
    const rig = Rigger.createSampleIkModel({ color: 0x38bdf8, shininess: 42 });
    rig.name = 'Personaje IK';
    scene.add(rig);
    userObjects.push(rig);
    base.viewportCamera.position = [3.6, 1.9, 4.4];
    base.viewportCamera.target = [0, 0.98, 0];
  } else if (template === 'showcase') {
    base.stage.bgMode = 'sky';
    base.stage.bgColor = '#0d1117';
    base.stage.fogEnabled = true;
    base.stage.fogFar = 45;
    base.stage.neutralMode = false;
    base.stage.shadowsEnabled = true;
    base.environment = { preset: 'sunset', intensity: 0.85 };
    base.stage.dirLight = {
      visible: true,
      intensity: 1.3,
      color: 0xffeedd,
      castShadow: true,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [7, 10, 6],
    };
    base.stage.pointLight = {
      visible: true,
      intensity: 8.5,
      color: 0xff6b1a,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [-2.2, 1.4, -0.6],
    };

    // 1. Pedestal Stage
    const pedestal = new Mesh(
      new CylinderGeometry(2.4, 2.6, 0.4, 32),
      new StandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 })
    );
    pedestal.name = 'Pedestal Showcase';
    pedestal.position.set(0, 0.2, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    scene.add(pedestal);
    userObjects.push(pedestal);

    // 2. Torus Ring Trim
    const trim = new Mesh(
      new TorusGeometry(1.6, 0.08, 16, 32),
      new StandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.25 })
    );
    trim.name = 'Anillo Decorativo';
    trim.position.set(0, 0.42, 0);
    trim.rotation.x = Math.PI / 2;
    trim.castShadow = true;
    trim.receiveShadow = true;
    scene.add(trim);
    userObjects.push(trim);

    // 3. IK Rig Character
    const rigModel = Rigger.createSampleIkModel({ color: 0x38bdf8, shininess: 45 });
    rigModel.name = 'Personaje IK';
    rigModel.position.set(-1.3, 0.4, 0.4);
    scene.add(rigModel);
    userObjects.push(rigModel);

    // 4. Lava Orb & Fire Particle Emitter
    const lavaSphere = new Mesh(
      new SphereGeometry(0.65, 32, 24),
      new StandardMaterial({ color: 0xff4500 })
    );
    lavaSphere.name = 'Orbe de Lava (Shader)';
    lavaSphere.position.set(-0.8, 1.35, -0.6);
    lavaSphere.castShadow = true;
    lavaSphere.receiveShadow = true;
    scene.add(lavaSphere);
    userObjects.push(lavaSphere);

    const lavaGraph = createDefaultShaderGraph('lava', { color: '#ff5500', roughness: 0.2, metallic: 0.1 });
    lavaSphere.material = new NodeShaderMaterial({
      shaderId: 'shader_lava_demo',
      shaderName: 'Shader de Lava',
      graph: lavaGraph,
      roughness: 0.2,
      metalness: 0.1,
    });

    const fireEmitter = new ParticleEmitter({
      preset: 'fire',
      name: 'Efecto Fuego',
      rate: 32,
      size: 0.32,
      prewarm: true,
    });
    fireEmitter.position.set(-0.8, 2.1, -0.6);
    scene.add(fireEmitter);
    userObjects.push(fireEmitter);

    // 5. Mystical Crystal with Hologram & Bubbles
    const crystal = new Mesh(
      new IcosahedronGeometry(0.6, 0),
      new MatcapMaterial({ color: 0x38bdf8, glossiness: 0.8, metalness: 0.3 })
    );
    crystal.name = 'Cristal Holográfico';
    crystal.position.set(0.9, 1.45, -0.4);
    crystal.castShadow = true;
    crystal.receiveShadow = true;
    scene.add(crystal);
    userObjects.push(crystal);

    crystal.material = new HologramMaterial({
      color: 0x38bdf8,
      stripeColor: 0x06b6d4,
      scanlineDensity: 24,
    });

    const bubbleEmitter = new ParticleEmitter({
      preset: 'bubbles',
      name: 'Aura Mística',
      rate: 22,
      size: 0.28,
      prewarm: true,
    });
    bubbleEmitter.position.set(0.9, 1.45, -0.4);
    scene.add(bubbleEmitter);
    userObjects.push(bubbleEmitter);

    // 6. Toon Mascot Trophy
    const trophy = new Mesh(
      new CapsuleGeometry(0.4, 0.8, 8, 24),
      new StandardMaterial({ color: 0xec4899 })
    );
    trophy.name = 'Mascota Toon';
    trophy.position.set(0.0, 1.3, 0.8);
    trophy.castShadow = true;
    trophy.receiveShadow = true;
    scene.add(trophy);
    userObjects.push(trophy);

    trophy.material = new ToonMaterial({
      color: 0xec4899,
      steps: 3,
      outlineWidth: 0.04,
    });

    // 7. Golden Emblem (TorusKnot) with animation clip
    emblem = new Mesh(
      new TorusKnotGeometry(0.45, 0.15, 64, 16, 2, 3),
      new StandardMaterial({ color: 0xf59e0b, metalness: 0.9, roughness: 0.2 })
    );
    emblem.name = 'Emblema Made3D';
    emblem.position.set(0.0, 2.6, 0.0);
    emblem.castShadow = true;
    emblem.receiveShadow = true;
    scene.add(emblem);
    userObjects.push(emblem);
    spinObjects.add(emblem);

    showcaseClip = new AnimationClip('Showcase Loop', 4.0);
    emblem.position.set(0, 2.6, 0);
    showcaseClip.setObjectKeyframe(emblem, 0, ['position']);
    emblem.position.set(0, 2.88, 0);
    showcaseClip.setObjectKeyframe(emblem, 2.0, ['position']);
    emblem.position.set(0, 2.6, 0);
    showcaseClip.setObjectKeyframe(emblem, 4.0, ['position']);

    // 8. Secondary Cyan PointLight
    const cyanLight = new PointLight(0x38bdf8, 7.0, 10, 2);
    cyanLight.name = 'Luz de Acento';
    cyanLight.position.set(2.5, 3.2, 1.8);
    scene.add(cyanLight);
    userObjects.push(cyanLight);

    // 9. Showcase Cinematic Camera
    const showcaseCam = new PerspectiveCamera(45, 16 / 9, 0.1, 500);
    showcaseCam.name = 'Cámara Showcase';
    showcaseCam.position.set(4.5, 2.8, 6.2);
    showcaseCam.lookAt(0, 1.2, 0);
    scene.add(showcaseCam);
    userObjects.push(showcaseCam);

    base.viewportCamera.position = [4.5, 2.8, 6.2];
    base.viewportCamera.target = [0, 1.2, 0];
  } else if (template === 'hydraulic') {
    // Patio de pruebas hidráulicas completo: matriz 6×8 (las 48 combinaciones exactas) + 10 estaciones especiales
    base.stage.bgMode = 'sky';
    base.stage.bgColor = '#0d1117';
    base.stage.fogEnabled = true;
    base.stage.fogFar = 80;
    base.stage.neutralMode = false;
    base.stage.shadowsEnabled = false;
    base.stage.ambientIntensity = 0.35;
    base.environment = { preset: 'studio', intensity: 0.9 };
    base.stage.dirLight = {
      visible: true,
      intensity: 1.2,
      color: 0xfff3df,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [14, 24, 18],
    };
    base.stage.pointLight = {
      visible: true,
      intensity: 6.0,
      color: 0x38bdf8,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [-10, 8, 10],
    };
    const shiftGeoY = (geo, dy) => {
      const pos = geo?.attributes?.position;
      if (!pos?.array) return geo;
      for (let i = 1; i < pos.array.length; i += 3) pos.array[i] += dy;
      pos.needsUpdate = true;
      geo.computeBoundingBox?.();
      geo.computeBoundingSphere?.();
      return geo;
    };
    const shiftGeoX = (geo, dx) => {
      const pos = geo?.attributes?.position;
      if (!pos?.array) return geo;
      for (let i = 0; i < pos.array.length; i += 3) pos.array[i] += dx;
      pos.needsUpdate = true;
      geo.computeBoundingBox?.();
      geo.computeBoundingSphere?.();
      return geo;
    };
    const makeMat = (color, metalness = 0.62, roughness = 0.34) =>
      new StandardMaterial({ color, metalness, roughness });

    const makeAnchor = (name, color, radius = 0.095) => {
      const m = new Mesh(new SphereGeometry(radius, 14, 10), makeMat(color, 0.28, 0.42));
      m.name = name;
      m.castShadow = true;
      return m;
    };
    const makeTube = (name, r, len, color, centered = false, metalness = 0.78, roughness = 0.26) => {
      const geo = centered
        ? new CylinderGeometry(r, r, len, 18)
        : shiftGeoY(new CylinderGeometry(r, r, len, 18), len * 0.5);
      const m = new Mesh(geo, makeMat(color, metalness, roughness));
      m.name = name;
      m.castShadow = true;
      return m;
    };
    const makePlinth = (name, w, d, color = 0x1e293b) => {
      const m = new Mesh(new BoxGeometry(w, 0.08, d), makeMat(color, 0.18, 0.78));
      m.name = name;
      m.position.set(0, -0.04, 0);
      m.receiveShadow = true;
      return m;
    };
    const makeStation = (name, x, z, pw = 2.4, pd = 2.2) => {
      const g = new Object3D();
      g.name = name;
      g.isFolder = true;
      g.selectChildrenAsGroup = false;
      g.position.set(x, 0, z);
      g.add(makePlinth(`Base ${name}`, pw, pd));
      scene.add(g);
      userObjects.push(g);
      return g;
    };

    // =========================================================================
    // FILA 1 (Frente, z = 2.8) — Mecanismos completos y articulados
    // =========================================================================

    // Estación 49 — Brazo Grúa Simple (Gira la viga amarilla en su bisagra R)
    const craneGroup = makeStation('49. Brazo Grúa (Rota la viga amarilla)', -10.8, -13.4, 2.9, 2.1);

    const craneBase = new Mesh(new BoxGeometry(1.15, 0.36, 0.85), makeMat(0x334155, 0.5, 0.48));
    craneBase.name = 'Base Grúa';
    craneBase.position.set(0, 0.18, 0);
    craneBase.castShadow = true;
    craneBase.receiveShadow = true;

    const craneA = makeAnchor('Anclaje A (Base Grúa)', 0xf97316, 0.088);
    craneA.position.set(0.48, 0.02, 0);
    craneBase.add(craneA);

    const craneArm = new Mesh(shiftGeoX(new BoxGeometry(2.3, 0.22, 0.26), 1.15), makeMat(0xf59e0b, 0.35, 0.4));
    craneArm.name = 'Viga Brazo (Rota aquí en R)';
    craneArm.position.set(-0.32, 0.48, 0);
    craneArm.rotation.z = 0.58;
    craneArm.castShadow = true;
    craneArm.receiveShadow = true;

    const craneB = makeAnchor('Anclaje B (Brazo Grúa)', 0x38bdf8, 0.088);
    craneB.position.set(1.38, -0.05, 0);
    craneArm.add(craneB);

    const craneLowBarrel = makeTube('Cilindro Grúa', 0.095, 0.74, 0x64748b, false, 0.74, 0.32);
    const craneLowRod = makeTube('Vástago Grúa', 0.054, 0.74, 0xe2e8f0, false, 0.92, 0.16);
    craneGroup.add(craneBase, craneArm, craneLowBarrel, craneLowRod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_crane_low',
        name: 'Brazo Grúa',
        anchorA: craneA,
        intermediates: [craneLowBarrel, craneLowRod],
        anchorB: craneB,
        joints: [
          { id: 'tpl_j_crane_arm_r', type: 'R', node: craneArm, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.24, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.78,
        useMaxDist: true,
        maxDist: 1.44,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 50 — Excavadora Articulada (2 brazos + 2 pistones en serie)
    const exGroup = makeStation('50. Excavadora (2 Brazos + 2 Pistones)', -6.8, -13.4, 3.1, 2.2);

    const exBase = new Mesh(new BoxGeometry(1.1, 0.34, 0.9), makeMat(0x1f2937, 0.5, 0.45));
    exBase.name = 'Chasis Excavadora';
    exBase.position.set(-0.25, 0.17, 0);
    exBase.castShadow = true;
    exBase.receiveShadow = true;

    const exAnc1A = makeAnchor('Excavadora A1 (Chasis)', 0xf97316, 0.082);
    exAnc1A.position.set(0.45, 0.08, 0);
    exBase.add(exAnc1A);

    const exBoom = new Mesh(shiftGeoX(new BoxGeometry(2.0, 0.22, 0.24), 1.0), makeMat(0xfacc15, 0.32, 0.38));
    exBoom.name = 'Pluma (Rota en R)';
    exBoom.position.set(-0.45, 0.48, 0);
    exBoom.rotation.z = 0.85;
    exBoom.castShadow = true;

    const exAnc1B = makeAnchor('Excavadora B1 (Pluma)', 0x38bdf8, 0.08);
    exAnc1B.position.set(1.12, -0.1, 0);
    exBoom.add(exAnc1B);

    const exAnc2A = makeAnchor('Excavadora A2 (Pluma)', 0xf97316, 0.078);
    exAnc2A.position.set(0.72, 0.16, 0);
    exBoom.add(exAnc2A);

    const exStick = new Mesh(shiftGeoX(new BoxGeometry(1.5, 0.17, 0.2), 0.75), makeMat(0xea580c, 0.32, 0.4));
    exStick.name = 'Brazo Frontal (Rota en R)';
    exStick.position.set(1.96, 0, 0);
    exStick.rotation.z = -1.55;
    exStick.castShadow = true;
    exBoom.add(exStick);

    const exAnc2B = makeAnchor('Excavadora B2 (Brazo)', 0x38bdf8, 0.076);
    exAnc2B.position.set(-0.22, 0.12, 0);
    exStick.add(exAnc2B);

    const exBar1 = makeTube('Cilindro Pluma', 0.086, 0.72, 0x475569, false, 0.76, 0.3);
    const exRod1 = makeTube('Vástago Pluma', 0.05, 0.72, 0xe2e8f0, false, 0.92, 0.16);
    const exBar2 = makeTube('Cilindro Brazo', 0.072, 0.85, 0x475569, false, 0.76, 0.3);
    const exRod2 = makeTube('Vástago Brazo', 0.042, 0.85, 0xe2e8f0, false, 0.92, 0.16);

    exGroup.add(exBase, exBoom, exBar1, exRod1, exBar2, exRod2);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_ex_boom',
        name: 'Excavadora · Pluma',
        anchorA: exAnc1A,
        intermediates: [exBar1, exRod1],
        anchorB: exAnc1B,
        joints: [
          { id: 'tpl_j_ex_boom_r', type: 'R', node: exBoom, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.72,
        useMaxDist: true,
        maxDist: 1.48,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );
    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_ex_stick',
        name: 'Excavadora · Brazo',
        anchorA: exAnc2A,
        intermediates: [exBar2, exRod2],
        anchorB: exAnc2B,
        joints: [
          { id: 'tpl_j_ex_stick_r', type: 'R', node: exStick, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.19, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.85,
        useMaxDist: true,
        maxDist: 1.65,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 51 — Compuerta / Escotilla Abatible
    const hatchGroup = makeStation('51. Compuerta Abatible (Bisagra R)', -3.0, -13.4, 2.5, 2.1);

    const hatchFrame = new Mesh(new BoxGeometry(1.4, 0.95, 0.22), makeMat(0x334155, 0.45, 0.52));
    hatchFrame.name = 'Marco Compuerta';
    hatchFrame.position.set(0, 0.475, -0.58);
    hatchFrame.castShadow = true;
    hatchFrame.receiveShadow = true;

    const hatchA = makeAnchor('Anclaje A (Marco)', 0xf97316, 0.082);
    hatchA.position.set(-0.55, -0.25, 0.18);
    hatchFrame.add(hatchA);

    const hatchLid = new Mesh(shiftGeoY(new BoxGeometry(1.45, 1.15, 0.09), 0.575), makeMat(0x14b8a6, 0.36, 0.38));
    hatchLid.name = 'Tapa (Rota en X)';
    hatchLid.position.set(0, 0.96, -0.44);
    hatchLid.rotation.x = 0.72;
    hatchLid.castShadow = true;
    hatchLid.receiveShadow = true;

    const hatchB = makeAnchor('Anclaje B (Tapa)', 0x38bdf8, 0.082);
    hatchB.position.set(-0.55, 0.72, -0.06);
    hatchLid.add(hatchB);

    const hatchBar = makeTube('Cilindro Compuerta', 0.072, 0.85, 0x64748b, false, 0.74, 0.3);
    const hatchRod = makeTube('Vástago Compuerta', 0.04, 0.85, 0xe2e8f0, false, 0.92, 0.16);
    hatchGroup.add(hatchFrame, hatchLid, hatchBar, hatchRod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_hatch',
        name: 'Compuerta Abatible',
        anchorA: hatchA,
        intermediates: [hatchBar, hatchRod],
        anchorB: hatchB,
        joints: [
          { id: 'tpl_j_hatch_r', type: 'R', node: hatchLid, localOffset: [0, 0, 0], axisDir: [1, 0, 0], snapMode: 'center', markerRadius: 0.24, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.75,
        useMaxDist: true,
        maxDist: 1.55,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 52 — Motor 4 Cilindros DOHC/OHC Interactivo (mueve cualquier pistón, biela, volante, árbol de levas, engranaje o ventilador — o pulsa Play)
    motorGroup = makeStation('52. Motor 4 Cilindros (Interactivo + Play)', 0.6, -13.4, 4.0, 2.5);
    const CRANK_Y = 0.50;
    const RADIUS = 0.22;
    const ROD = 0.72;
    const PISTON_H = 0.24;
    const PHASES = [0, Math.PI, Math.PI, 0]; // Orden de encendido real: 1 - 3 - 4 - 2
    const STROKE_OFFSETS = [0, Math.PI * 3, Math.PI, Math.PI * 2]; // Desfase 4 tiempos en radianes de cigüeñal
    const cylX = (i) => -0.9 + i * 0.6;

    // Tren de engranajes tangentes exactos (módulo m = 0.036):
    // Cigüeñal (12d, r=0.216) -> Intermedio (20d, r=0.360, -0.6x) -> Levas (24d, r=0.432, +0.5x exacto 2:1)
    const GEAR_X = -1.36;
    const CRANK_TEETH = 12;
    const IDLER_TEETH = 20;
    const CAM_TEETH = 24;
    const GEAR_MOD = 0.036;
    const CRANK_GR = (CRANK_TEETH * GEAR_MOD) / 2; // 0.216
    const IDLER_GR = (IDLER_TEETH * GEAR_MOD) / 2; // 0.360
    const CAM_GR = (CAM_TEETH * GEAR_MOD) / 2;     // 0.432
    const IDLER_Y = CRANK_Y + CRANK_GR + IDLER_GR; // 1.076
    const CAM_Y = IDLER_Y + IDLER_GR + CAM_GR;     // 1.868

    const makeGearMesh = (label, teeth, pitchR, thick, color, hubColor = 0x475569, owner = null) => {
      const g = new Object3D();
      g.name = label;
      const body = makeTube(`${label} · Cuerpo`, pitchR * 0.91, thick, color, true, 0.76, 0.28);
      body.rotation.z = Math.PI / 2;
      if (owner) body.pickTarget = owner;
      g.add(body);
      const hub = makeTube(`${label} · Cubo`, pitchR * 0.34, thick * 1.35, hubColor, true, 0.85, 0.22);
      hub.rotation.z = Math.PI / 2;
      if (owner) hub.pickTarget = owner;
      g.add(hub);
      // Rayos / aligeramientos y marca naranja para ver claramente la rotación
      const spokeCount = teeth >= 20 ? 4 : 3;
      for (let s = 0; s < spokeCount; s++) {
        const ang = (s / spokeCount) * Math.PI * 2;
        const bar = new Mesh(
          new BoxGeometry(thick * 1.12, pitchR * 0.65, 0.022),
          makeMat(s === 0 ? 0xf97316 : hubColor, s === 0 ? 0.35 : 0.7, 0.32)
        );
        bar.name = `${label} · Radio ${s + 1}`;
        bar.position.set(0, Math.cos(ang) * pitchR * 0.48, Math.sin(ang) * pitchR * 0.48);
        bar.rotation.x = -ang;
        if (owner) bar.pickTarget = owner;
        g.add(bar);
      }
      const toothMat = makeMat(color, 0.78, 0.28);
      for (let t = 0; t < teeth; t++) {
        const ang = (t / teeth) * Math.PI * 2;
        const tooth = new Mesh(
          new BoxGeometry(thick * 0.94, GEAR_MOD * 1.35, GEAR_MOD * 1.25),
          toothMat
        );
        tooth.name = `${label} · Diente ${t + 1}`;
        tooth.position.set(0, Math.cos(ang) * pitchR, Math.sin(ang) * pitchR);
        tooth.rotation.x = -ang;
        if (owner) tooth.pickTarget = owner;
        g.add(tooth);
      }
      return g;
    };

    // Bloque / cárter / bancadas fijas (corte semi-transparente para apreciar todo el mecanismo)
    const blockMat = makeMat(0x1e293b, 0.62, 0.42);
    const alloyMat = makeMat(0x475569, 0.72, 0.34);
    const sump = new Mesh(new BoxGeometry(2.72, 0.16, 0.92), blockMat);
    sump.name = 'Cárter (Base Motor)';
    sump.position.set(0, 0.08, 0);
    sump.castShadow = true;
    sump.receiveShadow = true;
    motorGroup.add(sump);

    for (let bIdx = 0; bIdx < 5; bIdx++) {
      const bx = -1.2 + bIdx * 0.6;
      const saddle = new Mesh(new BoxGeometry(0.11, 0.36, 0.68), alloyMat);
      saddle.name = `Bancada Cigüeñal ${bIdx + 1}`;
      saddle.position.set(bx, 0.30, 0);
      saddle.castShadow = true;
      motorGroup.add(saddle);
    }

    // Placa de culata con corte translúcido + apoyos del árbol de levas
    const headDeck = new Mesh(
      new BoxGeometry(2.58, 0.07, 0.66),
      new StandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.32, metalness: 0.55, roughness: 0.28 })
    );
    headDeck.name = 'Culata (Corte)';
    headDeck.position.set(0, 1.59, 0);
    motorGroup.add(headDeck);

    for (const bx of [-1.2, 0.0, 1.2]) {
      const tower = new Mesh(new BoxGeometry(0.1, 0.32, 0.54), alloyMat);
      tower.name = 'Apoyo Árbol de Levas';
      tower.position.set(bx, 1.78, 0);
      motorGroup.add(tower);
    }

    // Rieles abiertos de tapa de punterías (enmarcan válvulas y árbol de levas sin taparlos)
    for (const sideZ of [-0.30, 0.30]) {
      const rail = new Mesh(new BoxGeometry(2.58, 0.055, 0.055), makeMat(0x0ea5e9, 0.45, 0.32));
      rail.name = 'Marco Tapa Válvulas';
      rail.position.set(0, 1.62, sideZ);
      motorGroup.add(rail);
    }

    // 1) Cigüeñal (gira en X; arrastrable desde cualquier pieza del eje, contrapeso o volante)
    const crank = new Object3D();
    crank.name = 'Cigüeñal';
    crank.position.set(0, CRANK_Y, 0);
    const alongX = (mesh, x, y = 0, z = 0, owner = crank) => {
      mesh.position.set(x, y, z);
      mesh.rotation.z = Math.PI / 2;
      if (owner) mesh.pickTarget = owner;
      crank.add(mesh);
      return mesh;
    };
    alongX(makeTube('Eje principal', 0.052, 3.05, 0x94a3b8, true, 0.85, 0.22), -0.05);

    // Volante de inercia con corona dentada y marca naranja
    alongX(makeTube('Volante', 0.36, 0.13, 0x334155, true, 0.65, 0.36), 1.44);
    alongX(makeTube('Corona Volante', 0.38, 0.05, 0x64748b, true, 0.78, 0.28), 1.40);
    const mark = new Mesh(new BoxGeometry(0.05, 0.22, 0.09), makeMat(0xf97316, 0.3, 0.4));
    mark.name = 'Marca del volante';
    mark.position.set(1.51, 0.21, 0);
    mark.pickTarget = crank;
    crank.add(mark);

    // Engranaje delantero del cigüeñal (12 dientes) + polea de accesorios
    const crankGear = makeGearMesh('Engranaje Cigüeñal', CRANK_TEETH, CRANK_GR, 0.11, 0xf59e0b, 0x334155, crank);
    crankGear.position.set(GEAR_X, 0, 0);
    crank.add(crankGear);
    const crankPulley = makeTube('Polea Cigüeñal', 0.16, 0.075, 0x1e293b, true, 0.6, 0.38);
    alongX(crankPulley, -1.52);

    // Bielas (hidráulicos R+R de largo fijo) y pistones (guías hidráulicas Nada+Nada)
    const rods = [];
    const pistons = [];
    const cylBaseY = CRANK_Y + ROD - RADIUS - 0.16; // 0.84 (bajo el PMI 1.00)
    PHASES.forEach((phase, i) => {
      const py = RADIUS * Math.cos(phase);
      const pz = RADIUS * Math.sin(phase);
      const pinRise = Math.sqrt(ROD * ROD - pz * pz);
      const pistonY0 = CRANK_Y + py + pinRise;

      alongX(makeTube(`Muñequilla ${i + 1}`, 0.046, 0.22, 0xe2e8f0, true, 0.9, 0.18), cylX(i), py, pz);
      for (const side of [-0.13, 0.13]) {
        const web = new Mesh(new BoxGeometry(0.052, RADIUS + 0.16, 0.14), makeMat(0x64748b, 0.72, 0.34));
        web.name = `Contrapeso cigüeñal ${i + 1}`;
        web.position.set(cylX(i) + side, py * 0.46, pz * 0.46);
        web.rotation.x = phase;
        web.pickTarget = crank;
        crank.add(web);
      }

      // Anclaje A real (Muñequilla en el cigüeñal, con articulación R)
      const crankPin = makeAnchor(`Anclaje A Cil ${i + 1} (R)`, 0xf97316, 0.052);
      crankPin.position.set(cylX(i), py, pz);
      crankPin.pickTarget = crank;
      crank.add(crankPin);

      // Base fija de la guía hidráulica del cilindro
      const cylBase = makeAnchor(`Base Guía Cil ${i + 1}`, 0x64748b, 0.048);
      cylBase.position.set(cylX(i), cylBaseY, 0);
      motorGroup.add(cylBase);

      // Pistón detallado (cabeza + 3 anillos + bulón + Anclaje B real con R)
      const piston = new Object3D();
      piston.name = `Pistón ${i + 1}`;
      piston.position.set(cylX(i), pistonY0, 0);
      const pBody = makeTube(`Cuerpo Pistón ${i + 1}`, 0.19, PISTON_H, 0x38bdf8, true, 0.78, 0.25);
      pBody.pickTarget = piston;
      piston.add(pBody);
      for (const [ri, ry] of [[1, 0.085], [2, 0.05], [3, 0.015]]) {
        const ring = makeTube(`Anillo ${ri} P${i + 1}`, 0.198, 0.014, 0x1e293b, true, 0.85, 0.25);
        ring.position.set(0, ry, 0);
        ring.pickTarget = piston;
        piston.add(ring);
      }
      const pin = makeTube(`Bulón ${i + 1}`, 0.036, 0.36, 0xe2e8f0, true, 0.92, 0.16);
      pin.rotation.z = Math.PI / 2;
      pin.pickTarget = piston;
      piston.add(pin);
      const pistonPin = makeAnchor(`Anclaje B Cil ${i + 1} (R)`, 0x38bdf8, 0.052);
      pistonPin.position.set(0, 0, 0);
      pistonPin.pickTarget = piston;
      piston.add(pistonPin);

      // Biela detallada (cuerpo + cabeza inferior + pie superior) — movida por hidráulico R+R real
      const rod = new Object3D();
      rod.name = `Biela ${i + 1}`;
      const rodShaft = new Mesh(new BoxGeometry(0.068, ROD * 0.92, 0.052), makeMat(0xf59e0b, 0.62, 0.32));
      rodShaft.name = `Vástago Biela ${i + 1}`;
      rodShaft.pickTarget = rod;
      const bigEnd = makeTube(`Cabeza Biela ${i + 1}`, 0.088, 0.11, 0xd97706, true, 0.72, 0.3);
      bigEnd.rotation.z = Math.PI / 2;
      bigEnd.position.set(0, -ROD * 0.5, 0);
      bigEnd.pickTarget = rod;
      const smallEnd = makeTube(`Pie Biela ${i + 1}`, 0.06, 0.095, 0xe2e8f0, true, 0.85, 0.2);
      smallEnd.rotation.z = Math.PI / 2;
      smallEnd.position.set(0, ROD * 0.5, 0);
      smallEnd.pickTarget = rod;
      rod.add(rodShaft, bigEnd, smallEnd);

      const liner = new Mesh(
        new CylinderGeometry(0.216, 0.216, 0.78, 22, 1, true),
        new StandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.18, metalness: 0.45, roughness: 0.26 })
      );
      liner.name = `Camisa ${i + 1}`;
      liner.position.set(cylX(i), CRANK_Y + ROD, 0);
      motorGroup.add(rod, piston, liner);
      rods.push({ rod, crankPin, pistonPin, cylBase, piston });
      pistons.push(piston);
    });
    motorGroup.add(crank);

    // 2) Engranaje Intermedio (20 dientes, gira a -0.6× opuesto al cigüeñal)
    const idlerGear = makeGearMesh('Engranaje Intermedio', IDLER_TEETH, IDLER_GR, 0.10, 0x2dd4bf, 0x0f766e);
    idlerGear.position.set(GEAR_X, IDLER_Y, 0);
    idlerGear.children.forEach((ch) => { ch.pickTarget = idlerGear; });
    motorGroup.add(idlerGear);

    // 3) Árbol de Levas Superior (OHC, 24 dientes, relación exacta 2:1 = +0.5×)
    const camshaft = new Object3D();
    camshaft.name = 'Árbol de Levas';
    camshaft.position.set(0, CAM_Y, 0);
    const camBar = makeTube('Eje Levas', 0.038, 2.75, 0x94a3b8, true, 0.86, 0.2);
    camBar.rotation.z = Math.PI / 2;
    camBar.pickTarget = camshaft;
    camshaft.add(camBar);

    const camGear = makeGearMesh('Engranaje Levas (2:1)', CAM_TEETH, CAM_GR, 0.10, 0xa855f7, 0x581c87, camshaft);
    camGear.position.set(GEAR_X, 0, 0);
    camGear.rotation.x = Math.PI / CAM_TEETH;
    camshaft.add(camGear);

    // 8 levas excéntricas (4 admisión + 4 escape) + 8 válvulas + 8 resortes
    const VALVE_REST_Y = 1.69; // Centro del vástago en reposo
    const VALVE_LIFT = 0.088;
    const SPRING_H = 0.20;
    const valveSpecs = [];

    STROKE_OFFSETS.forEach((strokeOff, i) => {
      const exhaustPhase = -(strokeOff * 0.5 + Math.PI * 0.75);
      const intakePhase = -(strokeOff * 0.5 + Math.PI * 1.25);
      const specs = [
        { kind: 'Admisión', z: -0.11, phase: intakePhase, color: 0x38bdf8 },
        { kind: 'Escape', z: 0.11, phase: exhaustPhase, color: 0xf97316 },
      ];
      specs.forEach((sp) => {
        // Lóbulo excéntrico de leva (punta orientada exactamente hacia -Y cuando camA === 0)
        const lobeBase = makeTube(`Leva ${sp.kind} ${i + 1}`, 0.064, 0.065, sp.color, true, 0.78, 0.26);
        lobeBase.rotation.z = Math.PI / 2;
        lobeBase.position.set(cylX(i), 0, sp.z);
        lobeBase.pickTarget = camshaft;
        const lobeNose = makeTube(`Punta Leva ${sp.kind} ${i + 1}`, 0.044, 0.062, sp.color, true, 0.85, 0.22);
        lobeNose.rotation.z = Math.PI / 2;
        lobeNose.position.set(cylX(i), -0.072 * Math.cos(sp.phase), -0.072 * Math.sin(sp.phase) + sp.z);
        lobeNose.pickTarget = camshaft;
        camshaft.add(lobeBase, lobeNose);

        // Válvula (plato inferior + vástago + platillo retenedor superior)
        const valve = new Object3D();
        valve.name = `Válvula ${sp.kind} ${i + 1}`;
        const vStem = makeTube(`Vástago Válv ${sp.kind} ${i + 1}`, 0.015, 0.24, 0xe2e8f0, true, 0.9, 0.18);
        const vHead = makeTube(`Plato Válv ${sp.kind} ${i + 1}`, 0.056, 0.018, sp.color, true, 0.78, 0.26);
        vHead.position.set(0, -0.11, 0);
        const vRet = makeTube(`Retenedor Válv ${sp.kind} ${i + 1}`, 0.042, 0.02, 0x334155, true, 0.72, 0.3);
        vRet.position.set(0, 0.10, 0);
        vStem.pickTarget = valve;
        vHead.pickTarget = valve;
        vRet.pickTarget = valve;
        valve.add(vStem, vHead, vRet);
        motorGroup.add(valve);

        // Resorte de válvula (se comprime dinámicamente al abrir la válvula)
        const spring = makeTube(`Resorte ${sp.kind} ${i + 1}`, 0.036, SPRING_H, 0x94a3b8, true, 0.82, 0.24);
        motorGroup.add(spring);

        valveSpecs.push({ valve, spring, x: cylX(i), z: sp.z, phase: sp.phase });
      });
    });
    motorGroup.add(camshaft);

    // 4) Ventilador de enfriamiento (gira 2× más rápido) + Alternador (gira -2.5×)
    const fanGroup = new Object3D();
    fanGroup.name = 'Ventilador';
    fanGroup.position.set(-1.58, 0.98, 0.56);
    const fanHub = makeTube('Cubo Ventilador', 0.085, 0.08, 0x334155, true, 0.72, 0.32);
    fanHub.rotation.z = Math.PI / 2;
    fanHub.pickTarget = fanGroup;
    fanGroup.add(fanHub);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const blade = new Mesh(
        new BoxGeometry(0.02, 0.24, 0.068),
        makeMat(f === 0 ? 0x38bdf8 : 0x0ea5e9, 0.42, 0.34)
      );
      blade.name = `Aspa ${f + 1}`;
      blade.position.set(-0.02, Math.cos(ang) * 0.17, Math.sin(ang) * 0.17);
      blade.rotation.set(-ang, 0.36, 0);
      blade.pickTarget = fanGroup;
      fanGroup.add(blade);
    }
    motorGroup.add(fanGroup);

    const altBody = makeTube('Carcasa Alternador', 0.14, 0.18, 0x475569, true, 0.68, 0.36);
    altBody.rotation.z = Math.PI / 2;
    altBody.position.set(-1.35, 0.86, -0.52);
    motorGroup.add(altBody);
    const altPulley = makeGearMesh('Polea Alternador', 8, 0.095, 0.06, 0xec4899, 0x1e293b);
    altPulley.position.set(-1.52, 0.86, -0.52);
    altPulley.children.forEach((ch) => { ch.pickTarget = altPulley; });
    motorGroup.add(altPulley);

    // Conectar los 4 cilindros y las 4 bielas usando EL SISTEMA HIDRÁULICO REAL (A, B, R, Nada+Nada)
    motorGroup.updateMatrixWorld(true, true);
    rods.forEach(({ rod, crankPin, pistonPin, cylBase, piston }, i) => {
      // Guía hidráulica lineal del cilindro (Nada + Nada): mantiene el pistón recto en su camisa
      applyHydraulicAssembly(
        {
          rigId: `tpl_hyd_motor_cyl_${i + 1}`,
          name: `Motor · Cilindro ${i + 1} (Guía)`,
          anchorA: cylBase,
          intermediates: [],
          anchorB: piston,
          joints: [],
          useMinDist: true,
          minDist: +(CRANK_Y + ROD - RADIUS - cylBaseY).toFixed(3),
          useMaxDist: true,
          maxDist: +(CRANK_Y + ROD + RADIUS - cylBaseY).toFixed(3),
          enforceStroke: true,
          axis: '+y',
        },
        scene,
        { isPreview: false, preservePositions: true }
      );
      // Biela hidráulica rígida (R + R): une la muñequilla A del cigüeñal con el bulón B del pistón
      applyHydraulicAssembly(
        {
          rigId: `tpl_hyd_motor_rod_${i + 1}`,
          name: `Motor · Biela ${i + 1} (R+R)`,
          anchorA: crankPin,
          intermediates: [rod],
          anchorB: pistonPin,
          joints: [
            { id: `tpl_j_mot_ra_${i + 1}`, type: 'R', node: crankPin, localOffset: [0, 0, 0], axisDir: [1, 0, 0], snapMode: 'center', markerRadius: 0.12, lockAxes: true },
            { id: `tpl_j_mot_rb_${i + 1}`, type: 'R', node: pistonPin, localOffset: [0, 0, 0], axisDir: [1, 0, 0], snapMode: 'center', markerRadius: 0.12, lockAxes: true },
          ],
          useMinDist: true,
          minDist: ROD,
          useMaxDist: true,
          maxDist: ROD,
          enforceStroke: true,
          axis: '+y',
        },
        scene,
        { isPreview: false, preservePositions: true }
      );
      // Asegurar largo fijo exacto de biela (minDist === maxDist === ROD)
      for (const c of rod.userData?.constraints || []) {
        if (c && c.type === 'piston') {
          c.minDist = ROD;
          c.maxDist = ROD;
          c.useMinDist = true;
          c.useMaxDist = true;
          c.slide = 0.5;
        }
      }
    });

    // Engranajes de distribución, árbol de levas, válvulas, resortes, ventilador y alternador
    addNodeConstraint(idlerGear, 'crank', { target: crank, rigRole: 'gear', gearRatio: -CRANK_TEETH / IDLER_TEETH, phase: Math.PI / IDLER_TEETH, axisDir: [1, 0, 0] });
    addNodeConstraint(camshaft, 'crank', { target: crank, rigRole: 'gear', gearRatio: CRANK_TEETH / CAM_TEETH, phase: 0, axisDir: [1, 0, 0] });
    addNodeConstraint(fanGroup, 'crank', { target: crank, rigRole: 'gear', gearRatio: 2.0, phase: 0, axisDir: [1, 0, 0] });
    addNodeConstraint(altPulley, 'crank', { target: crank, rigRole: 'gear', gearRatio: -2.5, phase: 0, axisDir: [1, 0, 0] });
    valveSpecs.forEach(({ valve, spring, x, z, phase }) => {
      addNodeConstraint(valve, 'crank', {
        target: crank, rigRole: 'valve', gearRatio: 0.5, crankRadius: VALVE_LIFT, rodLength: SPRING_H, phase, localOffset: [x, VALVE_REST_Y - CRANK_Y, z],
      });
      addNodeConstraint(spring, 'crank', {
        target: crank, rigRole: 'spring', gearRatio: 0.5, crankRadius: VALVE_LIFT, rodLength: SPRING_H, phase, localOffset: [x, VALVE_REST_Y - CRANK_Y, z],
      });
    });

    addNodeConstraint(crank, 'hinge', { name: 'Cigüeñal · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.22 });
    addNodeConstraint(idlerGear, 'hinge', { name: 'Engranaje Intermedio · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.16 });
    addNodeConstraint(camshaft, 'hinge', { name: 'Árbol de Levas · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.18 });
    addNodeConstraint(fanGroup, 'hinge', { name: 'Ventilador · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.14 });
    addNodeConstraint(altPulley, 'hinge', { name: 'Alternador · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.14 });

    // Ciclo completo de 4 tiempos (720° cigüeñal = 360° árbol de levas) en 1 sola pista
    const STEPS = 48;
    const DURATION = 3.2;
    motorClip = new AnimationClip('Motor en marcha', DURATION);
    for (let k = 0; k <= STEPS; k++) {
      crank.rotation.set((k / STEPS) * Math.PI * 4, 0, 0);
      motorClip.setObjectKeyframe(crank, (k / STEPS) * DURATION, ['quaternion']);
    }
    for (const track of motorClip.tracks) track.interpolation = 'linear';
    crank.rotation.set(0, 0, 0);
    evaluateSceneConstraints(motorGroup);
    solveCranks(motorGroup);

    // =========================================================================
    // MATRIZ COMPLETA 6×8 = TODAS LAS 48 COMBINACIONES
    //   Filas (extremos A / B): Nada, R, R2, R+R, R2+R2, R+R2
    //   Columnas (puntos):      ∅, P, RINT, RINT2, P+RINT, P+RINT2, RINT+RINT2, P+RINT+RINT2
    // =========================================================================
    const makeWaypointAnchor = (name, role) => {
      const wp = new Object3D();
      wp.name = name;
      wp.isHydraulicWaypoint = true;
      wp.exportable = false;
      wp.castShadow = false;
      wp.receiveShadow = false;
      wp.userData = { isHydraulicWaypoint: true, waypointRole: role };
      return wp;
    };

    const END_PAIRS = [
      { id: 'none', label: 'Nada', a: null, b: null, padColor: 0x334155, tipColor: 0x64748b },
      { id: 'r', label: 'R', a: 'R', b: null, padColor: 0x065f46, tipColor: 0x10b981 },
      { id: 'r2', label: 'R2', a: 'R2', b: null, padColor: 0x581c87, tipColor: 0xa855f7 },
      { id: 'rr', label: 'R+R', a: 'R', b: 'R', padColor: 0x0f766e, tipColor: 0x2dd4bf },
      { id: 'r2r2', label: 'R2+R2', a: 'R2', b: 'R2', padColor: 0x701a75, tipColor: 0xe879f9 },
      { id: 'rr2', label: 'R+R2', a: 'R', b: 'R2', padColor: 0x1d4ed8, tipColor: 0x38bdf8 },
    ];

    const WP_COMBOS = [
      { id: '0', label: 'Pistón', roles: [], colors: [0x334155, 0x64748b, 0xe2e8f0], collar: 0x94a3b8 },
      { id: 'p', label: 'P', roles: ['P'], colors: [0x78350f, 0xb45309, 0xfcd34d], collar: 0xf59e0b },
      { id: 'rint', label: 'RINT', roles: ['RINT'], colors: [0x115e59, 0x0d9488, 0x5eead4], collar: 0x2dd4bf },
      { id: 'rint2', label: 'RINT2', roles: ['RINT2'], colors: [0x581c87, 0x7e22ce, 0xd8b4fe], collar: 0xc084fc },
      { id: 'print', label: 'P+RINT', roles: ['P', 'RINT'], colors: [0x164e63, 0x0891b2, 0x67e8f9], collar: 0x06b6d4 },
      { id: 'print2', label: 'P+RINT2', roles: ['P', 'RINT2'], colors: [0x831843, 0xbe185d, 0xf9a8d4], collar: 0xec4899 },
      { id: 'rr12', label: 'RINT+RINT2', roles: ['RINT', 'RINT2'], colors: [0x0c4a6e, 0x0284c7, 0x7dd3fc], collar: 0x38bdf8 },
      { id: 'all', label: 'P+RINT+RINT2', roles: ['P', 'RINT', 'RINT2'], colors: [0x7c2d12, 0xc2410c, 0xfdba74], collar: 0xf97316 },
    ];

    const ROLE_PALETTE = {
      P: { seg: [0x78350f, 0xb45309, 0xf59e0b], collar: 0xf59e0b },
      RINT: { seg: [0x115e59, 0x0f766e, 0x14b8a6], collar: 0x2dd4bf },
      RINT2: { seg: [0x581c87, 0x6b21a8, 0x7e22ce], collar: 0xc084fc },
    };

    const buildMultiWaypointRig = ({
      group,
      rigId,
      name,
      tag,
      baseY = 0.22,
      segments,
      endJoints = null, // { a?: 'R'|'R2'|null, b?: 'R'|'R2'|null }
      tipBoxColor = null,
      tipScaleR = 0.9,
      padColor = null,
      wpMoveMode = 'freeze',
    }) => {
      if (padColor !== null) {
        const pad = new Mesh(new BoxGeometry(0.46, 0.14, 0.42), makeMat(padColor, 0.45, 0.46));
        pad.name = `Pedestal (${tag})`;
        pad.position.set(0, baseY - 0.11, 0);
        pad.castShadow = true;
        pad.receiveShadow = true;
        group.add(pad);
      }
      const anchorA = makeAnchor(`Anclaje A (${tag})`, 0xf97316, 0.095 * (segments[0].scaleR || 1));
      anchorA.position.set(0, baseY, 0);
      group.add(anchorA);

      const intermediates = [];
      const waypoints = [];
      const chainOrder = [{ kind: 'A', node: anchorA }];
      let y = baseY;
      let totalMax = 0;

      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        const sr = seg.scaleR || 1;
        const radii = [
          +(0.132 * sr * (1 - s * 0.08)).toFixed(3),
          +(0.112 * sr * (1 - s * 0.08)).toFixed(3),
          +(0.092 * sr * (1 - s * 0.08)).toFixed(3),
        ];
        const centered = [false, true, false];
        const metals = [0.68 + s * 0.04, 0.74 + s * 0.04, 0.8 + s * 0.04];
        const roughs = [0.34 - s * 0.03, 0.28 - s * 0.03, 0.22 - s * 0.02];

        for (let k = 0; k < 3; k++) {
          const isLastTip = s === segments.length - 1 && k === 2;
          const m = makeTube(
            isLastTip ? `Vástago (${tag})` : `Etapa ${s + 1}.${k + 1} (${tag})`,
            Math.max(0.036, radii[k]),
            seg.tubeLen,
            seg.colors[k],
            centered[k],
            Math.min(0.95, metals[k]),
            Math.max(0.12, roughs[k])
          );
          group.add(m);
          intermediates.push(m);
          chainOrder.push({ kind: 'M', node: m });
        }

        y += seg.span;
        totalMax += seg.maxSeg;

        if (s < segments.length - 1) {
          const wpRole = seg.role || 'RINT';
          const wp = makeWaypointAnchor(`${wpRole} ${s + 1} (${tag})`, wpRole);
          wp.position.set(0, y, 0);
          group.add(wp);

          const linkedTargets = [];
          if (seg.collarColor !== null && seg.collarColor !== undefined) {
            const collar = makeTube(`Collarín ${s + 1} (${tag})`, Math.max(0.075, 0.116 * sr), 0.12 * sr, seg.collarColor, true, 0.45, 0.35);
            collar.position.set(0, y, 0);
            group.add(collar);
            linkedTargets.push(collar);
          }

          const nextSeg = segments[s + 1];
          waypoints.push({
            id: `${rigId}_wp_${s + 1}`,
            role: wpRole,
            node: wp,
            ...(wpRole === 'RINT' ? { axisDir: seg.axisDir || [0, 0, 1] } : {}),
            ...(linkedTargets.length ? { linkedTargets } : {}),
            moveMode: seg.moveMode || wpMoveMode,
            telescoping: true,
            useMinDist: true,
            minDist: 0.05,
            minNextDist: 0.05,
            useMaxDist: true,
            maxDist: seg.maxSeg,
            maxNextDist: nextSeg.maxSeg,
          });
          chainOrder.push({ kind: wpRole, node: wp });
        }
      }

      const anchorB = makeAnchor(`Anclaje B (${tag})`, 0x38bdf8, 0.095 * tipScaleR);
      anchorB.position.set(0, y, 0);
      if (tipBoxColor !== null) {
        const head = new Mesh(new BoxGeometry(0.28 * tipScaleR, 0.2 * tipScaleR, 0.24 * tipScaleR), makeMat(tipBoxColor, 0.38, 0.35));
        head.name = `Cabezal (${tag})`;
        head.position.set(0, 0.1 * tipScaleR, 0);
        head.castShadow = true;
        head.receiveShadow = true;
        head.pickTarget = anchorB;
        anchorB.add(head);
      }
      group.add(anchorB);
      chainOrder.push({ kind: 'B', node: anchorB });

      const joints = [];
      if (endJoints?.a) {
        joints.push({
          id: `${rigId}_ja`,
          type: endJoints.a,
          node: anchorA,
          localOffset: [0, 0, 0],
          axisDir: [0, 0, 1],
          snapMode: 'center',
          markerRadius: 0.19,
          lockAxes: true,
        });
      }
      if (endJoints?.b) {
        joints.push({
          id: `${rigId}_jb`,
          type: endJoints.b,
          node: anchorB,
          localOffset: [0, 0, 0],
          axisDir: [0, 0, 1],
          snapMode: 'center',
          markerRadius: 0.19,
          lockAxes: true,
        });
      }

      applyHydraulicAssembly(
        {
          rigId,
          name,
          anchorA,
          anchorB,
          intermediates,
          waypoints,
          chainOrder,
          joints,
          telescoping: waypoints.length > 0,
          useMinDist: true,
          minDist: segments[0].tubeLen,
          useMaxDist: true,
          maxDist: +totalMax.toFixed(3),
          enforceStroke: true,
          axis: '+y',
        },
        scene,
        { isPreview: false }
      );
    };

    // Generar las 48 combinaciones en una cuadrícula limpia 6×8 (Estaciones 1–48)
    let stationNum = 1;
    const COL_X0 = -12.6;
    const COL_DX = 3.6;
    const ROW_Z0 = 9.0;
    const ROW_DZ = -3.6;

    END_PAIRS.forEach((endPair, rIdx) => {
      const z = +(ROW_Z0 + rIdx * ROW_DZ).toFixed(2);
      WP_COMBOS.forEach((wpCombo, cIdx) => {
        const x = +(COL_X0 + cIdx * COL_DX).toFixed(2);
        const comboLabel = wpCombo.roles.length
          ? (endPair.id === 'none' ? wpCombo.label : `${endPair.label} + ${wpCombo.label}`)
          : endPair.label;
        const stName = `${stationNum}. ${comboLabel}`;
        const rigId = `tpl_hyd_mx_${endPair.id}_${wpCombo.id}`;
        const tag = `C${stationNum}`;
        const stGroup = makeStation(stName, x, z, 2.9, 2.6);

        const segCount = wpCombo.roles.length + 1;
        const segments = [];
        for (let s = 0; s < segCount; s++) {
          const isLast = s === segCount - 1;
          const role = isLast ? null : wpCombo.roles[s];
          const pal = role ? ROLE_PALETTE[role] : null;
          const sr = +(1.02 - s * 0.04).toFixed(2);
          const span = segCount === 1 ? 1.45 : Math.max(0.84, +(1.04 - s * 0.06).toFixed(2));
          const tubeLen = segCount === 1 ? 0.88 : Math.max(0.6, +(span * 0.75).toFixed(2));
          const maxSeg = segCount === 1 ? 1.92 : +(span * 1.32).toFixed(2);
          segments.push({
            span,
            tubeLen,
            maxSeg,
            scaleR: sr,
            ...(role ? { role, collarColor: pal.collar, moveMode: role === 'P' ? 'stretch' : 'freeze' } : {}),
            ...(role === 'RINT' ? { axisDir: [0, 0, 1] } : {}),
            colors: pal ? pal.seg : wpCombo.colors,
          });
        }

        buildMultiWaypointRig({
          group: stGroup,
          rigId,
          name: comboLabel,
          tag,
          baseY: 0.22,
          segments,
          endJoints: { a: endPair.a, b: endPair.b },
          tipBoxColor: endPair.tipColor,
          padColor: endPair.padColor,
          tipScaleR: 0.86,
        });

        stationNum++;
      });
    });

    // =========================================================================
    // FILA TRASERA ESPECIAL (z = -13.4) — Estaciones 53–55 (cadenas 2x y 3x)
    // =========================================================================

    // Estación 53 — 1 SOLA restricción con 2 RINT (1 eje)
    const dblRintGroup = makeStation('53. Doble RINT (1 Restricción · 2 RINT)', 4.6, -13.4, 3.2, 2.5);
    buildMultiWaypointRig({
      group: dblRintGroup,
      rigId: 'tpl_hyd_multi_dbl_rint',
      name: 'Doble RINT (1 Restricción)',
      tag: 'DR',
      baseY: 0.22,
      tipBoxColor: 0xf59e0b,
      tipScaleR: 0.9,
      segments: [
        { span: 1.05, tubeLen: 0.78, maxSeg: 1.38, role: 'RINT', collarColor: 0x14b8a6, scaleR: 1.08, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x0d9488] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.32, role: 'RINT', collarColor: 0x38bdf8, scaleR: 1.0, axisDir: [0, 0, 1], colors: [0x0c4a6e, 0x0369a1, 0x0284c7] },
        { span: 0.95, tubeLen: 0.7, maxSeg: 1.24, scaleR: 0.9, colors: [0x38bdf8, 0x7dd3fc, 0xe0f2fe] },
      ],
    });

    // Estación 54 — 1 SOLA restricción con 2 RINT2 (Libre 3D + cabezal)
    const dblRint2Group = makeStation('54. Doble RINT2 (1 Restricción · 2x 3D)', 8.4, -13.4, 3.2, 2.5);
    buildMultiWaypointRig({
      group: dblRint2Group,
      rigId: 'tpl_hyd_multi_dbl_rint2',
      name: 'Doble RINT2 (1 Restricción)',
      tag: 'DR2',
      baseY: 0.22,
      tipBoxColor: 0xf97316,
      tipScaleR: 0.9,
      segments: [
        { span: 1.05, tubeLen: 0.78, maxSeg: 1.38, role: 'RINT2', collarColor: 0xa855f7, scaleR: 1.08, colors: [0x581c87, 0x6b21a8, 0x7e22ce] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.32, role: 'RINT2', collarColor: 0xf472b6, scaleR: 1.0, colors: [0x831843, 0x9d174d, 0xbe185d] },
        { span: 0.95, tubeLen: 0.7, maxSeg: 1.24, scaleR: 0.9, colors: [0xec4899, 0xf472b6, 0xfce7f3] },
      ],
    });

    // Estación 55 — 1 SOLA restricción con 3 articulaciones (RINT + RINT2 + RINT)
    const triGroup = makeStation('55. Brazo Triple (RINT + RINT2 + RINT)', 12.2, -13.4, 3.4, 2.6);
    buildMultiWaypointRig({
      group: triGroup,
      rigId: 'tpl_hyd_multi_triple',
      name: 'Brazo Triple (1 Restricción)',
      tag: 'TRI',
      baseY: 0.22,
      tipBoxColor: 0x06b6d4,
      tipScaleR: 0.85,
      segments: [
        { span: 0.98, tubeLen: 0.76, maxSeg: 1.32, role: 'RINT', collarColor: 0x2dd4bf, scaleR: 1.14, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x14b8a6] },
        { span: 0.92, tubeLen: 0.7, maxSeg: 1.24, role: 'RINT2', collarColor: 0xc084fc, scaleR: 1.04, colors: [0x581c87, 0x6b21a8, 0x7e22ce] },
        { span: 0.86, tubeLen: 0.64, maxSeg: 1.16, role: 'RINT', collarColor: 0xfbbf24, scaleR: 0.94, axisDir: [0, 0, 1], colors: [0x92400e, 0xb45309, 0xf59e0b] },
        { span: 0.8, tubeLen: 0.58, maxSeg: 1.08, scaleR: 0.84, colors: [0xfbbf24, 0xfde68a, 0xfef3c7] },
      ],
    });

    // =========================================================================
    // FILA FRONTAL ESPECIAL (z = 13.0) — Estaciones 56–58
    // =========================================================================

    // Estación 56 — Separador P no telescópico (M1 abajo topa normal + M2 vinculado + M3 encima + R y R2)
    const sepComboGroup = makeStation('56. Separador P (M1 + M2/M3 + R/R2)', -5.4, 13.0, 3.4, 2.6);
    {
      const sA = makeAnchor('Anclaje A (SEP)', 0xf97316, 0.105);
      sA.position.set(0, 0.22, 0);
      const sM1 = makeTube('Etapa Inferior M1 (SEP)', 0.135, 0.72, 0x334155, false, 0.7, 0.34);
      sM1.position.set(0, 0.22, 0);
      const sP = makeWaypointAnchor('P Separador (SEP)', 'P');
      sP.position.set(0, 1.32, 0);
      const sM2 = makeTube('Collarín Vinculado M2 (SEP)', 0.132, 0.18, 0xf59e0b, true, 0.48, 0.32);
      sM2.position.set(0, 1.32, 0);
      const sM3 = makeTube('Etapa Superior M3 (SEP)', 0.088, 0.85, 0x94a3b8, false, 0.84, 0.22);
      sM3.position.set(0, 1.42, 0);
      const sB = makeAnchor('Anclaje B (SEP)', 0x38bdf8, 0.105);
      sB.position.set(0, 2.42, 0);
      const sHead = new Mesh(new BoxGeometry(0.28, 0.2, 0.24), makeMat(0xf59e0b, 0.4, 0.34));
      sHead.name = 'Cabezal (SEP)';
      sHead.position.set(0, 0.1, 0);
      sHead.castShadow = true;
      sHead.receiveShadow = true;
      sHead.pickTarget = sB;
      sB.add(sHead);
      sepComboGroup.add(sA, sM1, sM2, sM3, sP, sB);
      const sepWp = {
        id: 'tpl_hyd_sep_combo_wp',
        role: 'P',
        node: sP,
        moveMode: 'stretch',
        telescoping: false,
        linkedTargets: [sM2],
        axisDir: [0, 0, 1],
        lockAxes: false,
        useMinDist: true,
        minDist: 0.05,
        minNextDist: 0.05,
      };
      applyHydraulicAssembly(
        {
          rigId: 'tpl_hyd_sep_combo',
          name: 'Separador P Completo',
          anchorA: sA,
          anchorB: sB,
          intermediates: [sM1, sM2, sM3],
          waypoints: [sepWp],
          chainOrder: [
            { kind: 'A', node: sA },
            { kind: 'M', node: sM1 },
            { kind: 'M', node: sM2 },
            { kind: 'M', node: sM3 },
            { kind: 'P', node: sP, wp: sepWp },
            { kind: 'B', node: sB },
          ],
          joints: [
            { id: 'tpl_j_sep_m2_r', type: 'R', node: sM2, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
            { id: 'tpl_j_sep_b_r2', type: 'R2', node: sB, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
          ],
          telescoping: false,
          useMinDist: false,
          useMaxDist: false,
          enforceStroke: true,
          axis: '+y',
        },
        scene,
        { isPreview: false, preservePositions: true }
      );
    }

    // Estación 57 — RINT Z + RINT X (Ejes cruzados 90° tipo cardán)
    const crossRintGroup = makeStation('57. RINT Z + X (Ejes Cruzados 90°)', 0.0, 13.0, 3.4, 2.6);
    buildMultiWaypointRig({
      group: crossRintGroup,
      rigId: 'tpl_hyd_rint_cross',
      name: 'RINT Ejes Cruzados',
      tag: 'RZX',
      baseY: 0.22,
      tipBoxColor: 0x22c55e,
      tipScaleR: 0.9,
      segments: [
        { span: 1.05, tubeLen: 0.78, maxSeg: 1.38, role: 'RINT', collarColor: 0x22c55e, scaleR: 1.08, axisDir: [0, 0, 1], colors: [0x14532d, 0x166534, 0x15803d] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.32, role: 'RINT', collarColor: 0xfacc15, scaleR: 1.0, axisDir: [1, 0, 0], colors: [0x713f12, 0x854d0e, 0xa16207] },
        { span: 0.95, tubeLen: 0.7, maxSeg: 1.24, scaleR: 0.9, colors: [0x4ade80, 0x86efac, 0xdcfce7] },
      ],
    });

    // Estación 58 — Súper Brazo 4 Puntos (P + RINT Z + RINT2 + RINT X)
    const quadGroup = makeStation('58. Súper Brazo 4 Puntos (P+RINT+RINT2)', 5.4, 13.0, 3.8, 2.8);
    buildMultiWaypointRig({
      group: quadGroup,
      rigId: 'tpl_hyd_multi_quad',
      name: 'Súper Brazo 4 Puntos',
      tag: 'QUAD',
      baseY: 0.22,
      tipBoxColor: 0xef4444,
      tipScaleR: 0.85,
      segments: [
        { span: 0.92, tubeLen: 0.7, maxSeg: 1.24, role: 'P', collarColor: 0xf59e0b, scaleR: 1.16, colors: [0x334155, 0x475569, 0x64748b] },
        { span: 0.86, tubeLen: 0.66, maxSeg: 1.16, role: 'RINT', collarColor: 0x2dd4bf, scaleR: 1.08, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x14b8a6] },
        { span: 0.82, tubeLen: 0.62, maxSeg: 1.1, role: 'RINT2', collarColor: 0xc084fc, scaleR: 0.98, colors: [0x581c87, 0x6b21a8, 0x7e22ce] },
        { span: 0.78, tubeLen: 0.58, maxSeg: 1.04, role: 'RINT', collarColor: 0xef4444, scaleR: 0.9, axisDir: [1, 0, 0], colors: [0x7f1d1d, 0x991b1b, 0xb91c1c] },
        { span: 0.74, tubeLen: 0.54, maxSeg: 0.98, scaleR: 0.82, colors: [0xf87171, 0xfca5a5, 0xfee2e2] },
      ],
    });

    base.viewportCamera.position = [0.5, 21.5, 38.0];
    base.viewportCamera.target = [0.0, 1.4, -0.5];
  } else if (template === 'fluid_lab') {
    base.stage.bgMode = 'sky';
    base.stage.bgColor = '#0b1220';
    base.stage.fogEnabled = true;
    base.stage.fogFar = 45;
    base.stage.neutralMode = false;
    base.stage.shadowsEnabled = true;
    base.stage.ambientIntensity = 0.4;
    base.environment = { preset: 'studio', intensity: 1.05 };
    base.stage.dirLight = {
      visible: true,
      intensity: 1.45,
      color: 0xfff8f0,
      castShadow: true,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [6, 12, 8],
    };
    base.stage.pointLight = {
      visible: true,
      intensity: 10.5,
      color: 0x38bdf8,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [-4.2, 4.4, 3.8],
    };

    // Base oscura del tanque para contrastar agua translúcida y espuma blanca
    const floor = new Mesh(
      new BoxGeometry(5.6, 0.14, 4.6),
      new StandardMaterial({ color: 0x162032, metalness: 0.25, roughness: 0.55 })
    );
    floor.name = 'Base Tanque';
    floor.position.set(0, -0.07, 0);
    floor.receiveShadow = true;
    scene.add(floor);
    userObjects.push(floor);

    // Borde trasero sutil para enmarcar el tanque sin tapar la vista frontal
    const backLip = new Mesh(
      new BoxGeometry(5.6, 0.26, 0.12),
      new StandardMaterial({ color: 0x1e293b, metalness: 0.35, roughness: 0.42 })
    );
    backLip.name = 'Borde Tanque';
    backLip.position.set(0, 0.13, -2.24);
    backLip.receiveShadow = true;
    scene.add(backLip);
    userObjects.push(backLip);

    // Escalón colisionador para que el agua forme remanso y cascada corta
    const stepBlock = new Mesh(
      new BoxGeometry(2.1, 0.48, 3.2),
      new StandardMaterial({ color: 0x26354d, metalness: 0.2, roughness: 0.48 })
    );
    stepBlock.name = 'Escalón (Efector)';
    stepBlock.position.set(1.55, 0.24, 0);
    stepBlock.castShadow = true;
    stepBlock.receiveShadow = true;
    stepBlock.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'effector',
        useEffector: true,
        effectorType: 'collision',
        effectorSubframes: 1,
        thickness: 0.05,
        friction: 0.2,
        bounce: 0.18,
        stickiness: 0.04,
        guideStrength: 6,
        guideVelocity: 1.0,
      },
    ];
    scene.add(stepBlock);
    userObjects.push(stepBlock);

    // Roca / obstáculo esférico con colisión esférica analítica justo en la trayectoria del chorro
    const rock = new Mesh(
      new SphereGeometry(0.66, 32, 24),
      new StandardMaterial({ color: 0x334155, metalness: 0.32, roughness: 0.34 })
    );
    rock.name = 'Obstáculo (Efector)';
    rock.position.set(0.32, 1.32, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    rock.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'effector',
        useEffector: true,
        effectorType: 'collision',
        effectorSubframes: 1,
        thickness: 0.04,
        friction: 0.12,
        bounce: 0.28,
        stickiness: 0.01,
        guideStrength: 6,
        guideVelocity: 1.0,
      },
    ];
    scene.add(rock);
    userObjects.push(rock);

    // Desagüe opcional (desactivado por defecto: activa "Usar flujo" para probar Outflow)
    const drain = new Mesh(
      new BoxGeometry(0.8, 0.36, 1.1),
      new StandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.35 })
    );
    drain.name = 'Desagüe (Outflow)';
    drain.position.set(-2.25, 0.18, 0);
    drain.castShadow = false;
    drain.receiveShadow = true;
    drain.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'flow',
        useFlow: false,
        flowType: 'liquid',
        flowBehavior: 'outflow',
        flowSubframes: 0,
        temperature: 1.0,
        density: 1.0,
        fuel: 1.0,
        useInitialVelocity: false,
        initVx: 0,
        initVy: 0,
        initVz: 0,
        flowSpeed: 0,
        dropSize: 1.0,
        scrollOnly: false,
      },
    ];
    scene.add(drain);
    userObjects.push(drain);

    // Emisor continuo (Grifo / Flujo) apuntando hacia el obstáculo esférico
    const spout = new Mesh(
      new CylinderGeometry(0.32, 0.32, 0.28, 24),
      new StandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.2 })
    );
    spout.name = 'Grifo (Flujo)';
    spout.position.set(-1.55, 3.15, 0);
    spout.rotation.z = -Math.PI * 0.42;
    spout.castShadow = true;
    spout.receiveShadow = true;
    spout.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'flow',
        useFlow: true,
        flowType: 'liquid',
        flowBehavior: 'inflow',
        flowSubframes: 1,
        temperature: 1.0,
        density: 1.0,
        fuel: 1.0,
        useInitialVelocity: true,
        initVx: 3.45,
        initVy: -0.45,
        initVz: 0,
        flowSpeed: 4.5,
        dropSize: 1.0,
        scrollOnly: false,
      },
    ];
    scene.add(spout);
    userObjects.push(spout);

    // Dominio transparente con solo aristas listo para seleccionar y pulsar Hornear
    const domain = new Mesh(
      new BoxGeometry(5.6, 4.2, 4.6),
      new StandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.15, depthWrite: false })
    );
    domain.name = 'Dominio Agua';
    domain.position.set(0, 2.1, 0);
    domain.castShadow = false;
    domain.receiveShadow = false;
    domain.userData.domainConfirmed = false;
    domain.userData.physics = [
      {
        type: 'fluid',
        enabled: true,
        role: 'domain',
        domainType: 'liquid',
        resolution: 48,
        timeScale: 1.0,
        substeps: 3,
        borderLeft: true,
        borderRight: true,
        borderFront: true,
        borderBack: true,
        borderTop: true,
        borderBottom: true,
        liquidMethod: 'flip',
        flipRatio: 0.92,
        diffusionPreset: 'water',
        surfaceTension: 0.22,
        viscosity: 0.025,
        diffusion: 0.08,
        particleRadius: 1.05,
        foam: 0.78,
        foamEnabled: true,
        sprayEnabled: true,
        bubblesEnabled: true,
        meshEnabled: true,
        meshSmooth: 2,
        autoWaterMaterial: true,
        adaptiveDomain: false,
        adaptiveMargin: 4,
        buoyancy: 0.65,
        vorticity: 0.35,
        dissolveEnabled: true,
        dissolveSpeed: 1.0,
        flameRate: 1.0,
        flameHeight: 1.0,
        noiseEnabled: false,
        noiseStrength: 1.0,
        noiseScale: 2.0,
        useGuides: true,
        guideWeight: 1.0,
        cacheType: 'modular',
        cacheStart: 1,
        cacheEnd: 120,
        domainPreview: true,
        fieldAll: 1.0,
        gravityScale: 1.0,
        windWeight: 1.0,
        turbulenceWeight: 1.0,
        vortexWeight: 1.0,
        dragWeight: 1.0,
        harmonicWeight: 1.0,
      },
    ];
    scene.add(domain);
    userObjects.push(domain);

    base.viewportCamera.position = [4.6, 3.8, 7.6];
    base.viewportCamera.target = [0.1, 1.55, 0];
  }

  const isShowcase = template === 'showcase';
  const templateClip = cinematicResult?.clip || madeBikerResult?.clip || showcaseClip || motorClip;
  const templateClipOwner = cinematicResult?.owner || madeBikerResult?.owner || (showcaseClip ? emblem : motorGroup);
  const serialized = serializeStudioScene({
    viewport: {
      scene,
      camera: null,
      perspCam: { fov: base.viewportCamera.fov, position: { x: base.viewportCamera.position[0], y: base.viewportCamera.position[1], z: base.viewportCamera.position[2] } },
      controls: { target: { x: base.viewportCamera.target[0], y: base.viewportCamera.target[1], z: base.viewportCamera.target[2] } },
      orthoHalfH: 5.5,
    },
    sceneStore: {
      userObjects,
      spinObjects,
      objectCounter: cinematicResult?.counts?.objectCounter ?? madeBikerResult?.counts?.objectCounter ?? userObjects.length,
      folderCounter: cinematicResult?.counts?.folderCounter ?? madeBikerResult?.counts?.folderCounter ?? 0,
      cameraCounter: cinematicResult?.counts?.cameraCounter ?? madeBikerResult?.counts?.cameraCounter ?? 0,
      lightCounter: cinematicResult?.counts?.lightCounter ?? madeBikerResult?.counts?.lightCounter ?? 0,
      grid: { visible: base.stage.gridVisible !== false },
      floor: { visible: base.stage.floorVisible !== false },
      animations: templateClip ? [templateClip, ...(madeBikerResult?.extraClips || [])] : [],
    },
    lighting: cinematicResult?.lighting || madeBikerResult?.lighting || (isShowcase
      ? { fogColorHex: '#0d1117', fogEnabled: true, fogFar: 45, neutralMode: false, orbitLight: false, ambientLight: { intensity: 0.2 }, dirLight: null, pointLight: null }
      : { fogColorHex: '#000000', fogEnabled: true, fogFar: 55, neutralMode: false, orbitLight: false, ambientLight: { intensity: 0.35 }, dirLight: null, pointLight: null }),
    cameraView: cinematicResult?.camera ? { activeSceneCam: cinematicResult.camera } : null,
    timeline: templateClip ? {
      defaultDuration: cinematicResult ? 30.0 : (madeBikerResult ? 3.6 : 3.0),
      loopMode: 'repeat',
      speed: 1,
      autoKeyframe: Boolean(cinematicResult),
      snap: true,
      currentTime: 0,
      currentClip: templateClip,
      getAllClips: () => [templateClip, ...(madeBikerResult?.extraClips || [])],
      getClipOwner: () => templateClipOwner,
    } : null,
    getCameraMeta: null,
    binaryTypedArrays: true,
  });
  serialized.stage = base.stage;
  serialized.environment = base.environment;
  serialized.viewportCamera = {
    ...base.viewportCamera,
    activeSceneCameraUid: serialized.viewportCamera?.activeSceneCameraUid || null,
  };
  return serialized;
}

export async function renderThumbnailFromScene(
  sourceRoot,
  {
    width = 360,
    height = 202,
    timeoutMs = 12000,
    cameraPos = [4.5, 3.1, 5.5],
    cameraTarget = [0, 1.1, 0],
    bgColor = '#0c0f16',
    neutralLighting = true,
    antialias = true,
  } = {}
) {
  if (!sourceRoot || typeof document === 'undefined') return null;
  let renderer = null;
  let timedOut = false;
  let timer = null;

  const disposeRenderer = () => {
    const target = renderer;
    renderer = null;
    if (!target) return;
    try {
      target.backend?.gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    } catch (_) { /* ignore */ }
    try {
      target.dispose?.();
    } catch (_) { /* ignore */ }
  };

  const renderWork = async () => {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const createdRenderer = await Renderer.create({
      canvas: cv,
      backend: 'webgl2',
      quality: 'low',
      antialias: Boolean(antialias),
    });
    if (timedOut) {
      try { createdRenderer?.backend?.gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.(); } catch (_) {}
      try { createdRenderer?.dispose?.(); } catch (_) {}
      return null;
    }
    renderer = createdRenderer;
    renderer.neutralLighting = Boolean(neutralLighting);

    const thumbScene = new Scene();
    thumbScene.background = new Color(bgColor);
    thumbScene.backgroundMode = 'sky';
    thumbScene.fog = new Fog(bgColor, 10, 42);
    thumbScene.add(new AmbientLight(0xffffff, neutralLighting ? 0.55 : 0.35));
    const keyLight = new DirectionalLight(0xfff3df, neutralLighting ? 1.1 : 1.0);
    keyLight.position.set(7, 10, 6);
    keyLight.target.set(0, 0.8, 0);
    thumbScene.add(keyLight);

    const prevParent = sourceRoot.parent;
    thumbScene.add(sourceRoot);
    try {
      const cam = new PerspectiveCamera(50, width / height, 0.05, 800);
      cam.position.set(cameraPos[0], cameraPos[1], cameraPos[2]);
      cam.lookAt(cameraTarget[0], cameraTarget[1], cameraTarget[2]);
      cam.updateMatrixWorld(true);

      const outCv = renderer.renderToCanvas(thumbScene, cam, width, height, {
        hideHelpers: true,
        includeGrid: false,
        opaque: true,
      });
      if (!outCv || timedOut) return null;
      const webp = await canvasToDataUrlAsync(outCv, 'image/webp', 0.78, 2500);
      if (webp && webp.startsWith('data:image/webp')) return webp;
      if (timedOut) return null;
      return await canvasToDataUrlAsync(outCv, 'image/jpeg', 0.8, 2500);
    } finally {
      if (prevParent) prevParent.add(sourceRoot);
      else thumbScene.remove(sourceRoot);
    }
  };

  try {
    const workPromise = renderWork().catch(() => null);
    if (typeof setTimeout === 'function' && timeoutMs > 0) {
      return await Promise.race([
        workPromise,
        new Promise((resolve) => {
          timer = setTimeout(() => {
            timedOut = true;
            resolve(null);
          }, timeoutMs);
          timer?.unref?.();
        }),
      ]);
    }
    return await workPromise;
  } catch (_) {
    return null;
  } finally {
    if (timer && typeof clearTimeout === 'function') {
      clearTimeout(timer);
      timer = null;
    }
    disposeRenderer();
  }
}

export async function renderThumbnailFromSceneData(
  sceneData,
  { width = 360, height = 202, timeoutMs = 12000 } = {}
) {
  if (!sceneData || typeof document === 'undefined') return null;
  let renderer = null;
  let timedOut = false;
  let timer = null;

  const disposeRenderer = () => {
    const target = renderer;
    renderer = null;
    if (!target) return;
    try {
      target.backend?.gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    } catch (_) { /* ignore */ }
    try {
      target.dispose?.();
    } catch (_) { /* ignore */ }
  };

  const renderWork = async () => {
    const cv = document.createElement('canvas');
    cv.width = width;
    cv.height = height;
    const createdRenderer = await Renderer.create({
      canvas: cv,
      backend: 'webgl2',
      quality: 'medium',
      antialias: true,
    });
    if (timedOut) {
      try { createdRenderer?.backend?.gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.(); } catch (_) {}
      try { createdRenderer?.dispose?.(); } catch (_) {}
      return null;
    }
    renderer = createdRenderer;

    const scene = new Scene();
    const rawBg = sceneData.stage?.bgColor || '#000000';
    const bg = rawBg.toLowerCase() === '#121110' ? '#000000' : rawBg;
    scene.background = new Color(bg);
    scene.backgroundMode = sceneData.stage?.bgMode === 'solid' ? 'solid' : 'sky';
    if (sceneData.stage?.fogEnabled !== false) {
      scene.fog = new Fog(bg, 8, sceneData.stage?.fogFar ?? 38);
    }

    const envPreset = sceneData.environment?.preset || 'none';
    if (envPreset !== 'none' && envPreset !== 'custom') {
      scene.environment = createProceduralEnvironment(envPreset, 64, 32);
      scene.environmentIntensity = sceneData.environment?.intensity ?? 0.65;
    }

    const ambient = new AmbientLight(0xffffff, sceneData.stage?.ambientIntensity ?? 0);
    scene.add(ambient);

    const dirCfg = sceneData.stage?.dirLight || {};
    const dir = new DirectionalLight(dirCfg.color ?? 0xfff3df, dirCfg.intensity ?? 0);
    const dp = dirCfg.position || [7, 10, 6];
    dir.position.set(dp[0], dp[1], dp[2]);
    dir.target.set(0, 0, 0);
    dir.castShadow = Boolean(dirCfg.castShadow);
    dir.shadow.mapSize = 512;
    scene.add(dir);

    const ptCfg = sceneData.stage?.pointLight || {};
    const pt = new PointLight(ptCfg.color ?? 0xffffff, ptCfg.intensity ?? 0, 12, 2);
    const pp = ptCfg.position || [-4.5, 3.2, -3.5];
    pt.position.set(pp[0], pp[1], pp[2]);
    scene.add(pt);

    const fakeViewport = {
      scene,
      renderer,
      perspCam: new PerspectiveCamera(sceneData.viewportCamera?.fov ?? 50, width / height, 0.05, 800),
      orthoCam: new OrthographicCamera(-5.5 * (width / height), 5.5 * (width / height), 5.5, -5.5, 0.05, 800),
      camera: null,
      controls: null,
      gizmo: null,
      picker: null,
      orthoHalfH: 5.5,
    };
    fakeViewport.camera = fakeViewport.perspCam;

    const floor = new Mesh(
      new PlaneGeometry(40, 40),
      new StandardMaterial({ color: 0x16181d, shininess: 8 })
    );
    floor.name = 'Piso';
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.castShadow = false;
    floor.pickable = false;
    floor.exportable = false;
    floor.isFloor = true;
    floor.visible = sceneData.stage?.floorVisible !== false;
    scene.add(floor);

    const fakeStore = {
      grid: null,
      floor,
      userObjects: [],
      spinObjects: new Set(),
      selected: null,
      selectedList: [],
      animations: [],
      objectCounter: 0,
      folderCounter: 0,
      cameraCounter: 0,
      lightCounter: 0,
    };
    const fakeLighting = {
      ambientLight: ambient,
      dirLight: dir,
      pointLight: pt,
      fogColorHex: bg,
      bgMode: sceneData.stage?.bgMode === 'solid' ? 'solid' : 'sky',
      fogEnabled: sceneData.stage?.fogEnabled !== false,
      fogFar: sceneData.stage?.fogFar ?? 38,
      neutralMode: sceneData.stage?.neutralMode !== undefined ? Boolean(sceneData.stage.neutralMode) : true,
      orbitLight: false,
    };

    await restoreProjectSceneData(sceneData, {
      viewport: fakeViewport,
      sceneStore: fakeStore,
      lighting: fakeLighting,
      cameraView: {},
      timeline: null,
      applyEnvironmentPreset: (p, opts) => {
        if (p && p !== 'none') {
          scene.environment = createProceduralEnvironment(p, 64, 32);
          scene.environmentIntensity = opts?.intensity ?? 0.65;
        } else {
          scene.environment = null;
        }
      },
      setNeutralLightingMode: (on) => {
        if (renderer) renderer.neutralLighting = Boolean(on);
      },
    });
    if (timedOut) return null;

    const cam = fakeViewport.camera || fakeViewport.perspCam;
    const vc = sceneData.viewportCamera || {};
    if (vc.position) cam.position.set(vc.position[0], vc.position[1], vc.position[2]);
    const tgt = vc.target || [0, 0, 0];
    cam.lookAt(tgt[0], tgt[1], tgt[2]);
    cam.updateMatrixWorld(true);

    const outCv = renderer.renderToCanvas(scene, cam, width, height, {
      hideHelpers: true,
      includeGrid: false,
      opaque: true,
    });
    if (!outCv || timedOut) return null;
    const webp = await canvasToDataUrlAsync(outCv, 'image/webp', 0.72, 1200);
    if (webp && webp.startsWith('data:image/webp')) return webp;
    if (timedOut) return null;
    return await canvasToDataUrlAsync(outCv, 'image/jpeg', 0.76, 1200);
  };

  try {
    const workPromise = renderWork().catch(() => null);
    if (typeof setTimeout === 'function' && timeoutMs > 0) {
      return await Promise.race([
        workPromise,
        new Promise((resolve) => {
          timer = setTimeout(() => {
            timedOut = true;
            resolve(null);
          }, timeoutMs);
          timer?.unref?.();
        }),
      ]);
    }
    return await workPromise;
  } catch (_) {
    return null;
  } finally {
    if (timer && typeof clearTimeout === 'function') {
      clearTimeout(timer);
      timer = null;
    }
    disposeRenderer();
  }
}

export async function buildProjectFromModelFiles(fileList, { onProgress = null } = {}) {
  let files = Array.from(fileList || []);
  if (!files.length) throw new Error('No se seleccionó ningún archivo.');
  const report = (ratio, label, doneBytes, totalBytes) => {
    if (typeof onProgress === 'function') {
      onProgress(Math.max(0, Math.min(1, Number(ratio) || 0)), label, doneBytes, totalBytes);
    }
  };

  const zipFiles = [];
  for (const f of files) {
    if (await isZipFileLike(f)) zipFiles.push(f);
  }
  if (zipFiles.length) {
    report(0.03, `Revisando ${zipFiles[0].name}…`);
    const { ZipLoader } = await loadZipLoader();
    files = await extractZipFilesRecursive(files, ZipLoader, {
      maxDepth: 2,
      onProgress: (r, msg, d, t) => {
        report(0.03 + Math.max(0, Math.min(1, r)) * 0.22, msg || `Descomprimiendo ${zipFiles[0].name}…`, d, t);
      },
    });
  }

  const archiveInfo = inspectArchiveFiles(files);
  files = archiveInfo.files;
  const mainModel = archiveInfo.mainModel;
  if (!mainModel) {
    throw new Error('Selecciona un archivo .glb, .gltf, .fbx, .prisma, .drc, .obj o .zip con un modelo 3D.');
  }

  const modelBase = zipFiles.length ? 0.25 : 0.04;
  const modelSpan = 0.42;
  const mapModel = (r, msg, d, t) => report(modelBase + Math.max(0, Math.min(1, r)) * modelSpan, msg, d, t);

  const extras = archiveInfo.extras;
  let root = null;
  let clips = [];
  let explicitProjectName = null;

  const maxTexDim = getHubImportMaxTextureDim();

  mapModel(0.02, `Cargando ${mainModel.name}…`, 0, Number(mainModel.size) || 0);
  if (/\.(prisma|prisma3d|proj)$/i.test(mainModel.name)) {
    const { PrismaLoader } = await loadPrismaLoader();
    const loader = new PrismaLoader();
    const prisma = await loader.loadFile(mainModel, extras);
    root = prisma.scene;
    clips = prisma.animations || [];
    if (prisma.meta?.projectName) {
      explicitProjectName = String(prisma.meta.projectName).trim();
    }
    mapModel(1, 'Modelo Prisma cargado');
  } else if (/\.drc$/i.test(mainModel.name)) {
    const { DRACOLoader } = await loadDRACOLoader();
    const loader = new DRACOLoader();
    const geo = await loader.decodeGeometry(await mainModel.arrayBuffer());
    if (!geo?.attributes?.position || geo.attributes.position.count === 0) {
      throw new Error('El archivo .drc no contiene geometría válida.');
    }
    if (!geo.attributes.normal) {
      geo.computeNormals();
    }
    root = new Mesh(geo, new StandardMaterial({ color: 0xcbd5e1, roughness: 0.55 }));
    mapModel(1, 'Modelo Draco cargado');
  } else if (/\.fbx$/i.test(mainModel.name)) {
    const { FBXLoader } = await loadFBXLoader();
    const loader = new FBXLoader();
    const fbx = await loader.loadFile(mainModel, extras, { onProgress: mapModel });
    root = fbx.scene;
    clips = fbx.animations || [];
  } else if (/\.obj$/i.test(mainModel.name)) {
    const { OBJLoader } = await loadOBJLoader();
    const loader = new OBJLoader();
    root = await loader.loadFile(mainModel, extras, {
      onProgress: mapModel,
      streaming: 'auto',
      preserveSourceBlobs: true,
    });
  } else {
    const { GLTFLoader } = await loadGLTFLoader();
    const loader = new GLTFLoader();
    const gltf = await loader.loadFile(mainModel, extras, {
      onProgress: mapModel,
      maxTextureDim: maxTexDim,
      preserveSourceBlobs: true,
    });
    root = gltf.scene;
    clips = gltf.animations || [];
  }

  if (!root) throw new Error('El archivo no contiene geometría válida.');

  report(0.68, 'Ajustando escala del modelo…');
  autoScaleObject(root, { targetSize: 2.8, centerXZ: true, alignBottom: true });
  let totalTriangles = 0;
  let meshCount = 0;
  root.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      meshCount++;
      const geo = node.geometry;
      if (geo) {
        const count = geo.index?.count || geo.attributes?.position?.count || 0;
        totalTriangles += Math.floor(count / 3);
      }
    }
  });
  root.name = explicitProjectName || mainModel.name.replace(/\.[^.]+$/, '') || 'Modelo importado';

  const scene = new Scene();
  scene.add(root);

  const timelineProxy = {
    defaultDuration: 3.0,
    loopMode: 'repeat',
    speed: 1,
    autoKeyframe: false,
    snap: true,
    currentTime: 0,
    currentClip: clips[0] || null,
    getAllClips: () => clips,
    getClipOwner: () => root,
  };

  const tempStore = {
    userObjects: [root],
    spinObjects: new Set(),
    objectCounter: 1,
    folderCounter: 0,
    cameraCounter: 0,
    lightCounter: 0,
    grid: { visible: true },
    floor: { visible: true },
    animations: clips,
  };

  report(0.7, 'Procesando texturas del modelo…');
  await prewarmSceneTextureCache({
    sceneStore: tempStore,
    timeline: timelineProxy,
    maxTextureDim: maxTexDim,
    onProgress: (r, msg) => report(0.7 + r * 0.16, msg),
  });

  report(0.87, 'Serializando proyecto…');
  const sceneData = serializeStudioScene({
    viewport: {
      scene,
      camera: null,
      perspCam: { fov: 50, position: { x: 4.5, y: 3.1, z: 5.5 } },
      controls: { target: { x: 0, y: 1.1, z: 0 } },
      orthoHalfH: 5.5,
    },
    sceneStore: tempStore,
    lighting: {
      fogColorHex: '#000000',
      fogEnabled: true,
      fogFar: 38,
      neutralMode: true,
      orbitLight: false,
      ambientLight: { intensity: 0 },
      dirLight: null,
      pointLight: null,
    },
    cameraView: null,
    timeline: timelineProxy,
    getCameraMeta: null,
    binaryTypedArrays: true,
  });

  sceneData.viewportCamera = {
    type: 'perspective',
    fov: 50,
    orthoHalfH: 5.5,
    position: [4.5, 3.1, 5.5],
    target: [0, 1.1, 0],
    activeSceneCameraUid: null,
  };
  sceneData.environment = { preset: 'none', intensity: 0.65, customDataUrl: null };
  sceneData.stage = {
    bgMode: 'sky',
    bgColor: '#000000',
    fogEnabled: true,
    fogFar: 38,
    gridVisible: true,
    floorVisible: true,
    neutralMode: true,
    orbitLight: false,
    ambientIntensity: 0,
    dirLight: {
      visible: false,
      intensity: 0,
      color: 0xfff3df,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [7, 10, 6],
    },
    pointLight: {
      visible: false,
      intensity: 0,
      color: 0xffffff,
      castShadow: false,
      mapSize: 1024,
      autoQuality: true,
      radius: 1.25,
      position: [-4.5, 3.2, -3.5],
    },
  };

  // Renderizar la vista previa directamente desde el modelo ya cargado sin volver a deserializar la escena completa.
  const isHeavyModel = totalTriangles >= 150000 || meshCount >= 200 || (Number(mainModel?.size) || 0) >= 24 * 1024 * 1024;
  report(0.92, 'Generando vista previa…');
  const thumbnail = await renderThumbnailFromScene(root, {
    width: 360,
    height: 202,
    timeoutMs: isHeavyModel ? 6000 : 10000,
    cameraPos: [4.5, 3.1, 5.5],
    cameraTarget: [0, 1.1, 0],
    bgColor: '#0c0f16',
    neutralLighting: true,
    antialias: !isHeavyModel,
  }).catch(() => null);
  report(0.97, 'Guardando proyecto…');
  return {
    name: root.name,
    sceneData,
    thumbnail,
    objectCount: 1,
    clipCount: clips.length,
  };
}

async function exportProjectWithGLTFExporter(projectRecord, { binary = true, optimize = true, draco = false, onProgress = null } = {}) {
  const sceneData = projectRecord?.sceneData;
  if (!sceneData) throw new Error('Este proyecto está vacío.');
  const report = (r, msg, d, t) => {
    if (typeof onProgress === 'function') {
      onProgress(Math.max(0, Math.min(1, Number(r) || 0)), msg, d, t);
    }
  };

  report(0.08, 'Restaurando escena del proyecto…');
  const scene = new Scene();
  const fakeStore = {
    grid: null,
    floor: null,
    userObjects: [],
    spinObjects: new Set(),
    animations: [],
    objectCounter: 0,
    folderCounter: 0,
    cameraCounter: 0,
    lightCounter: 0,
  };
  const clips = [];
  const timelineProxy = {
    clearAllClips() {},
    registerImportedClips(_owner, list) { clips.push(...list); },
    allClips: clips,
    getAllClips: () => clips,
    evaluateAt() {},
  };

  await restoreProjectSceneData(sceneData, {
    viewport: { scene, perspCam: new PerspectiveCamera(50, 16 / 9, 0.05, 800), orthoCam: null, camera: null },
    sceneStore: fakeStore,
    lighting: { fogColorHex: '#000000' },
    cameraView: {},
    timeline: timelineProxy,
  });

  if (!fakeStore.userObjects.length) {
    throw new Error('El proyecto no contiene objetos 3D para exportar.');
  }

  report(0.28, 'Preparando exportador 3D…');
  const { GLTFExporter } = await loadGLTFExporter();
  const exporter = new GLTFExporter();
  const exportClips = clips.filter((c) => c && c.getKeyframeTimes().length > 0);
  const result = await exporter.parse(scene, {
    binary,
    returnBlob: binary,
    animations: exportClips,
    includeRigging: true,
    includeTextures: true,
    optimize: Boolean(optimize),
    draco: Boolean(draco),
    onProgress: (r, msg, d, t) => report(0.3 + r * 0.65, msg, d, t),
  });

  if (binary) {
    return result instanceof Blob ? result : new Blob([result], { type: 'model/gltf-binary' });
  }
  report(0.96, 'Generando JSON .gltf…');
  const text = JSON.stringify(result, null, 2);
  return new Blob([text], { type: 'model/gltf+json' });
}

export async function exportProjectToGlbBlob(projectRecord, opts = {}) {
  return exportProjectWithGLTFExporter(projectRecord, { ...opts, binary: true });
}

export async function exportProjectToGltfBlob(projectRecord, opts = {}) {
  return exportProjectWithGLTFExporter(projectRecord, { ...opts, binary: false });
}
