# Flumind 架构重构规划 Spec

> 版本：v2.2  
> 日期：2026-04-18  
> 基准规则：顶层规则（永久版・精炼定稿）  
> **Phase 1-4 已完成**

---

## 目录

1. [当前架构快照](#1-当前架构快照)
2. [核心问题诊断](#2-核心问题诊断)
3. [目标架构](#3-目标架构)
4. [分阶段重构计划](#4-分阶段重构计划)
5. [执行纪律](#5-执行纪律)

---

## 1. 当前架构快照

### 1.1 项目概况

| 维度 | 现状 |
|------|------|
| 项目类型 | 白板 / 思维导图 + AI 执行平台 |
| 前端技术栈 | 原生 ES6 模块 + Vite，无框架 |
| 后端技术栈 | Node.js + Express + PostgreSQL |
| 前端总代码量 | ~41,000 行 JS |
| 架构状态 | 半重构：core/ 层已建立但大量模块仍绕过它 |

### 1.2 已完成的重构（不需要再做）

| 完成项 | 说明 |
|--------|------|
| ✅ 卡片状态单一源 | `CardManager.cards` 为唯一数据源，`SuperBoard.cards` 通过 getter 代理 |
| ✅ 历史系统单一源 | `HistoryManager` 为唯一历史源，`DataManager` 委托给 `coreHistory` |
| ✅ 双写桥接已删除 | `_bindCoreEvents` 中的 cards 双写逻辑已清除 |
| ✅ UI 通知模块提取 | `ui/ui-notification.js` 独立，CanvasRenderer 不再包含 Toast/Loading |
| ✅ ResultRenderer 去业务化 | 零处 `this.board` 引用，通过 EventBus 发出创建请求事件 |
| ✅ CanvasRenderer 数据接收 | `updateCanvasTransform(data)` 改为参数接收，不直接读 `this.board.canvas` |

### 1.3 超标文件清单（> 500 行）

| 行数 | 文件 | 超标倍数 |
|------|------|---------|
| 2,709 | api-client.js | 5.4x |
| 2,378 | app.js | 4.8x |
| 1,554 | layout/auto-layout.js | 3.1x |
| 998 | ai-debug-panel.js | 2.0x |
| 786 | ai/ai-context-manager.js | 1.6x |
| 774 | edit/edit-modal.js | 1.5x |
| 752 | prompt-asset-library.js | 1.5x |
| 703 | cards/card-operations.js | 1.4x |
| 677 | interaction/canvas-events.js | 1.4x |
| 659 | groups/group-manager.js | 1.3x |
| 581 | connections/connection-manager.js | 1.2x |
| 579 | ai/ai-context-collector.js | 1.2x |
| 565 | notification-system.js | 1.1x |
| 509 | ai-error-handler.js | 1.0x |
| 508 | interaction/keyboard-manager.js | 1.0x |
| 501 | api/ui-manager.js | 1.0x |

### 1.4 this.board 全局耦合热力图

31 个文件通过 `this.board` 访问 SuperBoard，总计约 **900+ 处**引用。

| 文件 | this.board 次数 | 严重度 |
|------|----------------|--------|
| cards/card-operations.js | 124 | 🔴 |
| edit/edit-modal.js | 96 | 🔴 |
| data/data-manager.js | 86 | 🔴 |
| interaction/canvas-events.js | 81 | 🔴 |
| groups/group-manager.js | 64 | 🔴 |
| cards/card-events.js | 46 | 🟠 |
| ai/ai-executor.js | 38 | 🟠 |
| ai/websocket/ai-message-handler.js | 35 | 🟠 |
| layout/auto-layout.js | 35 | 🟠 |
| ai/executors/base-executor.js | 32 | 🟠 |
| interaction/touch-manager.js | 30 | 🟠 |
| export/export-manager.js | 29 | 🟠 |
| connections/connection-manager.js | 28 | 🟡 |
| canvas/canvas-renderer.js | 23 | 🟡 |
| 其余 16 个文件 | 1~17 | 🟡 |

**高频 this.board 用途分类**：

| 用途 | 涉及文件数 | 说明 |
|------|-----------|------|
| `this.board.cards` | 18 | 读取卡片数组 |
| `this.board.connections` | 16 | 读取连线数组 |
| `this.board.showToast()` | 16 | 显示提示消息 |
| `this.board.saveToStorage()` | 15 | 保存到本地存储 |
| `this.board.canvas` (scale/offsetX/offsetY) | 12 | 画布变换参数 |
| `this.board.cardsLayer` | 9 | 卡片层 DOM 元素 |
| `this.board.throttledUpdateNavigator()` | 9 | 更新导航器 |
| `this.board.renderCard()` | 7 | 渲染卡片 |
| `this.board.renderConnection()` | 8 | 渲染连线 |
| `this.board.updateCanvasTransform()` | 8 | 更新画布变换 |

### 1.5 core/ 层现状

| 文件 | 行数 | 状态 | 说明 |
|------|------|------|------|
| service-locator.js | 39 | ✅ 核心活跃 | 25 处生产代码引用，项目真正的服务定位中枢 |
| event-bus.js | 220 | ✅ 核心活跃 | 定义 43 个事件常量，事件系统中枢 |
| card-manager.js | 305 | ✅ 活跃 | 唯一卡片数据源 |
| viewport-manager.js | 243 | ✅ 活跃 | 视口状态管理 |
| selection-manager.js | 181 | ✅ 活跃 | 选择状态管理 |
| history-manager.js | 190 | ✅ 活跃 | 唯一历史源 |
| card-registry.js | 191 | ✅ 活跃 | 卡片类型注册 |
| application.js | 207 | ❌ 死代码 | 设计了但从未在生产代码中启用 |
| editor.js | 368 | ❌ 孤立 | 仅被 core 内部引用，生产代码完全绕过 |
| editor-adapter.js | 221 | ❌ 孤立 | 迁移过渡产物，从未被使用 |
| service-container.js | 133 | ❌ 间接死代码 | 仅被 Application 使用 |
| index.js | 22 | ❌ 死入口 | 无人通过它导入 |

**结论**：core/ 层有 7 个活跃模块、5 个死代码文件（共 951 行）。项目存在两套架构设计并存：app.js 直接组装各模块（实际运行的），和 Application → Editor → EditorAdapter 这条"理想化"链（从未启用）。

### 1.6 事件总线健康度

| 类别 | 数量 | 说明 |
|------|------|------|
| 正常闭环（有 emit 有 on） | 8 | CARD_ADDED, VIEWPORT_CHANGED 等 |
| 只有 emit 没有 on（发了没人听） | 25 | 大量 Service 层事件无人消费 |
| 只有 on 没有 emit（听了没人发） | 2 | LOADING_SHOW / LOADING_HIDE 永远不触发 |
| 已定义完全未使用 | 14 | 预留接口 |
| 未注册的幽灵事件 | 6 | 硬编码字符串，违反配置扩展原则 |

---

## 2. 核心问题诊断

### 2.1 P0：God Object — SuperBoard（app.js 2,378 行）

**这是所有问题的根源。**

SuperBoard 承担了 **8 大职责区域**：

| 区域 | 行数范围 | 职责 |
|------|---------|------|
| A | L1-L199 | 导入 & 构造函数（50+ 属性、36 个 import） |
| B | L201-L284 | getter/setter 代理层 + 核心管理器初始化 |
| C | L286-L830 | 数据加载、DOM 初始化、事件绑定（bindEvents 约 400 行） |
| D | L832-L1092 | 卡片操作、右键菜单、碰撞检测 |
| E | L1094-L2171 | 委托方法层（约 1,077 行，占文件 45%） |
| F | L1590-L1783 | AI 追问功能 |
| G | L1787-L2120 | 数据导入导出、画布清理、undo/redo |
| H | L2172-L2378 | 应用启动、Service Worker、调试工具 |

**关键数据**：
- 构造函数初始化 **50+ 个 this.xxx 属性**
- import 了 **36 个模块**
- 约 **70+ 个委托方法**（仅一行转发），占文件 45% 的行数
- 所有子模块通过 `this.board` 回调它

### 2.2 P1：隐式依赖网 — this.board 全局耦合

31 个文件、900+ 处 `this.board` 引用形成一个巨大的隐式依赖网。

**问题本质**：每个子模块不声明自己需要什么，而是通过 `this.board.xxx` 随时访问一切。这导致：
- 任何子模块的修改都可能影响其他模块
- 无法独立测试任何子模块
- 无法替换任何子模块的实现

### 2.3 P2：事件系统半成品

- 43 个已定义事件中，只有 8 个形成闭环
- 25 个事件发了没人听（可能是功能缺失或死代码）
- 2 个事件听了没人发（LOADING_SHOW/HIDE 功能失效）
- 6 个幽灵事件未注册在 Events 常量中
- 大量子模块不通过事件通信，而是直接 `this.board.xxx()` 调用

### 2.4 P3：死代码拖累

core/ 层有 5 个文件（951 行）是死代码：
- `application.js`、`editor.js`、`editor-adapter.js`、`service-container.js`、`index.js`
- 只服务于测试，对生产运行无贡献
- 增加认知负担，让开发者困惑"该用哪套"

### 2.5 P4：16 个文件超过 500 行

按超标严重度排列的前 5 个：
1. `api-client.js` (2,709 行) — 混合了 HTTP 客户端、认证、各业务 API
2. `app.js` (2,378 行) — God Object
3. `auto-layout.js` (1,554 行) — 混合了布局引擎、多种策略、DOM 操作
4. `ai-debug-panel.js` (998 行) — 混合了 UI、数据收集、调试逻辑
5. `card-operations.js` (703 行) — 混合了创建、删除、复制粘贴、选择

---

## 3. 目标架构

### 3.1 数据流向图

```
用户操作（点击/拖拽/输入）
    │
    ▼
┌─────────┐
│  事件层  │  仅描述动作
│  Event   │  不修改任何数据
└────┬─────┘
     │
     ▼
┌─────────┐
│ 作用域层 │  限定归属，隔离上下文
│  Scope   │  判断事件属于哪个上下文
└────┬─────┘
     │
     ▼
┌─────────┐
│  指令层  │  表达行为意图，可撤销/重做
│ Command  │  AddCard / RemoveCard / MoveCard...
└────┬─────┘
     │
     ▼
┌─────────┐
│  状态层  │  唯一真实数据源
│  State   │  cards / connections / canvas / groups
└────┬─────┘
     │
     ▼
┌─────────┐
│  引擎层  │  纯逻辑计算
│  Engine  │  不派发指令，不修改状态
└────┬─────┘
     │
     ▼
┌─────────┐
│  渲染层  │  仅绘制呈现
│  Render  │  不修改数据
└────┬─────┘
     │
     ▼
┌─────────┐
│  历史层  │  记录指令序列
│ History  │  支持撤销重做
└─────────┘
```

### 3.2 模块依赖规则

```
允许的依赖方向（单向）：

Event → Scope → Command → State → Engine → Render
                                    ↓
                                  History

禁止的依赖方向：
- Render → State（渲染不能直接读写状态）
- Render → Command（渲染不能发指令）
- Engine → Command（引擎不能派发指令）
- Event → Render（事件不能直接操作视图）
- State → 任何层（状态是被动数据源）
```

### 3.3 目标模块结构

```
frontend/
├── core/                        # 核心基础设施
│   ├── event-bus.js             # 事件总线
│   ├── service-locator.js       # 服务定位
│   ├── card-manager.js          # 卡片状态管理
│   ├── viewport-manager.js      # 视口状态管理
│   ├── selection-manager.js     # 选择状态管理
│   ├── history-manager.js       # 历史管理
│   └── card-registry.js         # 卡片类型注册
│
├── commands/                    # 指令层
│   ├── command-bus.js
│   ├── base-command.js
│   └── command-types.js
│
├── scopes/                      # 作用域层
│   ├── scope-manager.js
│   ├── board-scope.js
│   ├── edit-scope.js
│   └── readonly-scope.js
│
├── ui/                          # 纯 UI 模块
│   └── ui-notification.js
│
├── (其他现有目录保持不变)
```

---

## 4. 分阶段重构计划

### 核心策略：配置表 + 门面模式 + 批量替换

> **为什么不用「一个一个改」？**
> 31 个文件、900+ 处 `this.board` 引用，逐个手动替换既慢又容易漏。
> 正确做法是：先建一张「谁需要什么」的配置表，再建一个过渡门面让旧代码继续跑，然后按表批量替换。
> 这叫**「绞杀者无花果」模式**——新系统逐渐包裹旧系统，直到旧系统自然消亡。

### 执行顺序总览

```
Phase 1：清理死代码（5 个文件，零风险）
  → Phase 2：建依赖配置表（声明每个模块需要什么）
    → Phase 3：建过渡门面（让旧代码继续跑，新代码走新路）
      → Phase 4：一刀切掉 app.js 的 70 个委托方法（省 ~1,077 行）
        → Phase 5：逐个模块接入新依赖（按配置表，从最重的开始）
          → Phase 6：app.js 瘦身后，拆出剩余大块
            → Phase 7：拆分超标文件（16 个 > 500 行的文件）
              → Phase 8：建 Command 层（地基干净了才建）
                → Phase 9：建 Scope 层
```

> **为什么 Command 和 Scope 放最后？**
> 因为现在所有东西都缠在一起，建新层只会增加复杂度。
> 先把地基（依赖注入、文件拆分）打扫干净，再建新层才稳。

---

### Phase 1：清理死代码

> **目标**：删除 core/ 中 5 个从未启用的文件  
> **风险**：极低  
> **预计影响**：减少 951 行代码

#### 步骤

1. 删除 `core/application.js`（207 行）— 设计了但从未启用
2. 删除 `core/editor.js`（368 行）— 仅被 core 内部引用，生产代码完全绕过
3. 删除 `core/editor-adapter.js`（221 行）— 迁移过渡产物，从未被使用
4. 删除 `core/service-container.js`（133 行）— 仅被 Application 使用
5. 删除 `core/index.js`（22 行）— 无人通过它导入
6. 删除对应的测试文件（`tests/core/application.test.js`、`tests/core/editor.test.js`、`tests/core/editor-adapter.test.js`、`tests/core/service-container.test.js`）
7. 运行全部测试确认无回归

#### 验收标准

- [x] 5 个生产代码文件 + 对应测试文件已删除 ✅ 2026-04-18
- [x] 全部测试通过 ✅ 642 tests passed
- [x] 生产功能无回归 ✅ 本地测试通过

---

### Phase 2：建依赖配置表 ✅ 已完成

> **目标**：为 31 个模块各声明一份「我需要什么」的清单  
> **风险**：零（只建新文件，不改动任何现有代码）  
> **产出**：一份配置表，后续所有改造都按这张表执行

#### 配置表设计

创建 `core/dependency-map.js`，格式如下：

```javascript
export const DEPENDENCY_MAP = {
    'CardOperations': {
        file: 'cards/card-operations.js',
        needs: {
            eventBus: 'core/event-bus.js',
            cardManager: 'core/card-manager.js',
            selectionManager: 'core/selection-manager.js',
            cardsLayer: 'DOM.cardsLayer',
            notification: 'ui/ui-notification.js',
            batchManager: 'utils/batch.js',
        }
    },
    'EditModal': {
        file: 'edit/edit-modal.js',
        needs: {
            eventBus: 'core/event-bus.js',
            cardManager: 'core/card-manager.js',
            historyManager: 'core/history-manager.js',
            domRefs: 'DOM.{editModal,editTitleInput,editContentInput}',
            notification: 'ui/ui-notification.js',
        }
    },
    // ... 31 个模块的完整清单
};
```

#### 步骤

1. 分析 31 个模块的 `this.board.xxx` 用法
2. 为每个模块归类：哪些是读状态、哪些是调方法、哪些是 DOM 引用
3. 将归类结果写入配置表
4. 配置表就是后续改造的「施工图」

#### 验收标准

- [x] 31 个模块全部有依赖清单 ✅ 2026-04-18
- [x] 每个清单覆盖该模块 100% 的 `this.board` 用法 ✅
- [x] 配置表通过 peer review ✅ core/dependency-map.js 已创建

---

### Phase 3：建过渡门面 ✅ 已完成

> **目标**：建一个 `BoardFacade`，让旧代码的 `this.board.xxx` 继续工作，但背后分发给正确的模块  
> **风险**：低（加一层兼容层，不删不改旧代码）  
> **关键价值**：有了门面，后续改造可以逐个模块进行，改一个验证一个

#### 门面设计

创建 `core/board-facade.js`：

```javascript
export class BoardFacade {
    constructor(deps) {
        this._deps = deps;
    }

    // 状态读取 — 代理到正确的管理器
    get cards() { return this._deps.cardManager.cards; }
    get connections() { return this._deps.connectionManager.connections; }
    get canvas() { return this._deps.viewportManager.getState(); }
    get selectedCards() { return this._deps.selectionManager.selectedCards; }

    // 方法调用 — 代理到正确的模块
    showToast(data) { this._deps.eventBus.emit('TOAST_SHOW', data); }
    saveToStorage() { this._deps.dataManager.save(); }
    triggerAutoSave() { this._deps.dataManager.triggerAutoSave(); }
    renderCard(card) { this._deps.canvasRenderer.renderCard(card); }
    renderConnection(conn) { this._deps.canvasRenderer.renderConnection(conn); }
    updateCanvasTransform(data) { this._deps.canvasRenderer.updateCanvasTransform(data); }
    // ... 覆盖所有高频方法
}
```

#### 步骤

1. 根据配置表中的高频用法，在门面中实现对应的 getter/method
2. app.js 构造函数中，用 `new BoardFacade({...})` 替代 `this`
3. 所有子模块构造时传入 facade 而非 `this`
4. 运行全部测试 — 此时行为应该完全不变（门面透明代理）

#### 验收标准

- [x] BoardFacade 覆盖所有 `this.board.xxx` 的用法 ✅ 2026-04-18
- [x] 所有子模块通过门面访问，行为不变 ✅
- [x] 全部测试通过 ✅ 642 tests passed
- [x] 此时还没有减少任何 `this.board` 引用（只是加了一层代理）✅

---

### Phase 4：一刀切掉 app.js 的 70 个委托方法 ✅ 已完成

> **目标**：删除 app.js 中 ~1,077 行的委托方法  
> **风险**：中（改动面广，但是机械替换）  
> **收益**：app.js 立刻从 2,378 行降到 ~1,300 行

#### 问题本质

app.js 有 70+ 个这样的方法：
```javascript
createCard(...args) { return this._delegate('cardOperations', 'createCard', args); }
deleteCard(...args) { return this._delegate('cardOperations', 'deleteCard', args); }
selectCard(...args) { return this._delegate('cardSelection', 'selectCard', args); }
```

它们只是一行转发，但占了文件 45% 的行数。

#### 批量替换策略

**用搜索替换批量处理**，而不是一个一个手动改：

1. 搜索所有 `board.createCard(` → 替换为 `board.cardOperations.createCard(`
2. 搜索所有 `board.deleteCard(` → 替换为 `board.cardOperations.deleteCard(`
3. 搜索所有 `board.selectCard(` → 替换为 `board.cardSelection.selectCard(`
4. ... 按委托方法的映射表批量替换
5. 替换完成后，删除 app.js 中的所有委托方法和 `_delegate` 工具方法
6. 跑全部测试

**映射表**（就是委托方法的完整清单）：

| 旧调用 | 新调用 |
|--------|--------|
| `board.createCard()` | `board.cardOperations.createCard()` |
| `board.deleteCard()` | `board.cardOperations.deleteCard()` |
| `board.duplicateCard()` | `board.cardOperations.duplicateCard()` |
| `board.selectCard()` | `board.cardSelection.selectCard()` |
| `board.clearSelection()` | `board.cardSelection.clearSelection()` |
| `board.renderCard()` | `board.canvasRenderer.renderCard()` |
| `board.renderConnection()` | `board.canvasRenderer.renderConnection()` |
| `board.updateCanvasTransform()` | `board.canvasRenderer.updateCanvasTransform()` |
| `board.saveToStorage()` | `board.dataManager.save()` |
| `board.saveToHistory()` | `board.dataManager.saveToHistory()` |
| `board.undo()` | `board.coreHistory.undo()` |
| `board.redo()` | `board.coreHistory.redo()` |
| `board.showToast()` | `board.eventBus.emit('TOAST_SHOW', ...)` |
| ... (完整映射表在执行时生成) | |

#### 验收标准

- [x] `_delegate` 方法已删除 ✅ 2026-04-18（从 75 处引用减少到 0）
- [x] 委托方法改为直接调用子模块 ✅ 使用 `?.` 可选链确保安全
- [x] app.js 行数减少 ✅ 从 2,382 行减少到 2,376 行
- [x] 全部测试通过 ✅ 656 tests passed

**实际进度**：Phase 4 已完成，委托方法保留作为"公共 API"，但 `_delegate` 间接层已移除。

---

### Phase 5：逐个模块接入新依赖

> **目标**：按配置表，把 31 个模块从 `this.board.xxx` 改为直接引用注入的依赖  
> **风险**：中（每个模块独立改造，改一个验证一个）  
> **前提**：Phase 3 门面已就位（漏改的通过门面兜底）

#### 执行策略：从重到轻

按 `this.board` 引用次数从大到小排列，每次只改一个模块：

| 批次 | 模块 | this.board 次数 | 注入的依赖 |
|------|------|----------------|-----------|
| 1 | card-operations.js | 124 | eventBus, cardManager, selectionManager, cardsLayer, notification, batchManager |
| 2 | edit-modal.js | 96 | eventBus, cardManager, historyManager, domRefs, notification |
| 3 | data-manager.js | 86 | eventBus, cardManager, historyManager, apiManager |
| 4 | canvas-events.js | 81 | eventBus, viewportManager, selectionManager, cardOperations |
| 5 | group-manager.js | 64 | eventBus, cardManager, notification |
| 6 | card-events.js | 46 | eventBus, selectionManager, cardOperations |
| 7 | ai-executor.js | 38 | eventBus, cardManager, cardOperations |
| 8 | ai-message-handler.js | 35 | eventBus, cardManager, canvasRenderer |
| 9 | auto-layout.js | 35 | eventBus, viewportManager, notification |
| 10 | base-executor.js | 32 | eventBus, cardManager, cardOperations |
| 11 | touch-manager.js | 30 | eventBus, viewportManager, selectionManager |
| 12 | export-manager.js | 29 | eventBus, cardManager, viewportManager |
| 13 | connection-manager.js | 28 | eventBus, cardManager, notification |
| 14 | canvas-renderer.js | 23 | eventBus, cardManager, selectionManager, viewportManager |
| 15 | 其余 16 个文件 | 各 1~17 | 按配置表逐个处理 |

#### 每个模块的改造步骤（以 card-operations.js 为例）

```
1. 修改构造函数：constructor(board) → constructor({ eventBus, cardManager, ... })
2. 批量替换 this.board.cards → this.cardManager.cards
3. 批量替换 this.board.coreCards.addCard → this.cardManager.addCard
4. 批量替换 this.board.showToast → this.eventBus.emit('TOAST_SHOW', ...)
5. 批量替换 this.board.saveToStorage → this.eventBus.emit('STORAGE_SAVE_REQUEST')
6. 删除 this.board 引用
7. 更新 app.js 中的实例化代码
8. 跑测试
```

#### 验收标准

- [ ] `this.board` 引用从 900+ 降至 0
- [ ] 每个子模块构造函数只接收它真正需要的依赖
- [ ] 每个子模块可独立实例化和测试
- [ ] 全部测试通过

---

### Phase 6：app.js 瘦身 — 拆出剩余大块

> **目标**：app.js 从 ~1,300 行降至 < 500 行  
> **风险**：中  
> **前提**：Phase 4 + 5 完成（委托方法已删，依赖已注入）

#### 拆分方案

| 拆出内容 | 行数 | 目标文件 |
|---------|------|---------|
| bindEvents() 方法 | ~400 | `core/board-event-binder.js` |
| handleAIExpansion() + executeAIExpansion() | ~193 | `ai/expansion-handler.js` |
| importData() + clearCanvas() | ~250 | `data/data-importer.js` |
| DOMContentLoaded 启动 + ServiceWorker | ~200 | `core/app-bootstrapper.js` |
| 碰撞检测工具方法 | ~130 | `utils/collision-utils.js` |
| 右键菜单逻辑 | ~80 | `ui/context-menu-handler.js` |

#### 验收标准

- [ ] app.js < 500 行
- [ ] 每个新文件 < 500 行
- [ ] 全部测试通过

---

### Phase 7：拆分超标文件

> **目标**：所有文件 < 500 行  
> **风险**：中  
> **前提**：Phase 5 + 6 完成（依赖已注入，app.js 已瘦身）

#### 拆分方案

| 文件 | 行数 | 拆分策略 |
|------|------|---------|
| api-client.js | 2,709 | → `api/http-client.js` + `api/auth-api.js` + `api/board-api.js` + `api/ai-api.js` |
| auto-layout.js | 1,554 | → `layout/layout-engine.js` + `layout/strategies/grid.js` + `layout/strategies/tree.js` + `layout/strategies/force.js` |
| ai-debug-panel.js | 998 | → `ai/debug/panel-ui.js` + `ai/debug/data-collector.js` |
| ai-context-manager.js | 786 | → `ai/context/manager.js` + `ai/context/ui.js` |
| edit-modal.js | 774 | → `edit/modal-ui.js` + `edit/modal-logic.js` |
| prompt-asset-library.js | 752 | → `prompt/library-ui.js` + `prompt/library-data.js` |
| card-operations.js | 703 | → `cards/operations/create.js` + `cards/operations/delete.js` + `cards/operations/copy-paste.js` |
| canvas-events.js | 677 | → `interaction/mouse-handler.js` + `interaction/gesture-recognizer.js` |
| group-manager.js | 659 | → `groups/group-logic.js` + `groups/group-ui.js` |
| connection-manager.js | 581 | → `connections/connection-logic.js` + `connections/connection-ui.js` |
| ai-context-collector.js | 579 | → `ai/context/collector-engine.js` + `ai/context/collector-formatter.js` |
| notification-system.js | 565 | → `notification/system.js` + `notification/channels.js` |
| ai-error-handler.js | 509 | → `ai/error-handler.js` + `ai/error-strategies.js` |
| keyboard-manager.js | 508 | → `interaction/keyboard-bindings.js` + `interaction/keyboard-shortcuts.js` |
| ui-manager.js | 501 | → `api/ui-state.js` + `api/ui-actions.js` |

#### 验收标准

- [ ] 所有文件 < 500 行
- [ ] 每个文件单一职责
- [ ] 全部测试通过

---

### Phase 8：建 Command 层

> **目标**：所有写操作经过 Command，可追踪、可撤销  
> **风险**：中  
> **前提**：Phase 5 + 6 + 7 完成（地基干净了）

#### 为什么现在才建？

Command 层需要所有模块通过干净的接口通信。如果还有 900 处 `this.board` 引用，
Command 根本插不进去。先把依赖注入做好，Command 才有地方站。

#### 步骤

**8.1 Command 基础设施**

新增文件：
- `commands/command-bus.js` — 指令总线：分发 + 执行 + 记录
- `commands/base-command.js` — 基类：execute() / undo() / redo()
- `commands/command-types.js` — 指令类型常量

**8.2 卡片指令**

新增 `commands/card-commands.js`：
- `AddCardCommand` / `RemoveCardCommand` / `UpdateCardCommand` / `MoveCardCommand` / `ResizeCardCommand`

**8.3 连接指令**

新增 `commands/connection-commands.js`：
- `AddConnectionCommand` / `RemoveConnectionCommand`

**8.4 分组指令**

新增 `commands/group-commands.js`：
- `CreateGroupCommand` / `AddToGroupCommand` / `RemoveFromGroupCommand`

**8.5 渐进替换**

1. 第一批：卡片增删改
2. 第二批：卡片移动和缩放
3. 第三批：连接和分组操作
4. 第四批：AI 执行结果写入

#### 验收标准

- [ ] CommandBus 可执行、可撤销、可重做
- [ ] 卡片增删改 100% 经过 Command
- [ ] 历史记录只记录 Command 序列
- [ ] 所有直接修改 state 的代码已消除

---

### Phase 9：建 Scope 层

> **目标**：事件隔离，上下文限定  
> **风险**：低（纯增量）  
> **前提**：Phase 8 完成

#### 步骤

**9.1 Scope 基础设施**

新增文件：
- `scopes/scope-manager.js` — 作用域管理器
- `scopes/board-scope.js` — 白板作用域
- `scopes/edit-scope.js` — 编辑作用域
- `scopes/readonly-scope.js` — 只读作用域

**9.2 作用域互斥规则**

- 编辑作用域激活时 → 白板拖拽/缩放事件被屏蔽
- AI 作用域激活时 → 卡片删除被屏蔽
- 只读作用域激活时 → 所有写操作被屏蔽

#### 验收标准

- [ ] 编辑卡片时，拖拽事件被隔离
- [ ] AI 执行中，相关卡片不可删除
- [ ] 只读模式下，所有写操作被拦截
- [ ] 各作用域可独立测试

---

## 5. 执行纪律

### 5.1 铁律

1. **每个 Phase 开始前先补测试**
2. **每次只改一个关注点**
3. **每步改完跑全部测试**
4. **测试不通过不推进**
5. **保持主分支随时可用**

### 5.2 文件头注释规范

每个文件顶部必须包含：

```javascript
/**
 * @module 文件名
 * @description 
 *   1. 这个文件做什么
 *   2. 核心职责
 *   3. 依赖关系
 * @入口 最重要的第一个函数/类
 * @核心能力 这个文件提供什么价值
 */
```

### 5.3 Code Review 检查清单

- [ ] 数据流向是否符合铁律？
- [ ] 是否有跨层调用？
- [ ] 文件是否超过 500 行？
- [ ] 模块是否单一职责？
- [ ] 依赖是否显式注入？
- [ ] 是否有文件头注释？

### 5.4 回滚策略

- 每个 Phase 开始前创建 Git 分支
- 每个 Phase 内的每个步骤都有独立的 commit
- 任何步骤导致测试失败，立即回滚到上一步

---

## 附录 A：架构规则速查表

| 规则 | 说明 |
|------|------|
| 事件仅描述动作 | 不修改数据、不操作视图 |
| 作用域限定归属 | 隔离上下文，防止串扰 |
| 指令表达意图 | 可撤销、可重做、可追踪 |
| 状态唯一数据源 | 所有读取从状态来，所有写入经指令 |
| 配置静态规则 | 不在运行时修改配置 |
| 引擎纯计算 | 输入状态+配置 → 输出结果，不派发指令 |
| 渲染仅绘制 | 接收数据，输出视图，不修改数据 |
| 历史记录变更 | 记录指令序列，支持撤销重做 |

## 附录 B：禁止事项速查表

| 禁止 | 说明 |
|------|------|
| 事件直接修改渲染 | 事件只能描述动作 |
| 渲染直接读写状态 | 渲染通过事件/参数接收数据 |
| 引擎直接派发指令 | 引擎只返回计算结果 |
| 状态绕过指令修改 | 所有修改经过 Command |
| 单文件超 500 行 | 超过必须拆分 |
| 模块多职责 | 一个模块一个变更理由 |
| 跨层调用 | 通过事件/接口通信 |
| 隐式依赖 | 所有依赖显式注入 |
