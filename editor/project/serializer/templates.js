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
import { MatcapMaterial, HologramMaterial, ToonMaterial } from '../../../src/modules/stylized.js';
import { NodeShaderMaterial } from '../../../src/materials/NodeShaderMaterial.js';
import { createDefaultShaderGraph } from '../../../src/shaders/ShaderNodeRegistry.js';
import { AnimationClip, NumberKeyframeTrack } from '../../../src/modules/animation.js';
import { addNodeConstraint, solveCranks, Rigger, applyHydraulicAssembly } from '../../../src/modules/rigging.js';
import { createProceduralEnvironment } from '../../../src/modules/environment.js';
import { PROJECT_FORMAT_VERSION } from './buffers.js';
import { canvasToDataUrlAsync, prewarmSceneTextureCache } from './textures.js';
import { serializeStudioScene, restoreProjectSceneData } from './sceneGraph.js';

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

  if (template === 'cube') {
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
    // [TEMPORAL] Patio de pruebas hidráulicas (27 estaciones: básicos, R/R2, separador P, RINT/RINT2 y combinaciones múltiples)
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

    // Estación 1 — Brazo Grúa Simple (Gira la viga amarilla en su bisagra R)
    const craneGroup = makeStation('1. Brazo Grúa (Rota la viga amarilla)', -4.9, 2.8, 2.9, 2.1);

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

    // Estación 2 — Excavadora Articulada (2 brazos + 2 pistones en serie)
    const exGroup = makeStation('2. Excavadora (2 Brazos + 2 Pistones)', -1.5, 2.8, 3.1, 2.2);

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

    // Estación 3 — Compuerta / Escotilla Abatible
    const hatchGroup = makeStation('3. Compuerta Abatible (Bisagra R)', 1.8, 2.8, 2.5, 2.1);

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

    // Estación 4 — Elevador Vertical (Plataforma con pistón central y topes rígidos)
    const liftGroup = makeStation('4. Elevador Vertical (Sin rotación)', 4.9, 2.8, 2.4, 2.1);

    const liftBase = new Mesh(new BoxGeometry(1.5, 0.22, 1.25), makeMat(0x334155, 0.45, 0.5));
    liftBase.name = 'Base Elevador';
    liftBase.position.set(0, 0.11, 0);
    liftBase.castShadow = true;
    liftBase.receiveShadow = true;
    const liftA = makeAnchor('Anclaje A (Base Elevador)', 0xf97316, 0.088);
    liftA.position.set(0, 0.12, 0);
    liftBase.add(liftA);

    const liftTop = new Mesh(new BoxGeometry(1.42, 0.18, 1.15), makeMat(0x38bdf8, 0.4, 0.36));
    liftTop.name = 'Plataforma Elevador (Sube/Baja)';
    liftTop.position.set(0, 1.45, 0);
    liftTop.castShadow = true;
    liftTop.receiveShadow = true;
    const liftB = makeAnchor('Anclaje B (Tope Elevador)', 0x0ea5e9, 0.088);
    liftB.position.set(0, -0.09, 0);
    liftTop.add(liftB);

    const liftBar = makeTube('Cilindro Elevador', 0.14, 0.78, 0x475569, false, 0.74, 0.3);
    const liftMid = makeTube('Camisa Elevador', 0.105, 0.72, 0x94a3b8, true, 0.8, 0.24);
    const liftRod = makeTube('Vástago Elevador', 0.068, 0.78, 0xe2e8f0, false, 0.92, 0.15);
    liftGroup.add(liftBase, liftTop, liftBar, liftMid, liftRod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_lift',
        name: 'Elevador Vertical',
        anchorA: liftA,
        intermediates: [liftBar, liftMid, liftRod],
        anchorB: liftB,
        joints: [],
        useMinDist: true,
        minDist: 0.85,
        useMaxDist: true,
        maxDist: 2.1,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // =========================================================================
    // FILA 2 (Centro, z = -0.7) — Combinaciones de Articulaciones y Etapas
    // =========================================================================

    // Estación 5 — Pistón R + R2 (Pivote opuesto)
    const p2Group = makeStation('5. Pistón R + R2 (Asimétrico)', -4.9, -0.7, 2.2, 2.0);
    const p2A = makeAnchor('Anclaje A (R · Z)', 0xf97316, 0.105);
    p2A.position.set(0, 0.25, 0);
    const p2B = makeAnchor('Anclaje B (R2)', 0x38bdf8, 0.105);
    p2B.position.set(0.35, 1.95, 0);
    const p2Barrel = makeTube('Cilindro (R+R2)', 0.12, 0.85, 0x64748b, false, 0.72, 0.34);
    const p2Sleeve = makeTube('Tubo medio (R+R2)', 0.088, 0.8, 0x94a3b8, true, 0.78, 0.26);
    const p2Rod = makeTube('Vástago (R+R2)', 0.058, 0.85, 0xe2e8f0, false, 0.92, 0.16);
    p2Group.add(p2A, p2B, p2Barrel, p2Sleeve, p2Rod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_r_r2',
        name: 'Pistón R + R2',
        anchorA: p2A,
        intermediates: [p2Barrel, p2Sleeve, p2Rod],
        anchorB: p2B,
        joints: [
          { id: 'tpl_j_p2_r', type: 'R', node: p2A, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
          { id: 'tpl_j_p2_r2', type: 'R2', node: p2B, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.88,
        useMaxDist: true,
        maxDist: 2.25,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 6 — Pistón R2 + R2 (Libre Total 3D)
    const p3Group = makeStation('6. Pistón R2 + R2 (Libre Total)', -1.7, -0.7, 2.2, 2.0);
    const p3A = makeAnchor('Anclaje A (R2 Libre)', 0x10b981, 0.105);
    p3A.position.set(0, 0.25, 0);
    const p3B = makeAnchor('Anclaje B (R2 Libre)', 0x38bdf8, 0.105);
    p3B.position.set(-0.25, 1.95, 0.2);
    const p3Barrel = makeTube('Cilindro (R2+R2)', 0.115, 1.0, 0x0ea5e9, false, 0.65, 0.3);
    const p3Rod = makeTube('Vástago (R2+R2)', 0.06, 1.0, 0xe2e8f0, false, 0.92, 0.16);
    p3Group.add(p3A, p3B, p3Barrel, p3Rod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_r2_r2',
        name: 'Pistón R2 + R2',
        anchorA: p3A,
        intermediates: [p3Barrel, p3Rod],
        anchorB: p3B,
        joints: [
          { id: 'tpl_j_p3_r2a', type: 'R2', node: p3A, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
          { id: 'tpl_j_p3_r2b', type: 'R2', node: p3B, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.88,
        useMaxDist: true,
        maxDist: 2.2,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 7 — Pistón R + R (Pivote Opuesto sin bloquearse)
    const p4Group = makeStation('7. Pistón R + R (Pivote Opuesto)', 1.5, -0.7, 2.2, 2.0);
    const p4A = makeAnchor('Anclaje A (R · Z)', 0xf59e0b, 0.105);
    p4A.position.set(0, 0.25, 0);
    const p4B = makeAnchor('Anclaje B (R · X)', 0xef4444, 0.105);
    p4B.position.set(0, 1.95, 0);
    const p4Barrel = makeTube('Cilindro (R+R)', 0.115, 1.0, 0xf97316, false, 0.62, 0.34);
    const p4Rod = makeTube('Vástago (R+R)', 0.06, 1.0, 0xe2e8f0, false, 0.92, 0.16);
    p4Group.add(p4A, p4B, p4Barrel, p4Rod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_r_r',
        name: 'Pistón R + R',
        anchorA: p4A,
        intermediates: [p4Barrel, p4Rod],
        anchorB: p4B,
        joints: [
          { id: 'tpl_j_p4_ra', type: 'R', node: p4A, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
          { id: 'tpl_j_p4_rb', type: 'R', node: p4B, localOffset: [0, 0, 0], axisDir: [1, 0, 0], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.88,
        useMaxDist: true,
        maxDist: 2.2,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 8 — Telescópico 4 Etapas (Largo — prueba de tope máx y no voltearse)
    const teleGroup = makeStation('8. Telescópico 4 Etapas (Largo)', 4.9, -0.7, 2.3, 2.0);
    const teleA = makeAnchor('Anclaje A (Tele)', 0xf97316, 0.105);
    teleA.position.set(0, 0.22, 0);
    const teleB = makeAnchor('Anclaje B (Tele)', 0xa855f7, 0.105);
    teleB.position.set(0, 2.35, 0);
    const tele1 = makeTube('Etapa 1 (Gruesa)', 0.15, 0.82, 0x334155, false, 0.72, 0.34);
    const tele2 = makeTube('Etapa 2', 0.118, 0.78, 0x64748b, true, 0.76, 0.28);
    const tele3 = makeTube('Etapa 3', 0.088, 0.78, 0x94a3b8, true, 0.82, 0.22);
    const tele4 = makeTube('Etapa 4 (Vástago)', 0.056, 0.82, 0xe2e8f0, false, 0.94, 0.14);
    teleGroup.add(teleA, teleB, tele1, tele2, tele3, tele4);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_tele4',
        name: 'Telescópico 4 Etapas',
        anchorA: teleA,
        intermediates: [tele1, tele2, tele3, tele4],
        anchorB: teleB,
        joints: [
          { id: 'tpl_j_tele_r2', type: 'R2', node: teleA, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
          { id: 'tpl_j_tele_r', type: 'R', node: teleB, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.95,
        useMaxDist: true,
        maxDist: 2.85,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // =========================================================================
    // FILA 3 (Atrás, z = -4.3) — Cubos Padre, Sin Jerarquía y Actuador Dual
    // =========================================================================

    // Estación 9 — Nada + Nada (Solo Deslizar — ideal para probar encoger fuerte sin voltearse)
    const p5NoneGroup = makeStation('9. Nada + Nada (Solo Deslizar)', -4.9, -4.3, 2.2, 2.0);
    const p5NoneA = makeAnchor('Anclaje A (Sin R)', 0x64748b, 0.105);
    p5NoneA.position.set(0, 0.25, 0);
    const p5NoneB = makeAnchor('Anclaje B (Sin R)', 0x94a3b8, 0.105);
    p5NoneB.position.set(0, 1.95, 0);
    const p5NoneBarrel = makeTube('Cilindro (Sin R)', 0.115, 1.0, 0x475569, false, 0.68, 0.36);
    const p5NoneRod = makeTube('Vástago (Sin R)', 0.06, 1.0, 0xe2e8f0, false, 0.92, 0.16);
    p5NoneGroup.add(p5NoneA, p5NoneB, p5NoneBarrel, p5NoneRod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_none_none',
        name: 'Pistón Rígido (Sin R/R2)',
        anchorA: p5NoneA,
        intermediates: [p5NoneBarrel, p5NoneRod],
        anchorB: p5NoneB,
        joints: [],
        useMinDist: true,
        minDist: 0.88,
        useMaxDist: true,
        maxDist: 2.2,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 10 — R2 + Nada con Cubos Padre
    const p6Group = makeStation('10. R2 + Nada (Cubos Padre)', -2.1, -4.3, 2.2, 2.0);
    const p6CubeA = new Mesh(new BoxGeometry(0.46, 0.34, 0.46), makeMat(0x10b981, 0.42, 0.38));
    p6CubeA.name = 'Cubo A (Padre de R2)';
    p6CubeA.position.set(0, 0.25, 0);
    p6CubeA.castShadow = true;
    p6CubeA.receiveShadow = true;
    const p6A = makeAnchor('Anclaje A (R2)', 0x10b981, 0.085);
    p6A.position.set(0, 0.17, 0);
    p6CubeA.add(p6A);

    const p6CubeB = new Mesh(new BoxGeometry(0.46, 0.34, 0.46), makeMat(0x6366f1, 0.42, 0.38));
    p6CubeB.name = 'Cubo B (Padre sin R)';
    p6CubeB.position.set(0, 2.02, 0);
    p6CubeB.castShadow = true;
    p6CubeB.receiveShadow = true;
    const p6B = makeAnchor('Anclaje B (Sin R)', 0xc7d2fe, 0.085);
    p6B.position.set(0, -0.17, 0);
    p6CubeB.add(p6B);

    const p6Barrel = makeTube('Cilindro (R2+Nada)', 0.11, 0.78, 0x64748b, false, 0.72, 0.34);
    const p6Rod = makeTube('Vástago (R2+Nada)', 0.056, 0.78, 0xe2e8f0, false, 0.92, 0.16);
    p6Group.add(p6CubeA, p6CubeB, p6Barrel, p6Rod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_r2_none',
        name: 'Cubos R2 + Nada',
        anchorA: p6A,
        intermediates: [p6Barrel, p6Rod],
        anchorB: p6B,
        joints: [
          { id: 'tpl_j_p6_r2', type: 'R2', node: p6A, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.82,
        useMaxDist: true,
        maxDist: 2.05,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 11 — R + Nada con Cubos Padre
    const p7Group = makeStation('11. R + Nada (Cubos Padre)', 0.7, -4.3, 2.2, 2.0);
    const p7CubeA = new Mesh(new BoxGeometry(0.46, 0.34, 0.46), makeMat(0xf59e0b, 0.42, 0.38));
    p7CubeA.name = 'Cubo A (Padre de R)';
    p7CubeA.position.set(0, 0.25, 0);
    p7CubeA.castShadow = true;
    p7CubeA.receiveShadow = true;
    const p7A = makeAnchor('Anclaje A (R · Z)', 0xf97316, 0.085);
    p7A.position.set(0, 0.17, 0);
    p7CubeA.add(p7A);

    const p7CubeB = new Mesh(new BoxGeometry(0.46, 0.34, 0.46), makeMat(0xec4899, 0.42, 0.38));
    p7CubeB.name = 'Cubo B (Padre sin R)';
    p7CubeB.position.set(0, 2.02, 0);
    p7CubeB.castShadow = true;
    p7CubeB.receiveShadow = true;
    const p7B = makeAnchor('Anclaje B (Sin R)', 0xfbcfe8, 0.085);
    p7B.position.set(0, -0.17, 0);
    p7CubeB.add(p7B);

    const p7Barrel = makeTube('Cilindro (R+Nada)', 0.11, 0.78, 0x64748b, false, 0.72, 0.34);
    const p7Rod = makeTube('Vástago (R+Nada)', 0.056, 0.78, 0xe2e8f0, false, 0.92, 0.16);
    p7Group.add(p7CubeA, p7CubeB, p7Barrel, p7Rod);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_r_none',
        name: 'Cubos R + Nada',
        anchorA: p7A,
        intermediates: [p7Barrel, p7Rod],
        anchorB: p7B,
        joints: [
          { id: 'tpl_j_p7_r', type: 'R', node: p7A, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.22, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.82,
        useMaxDist: true,
        maxDist: 2.05,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 12 — Actuador Conectado (Plataforma central + 2 Pistones acoplados)
    const p8Group = makeStation('12. Actuador Conectado (2 Pistones)', 4.5, -4.3, 4.4, 2.0);

    const towerL = new Mesh(new BoxGeometry(0.32, 1.45, 0.32), makeMat(0x334155, 0.55, 0.45));
    towerL.name = 'Torre Izq (R)';
    towerL.position.set(-1.85, 0.725, 0);
    towerL.castShadow = true;
    towerL.receiveShadow = true;
    const p5AncL = makeAnchor('Anclaje Torre Izq (R)', 0xf97316, 0.088);
    p5AncL.position.set(0.2, 0.55, 0);
    towerL.add(p5AncL);

    const towerR = new Mesh(new BoxGeometry(0.32, 1.45, 0.32), makeMat(0x334155, 0.55, 0.45));
    towerR.name = 'Torre Der (R2)';
    towerR.position.set(1.85, 0.725, 0);
    towerR.castShadow = true;
    towerR.receiveShadow = true;
    const p5AncR = makeAnchor('Anclaje Torre Der (R2)', 0x10b981, 0.088);
    p5AncR.position.set(-0.2, 0.55, 0);
    towerR.add(p5AncR);

    const p5Platform = new Mesh(new BoxGeometry(0.92, 0.24, 0.68), makeMat(0x8b5cf6, 0.45, 0.35));
    p5Platform.name = 'Plataforma Central';
    p5Platform.position.set(0, 1.275, 0);
    p5Platform.castShadow = true;
    p5Platform.receiveShadow = true;
    const p5PlatL = makeAnchor('Anclaje Plat Izq (R2)', 0x38bdf8, 0.082);
    p5PlatL.position.set(-0.48, 0, 0);
    const p5PlatR = makeAnchor('Anclaje Plat Der (R2)', 0x38bdf8, 0.082);
    p5PlatR.position.set(0.48, 0, 0);
    p5Platform.add(p5PlatL, p5PlatR);

    const p5BarrelL = makeTube('Cilindro Izq (Plat)', 0.085, 0.68, 0x64748b, false, 0.74, 0.32);
    const p5RodL = makeTube('Vástago Izq (Plat)', 0.048, 0.68, 0xe2e8f0, false, 0.92, 0.16);
    const p5BarrelR = makeTube('Cilindro Der (Plat)', 0.085, 0.68, 0x64748b, false, 0.74, 0.32);
    const p5RodR = makeTube('Vástago Der (Plat)', 0.048, 0.68, 0xe2e8f0, false, 0.92, 0.16);

    p8Group.add(towerL, towerR, p5Platform, p5BarrelL, p5RodL, p5BarrelR, p5RodR);

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_plat_l',
        name: 'Plataforma · Pistón Izq (R+R2)',
        anchorA: p5AncL,
        intermediates: [p5BarrelL, p5RodL],
        anchorB: p5PlatL,
        joints: [
          { id: 'tpl_j_p5_l_r', type: 'R', node: p5AncL, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.2, lockAxes: true },
          { id: 'tpl_j_p5_l_r2', type: 'R2', node: p5PlatL, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.18, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.78,
        useMaxDist: true,
        maxDist: 1.85,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    applyHydraulicAssembly(
      {
        rigId: 'tpl_hyd_plat_r',
        name: 'Plataforma · Pistón Der (R2+R2)',
        anchorA: p5AncR,
        intermediates: [p5BarrelR, p5RodR],
        anchorB: p5PlatR,
        joints: [
          { id: 'tpl_j_p5_r_r2a', type: 'R2', node: p5AncR, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.2, lockAxes: true },
          { id: 'tpl_j_p5_r_r2b', type: 'R2', node: p5PlatR, localOffset: [0, 0, 0], axisDir: [0, 0, 1], snapMode: 'center', markerRadius: 0.18, lockAxes: true },
        ],
        useMinDist: true,
        minDist: 0.78,
        useMaxDist: true,
        maxDist: 1.85,
        enforceStroke: true,
        axis: '+y',
      },
      scene,
      { isPreview: false }
    );

    // Estación 13 — Motor de 4 cilindros en línea (animado: pulsa Play)
    motorGroup = makeStation('13. Motor 4 Cilindros (Play)', 0, -7.4, 3.6, 2.0);
    const CRANK_Y = 0.5;
    const RADIUS = 0.22;
    const ROD = 0.72;
    const PHASES = [0, Math.PI, Math.PI, 0];
    const cylX = (i) => -0.9 + i * 0.6;

    const crank = new Object3D();
    crank.name = 'Cigüeñal';
    crank.position.set(0, CRANK_Y, 0);
    const alongX = (mesh, x, y = 0, z = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.z = Math.PI / 2;
      crank.add(mesh);
      return mesh;
    };
    alongX(makeTube('Eje principal', 0.05, 2.75, 0x94a3b8, true), 0.1);
    alongX(makeTube('Volante', 0.34, 0.12, 0x334155, true, 0.6, 0.4), 1.4);
    const mark = new Mesh(new BoxGeometry(0.04, 0.2, 0.08), makeMat(0xf97316, 0.3, 0.4));
    mark.name = 'Marca del volante';
    mark.position.set(1.48, 0.2, 0);
    crank.add(mark);

    const rods = [];
    const pistons = [];
    PHASES.forEach((phase, i) => {
      const py = RADIUS * Math.cos(phase);
      const pz = RADIUS * Math.sin(phase);
      alongX(makeTube(`Muñequilla ${i + 1}`, 0.045, 0.22, 0xe2e8f0, true), cylX(i), py, pz);
      for (const side of [-0.13, 0.13]) {
        const web = new Mesh(new BoxGeometry(0.05, RADIUS + 0.14, 0.12), makeMat(0x64748b, 0.7, 0.35));
        web.name = `Brazo cigüeñal ${i + 1}`;
        web.position.set(cylX(i) + side, py * 0.5, pz * 0.5);
        web.rotation.x = phase;
        crank.add(web);
      }

      const rod = new Mesh(new BoxGeometry(0.07, ROD, 0.07), makeMat(0xf59e0b, 0.55, 0.35));
      rod.name = `Biela ${i + 1}`;
      const piston = makeTube(`Pistón ${i + 1}`, 0.19, 0.24, 0x38bdf8, true, 0.75, 0.28);
      const liner = new Mesh(
        new CylinderGeometry(0.215, 0.215, 0.72, 20, 1, true),
        new StandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.2, metalness: 0.4, roughness: 0.3 })
      );
      liner.name = `Camisa ${i + 1}`;
      liner.position.set(cylX(i), CRANK_Y + ROD, 0);
      motorGroup.add(rod, piston, liner);
      rods.push(rod);
      pistons.push(piston);
    });
    motorGroup.add(crank);

    // Motor mecánico: el cigüeñal gira (solo en X) y mueve solas las bielas y pistones
    PHASES.forEach((phase, i) => {
      const link = { target: crank, crankRadius: RADIUS, rodLength: ROD, phase, localOffset: [cylX(i), 0, 0] };
      addNodeConstraint(rods[i], 'crank', { ...link, rigRole: 'rod' });
      addNodeConstraint(pistons[i], 'crank', { ...link, rigRole: 'piston' });
    });
    addNodeConstraint(crank, 'hinge', { name: 'Cigüeñal · R', axisDir: [1, 0, 0], restQuat: [0, 0, 0, 1], markerRadius: 0.2 });
    const STEPS = 24;
    const DURATION = 1.6;
    motorClip = new AnimationClip('Motor en marcha', DURATION);
    for (let k = 0; k <= STEPS; k++) {
      crank.rotation.set((k / STEPS) * Math.PI * 2, 0, 0);
      motorClip.setObjectKeyframe(crank, (k / STEPS) * DURATION, ['quaternion']);
    }
    for (const track of motorClip.tracks) track.interpolation = 'linear';
    crank.rotation.set(0, 0, 0);
    solveCranks(motorGroup);

    // =========================================================================
    // FILA 0 (z = 5.8) — Estaciones individuales P, RINT (1 eje) y RINT2 (libre)
    // FILA -1 (Frente amplio, z = 9.8) — Cadenas experimentales 2x y 3x telescopio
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

    const buildTelescopingUnit = ({
      group,
      parentAnchorA = null,
      rigId,
      name,
      role,
      tag,
      baseY = 0.22,
      spanHalf = 1.1,
      tubeLen = 0.78,
      maxSeg = 1.38,
      colors,
      collarColor = null,
      moveMode = 'freeze',
      scaleR = 1.0,
      axisDir = [0, 0, 1],
      tipBoxColor = null,
    }) => {
      const anchorA = parentAnchorA || makeAnchor(`Anclaje A (${tag})`, 0xf97316, 0.1 * scaleR);
      if (!parentAnchorA) {
        anchorA.position.set(0, baseY, 0);
        group.add(anchorA);
      }
      const wp = makeWaypointAnchor(`${role} (${tag})`, role);
      const wpLocalY = baseY + spanHalf;
      wp.position.set(0, wpLocalY, 0);

      const anchorB = makeAnchor(`Anclaje B (${tag})`, 0x38bdf8, 0.1 * scaleR);
      anchorB.position.set(0, baseY + spanHalf * 2, 0);

      const linkedTargets = [];
      let collar = null;
      if (collarColor !== null) {
        collar = makeTube(`Collarín (${tag})`, 0.12 * scaleR, 0.13 * scaleR, collarColor, true, 0.45, 0.35);
        collar.position.set(0, wpLocalY, 0);
        group.add(collar);
        linkedTargets.push(collar);
      }

      if (tipBoxColor !== null) {
        const head = new Mesh(new BoxGeometry(0.32 * scaleR, 0.22 * scaleR, 0.26 * scaleR), makeMat(tipBoxColor, 0.38, 0.35));
        head.name = `Cabezal (${tag})`;
        head.position.set(0, 0.11 * scaleR, 0);
        head.castShadow = true;
        head.receiveShadow = true;
        head.pickTarget = anchorB;
        anchorB.add(head);
      }

      const radii = [0.138, 0.118, 0.098, 0.082, 0.066, 0.048].map((r) => +(r * scaleR).toFixed(3));
      const centered = [false, true, false, false, true, false];
      const metals = [0.68, 0.72, 0.76, 0.82, 0.88, 0.94];
      const roughs = [0.34, 0.3, 0.26, 0.22, 0.18, 0.14];
      const stages = radii.map((r, i) =>
        makeTube(i === 5 ? `Vástago (${tag})` : `Etapa ${i + 1} (${tag})`, r, tubeLen, colors[i], centered[i], metals[i], roughs[i])
      );

      group.add(stages[0], stages[1], stages[2], wp, stages[3], stages[4], stages[5], anchorB);

      applyHydraulicAssembly(
        {
          rigId,
          name,
          anchorA,
          anchorB,
          intermediates: stages,
          waypoints: [
            {
              id: `${rigId}_wp`,
              role,
              node: wp,
              ...(role === 'RINT' ? { axisDir } : {}),
              ...(linkedTargets.length ? { linkedTargets } : {}),
              moveMode,
              telescoping: true,
              useMinDist: true,
              minDist: 0.05,
              minNextDist: 0.05,
              useMaxDist: true,
              maxDist: maxSeg,
              maxNextDist: maxSeg,
            },
          ],
          chainOrder: [
            { kind: 'A', node: anchorA },
            { kind: 'M', node: stages[0] },
            { kind: 'M', node: stages[1] },
            { kind: 'M', node: stages[2] },
            { kind: role, node: wp },
            { kind: 'M', node: stages[3] },
            { kind: 'M', node: stages[4] },
            { kind: 'M', node: stages[5] },
            { kind: 'B', node: anchorB },
          ],
          telescoping: true,
          useMinDist: true,
          minDist: tubeLen,
          useMaxDist: true,
          maxDist: +(maxSeg * 2).toFixed(3),
          enforceStroke: true,
          axis: '+y',
        },
        scene,
        { isPreview: false }
      );

      return { anchorA, wp, anchorB, collar, stages };
    };

    // Estación 14 — Punto separador P (más grande, con collarín vinculado)
    const wpPGroup = makeStation('14. Separador P (Selecciona para ver P)', -4.6, 5.8, 3.2, 2.4);
    buildTelescopingUnit({
      group: wpPGroup,
      rigId: 'tpl_hyd_wp_p',
      name: 'Separador P',
      role: 'P',
      tag: 'P',
      baseY: 0.22,
      spanHalf: 1.15,
      tubeLen: 0.84,
      maxSeg: 1.48,
      colors: [0x334155, 0x475569, 0x64748b, 0x94a3b8, 0xcbd5e1, 0xf1f5f9],
      collarColor: 0xf59e0b,
      scaleR: 1.08,
    });

    // Estación 15 — Articulación intermedia RINT (1 eje, más grande, con collarín vinculado)
    const wpRintGroup = makeStation('15. RINT 1 Eje (Encoge todo · Pivota al salir)', 0.0, 5.8, 3.2, 2.4);
    buildTelescopingUnit({
      group: wpRintGroup,
      rigId: 'tpl_hyd_wp_rint',
      name: 'Articulación RINT',
      role: 'RINT',
      tag: 'RINT',
      baseY: 0.22,
      spanHalf: 1.15,
      tubeLen: 0.84,
      maxSeg: 1.48,
      colors: [0x115e59, 0x0f766e, 0x14b8a6, 0x5eead4, 0x99f6e4, 0xccfbf1],
      collarColor: 0x2dd4bf,
      scaleR: 1.08,
      axisDir: [0, 0, 1],
    });

    // Estación 16 — Articulación intermedia RINT2 (Libre 3D, más grande, con collarín vinculado)
    const wpRint2Group = makeStation('16. RINT2 Libre (Encoge todo · Pivota 3D)', 4.6, 5.8, 3.2, 2.4);
    buildTelescopingUnit({
      group: wpRint2Group,
      rigId: 'tpl_hyd_wp_rint2',
      name: 'Articulación RINT2',
      role: 'RINT2',
      tag: 'RINT2',
      baseY: 0.22,
      spanHalf: 1.15,
      tubeLen: 0.84,
      maxSeg: 1.48,
      colors: [0x581c87, 0x6b21a8, 0x7e22ce, 0xa855f7, 0xd8b4fe, 0xf3e8ff],
      collarColor: 0xc084fc,
      scaleR: 1.08,
    });

    // Helper para construir UNA SOLA restricción hidráulica con 2, 3 o más RINT/RINT2 encadenados
    const buildMultiWaypointRig = ({
      group,
      rigId,
      name,
      tag,
      baseY = 0.22,
      segments, // [{ span, tubeLen, maxSeg, role?, collarColor?, scaleR?, axisDir?, colors: [c0,c1,c2] }]
      tipBoxColor = null,
      tipScaleR = 0.9,
    }) => {
      const anchorA = makeAnchor(`Anclaje A (${tag})`, 0xf97316, 0.1 * (segments[0].scaleR || 1));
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
          +(0.138 * sr * (1 - s * 0.08)).toFixed(3),
          +(0.118 * sr * (1 - s * 0.08)).toFixed(3),
          +(0.098 * sr * (1 - s * 0.08)).toFixed(3),
        ];
        const centered = [false, true, false];
        const metals = [0.68 + s * 0.04, 0.74 + s * 0.04, 0.8 + s * 0.04];
        const roughs = [0.34 - s * 0.03, 0.28 - s * 0.03, 0.22 - s * 0.02];

        for (let k = 0; k < 3; k++) {
          const isLastTip = s === segments.length - 1 && k === 2;
          const m = makeTube(
            isLastTip ? `Vástago (${tag})` : `Etapa ${s + 1}.${k + 1} (${tag})`,
            Math.max(0.038, radii[k]),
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
            const collar = makeTube(`Collarín ${s + 1} (${tag})`, Math.max(0.08, 0.122 * sr), 0.13 * sr, seg.collarColor, true, 0.45, 0.35);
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
            moveMode: 'freeze',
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

      const anchorB = makeAnchor(`Anclaje B (${tag})`, 0x38bdf8, 0.1 * tipScaleR);
      anchorB.position.set(0, y, 0);
      if (tipBoxColor !== null) {
        const head = new Mesh(new BoxGeometry(0.32 * tipScaleR, 0.22 * tipScaleR, 0.26 * tipScaleR), makeMat(tipBoxColor, 0.38, 0.35));
        head.name = `Cabezal (${tag})`;
        head.position.set(0, 0.11 * tipScaleR, 0);
        head.castShadow = true;
        head.receiveShadow = true;
        head.pickTarget = anchorB;
        anchorB.add(head);
      }
      group.add(anchorB);
      chainOrder.push({ kind: 'B', node: anchorB });

      applyHydraulicAssembly(
        {
          rigId,
          name,
          anchorA,
          anchorB,
          intermediates,
          waypoints,
          chainOrder,
          telescoping: true,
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

    // Estación 17 — 1 SOLA restricción con 2 RINT (1 eje)
    const dblRintGroup = makeStation('17. Doble RINT (1 Restricción · 2 RINT)', -5.2, 9.8, 3.6, 2.6);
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

    // Estación 18 — 1 SOLA restricción con 3 articulaciones (RINT + RINT2 + RINT)
    const triGroup = makeStation('18. Brazo Triple (1 Restricción · 3 Puntos)', 0.0, 9.8, 4.0, 2.8);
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

    // Estación 19 — 1 SOLA restricción con 2 RINT2 (Libre 3D + cabezal)
    const dblRint2Group = makeStation('19. Doble RINT2 (1 Restricción · 2x 3D)', 5.2, 9.8, 3.6, 2.6);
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

    // =========================================================================
    // FILA 6 (z = 14.0) — Combinaciones con Punto Separador P
    // =========================================================================

    // Estación 20 — Separador P no telescópico (M1 abajo topa normal + M2 vinculado + M3 encima + R y R2)
    const sepComboGroup = makeStation('20. Separador P (M1 + M2/M3 + R/R2)', -5.6, 14.0, 3.2, 2.5);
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

    // Estación 21 — P + RINT (Separador arriba/abajo + bisagra 1 eje)
    const pRintGroup = makeStation('21. P + RINT (Separador + 1 Eje)', -1.9, 14.0, 3.2, 2.5);
    buildMultiWaypointRig({
      group: pRintGroup,
      rigId: 'tpl_hyd_p_rint',
      name: 'P + RINT',
      tag: 'PR',
      baseY: 0.22,
      tipBoxColor: 0x14b8a6,
      tipScaleR: 0.9,
      segments: [
        { span: 1.0, tubeLen: 0.76, maxSeg: 1.36, role: 'P', collarColor: 0xf59e0b, scaleR: 1.08, colors: [0x334155, 0x475569, 0x64748b] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.34, role: 'RINT', collarColor: 0x2dd4bf, scaleR: 1.0, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x14b8a6] },
        { span: 0.95, tubeLen: 0.68, maxSeg: 1.24, scaleR: 0.9, colors: [0x5eead4, 0x99f6e4, 0xccfbf1] },
      ],
    });

    // Estación 22 — P + RINT2 (Separador + Articulación libre 3D)
    const pRint2Group = makeStation('22. P + RINT2 (Separador + Libre 3D)', 1.9, 14.0, 3.2, 2.5);
    buildMultiWaypointRig({
      group: pRint2Group,
      rigId: 'tpl_hyd_p_rint2',
      name: 'P + RINT2',
      tag: 'PR2',
      baseY: 0.22,
      tipBoxColor: 0xa855f7,
      tipScaleR: 0.9,
      segments: [
        { span: 1.0, tubeLen: 0.76, maxSeg: 1.36, role: 'P', collarColor: 0xf59e0b, scaleR: 1.08, colors: [0x334155, 0x475569, 0x64748b] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.34, role: 'RINT2', collarColor: 0xc084fc, scaleR: 1.0, colors: [0x581c87, 0x6b21a8, 0x7e22ce] },
        { span: 0.95, tubeLen: 0.68, maxSeg: 1.24, scaleR: 0.9, colors: [0xa855f7, 0xd8b4fe, 0xf3e8ff] },
      ],
    });

    // Estación 23 — RINT + P (Bisagra abajo + Separador arriba)
    const rintPGroup = makeStation('23. RINT + P (1 Eje + Separador)', 5.6, 14.0, 3.2, 2.5);
    buildMultiWaypointRig({
      group: rintPGroup,
      rigId: 'tpl_hyd_rint_p',
      name: 'RINT + P',
      tag: 'RP',
      baseY: 0.22,
      tipBoxColor: 0xf59e0b,
      tipScaleR: 0.9,
      segments: [
        { span: 1.0, tubeLen: 0.76, maxSeg: 1.36, role: 'RINT', collarColor: 0x2dd4bf, scaleR: 1.08, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x14b8a6] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.34, role: 'P', collarColor: 0xf59e0b, scaleR: 1.0, colors: [0x78350f, 0x92400e, 0xb45309] },
        { span: 0.95, tubeLen: 0.68, maxSeg: 1.24, scaleR: 0.9, colors: [0xf59e0b, 0xfcd34d, 0xfef3c7] },
      ],
    });

    // =========================================================================
    // FILA 7 (z = 18.4) — Combinaciones Avanzadas Multi-Articulación
    // =========================================================================

    // Estación 24 — RINT + RINT2 (1 Eje -> Libre 3D)
    const rintRint2Group = makeStation('24. RINT + RINT2 (1 Eje -> 3D)', -5.6, 18.4, 3.4, 2.6);
    buildMultiWaypointRig({
      group: rintRint2Group,
      rigId: 'tpl_hyd_rint_rint2',
      name: 'RINT + RINT2',
      tag: 'R12',
      baseY: 0.22,
      tipBoxColor: 0xec4899,
      tipScaleR: 0.9,
      segments: [
        { span: 1.05, tubeLen: 0.78, maxSeg: 1.38, role: 'RINT', collarColor: 0x14b8a6, scaleR: 1.08, axisDir: [0, 0, 1], colors: [0x115e59, 0x0f766e, 0x0d9488] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.32, role: 'RINT2', collarColor: 0xf472b6, scaleR: 1.0, colors: [0x831843, 0x9d174d, 0xbe185d] },
        { span: 0.95, tubeLen: 0.7, maxSeg: 1.24, scaleR: 0.9, colors: [0xec4899, 0xf9a8d4, 0xfce7f3] },
      ],
    });

    // Estación 25 — RINT2 + RINT (Libre 3D -> 1 Eje)
    const rint2RintGroup = makeStation('25. RINT2 + RINT (3D -> 1 Eje)', -1.9, 18.4, 3.4, 2.6);
    buildMultiWaypointRig({
      group: rint2RintGroup,
      rigId: 'tpl_hyd_rint2_rint',
      name: 'RINT2 + RINT',
      tag: 'R21',
      baseY: 0.22,
      tipBoxColor: 0x38bdf8,
      tipScaleR: 0.9,
      segments: [
        { span: 1.05, tubeLen: 0.78, maxSeg: 1.38, role: 'RINT2', collarColor: 0xa855f7, scaleR: 1.08, colors: [0x581c87, 0x6b21a8, 0x7e22ce] },
        { span: 1.0, tubeLen: 0.74, maxSeg: 1.32, role: 'RINT', collarColor: 0x38bdf8, scaleR: 1.0, axisDir: [0, 0, 1], colors: [0x0c4a6e, 0x0369a1, 0x0284c7] },
        { span: 0.95, tubeLen: 0.7, maxSeg: 1.24, scaleR: 0.9, colors: [0x38bdf8, 0x7dd3fc, 0xe0f2fe] },
      ],
    });

    // Estación 26 — RINT Z + RINT X (Ejes cruzados 90° tipo cardán)
    const crossRintGroup = makeStation('26. RINT Z + X (Ejes Cruzados 90°)', 1.9, 18.4, 3.4, 2.6);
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

    // Estación 27 — Súper Brazo 4 Puntos (P + RINT Z + RINT2 + RINT X)
    const quadGroup = makeStation('27. Súper Brazo 4 Puntos (P+RINT+RINT2)', 5.6, 18.4, 3.8, 2.8);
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

    base.viewportCamera.position = [0.4, 15.8, 35.5];
    base.viewportCamera.target = [0.0, 1.5, 5.5];
  }

  const isShowcase = template === 'showcase';
  const templateClip = showcaseClip || motorClip;
  const templateClipOwner = showcaseClip ? emblem : motorGroup;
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
      objectCounter: userObjects.length,
      folderCounter: 0,
      cameraCounter: 0,
      lightCounter: 0,
      grid: { visible: true },
      floor: { visible: true },
      animations: templateClip ? [templateClip] : [],
    },
    lighting: isShowcase
      ? { fogColorHex: '#0d1117', fogEnabled: true, fogFar: 45, neutralMode: false, orbitLight: false, ambientLight: { intensity: 0.2 }, dirLight: null, pointLight: null }
      : { fogColorHex: '#000000', fogEnabled: true, fogFar: 55, neutralMode: false, orbitLight: false, ambientLight: { intensity: 0.35 }, dirLight: null, pointLight: null },
    cameraView: null,
    timeline: templateClip ? {
      getAllClips: () => [templateClip],
      getClipOwner: () => templateClipOwner,
    } : null,
    getCameraMeta: null,
    binaryTypedArrays: true,
  });
  serialized.stage = base.stage;
  serialized.environment = base.environment;
  serialized.viewportCamera = base.viewportCamera;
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
      antialias: true,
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

  const zipFiles = files.filter((f) => /\.zip$/i.test(f.name));
  if (zipFiles.length) {
    report(0.03, `Descomprimiendo ${zipFiles[0].name}…`);
    const { ZipLoader } = await loadZipLoader();
    const zipLoader = new ZipLoader();
    const nonZip = files.filter((f) => !/\.zip$/i.test(f.name));
    for (let zi = 0; zi < zipFiles.length; zi++) {
      const zf = zipFiles[zi];
      const extracted = await zipLoader.loadFile(zf, {
        onProgress: (r, msg, d, t) => {
          const base = zi / zipFiles.length;
          const step = 1 / zipFiles.length;
          report(0.03 + (base + r * step) * 0.22, msg || `Descomprimiendo ${zf.name}…`, d, t);
        },
      });
      nonZip.push(...extracted);
    }
    files = nonZip;
  }

  const mainModel =
    files.find((f) => /\.(glb|gltf)$/i.test(f.name)) ||
    files.find((f) => /\.fbx$/i.test(f.name)) ||
    files.find((f) => /\.(prisma|prisma3d)$/i.test(f.name)) ||
    files.find((f) => /(^|\/)project\.proj$/i.test(f.relativePath || f.name)) ||
    files.find((f) => /\.proj$/i.test(f.name)) ||
    files.find((f) => /\.drc$/i.test(f.name)) ||
    files.find((f) => /\.obj$/i.test(f.name)) ||
    null;
  if (!mainModel) {
    throw new Error('Selecciona un archivo .glb, .gltf, .fbx, .prisma, .drc, .obj o .zip con un modelo 3D.');
  }

  const modelBase = zipFiles.length ? 0.25 : 0.04;
  const modelSpan = 0.42;
  const mapModel = (r, msg, d, t) => report(modelBase + Math.max(0, Math.min(1, r)) * modelSpan, msg, d, t);

  const extras = files.filter((f) => f !== mainModel);
  let root = null;
  let clips = [];
  let explicitProjectName = null;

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
    root = await loader.loadFile(mainModel, extras, { onProgress: mapModel });
  } else {
    const { GLTFLoader } = await loadGLTFLoader();
    const loader = new GLTFLoader();
    const gltf = await loader.loadFile(mainModel, extras, { onProgress: mapModel });
    root = gltf.scene;
    clips = gltf.animations || [];
  }

  if (!root) throw new Error('El archivo no contiene geometría válida.');

  report(0.68, 'Ajustando escala del modelo…');
  autoScaleObject(root, { targetSize: 2.8, centerXZ: true, alignBottom: true });
  root.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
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

  // Renderizar la vista previa directamente desde el modelo ya cargado (sin volver a deserializar 60MB+).
  report(0.92, 'Generando vista previa…');
  let thumbnail = await renderThumbnailFromScene(root, {
    width: 360,
    height: 202,
    timeoutMs: 12000,
    cameraPos: [4.5, 3.1, 5.5],
    cameraTarget: [0, 1.1, 0],
    bgColor: '#0c0f16',
    neutralLighting: true,
  });
  if (!thumbnail) {
    thumbnail = await renderThumbnailFromSceneData(sceneData, { timeoutMs: 10000 }).catch(() => null);
  }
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
