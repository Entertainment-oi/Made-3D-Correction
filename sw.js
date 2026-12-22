const CACHE_NAME = 'made3d-studio-static-v92';
const NETWORK_FETCH_TIMEOUT_MS = 4500;
const PRECACHE_FETCH_TIMEOUT_MS = 8000;

const CORE_PRECACHE_ASSETS = [
  './',
  './index.html',
  './studio.html',
  './settings.html',
  './manifest.json',
  './public/icon.svg',
  './public/apple-touch-icon.png',
  './public/pwa-192x192.png',
  './public/pwa-512x512.png',
  './public/pwa-maskable-512x512.png',
  './pages/projects.css',
  './pages/settings.css',
  './pages/style.css',
  './styles/base.css',
  './styles/tools-bars.css',
  './styles/dock-and-popovers.css',
  './styles/animation-and-modals.css',
  './styles/layout-editor.css',
  './styles/mobile-landscape.css',
  './styles/shader-editor.css',
  './styles/uv-editor.css',
  './styles/web-controls.css',
  './styles/studio-redesign.css',
  './styles/redesign/dock-and-workspace.css',
  './styles/redesign/timeline-and-mobile.css',
  './styles/redesign/landscape-and-camera.css',
  './styles/redesign/subbar-and-annotate.css',
  './styles/redesign/media-and-snap.css',
  './styles/mode-docks.css',
  './styles/streak-pets.css',
  './styles/made-guide.css',
  './editor/ui/floatingUI.js',
  './editor/ui/blenderMenus.js',
  './src/render/dofBlur.js',
  './editor/media/cameraFilters.js',
  './pages/projects.js',
  './pages/app.js',
  './pages/settings.js',
  './made3d.module.js',
  './made3d.full.js',
  './editor/animation/constants.js',
  './editor/animation/keyframes.js',
  './editor/animation/playback.js',
  './editor/animation/timelineBind.js',
  './editor/animation/timelineCanvas.js',
  './editor/animationController.js',
  './editor/camera2dMode.js',
  './editor/cameraView.js',
  './editor/deviceStorage.js',
  './editor/dom.js',
  './editor/edit/mergeTargets.js',
  './editor/edit/subsurfDensity.js',
  './editor/editController.js',
  './editor/guide/madeGuide.js',
  './editor/history.js',
  './editor/hub/cards.js',
  './editor/hub/importExport.js',
  './editor/hub/modals.js',
  './editor/hub/state.js',
  './editor/inspectorUI.js',
  './editor/ioActions.js',
  './editor/loop.js',
  './editor/media/audioExport.js',
  './editor/media/audioRuntime.js',
  './editor/media/chromaKey.js',
  './editor/media/mediaModal.js',
  './editor/media/videoRuntime.js',
  './editor/media/videoSegments.js',
  './editor/meshMerge.js',
  './editor/meshSimplify.js',
  './editor/myThingsStorage.js',
  './editor/paint/colorWheel.js',
  './editor/paint/exportMerge.js',
  './editor/paint/textureManager.js',
  './editor/paint/textureSpaces.js',
  './editor/paint/uvEditor.js',
  './editor/paint/uvPreview.js',
  './editor/paintController.js',
  './editor/project/serializer/buffers.js',
  './editor/project/serializer/geometry.js',
  './editor/project/serializer/materials.js',
  './editor/project/serializer/sceneGraph.js',
  './editor/project/serializer/templates.js',
  './editor/project/serializer/textures.js',
  './editor/projectController.js',
  './editor/projectSerializer.js',
  './editor/projectStorage.js',
  './editor/rig/ikSetup.js',
  './editor/rigController.js',
  './editor/scene/environment.js',
  './editor/scene/lighting.js',
  './editor/scene/myThings.js',
  './editor/scene/objects.js',
  './editor/sceneActions.js',
  './editor/sculptController.js',
  './editor/settings/camera2d.js',
  './editor/settings/editorControls.js',
  './editor/settings/info.js',
  './editor/settings/preferences.js',
  './editor/settings/resetEditor.js',
  './editor/settings/state.js',
  './editor/settings/theme.js',
  './editor/shader/nodeCanvas.js',
  './editor/shader/shaderHistory.js',
  './editor/shader/shaderLibrary.js',
  './editor/shaderController.js',
  './editor/store.js',
  './editor/ui/camera2dPreferences.js',
  './editor/ui/dragVisual.js',
  './editor/ui/gizmoPanel.js',
  './editor/ui/inspector/hydraulicWizard.js',
  './editor/ui/inspector/lightCamera.js',
  './editor/ui/inspector/material.js',
  './editor/ui/inspector/parentSelector.js',
  './editor/ui/inspector/particles.js',
  './editor/ui/inspector/textObject.js',
  './editor/ui/i18nDictionary.js',
  './editor/ui/languagePreferences.js',
  './editor/ui/layout/constants.js',
  './editor/ui/layout/model.js',
  './editor/ui/layout/profiles.js',
  './editor/ui/layout/domApply.js',
  './editor/ui/layoutConfig.js',
  './editor/ui/layoutEditor.js',
  './editor/ui/mobileLandscape.js',
  './editor/ui/myThingsUI.js',
  './editor/ui/objectInspector.js',
  './editor/ui/outliner.js',
  './editor/ui/pageTransition.js',
  './editor/ui/popovers.js',
  './editor/ui/pwa.js',
  './editor/ui/rangeControls.js',
  './editor/ui/rightDock.js',
  './editor/ui/safeArea.js',
  './editor/ui/scrollbars.js',
  './editor/ui/settingsPanel.js',
  './editor/ui/shortcuts.js',
  './editor/ui/storagePrompt.js',
  './editor/ui/studioPreferences.js',
  './editor/ui/themePreferences.js',
  './editor/ui/tutorial.js',
  './editor/ui/versionSplash.js',
  './editor/ui/viewportMenu.js',
  './editor/ui/webControls.js',
  './editor/ui/zoomGuard.js',
  './editor/streak/catalog.js',
  './editor/streak/streakState.js',
  './editor/streak/petRenderer.js',
  './editor/streak/streakModal.js',
  './editor/streak/streakCinematics.js',
  './editor/streak/floatingPet.js',
  './editor/streak/notifications.js',
  './editor/streak/encryptedVault.js',
  './editor/viewport.js',
  './src/animation/AnimationClip.js',
  './src/animation/AnimationMixer.js',
  './src/animation/AnimationTimeline.js',
  './src/animation/KeyframeTracks.js',
  './src/cameras/Camera.js',
  './src/cameras/CameraOverlay.js',
  './src/controls/OrbitControls.js',
  './src/core/Clock.js',
  './src/core/EventEmitter.js',
  './src/core/Fog.js',
  './src/core/HistoryManager.js',
  './src/core/Object3D.js',
  './src/core/Raycaster.js',
  './src/core/Scene.js',
  './src/core/autoScale.js',
  './src/core/raycast.js',
  './src/core/viewportCoords.js',
  './src/exporters/GLTFExporter.js',
  './src/exporters/OBJExporter.js',
  './src/exporters/gltfHelpers.js',
  './src/geometry/BufferAttribute.js',
  './src/geometry/Geometry.js',
  './src/geometry/TextGeometry.js',
  './src/geometry/primitives.js',
  './src/geometry/triangulate.js',
  './src/gizmo/GizmoBase.js',
  './src/gizmo/GizmoClassic.js',
  './src/gizmo/GizmoMade3d.js',
  './src/gizmo/GizmoRenderer2D.js',
  './src/gizmo/GizmoTransform.js',
  './src/gizmo/SelectionOutline.js',
  './src/gizmo/outlineUtils.js',
  './src/libs/made-optimize/made_optimize.js',
  './src/libs/made-optimize/made_optimize.wasm',
  './src/libs/made-texture/made_texture.js',
  './src/libs/made-texture/made_texture.wasm',
  './src/lights/LightOverlay.js',
  './src/lights/Lights.js',
  './src/loaders/DRACOLoader.js',
  './src/loaders/FBXLoader.js',
  './src/loaders/GLTFLoader.js',
  './src/loaders/KTX2Loader.js',
  './src/loaders/OBJLoader.js',
  './src/loaders/PrismaLoader.js',
  './src/loaders/ZipLoader.js',
  './src/materials/BuiltinMaterials.js',
  './src/materials/Material.js',
  './src/materials/NodeShaderMaterial.js',
  './src/materials/StylizedMaterials.js',
  './src/materials/convertMaterial.js',
  './src/math/Color.js',
  './src/math/Euler.js',
  './src/math/Mat4.js',
  './src/math/Quat.js',
  './src/math/Vec2.js',
  './src/math/Vec3.js',
  './src/math/utils.js',
  './src/modeling/EditableMesh.js',
  './src/modeling/MeshEditor.js',
  './src/modeling/MeshUnion.js',
  './src/modeling/SubdivisionSurface.js',
  './src/modeling/editable/bevelBridgeOps.js',
  './src/modeling/editable/cutSliceOps.js',
  './src/modeling/editable/geometryBridge.js',
  './src/modeling/editable/mathHelpers.js',
  './src/modeling/editable/mergeWeldOps.js',
  './src/modeling/editable/subdivideExtrude.js',
  './src/modeling/meshEditor/cutPreview.js',
  './src/modeling/meshEditor/overlay.js',
  './src/modeling/meshEditor/picking.js',
  './src/modeling/meshEditor/transform.js',
  './src/modeling/subsurf/catmullClark.js',
  './src/modeling/subsurf/densityMerge.js',
  './src/modeling/subsurf/subsurfState.js',
  './src/modeling/union/bvhSpatial.js',
  './src/modeling/union/organicSdfUnion.js',
  './src/modeling/union/polySplit.js',
  './src/modeling/union/qemDecimate.js',
  './src/modeling/union/seamSlivers.js',
  './src/modeling/union/seamSmooth.js',
  './src/modeling/union/topologyCleanup.js',
  './src/modeling/union/volumetricUnion.js',
  './src/modules/animation.js',
  './src/modules/core.js',
  './src/modules/environment.js',
  './src/modules/exporters.js',
  './src/modules/gizmo.js',
  './src/modules/helpers.js',
  './src/modules/loaders.js',
  './src/modules/modeling.js',
  './src/modules/paint.js',
  './src/modules/rigging.js',
  './src/modules/sculpt.js',
  './src/modules/stylized.js',
  './src/modules/text.js',
  './src/modules/video.js',
  './src/objects/Bone.js',
  './src/objects/CameraHelper.js',
  './src/objects/ChunkedInstances.js',
  './src/objects/GridHelper.js',
  './src/objects/InstancedMesh.js',
  './src/objects/Mesh.js',
  './src/objects/ParticleEmitter.js',
  './src/objects/ParticleOverlay.js',
  './src/objects/Rigger.js',
  './src/objects/Skeleton.js',
  './src/objects/SkeletonHelper.js',
  './src/objects/SkinnedMesh.js',
  './src/objects/cloneSkinned.js',
  './src/objects/rigging/ikSampleModel.js',
  './src/objects/rigging/ikSolver.js',
  './src/objects/rigging/rigMath.js',
  './src/objects/rigging/rigOverlay.js',
  './src/objects/rigging/skinWeights.js',
  './src/paint/Painter.js',
  './src/paint/brushKernels.js',
  './src/paint/colorUtils.js',
  './src/paint/paintEvents.js',
  './src/paint/uvAtlas.js',
  './src/paint/uvEditorOps.js',
  './src/paint/uvPreview.js',
  './src/picking/Picker.js',
  './src/render/Frustum.js',
  './src/render/RenderTarget.js',
  './src/render/Renderer.js',
  './src/render/interactionLod.js',
  './src/render/qemLod.js',
  './src/render/qemLodWorker.js',
  './editor/ui/inspector/shapeKeys.js',
  './editor/ui/lazyPanels.js',
  './editor/ui/shadingBar.js',
  './editor/ui/typingPreview.js',
  './editor/ui/templates/animationModeTemplate.js',
  './editor/ui/templates/editModeTemplate.js',
  './editor/ui/templates/exportModalTemplate.js',
  './editor/ui/templates/mediaModalTemplate.js',
  './editor/ui/templates/paintModeTemplate.js',
  './editor/ui/templates/renderPreviewModalTemplate.js',
  './editor/ui/templates/rigModeTemplate.js',
  './editor/ui/templates/saveMyThingModalTemplate.js',
  './editor/ui/templates/sculptModeTemplate.js',
  './editor/ui/templates/shaderEditorTemplate.js',
  './editor/ui/templates/uvEditorTemplate.js',
  './wasm/made-optimize/js/made_optimize.js',
  './wasm/made-texture/js/made_texture.js',
  './src/render/VideoMuxer.js',
  './src/render/VideoRecorder.js',
  './src/render/WebGL2/GL2Backend.js',
  './src/render/WebGL2/GL2Outline.js',
  './src/render/WebGL2/GL2Program.js',
  './src/render/WebGL2/GL2Resources.js',
  './src/render/WebGPU/GPUArenas.js',
  './src/render/WebGPU/GPUBackend.js',
  './src/render/WebGPU/GPUBackendHelpers.js',
  './src/render/WebGPU/GPUDevice.js',
  './src/render/WebGPU/GPUOutline.js',
  './src/render/WebGPU/GPUResources.js',
  './src/render/rendererHelpers.js',
  './src/render/watermark.js',
  './src/render/video/mimeConfig.js',
  './src/render/video/webmPatch.js',
  './src/sculpt/Sculptor.js',
  './src/sculpt/sculptBrushes.js',
  './src/sculpt/sculptGeometry.js',
  './src/shaders/GLSL/builtin.js',
  './src/shaders/GLSL/prelude.js',
  './src/shaders/GLSL/stylized.js',
  './src/shaders/ShaderNodeCompiler.js',
  './src/shaders/ShaderNodeRegistry.js',
  './src/shaders/WGSL/builtin.js',
  './src/shaders/WGSL/compute.js',
  './src/shaders/WGSL/prelude.js',
  './src/shaders/WGSL/stylized.js',
  './src/textures/EnvironmentLoader.js',
  './src/textures/Texture.js',
  // Modularized sub-files
  './src/render/rendererMirrors.js',
  './src/render/rendererCapture.js',
  './styles/streak/animations-and-fx.css',
  './styles/streak/ceremonies.css',
  './styles/streak/christmas-pass.css',
  './styles/streak/core.css',
  './styles/streak/floating-and-svg.css',
  './styles/streak/milestones-and-landscape.css',
  './styles/streak/profiles-and-banners.css',
  './styles/streak/showcase-and-catalog.css',
  './styles/streak/wardrobe.css',
  './pages/styles/projects/base-and-grid.css',
  './pages/styles/projects/folders-and-move.css',
  './pages/styles/projects/modals-and-controls.css',
  './pages/styles/projects/web-controls.css',
  './pages/styles/settings/base-and-layout.css',
  './pages/styles/settings/editor-and-info.css',
  './pages/styles/settings/preferences-and-theme.css',
  './pages/styles/settings/web-controls-and-scrollbars.css',
  './styles/redesign/timeline-mobile/hydraulic-wizard.css',
  './styles/redesign/timeline-mobile/mobile-and-landscape.css',
  './styles/redesign/timeline-mobile/properties-and-constraints.css',
  './styles/redesign/timeline-mobile/timeline-and-dock.css',
  './styles/dock/gizmo-and-popovers.css',
  './styles/dock/my-things-and-shapekeys.css',
  './styles/dock/object-popover.css',
  './styles/dock/outliner-and-mobile.css',
  './styles/tools/edit-bars-and-wheel.css',
  './styles/tools/landscape-sculpt-and-ik.css',
  './styles/tools/side-flyouts-and-merge.css',
  './editor/streak/pet/accessories.js',
  './editor/streak/pet/bodies.js',
  './editor/streak/pet/helpers.js',
  './editor/streak/pet/previews.js',
  './editor/streak/pet/profiles.js',
  './editor/streak/modal/catalogOverlay.js',
  './editor/streak/modal/ceremonies.js',
  './editor/streak/modal/chestsAndHatch.js',
  './editor/streak/modal/helpers.js',
  './editor/streak/modal/passSvgs.js',
  './src/objects/rigging/constraints/constants.js',
  './src/objects/rigging/constraints/crankMath.js',
  './src/objects/rigging/constraints/hydraulicAssembly.js',
  './src/objects/rigging/constraints/hydraulicMath.js',
  './src/objects/rigging/constraints/mathAndState.js',
  './src/objects/rigging/constraints/records.js',
  './src/objects/rigging/constraints/serialization.js',
  './src/paint/uvAtlas/constants.js',
  './src/paint/uvAtlas/sharedAtlas.js',
  './src/paint/uvAtlas/spatialAndSeams.js',
  './src/paint/uvAtlas/topology.js',
  './src/paint/uvAtlas/unwrap.js',
  './editor/ui/inspector/hydraulic/presets.js',
  './editor/streak/modal/profilesOverlay.js',
  './editor/streak/modal/tabPass.js',
  './editor/streak/modal/tabPetAndStreak.js',
  './editor/streak/modal/tabShop.js',
  './src/objects/rigging/constraints/multiWaypointSolver.js',
  './src/objects/rigging/constraints/strokeHelpers.js',
  './src/objects/rigging/constraints/waypointHelpers.js',
  './src/objects/rigging/constraints/waypointSolver.js',
  './editor/ui/layoutEditor/constants.js',
  './editor/ui/layoutEditor/fabPanelTemplate.js',
  './editor/ui/layoutEditor/snapZones.js',
  './src/objects/rigging/rigger/weights/brush.js',
  './src/objects/rigging/rigger/weights/session.js',
  './src/objects/rigging/rigger/bones/boneTool.js',
  './src/objects/rigging/rigger/interaction/attach.js',
  './src/modeling/meshEditor/operations/topology.js',
  './src/modeling/meshEditor/operations/numericTransform.js',
  './src/modeling/meshEditor/interaction/attach.js',
  './editor/streak/pet/pets/abejita.js',
  './editor/streak/pet/pets/alien.js',
  './editor/streak/pet/pets/brotesito.js',
  './editor/streak/pet/pets/buho.js',
  './editor/streak/pet/pets/cactus.js',
  './editor/streak/pet/pets/chispa.js',
  './editor/streak/pet/pets/cristal_loto.js',
  './editor/streak/pet/pets/cubito.js',
  './editor/streak/pet/pets/delfin.js',
  './editor/streak/pet/pets/dragon_mesh.js',
  './editor/streak/pet/pets/esferin.js',
  './editor/streak/pet/pets/espora_neon.js',
  './editor/streak/pet/pets/estrella_mar.js',
  './editor/streak/pet/pets/fantasma.js',
  './editor/streak/pet/pets/fenix_beta.js',
  './editor/streak/pet/pets/galletita_bevel.js',
  './editor/streak/pet/pets/gatito_box.js',
  './editor/streak/pet/pets/glitchy.js',
  './editor/streak/pet/pets/gota.js',
  './editor/streak/pet/pets/guijarro.js',
  './editor/streak/pet/pets/index.js',
  './editor/streak/pet/pets/leviatan_luz.js',
  './editor/streak/pet/pets/llamita.js',
  './editor/streak/pet/pets/made3d_icon.js',
  './editor/streak/pet/pets/medusa.js',
  './editor/streak/pet/pets/muneco_quad.js',
  './editor/streak/pet/pets/nube.js',
  './editor/streak/pet/pets/octa.js',
  './editor/streak/pet/pets/ojo_astral.js',
  './editor/streak/pet/pets/osito_frost.js',
  './editor/streak/pet/pets/pingui.js',
  './editor/streak/pet/pets/prismita.js',
  './editor/streak/pet/pets/ranita.js',
  './editor/streak/pet/pets/reloj_warp.js',
  './editor/streak/pet/pets/reno_vertex.js',
  './editor/streak/pet/pets/robotin.js',
  './editor/streak/pet/pets/saturno_vivo.js',
  './editor/streak/pet/pets/slime_azul.js',
  './editor/streak/pet/pets/toroide.js',
  './editor/streak/pet/pets/unicornio_holo.js',
  './editor/streak/pet/pets/zorrito.js',
  './editor/streak/pet/accessories/effectHelpers.js',
  './editor/streak/pet/accessories/hats/hat_astro.js',
  './editor/streak/pet/accessories/hats/hat_beanie.js',
  './editor/streak/pet/accessories/hats/hat_beret.js',
  './editor/streak/pet/accessories/hats/hat_cap.js',
  './editor/streak/pet/accessories/hats/hat_cat_ears.js',
  './editor/streak/pet/accessories/hats/hat_cosmic_tiara.js',
  './editor/streak/pet/accessories/hats/hat_crown.js',
  './editor/streak/pet/accessories/hats/hat_elf.js',
  './editor/streak/pet/accessories/hats/hat_frog.js',
  './editor/streak/pet/accessories/hats/hat_halo.js',
  './editor/streak/pet/accessories/hats/hat_holly.js',
  './editor/streak/pet/accessories/hats/hat_horns_neon.js',
  './editor/streak/pet/accessories/hats/hat_leaf.js',
  './editor/streak/pet/accessories/hats/hat_reindeer.js',
  './editor/streak/pet/accessories/hats/hat_santa.js',
  './editor/streak/pet/accessories/hats/hat_stars_band.js',
  './editor/streak/pet/accessories/hats/hat_viking.js',
  './editor/streak/pet/accessories/hats/hat_wizard.js',
  './editor/streak/pet/accessories/hats/index.js',
  './editor/streak/pet/accessories/glasses/glasses_3d.js',
  './editor/streak/pet/accessories/glasses/glasses_galaxy.js',
  './editor/streak/pet/accessories/glasses/glasses_heart.js',
  './editor/streak/pet/accessories/glasses/glasses_mask.js',
  './editor/streak/pet/accessories/glasses/glasses_monocle.js',
  './editor/streak/pet/accessories/glasses/glasses_pixel.js',
  './editor/streak/pet/accessories/glasses/glasses_round.js',
  './editor/streak/pet/accessories/glasses/glasses_santa_beard.js',
  './editor/streak/pet/accessories/glasses/glasses_star.js',
  './editor/streak/pet/accessories/glasses/glasses_sun.js',
  './editor/streak/pet/accessories/glasses/glasses_visor.js',
  './editor/streak/pet/accessories/glasses/glasses_xmas.js',
  './editor/streak/pet/accessories/glasses/index.js',
  './editor/streak/pet/accessories/effects/effect_bubbles.js',
  './editor/streak/pet/accessories/effects/effect_hearts.js',
  './editor/streak/pet/accessories/effects/effect_leaves.js',
  './editor/streak/pet/accessories/effects/effect_lightning.js',
  './editor/streak/pet/accessories/effects/effect_orbit.js',
  './editor/streak/pet/accessories/effects/effect_rainbow.js',
  './editor/streak/pet/accessories/effects/effect_runes.js',
  './editor/streak/pet/accessories/effects/effect_snow.js',
  './editor/streak/pet/accessories/effects/effect_sparks.js',
  './editor/streak/pet/accessories/effects/effect_vortex.js',
  './editor/streak/pet/accessories/effects/effect_xmas_lights.js',
  './editor/streak/pet/accessories/effects/effect_xmas_snow.js',
  './editor/streak/pet/accessories/effects/index.js',
];

function isCssPathname(pathname) {
  return typeof pathname === 'string' && pathname.toLowerCase().endsWith('.css');
}

function isStylesheetRequest(request, url) {
  if (request?.destination === 'style') return true;
  return isCssPathname(url?.pathname) && request?.destination !== 'script';
}

function buildNetworkHeaders(request, url) {
  const headers = new Headers();
  const accept = request?.headers?.get?.('accept');
  if (accept) {
    headers.set('accept', accept);
  }
  if (isStylesheetRequest(request, url)) {
    const currentAccept = headers.get('accept') || '';
    if (!currentAccept.includes('text/css')) {
      headers.set('accept', 'text/css,*/*;q=0.1');
    }
  } else if (request?.mode === 'navigate' && !headers.has('accept')) {
    headers.set('accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
  }
  return headers;
}

function hasCompatibleMime(request, response, url) {
  const contentType = String(response?.headers?.get?.('content-type') || '').toLowerCase();
  if (!contentType) return true;
  if (isStylesheetRequest(request, url)) {
    return contentType.includes('text/css');
  }
  const pathname = String(url?.pathname || '').toLowerCase();
  if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) {
    return contentType.includes('javascript') || contentType.includes('ecmascript');
  }
  if (pathname.endsWith('.wasm')) {
    return contentType.includes('wasm');
  }
  if (request?.mode === 'navigate' || pathname === '/' || pathname.endsWith('.html')) {
    return contentType.includes('text/html');
  }
  return true;
}

function isCacheableStaticRequest(url) {
  if (url.origin !== self.location.origin) return false;
  if (
    url.searchParams.has('__aistudio_auth_token') ||
    url.searchParams.has('__session_index')
  ) {
    return false;
  }
  if (
    url.pathname.startsWith('/_/') ||
    url.pathname.startsWith('/__') ||
    url.pathname.includes('/@vite/') ||
    url.pathname.includes('/@id/') ||
    url.pathname.includes('/@fs/') ||
    url.pathname.includes('/node_modules/')
  ) {
    return false;
  }
  return true;
}

async function fetchWithTimeout(request, timeoutMs = NETWORK_FETCH_TIMEOUT_MS) {
  if (
    typeof AbortController !== 'function' ||
    typeof setTimeout !== 'function' ||
    !timeoutMs ||
    timeoutMs <= 0
  ) {
    return fetch(request);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch (_) {}
  }, timeoutMs);
  timer?.unref?.();
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function precacheAsset(cache, asset) {
  const reqUrl = new URL(asset, self.location.href);
  const headers = new Headers();
  const isCss = isCssPathname(reqUrl.pathname);
  if (isCss) {
    headers.set('accept', 'text/css,*/*;q=0.1');
  } else if (reqUrl.pathname === '/' || reqUrl.pathname.endsWith('.html')) {
    headers.set('accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
  }
  const req = new Request(reqUrl.href, {
    cache: 'reload',
    headers,
    credentials: 'same-origin',
  });
  const response = await fetchWithTimeout(req, PRECACHE_FETCH_TIMEOUT_MS);
  if (
    response &&
    response.ok &&
    (response.type === 'basic' || response.type === 'cors') &&
    hasCompatibleMime({ destination: isCss ? 'style' : '', mode: '' }, response, reqUrl)
  ) {
    await cache.put(reqUrl.href, response);
    return true;
  }
  return false;
}

self.addEventListener('message', (event) => {
  if (event?.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification?.close?.();
  const targetUrl = new URL(event.notification?.data?.url || './index.html', self.location.href).href;
  event.waitUntil(
    (async () => {
      try {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of list) {
          if (client && 'focus' in client) {
            await client.focus();
            return;
          }
        }
        if (self.clients.openWindow) {
          await self.clients.openWindow(targetUrl);
        }
      } catch (_) {}
    })()
  );
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      let cachedCount = 0;
      const concurrency = 8;
      let cursor = 0;
      const workers = Array.from({ length: concurrency }, async () => {
        while (cursor < CORE_PRECACHE_ASSETS.length) {
          const asset = CORE_PRECACHE_ASSETS[cursor++];
          try {
            if (await precacheAsset(cache, asset)) {
              cachedCount += 1;
            }
          } catch {
            // Skip failed/offline asset so partial progress is retained
          }
        }
      });
      await Promise.all(workers);
      if (cachedCount > 0) {
        await self.skipWaiting();
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      let hasPopulatedCurrentCache = true;
      try {
        const currentCache = await caches.open(CACHE_NAME);
        if (typeof currentCache?.keys === 'function') {
          const currentEntries = await currentCache.keys();
          hasPopulatedCurrentCache = !Array.isArray(currentEntries) || currentEntries.length > 0;
        }
      } catch {
        hasPopulatedCurrentCache = true;
      }

      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              (hasPopulatedCurrentCache &&
                key.startsWith('made3d-studio-') &&
                key !== CACHE_NAME) ||
              key.startsWith('workbox-') ||
              key.startsWith('vite-pwa-')
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

async function cacheResponseSafely(request, response, url) {
  if (
    !response ||
    !response.ok ||
    (response.type !== 'basic' && response.type !== 'cors') ||
    !hasCompatibleMime(request, response, url)
  ) {
    return;
  }
  const copy = response.clone();
  const isHtmlNav =
    request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html');
  const canonicalCopy = isHtmlNav && url.search ? response.clone() : null;

  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, copy);
    if (canonicalCopy) {
      await cache.put(url.origin + url.pathname, canonicalCopy);
    }
  } catch {
    // Ignore cache quota / opaque errors
  }
}

async function resolveOfflineNavigation(cache, request, url) {
  const exact =
    (await cache.match(request, { ignoreSearch: true })) ||
    (await cache.match(url.origin + url.pathname));
  if (exact && hasCompatibleMime(request, exact, url)) {
    return exact;
  }
  const pathname = url.pathname.toLowerCase();
  const fallbackTarget = pathname.endsWith('/studio.html')
    ? './studio.html'
    : pathname.endsWith('/settings.html')
      ? './settings.html'
      : './index.html';
  return (
    (await cache.match(new URL(fallbackTarget, self.location.href).href)) ||
    (await cache.match(new URL('./index.html', self.location.href).href)) ||
    (await cache.match(new URL('./', self.location.href).href)) ||
    Response.error()
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Letras de Google: se guardan la primera vez y después funcionan sin internet.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      (async () => {
        const fonts = await caches.open('made3d-fonts-v1');
        const hit = await fonts.match(request.url);
        if (hit) return hit;
        const res = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
        if (res.ok) await fonts.put(request.url, res.clone());
        return res;
      })()
    );
    return;
  }

  if (
    url.origin === self.location.origin &&
    (url.pathname.includes('/@vite/client') || url.pathname.includes('/@vite/env'))
  ) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response('export {};', {
            status: 200,
            headers: { 'content-type': 'text/javascript; charset=utf-8' },
          })
      )
    );
    return;
  }

  if (!isCacheableStaticRequest(url)) return;

  const isPreloadReq = url.searchParams.get('made3d_preload') === '1';
  const isStyleReq = isStylesheetRequest(request, url);
  const networkHeaders = buildNetworkHeaders(request, url);
  const networkRequest =
    request.cache === 'only-if-cached'
      ? request
      : new Request(url.href, {
          method: 'GET',
          headers: networkHeaders,
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'follow',
        });

  // Network-first sin caché HTTP obsoleta para mantener HTML, CSS y JS sincronizados,
  // con respaldo seguro ante redirecciones y modo sin conexión.
  event.respondWith(
    (async () => {
      try {
        let response = await fetchWithTimeout(networkRequest, NETWORK_FETCH_TIMEOUT_MS);
        if (isStyleReq && response && response.ok && !hasCompatibleMime(request, response, url)) {
          const directUrl = new URL(url.href);
          if (!directUrl.searchParams.has('direct')) {
            directUrl.searchParams.set('direct', '');
            const directResponse = await fetchWithTimeout(
              new Request(directUrl.href, {
                method: 'GET',
                headers: networkHeaders,
                cache: 'no-store',
                credentials: 'same-origin',
                redirect: 'follow',
              }),
              NETWORK_FETCH_TIMEOUT_MS
            );
            if (directResponse && directResponse.ok && hasCompatibleMime(request, directResponse, url)) {
              response = directResponse;
            }
          }
        }
        if (response && response.status >= 500) {
          try {
            const cache = await caches.open(CACHE_NAME);
            if (request.mode === 'navigate') {
              const cachedNav = await resolveOfflineNavigation(cache, request, url);
              if (cachedNav && cachedNav.status && cachedNav.status < 500) {
                return cachedNav;
              }
            } else {
              const cached =
                (await cache.match(request)) ||
                (await cache.match(request, { ignoreSearch: true })) ||
                (await cache.match(url.origin + url.pathname));
              if (cached && hasCompatibleMime(request, cached, url)) {
                return cached;
              }
            }
          } catch (_) {}
          return response;
        }
        if (!isPreloadReq) {
          void cacheResponseSafely(request, response, url);
        }

        if (request.mode === 'navigate' && response.redirected) {
          if (response.url && response.url !== request.url) {
            return Response.redirect(response.url, 302);
          }
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        }

        return response;
      } catch {
        try {
          const cache = await caches.open(CACHE_NAME);
          if (request.mode === 'navigate') {
            return await resolveOfflineNavigation(cache, request, url);
          }
          const cached =
            (await cache.match(request)) ||
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(url.origin + url.pathname));
          if (cached && hasCompatibleMime(request, cached, url)) {
            return cached;
          }
          return Response.error();
        } catch {
          return Response.error();
        }
      }
    })()
  );
});
