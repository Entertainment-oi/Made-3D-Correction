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
} from '../src/compositor/compositorGraph.js';
import { ShaderGraphHistory } from '../editor/shader/shaderHistory.js';

test('Compositor templates produce valid connected graphs with expected effects', () => {
  for (const tpl of COMPOSITOR_TEMPLATES) {
    const g = createDefaultCompositorGraph(tpl.id);
    const res = evaluateCompositorGraph(g);
    assert.equal(res.connected, true, `template ${tpl.id} should be connected`);
    assert.equal(res.warnings.length, 0, `template ${tpl.id} should have no warnings`);
  }

  const vintage = evaluateCompositorGraph(createDefaultCompositorGraph('vintage'));
  assert.ok(vintage.filter.includes('sepia('));
  assert.ok(vintage.grain > 0.1);
  assert.ok(vintage.vignette && vintage.vignette.amount > 0.3);
  assert.ok(vintage.letterbox && vintage.letterbox.ratio > 0.05);

  const dreamy = evaluateCompositorGraph(createDefaultCompositorGraph('dreamy'));
  assert.ok(dreamy.glare && dreamy.glare.strength > 0.4);
  assert.ok(dreamy.filter.includes('saturate('));

  const noir = evaluateCompositorGraph(createDefaultCompositorGraph('noir'));
  assert.ok(noir.filter.includes('saturate(0.000)'));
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
    version: 1,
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

test('studio.html exposes Compositor mode button in #menu-mode', () => {
  const html = fs.readFileSync(path.resolve('studio.html'), 'utf8');
  assert.match(html, /data-app-mode="compositor"/);
});
