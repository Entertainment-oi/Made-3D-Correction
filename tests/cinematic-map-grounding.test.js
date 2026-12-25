import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCinematicPrelude,
  samplePreludeRiverCenterX,
  samplePreludeTerrainHeight,
  PRELUDE_RIVER_Y,
} from '../editor/project/serializer/cinematicPrelude.js';
import { buildCinematicHiddenDetails } from '../editor/project/serializer/cinematicDetails.js';

function flatCoreHeight() {
  return 0;
}

function minYNear(posAttr, cx, cz, radiusX, radiusZ) {
  let minY = Infinity;
  let count = 0;
  for (let i = 0; i < posAttr.length; i += 3) {
    const x = posAttr[i];
    const y = posAttr[i + 1];
    const z = posAttr[i + 2];
    if (Math.abs(x - cx) <= radiusX && Math.abs(z - cz) <= radiusZ) {
      count++;
      if (y < minY) minY = y;
    }
  }
  return { minY, count };
}

test('bridge at z=425 is deeply grounded with abutments and river piers reaching below riverbed', () => {
  const folder = buildCinematicPrelude({ sampleCoreHeight: flatCoreHeight, pbr: null, isLowMem: false });
  const rocksMesh = folder.getObjectByName('Rocas y Puente del Río');
  assert.ok(rocksMesh, 'Rocas y Puente del Río should exist');

  const pos = rocksMesh.geometry.attributes.position.array;
  const brZ = 425;
  const brX = samplePreludeRiverCenterX(brZ);

  // Check both bank abutments reach well below sampled terrain and riverbed
  for (const side of [-1, 1]) {
    const ax = brX + side * 23.4;
    const terrainY = samplePreludeTerrainHeight(ax, brZ, flatCoreHeight);
    const { minY, count } = minYNear(pos, ax, brZ, 2.8, 3.2);
    assert.ok(count > 0, `abutment geometry must exist at side ${side}`);
    assert.ok(
      minY <= Math.min(terrainY - 1.5, PRELUDE_RIVER_Y - 4.5),
      `abutment at side ${side} should bite below terrain (${terrainY.toFixed(2)}) and river (${PRELUDE_RIVER_Y}), got minY=${minY.toFixed(2)}`
    );
  }

  // Check intermediate river piers reach solidly into the riverbed
  for (const u of [-0.66, -0.34, 0.34, 0.66]) {
    const px = brX + u * 22.0;
    const groundY = samplePreludeTerrainHeight(px, brZ, flatCoreHeight);
    const { minY, count } = minYNear(pos, px, brZ, 1.4, 3.0);
    assert.ok(count > 0, `river pier geometry must exist at u=${u}`);
    assert.ok(
      minY <= Math.min(PRELUDE_RIVER_Y - 4.5, groundY - 1.5),
      `river pier at u=${u} should reach below riverbed (${groundY.toFixed(2)}), got minY=${minY.toFixed(2)}`
    );
  }

  // Ensure the bridge deck actually extends across the whole channel (not just ±14)
  const { count: westSpan } = minYNear(pos, brX - 20, brZ, 2.0, 2.5);
  const { count: eastSpan } = minYNear(pos, brX + 20, brZ, 2.0, 2.5);
  assert.ok(westSpan > 0 && eastSpan > 0, 'bridge span must reach both dry banks');
});

test('prelude adds lightweight lanterns, fireflies, and scales down cleanly for low-mem phones', () => {
  const high = buildCinematicPrelude({ sampleCoreHeight: flatCoreHeight, pbr: null, isLowMem: false });
  const low = buildCinematicPrelude({ sampleCoreHeight: flatCoreHeight, pbr: null, isLowMem: true });

  const highLanterns = high.getObjectByName('Linternas del Puente');
  const highMotes = high.getObjectByName('Luciérnagas del Río');
  const highLight = high.getObjectByName('Luz Puente');
  assert.ok(highLanterns, 'Linternas del Puente should exist');
  assert.ok(highMotes, 'Luciérnagas del Río should exist');
  assert.ok(highLight, 'Luz Puente should exist');

  const lowMotes = low.getObjectByName('Luciérnagas del Río');
  assert.ok(lowMotes, 'Luciérnagas del Río should exist on low-mem');
  assert.ok(
    lowMotes.geometry.attributes.position.array.length < highMotes.geometry.attributes.position.array.length,
    'low-mem mode should spawn fewer ambient fireflies'
  );
});

test('buildCinematicHiddenDetails merges new western shrine & grounded supports without extra draw calls', () => {
  const sampleHeight = (x, z) => 4 + Math.sin(x * 0.04) * 2 + Math.cos(z * 0.04) * 2;
  const folder = buildCinematicHiddenDetails({
    sampleHeight,
    minDistToCorridor: () => 100,
    clearZones: [],
  });
  const meshes = folder.children.filter((c) => c.geometry);
  assert.equal(meshes.length, 3, 'hidden details should stay merged into exactly 3 draw calls');

  const solid = folder.getObjectByName('Estructuras y Rocas');
  assert.ok(solid, 'Estructuras y Rocas should exist');
  const { minY, count } = minYNear(solid.geometry.attributes.position.array, -98, -74, 30, 30);
  assert.ok(count > 0, 'new western shrine should exist around (-98, -74)');
  assert.ok(minY < 4, `western shrine plinth should extend solidly into the hillside, got minY=${minY.toFixed(2)}`);
});

test('waterfall plunge pool churns dynamically, matches foam brightness, and loops seamlessly', async () => {
  const {
    WATER_LOOP_DURATION_SEC,
    updateVolumetricWater,
    updateWaterfallChurn,
  } = await import('../editor/project/serializer/cinematicWater.js');
  const folder = buildCinematicPrelude({ sampleCoreHeight: flatCoreHeight, pbr: null, isLowMem: false });
  const river = folder.getObjectByName('Río del Bosque');
  const collar = folder.getObjectByName('Espuma Base Cascada');
  const spray = folder.getObjectByName('Rocío Base Cascada');
  assert.ok(river, 'Río del Bosque should exist');
  assert.ok(collar && spray, '3D boiling foam collar and spray puffs should exist');

  const pos = river.geometry.attributes.position.array;
  const col = river.geometry.attributes.color.array;
  let impactIdx = -1;
  let bestD = Infinity;
  for (let i = 0; i < pos.length / 3; i++) {
    const d = Math.hypot(pos[i * 3] - 0, pos[i * 3 + 2] - 306.5);
    if (d < bestD) { bestD = d; impactIdx = i; }
  }
  assert.ok(impactIdx >= 0);

  updateVolumetricWater(river, 0);
  updateWaterfallChurn(collar, spray, 0);
  const y0 = pos[impactIdx * 3 + 1];
  const r0 = col[impactIdx * 3];
  const collarY0 = collar.geometry.attributes.position.array[1];
  const sprayY0 = spray.geometry.attributes.position.array[1];

  let minY = y0;
  let maxY = y0;
  let maxR = r0;
  let collarMoved = false;
  let sprayMoved = false;
  for (const t of [0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2]) {
    updateVolumetricWater(river, t);
    updateWaterfallChurn(collar, spray, t);
    const y = pos[impactIdx * 3 + 1];
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    maxR = Math.max(maxR, col[impactIdx * 3]);
    if (Math.abs(collar.geometry.attributes.position.array[1] - collarY0) > 0.1) collarMoved = true;
    if (Math.abs(spray.geometry.attributes.position.array[1] - sprayY0) > 0.2) sprayMoved = true;
  }

  assert.ok(maxY - minY > 0.35, `plunge pool should actively boil/churn (range=${(maxY - minY).toFixed(3)})`);
  assert.ok(maxR > 0.78, `impact foam should reach bright waterfall-matched white (maxR=${maxR.toFixed(3)})`);
  assert.ok(collarMoved && sprayMoved, '3D boiling collar and spray puffs must animate');

  // Verify exact mathematical zero-seam wrap at loop duration
  updateVolumetricWater(river, WATER_LOOP_DURATION_SEC);
  updateWaterfallChurn(collar, spray, WATER_LOOP_DURATION_SEC);
  assert.ok(Math.abs(pos[impactIdx * 3 + 1] - y0) < 1e-4, 'river plunge pool loop must wrap seamlessly');
  assert.ok(Math.abs(collar.geometry.attributes.position.array[1] - collarY0) < 1e-4, 'foam collar loop must wrap seamlessly');
  assert.ok(Math.abs(spray.geometry.attributes.position.array[1] - sprayY0) < 1e-4, 'spray loop must wrap seamlessly');
});

