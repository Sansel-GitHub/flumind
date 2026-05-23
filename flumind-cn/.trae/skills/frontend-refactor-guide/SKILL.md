---
name: "frontend-refactor-guide"
description: "前端重构方法论指南。当规划或执行大规模前端重构、分析重构进展时调用。"
---

# 前端重构指南

基于 sansel2 分支成功重构经验，提供经过验证的大规模前端重构方法论。

## 核心原则

### 1. 渐进式重构策略

```
阶段一：基础设施层（EventBus, ServiceContainer）
阶段二：服务层解耦
阶段三：核心层提取
阶段四：功能集成
阶段五：验证与测试
```

每个阶段都有明确的检查点。完成一个阶段再进入下一个。

### 2. 测试驱动重构

```
重构前：编写测试确保行为被捕获
重构中：持续运行测试验证变更
重构后：全量测试确认无回归
```

### 3. 依赖注入模式

```javascript
// ❌ 错误 - 硬编码全局依赖
class AIExecutor {
    execute() {
        const boardId = window.apiManager?.currentBoardId;
    }
}

// ✅ 正确 - 构造函数注入
class AIExecutor {
    constructor({ apiManager, eventBus }) {
        this.apiManager = apiManager;
        this.eventBus = eventBus;
    }
}
```

### 4. 事件驱动架构

```javascript
// 服务间通过事件通信，不直接调用
eventBus.emit(Events.CARD_EXECUTED, { cardId, result });
eventBus.on(Events.CARD_EXECUTED, (data) => { ... });
```

### 5. 适配器模式保持兼容

```javascript
// EditorAdapter 代理旧接口到新实现
class EditorAdapter {
    constructor(legacyBoard) {
        this._editor = new Editor();
    }
    // 代理所有旧方法
    addCard(...args) { return this._editor.addCard(...args); }
}
```

### 6. 配置化卡片系统

```javascript
// 新增卡片类型只需注册配置
cardRegistry.register('ai-video', {
    renderer: (card, container) => { },
    editor: (card, container) => { },
    executor: async (card, deps) => { },
});
```

## 架构分层

```
第一层：Canvas Editor（画布编辑器）
├── CardManager（卡片 CRUD）
├── ViewportManager（视口、缩放、平移）
├── SelectionManager（选择状态）
├── HistoryManager（撤销/重做）
└── ConnectionManager（连线管理）

第二层：Card System（卡片系统）
├── CardRegistry（类型注册）
├── CardRenderer（统一渲染）
└── CardExecutor（统一执行）

第三层：Services（服务层）
├── AuthService（认证服务）
├── BoardService（白板服务）
├── AIService（AI 服务）
├── ShareService（分享服务）
└── NotifyService（通知服务）

第四层：Infrastructure（基础设施）
├── EventBus（事件总线）
├── ServiceContainer（依赖注入容器）
├── HttpClient（HTTP 请求）
└── WebSocketClient（实时通信）
```

## 目录结构

```
frontend/
├── core/                      # 核心层
│   ├── index.js               # 统一入口
│   ├── event-bus.js           # 事件总线
│   ├── service-container.js   # 依赖注入容器
│   ├── application.js         # 应用入口
│   ├── editor.js              # Editor 类
│   ├── editor-adapter.js      # 兼容层
│   ├── card-manager.js        # 卡片管理器
│   ├── viewport-manager.js    # 视口管理器
│   ├── selection-manager.js   # 选择管理器
│   ├── history-manager.js     # 历史管理器
│   └── card-registry.js       # 卡片注册表
│
├── services/                  # 服务层
│   ├── index.js               # 服务工厂
│   ├── interfaces.js          # 服务接口
│   ├── auth.service.js        # 认证服务
│   ├── board.service.js       # 白板服务
│   └── ai.service.js          # AI 服务
│
├── cards/                     # 卡片系统
│   └── configs/               # 卡片配置
│       ├── text.config.js
│       ├── image.config.js
│       ├── ai-prompt.config.js
│       └── ai-workflow.config.js
│
└── tests/
    ├── core/                  # 核心层测试
    ├── services/              # 服务层测试
    └── cards/                 # 卡片测试
```

## 关键指标

| 指标 | 重构前 | 重构后 | 目标 |
|------|--------|--------|------|
| 主文件行数 | 4000 | 1500 | < 1500 |
| 全局变量 | 4+ | 0 | 0 |
| window.xxx 引用 | 188 | 0 | 0 |
| 可测试模块 | 30% | 80% | 100% |
| 耦合程度 | 高 | 低 | 低 |

## 任务清单模板

### 阶段一：基础设施
- [ ] 创建 EventBus 并编写单元测试
- [ ] 创建 ServiceContainer 并编写单元测试
- [ ] 创建 Application 入口类
- [ ] 定义标准事件类型

### 阶段二：服务层
- [ ] 定义服务接口规范
- [ ] 创建 AuthService
- [ ] 创建 BoardService
- [ ] 创建 AIService
- [ ] 创建服务工厂函数

### 阶段三：核心层
- [ ] 创建 CardManager
- [ ] 创建 ViewportManager
- [ ] 创建 SelectionManager
- [ ] 创建 HistoryManager
- [ ] 创建 CardRegistry
- [ ] 创建 Editor 类
- [ ] 创建 EditorAdapter 兼容层

### 阶段四：迁移
- [ ] 迁移高频引用文件
- [ ] 迁移中频引用文件
- [ ] 移除全局变量挂载
- [ ] 更新所有模块引用

### 阶段五：验证
- [ ] 运行全量测试
- [ ] 运行构建
- [ ] 手动测试
- [ ] 性能验证

## 常用模式

### Getter 模式（渐进迁移）

```javascript
class SomeClass {
    constructor(deps = {}) {
        this._deps = deps;
    }
    
    // 渐进迁移：优先使用注入依赖，回退到全局变量
    get apiManager() {
        return this._deps.apiManager ?? window.apiManager;
    }
}
```

### 服务定位器模式

```javascript
// 注册服务
ServiceLocator.register('auth', authService);
ServiceLocator.register('board', boardService);

// 获取服务
const auth = ServiceLocator.get('auth');
```

### 事件类型定义

```javascript
export const Events = {
    CARD_ADDED: 'card:added',
    CARD_REMOVED: 'card:removed',
    CARD_UPDATED: 'card:updated',
    CARD_EXECUTED: 'card:executed',
    SELECTION_CHANGED: 'selection:changed',
    VIEWPORT_CHANGED: 'viewport:changed',
    AUTH_CHANGED: 'auth:changed',
    BOARD_SAVED: 'board:saved',
};
```

## 风险规避

1. **循环依赖**：ES6 模块对循环依赖敏感，需仔细设计依赖方向。

2. **初始化顺序**：依赖注入需要正确的初始化顺序，使用工厂函数管理。

3. **测试覆盖**：重构过程中需保持测试覆盖率，绝不跳过测试。

4. **向后兼容**：部分第三方代码可能依赖全局变量，保留适配器层。

5. **性能**：事件驱动架构可能引入轻微延迟，需监控和优化。

## 成功标志

- 所有测试通过（565+ tests）
- 构建成功
- 无 window.xxx 全局引用
- 每个模块可独立测试
- 服务间仅通过事件通信
- 卡片系统可配置、可扩展
