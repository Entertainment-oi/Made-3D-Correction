import { bindRenderPreviewModal } from './cameraView.js';
import {
  closeAllPopovers,
  openPopover,
  switchTab,
  syncAppModeUI,
  syncViewCameraQuickBtn,
  bindPopoverNav,
} from './ui/popovers.js';
import { renderObjectList, bindOutlinerActions } from './ui/outliner.js';
import {
  syncGizmoXyzPanel,
  syncTransformInputs,
  bindGizmoControls,
} from './ui/gizmoPanel.js';
import {
  switchObjectSubtab,
  syncSelectedUI,
  syncAnimatedInspectorValues,
  bindObjectInspector,
} from './ui/objectInspector.js';
import { bindSettingsPanel, syncAnimatedSettingsLights } from './ui/settingsPanel.js';
import { bindViewportContextMenu, syncViewportContextMenu } from './ui/viewportMenu.js';
import { bindShortcutsAndModes } from './ui/shortcuts.js';
import { bindRangeControls } from './ui/rangeControls.js';
import { bindWebControls } from './ui/webControls.js';
import { bindDraggableWindows } from './ui/draggableWindows.js';
import { bindScrollbars } from './ui/scrollbars.js';
import { bindRigControls } from './rigController.js';
import { bindPaintControls } from './paintController.js';
import { initUvEditorUI } from './paint/uvEditor.js';
import { registerShaderCallbacks, bindShaderController } from './shaderController.js';
import { registerCompositorCallbacks, bindCompositorController } from './compositorController.js';

export {
  closeAllPopovers,
  openPopover,
  switchTab,
  syncAppModeUI,
  syncViewCameraQuickBtn,
  renderObjectList,
  syncGizmoXyzPanel,
  syncTransformInputs,
  switchObjectSubtab,
  syncSelectedUI,
  syncAnimatedInspectorValues,
  syncAnimatedSettingsLights,
  syncViewportContextMenu,
};

export function bindUI() {
  bindPopoverNav();
  bindOutlinerActions();
  bindGizmoControls();
  bindObjectInspector();
  bindSettingsPanel();
  bindViewportContextMenu();
  bindShortcutsAndModes();
  bindRangeControls();
  bindWebControls();
  bindDraggableWindows();
  bindScrollbars(
    [
      '.top-popover.popover-mode .menu-stack',
      '.popover-body',
      '.popover-scroll',
      '.studio-modal-card',
      '#export-opt-anim-list',
      '#mat-tex-picker-list',
    ],
    { axis: 'y' }
  );
  bindScrollbars(['.bottom-dock'], { axis: 'x', edgeOffset: 1 });
  bindScrollbars(['.popover-subtabs'], { axis: 'x', showRail: false, touchPanAlways: true });
  bindScrollbars(
    [
      '#topbar-left',
      '#topbar-right',
      '.viewport-wrap > #undo-redo-bar',
      '#mat-library-bar',
      '#annotate-bar',
      '#pose-subbar-tools',
      '#edit-subbar-tools',
      '#sculpt-subbar-tools',
      '#paint-subbar-tools',
      '#rig-subbar-tools',
    ],
    { axis: 'x', showRail: false, touchPanAlways: true }
  );
  bindRigControls();
  bindPaintControls();
  initUvEditorUI();
  registerShaderCallbacks({
    syncMaterialUI: syncSelectedUI,
    syncPopoverMode: syncAppModeUI,
  });
  bindShaderController();
  registerCompositorCallbacks({
    syncPopoverMode: syncAppModeUI,
  });
  bindCompositorController();
  bindRenderPreviewModal();
}
