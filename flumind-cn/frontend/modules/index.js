/**
 * 模块统一入口
 * 职责：统一导出所有 ES6 模块
 * 
 * 使用方式：
 * import { ThrottleManager, DebounceManager, ... } from './modules/index.js';
 */

// ===== 工具类 =====
export { ThrottleManager } from './utils/throttle.js';
export { DebounceManager } from './utils/debounce.js';
export { BatchManager } from './utils/batch.js';
export { ElementCache } from './utils/element-cache.js';
export { PermissionChecker } from './utils/permission-checker.js';
export { CardUtils } from './utils/card-utils.js';
export { TextParser } from './utils/text-parser.js';
export { getCardRect, generateReferenceLines } from './utils/card-helpers.js';

// ===== 常量 =====
export { CardStatus } from './constants/card-status.js';

// ===== AI 模块 =====
export { ContextCollector } from './ai/context-collector.js';
export { AIExpansionDialog } from './ai/expansion-dialog.js';
export { AIExpansionRenderer } from './ai/expansion-renderer.js';

// ===== 动画模块 =====
export { FocusAnimationController } from './animation/focus-animation.js';

// ===== 特效模块 =====
export { SpotlightEffect } from './effects/spotlight.js';

// ===== 模式模块 =====
export { PresentationMode } from './modes/presentation-mode.js';
export { ReadOnlyMode } from './modes/readonly-mode.js';

// ===== 交互模块 =====
export { TouchManager } from './interaction/touch-manager.js';
export { 
    findNearestSnap, 
    applySnap, 
    calculateBoundingBox, 
    filterStaticCards, 
    filterCardsInRange, 
    SnapStateManager 
} from './interaction/snap-system.js';

// ===== UI 模块 =====
export { ResponsiveUI } from './ui/responsive-ui.js';

// ===== 路由模块 =====
export { SemanticRouter, RouteType } from './router/semantic-router.js';

// ===== 服务模块 =====
export { ExecutionResult, ResultType } from './services/execution-result.js';

// ===== 导出模块 =====
export { ExportModule } from './export/export-manager.js';

// ===== 布局模块 =====
export { LayoutModule } from './layout/auto-layout.js';
export { NodeGenerator } from './layout/node-generator.js';
export { TreeLayout } from './layout/tree-layout.js';

// ===== SuperBoard 扩展模块 =====
export { DataManager } from './data/data-manager.js';
export { EditModal } from './edit/edit-modal.js';
export { GroupManager } from './groups/group-manager.js';
export { ConnectionManager } from './connections/connection-manager.js';
export { CanvasNavigator } from './navigation/canvas-navigator.js';
export { ImageUploader } from './upload/image-uploader.js';
export { MindmapImporter } from './mindmap/mindmap-importer.js';

// ===== 卡片模块 =====
export { CardEvents } from './cards/card-events.js';

console.log('[Modules] 统一入口模块已加载');
