// Barrel re-export — modularized into src/paint/uvAtlas/
export {
  _triCache,
  GUTTER_RADIUS,
  getMeshPrimaryMaterial,
  getMeshUvAttribute,
  hasOverlappingOrMissingUVs,
} from './uvAtlas/constants.js';
export { buildWeldedTopology } from './uvAtlas/topology.js';
export {
  commitUnwrappedUVs,
  tryDualHemisphereSmoothAtlas,
  buildChartedAtlas,
  unwrapSmartAtlas,
  unwrapBoxAtlas,
} from './uvAtlas/unwrap.js';
export {
  ensurePixelTriOwner,
  ensurePaintSeamLinks,
  buildSpatialGrid,
  getPaintTriData,
} from './uvAtlas/spatialAndSeams.js';
export {
  readTextureRgbaBytes,
  computeUvBounds,
  packDisjointMeshRects,
  sampleRgbaBilinear,
  packSharedFolderUvAtlas,
  syncNewMeshesIntoSharedAtlas,
} from './uvAtlas/sharedAtlas.js';
