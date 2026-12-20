import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  COMPOSITOR_NODE_DEFS,
  COMPOSITOR_TEMPLATES,
  areCompositorSocketsCompatible,
  cloneCompositorGraph,
  createCompositorNodeInstance,
  createDefaultCompositorGraph,
  evaluateCompositorGraph,
  getCompositorKeyframeCount,
  getSampledNodeInputValue,
  listCompositorKeyframeTimes,
  removeCompositorKeyframeAt,
  setCompositorKeyframe,
} from '../src/compositor/compositorGraph.js';
import { ShaderGraphHistory } from '../editor/shader/shaderHistory.js';

test('Compositor templates produce valid connected graphs with expected effects and GPU uniforms', () => {
  assert.ok(COMPOSITOR_TEMPLATES.length >= 7);
  for (const tpl of COMPOSITOR_TEMPLATES) {
    const g = createDefaultCompositorGraph(tpl.id);
    const res = evaluateCompositorGraph(g);
    assert.equal(res.connected, true, `template ${tpl.id} should be connected`);
    assert.equal(res.warnings.length, 0, `template ${tpl.id} should have no warnings`);
    assert.equal(res.gpu.enabled, true, `template ${tpl.id} should enable WebGL2 gpu uniforms`);
  }

  const vintage = evaluateCompositorGraph(createDefaultCompositorGraph('vintage'));
  assert.ok(vintage.filter.includes('sepia('));
  assert.ok(vintage.grain > 0.1);
  assert.ok(vintage.gpu.grain > 0.1);
  assert.ok(vintage.vignette && vintage.vignette.amount > 0.3);
  assert.ok(vintage.letterbox && vintage.letterbox.ratio > 0.05);
  assert.ok(vintage.gpu.letterboxRatio > 0.05);

  const dreamy = evaluateCompositorGraph(createDefaultCompositorGraph('dreamy'));
  assert.ok(dreamy.glare && dreamy.glare.strength > 0.4);
  assert.ok(dreamy.gpu.bloomStrength > 0.4);
  assert.ok(dreamy.gpu.mistStrength > 0.1);
  assert.ok(dreamy.filter.includes('saturate('));

  const portrait = evaluateCompositorGraph(createDefaultCompositorGraph('portrait_dof'));
  assert.ok(portrait.gpu.dofAperture > 0.3);
  assert.ok(portrait.gpu.warmth > 0.1);

  const cyber = evaluateCompositorGraph(createDefaultCompositorGraph('cyber'));
  assert.equal(cyber.gpu.bloomStreaks, 1.0);
  assert.ok(cyber.gpu.chromatic > 0.2);
  assert.ok(cyber.gpu.rampCount >= 3);
  assert.ok(cyber.gpu.rampFactor > 0.1);

  const noir = evaluateCompositorGraph(createDefaultCompositorGraph('noir'));
  assert.ok(noir.filter.includes('saturate(0.000)'));
});

test('Compositor supports mix_rgb, color_ramp constant mode, glare threshold/radius, and viewer routing', () => {
  const rl = createCompositorNodeInstance('render_layers', { id: 'in' });
  const mix = createCompositorNodeInstance('mix_rgb', {
    id: 'mix1',
    inputValues: { factor: 0.55, b: '#ff00aa' },
    params: { blend: 'overlay' },
  });
  const ramp = createCompositorNodeInstance('color_ramp', {
    id: 'ramp1',
    inputValues: { factor: 0.8 },
    params: {
      interpolation: 'constant',
      stops: [
        { pos: 0, color: '#000000' },
        { pos: 0.5, color: '#ff0000' },
        { pos: 1, color: '#ffffff' },
      ],
    },
  });
  const glare = createCompositorNodeInstance('glare', {
    id: 'g1',
    inputValues: { strength: 1.2, threshold: 0.45, radius: 1.8 },
    params: { mode: 'streaks' },
  });
  const viewer = createCompositorNodeInstance('viewer', { id: 'vw' });
  const out = createCompositorNodeInstance('composite', { id: 'out' });

  const g = {
    version: 2,
    nodes: [rl, mix, ramp, glare, viewer, out],
    links: [
      { id: 'l1', fromNode: 'in', fromSocket: 'image', toNode: 'mix1', toSocket: 'a' },
      { id: 'l2', fromNode: 'mix1', fromSocket: 'image', toNode: 'vw', toSocket: 'image' },
      { id: 'l3', fromNode: 'mix1', fromSocket: 'image', toNode: 'ramp1', toSocket: 'image' },
      { id: 'l4', fromNode: 'ramp1', fromSocket: 'image', toNode: 'g1', toSocket: 'image' },
      { id: 'l5', fromNode: 'g1', fromSocket: 'image', toNode: 'out', toSocket: 'image' },
    ],
    keyframes: {},
  };

  // Viewing intermediate Viewer node stops before Color Ramp and Glare
  const viewRes = evaluateCompositorGraph(g, { useViewer: true });
  assert.equal(viewRes.connected, true);
  assert.equal(viewRes.targetNode, 'viewer');
  assert.equal(viewRes.gpu.mixMode, 4); // overlay
  assert.equal(viewRes.gpu.mixFactor, 0.55);
  assert.equal(viewRes.gpu.rampFactor, 0);
  assert.equal(viewRes.gpu.bloomStrength, 0);

  // Full Composite output evaluates everything
  const compRes = evaluateCompositorGraph(g, { useViewer: false });
  assert.equal(compRes.connected, true);
  assert.equal(compRes.targetNode, 'composite');
  assert.equal(compRes.gpu.rampConstant, 1.0);
  assert.equal(compRes.gpu.rampCount, 3);
  assert.equal(compRes.gpu.bloomThreshold, 0.45);
  assert.equal(compRes.gpu.bloomRadius, 1.8);
  assert.equal(compRes.gpu.bloomStreaks, 1.0);
});

test('Compositor keyframe animation helpers interpolate smoothly and clone cleanly', () => {
  const g = createDefaultCompositorGraph('cinematic');
  const glareNode = g.nodes.find((n) => n.type === 'glare');
  assert.ok(glareNode);

  assert.equal(setCompositorKeyframe(g, 0, glareNode.id, 'strength', 0.2), true);
  assert.equal(setCompositorKeyframe(g, 2, glareNode.id, 'strength', 1.8), true);
  assert.equal(getCompositorKeyframeCount(g), 2);
  assert.deepEqual(listCompositorKeyframeTimes(g), [0, 2]);

  assert.ok(Math.abs(getSampledNodeInputValue(g, glareNode, 'strength', 1) - 1.0) < 1e-4);
  const evalMid = evaluateCompositorGraph(g, { time: 1 });
  assert.ok(Math.abs(evalMid.gpu.bloomStrength - 1.0) < 1e-4);

  const cloned = cloneCompositorGraph(g);
  assert.equal(getCompositorKeyframeCount(cloned), 2);

  assert.equal(removeCompositorKeyframeAt(g, 0, glareNode.id), 1);
  assert.equal(getCompositorKeyframeCount(g), 1);
});

test('Compositor graph handles disconnected outputs, cycles, and socket compatibility', () => {
  const g = createDefaultCompositorGraph('clean');
  g.links = [];
  const disconn = evaluateCompositorGraph(g);
  assert.equal(disconn.connected, false);
  assert.ok(disconn.warnings.length > 0);

  // Cycle safety
  const n1 = createCompositorNodeInstance('blur', { id: 'b1' });
  const n2 = createCompositorNodeInstance('exposure', { id: 'e1' });
  const out = createCompositorNodeInstance('composite', { id: 'out' });
  const cyclic = {
    version: 2,
    nodes: [n1, n2, out],
    links: [
      { id: 'l1', fromNode: 'b1', fromSocket: 'image', toNode: 'e1', toSocket: 'image' },
      { id: 'l2', fromNode: 'e1', fromSocket: 'image', toNode: 'b1', toSocket: 'image' },
      { id: 'l3', fromNode: 'e1', fromSocket: 'image', toNode: 'out', toSocket: 'image' },
    ],
  };
  const cycRes = evaluateCompositorGraph(cyclic);
  assert.equal(cycRes.connected, false);
  assert.ok(cycRes.warnings.some((w) => /ciclo/i.test(w)));

  // Socket compatibility
  assert.equal(areCompositorSocketsCompatible('image', 'image'), true);
  assert.equal(areCompositorSocketsCompatible('image', 'color'), true);
  assert.equal(areCompositorSocketsCompatible('float', 'image'), false);
  assert.equal(COMPOSITOR_NODE_DEFS.render_layers.deletable, false);
  assert.equal(COMPOSITOR_NODE_DEFS.composite.deletable, false);
  assert.equal(COMPOSITOR_NODE_DEFS.viewer.deletable, true);
});

test('ShaderGraphHistory supports undo/redo for Compositor graphs via cloneFn', () => {
  const hist = new ShaderGraphHistory({ maxDepth: 20, cloneFn: cloneCompositorGraph });
  const g1 = createDefaultCompositorGraph('clean');
  const g2 = createDefaultCompositorGraph('cinematic');
  hist.push('comp', g1, 'Cambiar a Cinematográfico');
  assert.equal(hist.canUndo('comp'), true);
  const undone = hist.undo('comp', g2);
  assert.equal(undone.graph.nodes.length, g1.nodes.length);
  const redone = hist.redo('comp', undone.graph);
  assert.equal(redone.graph.nodes.length, g2.nodes.length);
});

test('studio.html exposes Compositor mode button and template has no Salir button', () => {
  const html = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.match(html, /data-app-mode="compositor"/);
  const tpl = fs.readFileSync(path.resolve('editor/ui/templates/compositorEditorTemplate.js'), 'utf8');
  assert.match(tpl, /btn-comp-viewer/);
  assert.match(tpl, /btn-comp-keyframe/);
  assert.match(tpl, /btn-comp-save-preset/);
  assert.doesNotMatch(tpl, /btn-comp-exit|>\s*Salir\s*</i);
});
