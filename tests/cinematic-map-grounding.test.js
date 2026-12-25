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
