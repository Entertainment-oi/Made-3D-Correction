import { syncMeshSubsurf, snapshotMeshModelingState, adjustMeshVertexDensity } from '../../SubdivisionSurface.js';

export const meshEditorTopologyMethods = {
  subdivideSelection(cuts = 1) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.subdivideSelection(this.selectionMode, this.getActiveSelectionSet(), cuts);
    if (!res.changed) return res;

    this.resetNumericSession();
    this.setActiveSelectionSet(res.selected);
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: 'Dividir geometría',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, stats: this.getStats() };
  },
  extrudeSelection(distance = 0.06) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) return { changed: false, error: 'Selecciona primero caras, aristas o vértices para extruir.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.extrudeSelection(this.selectionMode, sel, distance);
    if (!res.changed) return res;

    this.resetNumericSession();
    this.setActiveSelectionSet(res.selected);
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    if (this.transformMode === 'select') {
      this.setTransformMode('translate');
    }

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: 'Extruir selección',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, stats: this.getStats() };
  },
  deleteSelectedElements() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) return { changed: false, error: 'No hay elementos seleccionados para eliminar.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.deleteSelection(this.selectionMode, sel);
    if (!res.changed) return res;

    this.clearSelection();
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: 'Eliminar elementos',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, stats: this.getStats() };
  },
  bevelSelection(width = 0.08, segments = 1) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) return { changed: false, error: 'Selecciona caras, aristas o vértices para biselar.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.bevelSelection(this.selectionMode, sel, width, segments);
    if (!res.changed) return res;

    this.resetNumericSession();
    this.setActiveSelectionSet(res.selected || new Set());
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: 'Biselar selección',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, stats: this.getStats() };
  },
  fillOrBridgeSelection() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) {
      return { changed: false, error: 'Selecciona un contorno abierto para rellenar o 2 bucles/caras para puente.' };
    }

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.fillOrBridge(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (res.selected && res.selected.size) {
      this.setActiveSelectionSet(res.selected);
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: res.op === 'bridge' ? 'Puente poligonal' : 'Rellenar hueco',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, createdFaces: res.createdFaces, stats: this.getStats() };
  },
  mergeByDistance(threshold = 0.005, opts = {}) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const scope = opts && typeof opts === 'object' ? (opts.scope || 'auto') : 'auto';
    const dedupeFaces = opts && opts.dedupeFaces !== undefined ? Boolean(opts.dedupeFaces) : true;
    const iterative = opts && opts.iterative !== undefined ? Boolean(opts.iterative) : true;
    const sel = this.getActiveSelectionSet();
    const selVerts = sel.size ? base.getSelectedVertexIndices(this.selectionMode, sel) : null;

    let targetVerts = null;
    if (scope === 'selected') {
      if (!selVerts || selVerts.size < 2) {
        return {
          changed: false,
          error: this.selectionMode === 'edge'
            ? 'Selecciona al menos 1 arista (2 vértices) para soldar por distancia.'
            : 'Selecciona al menos 2 vértices para fusionar por distancia.',
        };
      }
      targetVerts = selVerts;
    } else if (scope === 'auto') {
      targetVerts = selVerts && selVerts.size >= 2 ? selVerts : null;
    }

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.mergeByDistance(threshold, targetVerts, { dedupeFaces, iterative });
    if (!res.changed) {
      return { changed: false, error: 'No se encontraron vértices dentro de esa distancia para fusionar.' };
    }

    this.resetNumericSession();
    if (this.selectionMode === 'vertex' && res.selected?.size) {
      this.selectedVertices = res.selected;
    } else {
      this.clearSelection({ exitMultiSelect: false });
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: `Fusionar ${res.mergedCount} vértice(s)`,
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, mergedCount: res.mergedCount, stats: this.getStats() };
  },
  mergeSelectedToCenter() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa.' };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) return { changed: false, error: 'Selecciona al menos 2 vértices para unir al centro.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.mergeSelectedToCenter(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (this.selectionMode === 'vertex' && res.selected?.size) {
      this.selectedVertices = res.selected;
    } else {
      this.clearSelection({ exitMultiSelect: false });
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: `Unir ${res.mergedCount + 1} vértices al centro`,
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, mergedCount: res.mergedCount, stats: this.getStats() };
  },
  joinSelection() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa.' };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) {
      return { changed: false, error: 'Selecciona 2+ vértices para soldar o 2 aristas/caras para unirlas.' };
    }

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.joinSelection(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (res.selected) {
      this.setActiveSelectionSet(res.selected);
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: res.op === 'merge_center' ? 'Soldar vértices' : 'Unir geometría',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, mergedCount: res.mergedCount, createdFaces: res.createdFaces, stats: this.getStats() };
  },
  separateSelection() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa.' };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) {
      return { changed: false, error: 'Selecciona caras, aristas o vértices para separar.' };
    }

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.separateSelection(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (res.selected) {
      this.setActiveSelectionSet(res.selected);
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: 'Separar selección',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, detachedVerts: res.detachedVerts, stats: this.getStats() };
  },
  fillHoles() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa.' };
    const sel = this.getActiveSelectionSet();

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.fillHoles(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (res.selected && res.selected.size) {
      this.setActiveSelectionSet(res.selected);
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: res.op === 'bridge' ? 'Puente poligonal' : 'Llenar huecos',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, createdFaces: res.createdFaces, stats: this.getStats() };
  },
  connectVerticesCut() {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa.' };
    const sel = this.getActiveSelectionSet();

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.connectVerticesCut(this.selectionMode, sel);
    if (!res.changed) return res;

    this.resetNumericSession();
    if (res.selected && res.selected.size) {
      this.setActiveSelectionSet(res.selected);
    }
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: res.op === 'connect_loose' ? 'Conectar vértices' : 'Cortar entre vértices',
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, op: res.op, cuts: res.cuts, stats: this.getStats() };
  },
  setSelectionCrease(value) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false };
    const sel = this.getActiveSelectionSet();
    if (!sel.size) return { changed: false, error: 'Selecciona aristas, caras o vértices primero.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = base.setSelectionCrease(this.selectionMode, sel, value);
    if (!res.changed) return res;

    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: `Dureza de arista (${Math.round(res.value * 100)}%)`,
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return { changed: true, count: res.count, value: res.value };
  },
  getSelectionAverageCrease() {
    const base = this.baseMesh;
    if (!base) return 0;
    return base.getSelectionAverageCrease(this.selectionMode, this.getActiveSelectionSet());
  },
  adjustVertexDensity(opts = {}) {
    const mesh = this.mesh;
    const base = this.baseMesh;
    if (!mesh || !base) return { changed: false, error: 'No hay malla activa para editar.' };

    const beforeState = snapshotMeshModelingState(mesh);
    const res = adjustMeshVertexDensity(base, opts);
    if (!res.changed) return res;

    this.clearSelection({ exitMultiSelect: false });
    syncMeshSubsurf(mesh);
    const afterState = snapshotMeshModelingState(mesh);

    this._attached?.onEditCommit?.({
      mesh,
      beforeState,
      afterState,
      label: `Ajustar densidad (${res.beforeVerts} → ${res.afterVerts} V)`,
    });
    this._attached?.onSelectionChange?.(this.getStats());
    return {
      changed: true,
      beforeVerts: res.beforeVerts,
      afterVerts: res.afterVerts,
      originVerts: res.originVerts,
      faceCount: res.faceCount,
      stats: this.getStats(),
    };
  },
};
