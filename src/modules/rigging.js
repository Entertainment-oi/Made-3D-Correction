import { HistoryManager } from '../core/HistoryManager.js';
import { Skeleton } from '../objects/Skeleton.js';

HistoryManager.registerHandlers({ Skeleton });

export { Bone } from '../objects/Bone.js';
export { Skeleton } from '../objects/Skeleton.js';
export { SkeletonHelper, collectRigFromTarget } from '../objects/SkeletonHelper.js';
export { SkinnedMesh } from '../objects/SkinnedMesh.js';
export { cloneSkinned, cloneObject } from '../objects/cloneSkinned.js';
export {
  Rigger,
  RIG_STRENGTH_MIN,
  RIG_STRENGTH_MAX,
  computeAutoSkinWeights,
  weightToHeatRgb,
  updateMeshWeightHeatmap,
  applyWeightBrushAt,
  sampleVertexBoneWeight,
  pruneMeshSkinWeights,
  bindMeshesToSkeleton,
  rigSliderToStrength,
  rigStrengthToSlider,
  formatRigStrength,
} from '../objects/Rigger.js';
export {
  IK_COLOR_HEX,
  IK_TEMPLATE_JOINTS,
  IK_TEMPLATE_LINKS,
  IK_CHAIN_DEFS,
  isIkBone,
  getIkBoneColor,
  hasAnyIkRig,
  collectIkRootNodes,
  findIkConfigForBone,
  findIkBodyControlContext,
  getChainPoleWorldPosition,
  captureChainTargets,
  solvePelvisMove,
  solveSpineBendTarget,
  solveSocketDrag,
  createTwoBoneChainData,
  solveTwoBoneChain,
  createMultiBoneChainData,
  solveMultiBoneChain,
  updateChainPoleFromMidWorld,
  refreshSkeletonsForRoot,
  updateSecondaryIkConstraints,
  cloneIkRigData,
  serializeIkRigData,
  deserializeIkRigData,
} from '../objects/rigging/ikSolver.js';
export { createSampleIkModel } from '../objects/rigging/ikSampleModel.js';
export {
  CONSTRAINT_TYPES,
  CONSTRAINT_AXES,
  createConstraintRecord,
  getNodeConstraints,
  addNodeConstraint,
  removeNodeConstraint,
  computeMagnetSnapPoints,
  estimateMeshLengthAlongAxis,
  estimateAutoStrokeLimits,
  computeStageFitRange,
  collectHydraulicAssemblies,
  removeHydraulicAssembly,
  applyHydraulicAssembly,
  evaluateSceneConstraints,
  resetWaypointTracking,
  captureConstraintUndoSnapshot,
  applyConstraintUndoSnapshot,
  solveCranks,
  normalizeWaypointRole,
  serializeConstraintsData,
  deserializeConstraintsData,
} from '../objects/rigging/constraints.js';
export {
  setConstraintPreviewDraft,
  getConstraintPreviewDraft,
  setJointHandleChangeCallback,
  getPickableConstraintMarkers,
  getOrCreateJointHandle,
  syncJointHandleFromConstraint,
  syncConstraintFromJointHandle,
  clearJointHandles,
  drawConstraintsOverlay,
} from '../objects/rigging/constraintsOverlay.js';
