---
name: "es6-refactor"
description: "Guide for refactoring legacy JS projects to pure ES6 modules. Invoke when refactoring old codebases, converting mixins/classes, or modernizing JavaScript architecture."
---

# 老项目重构到纯 ES6 模块指南

本 Skill 总结了将传统 JavaScript 项目重构为纯 ES6 模块化架构的实战经验。

## 核心原则

### 黄金法则
**永远保持系统可运行**。不要试图一次性重写，而是逐步拆分，每一步都确保功能正常。

### ES6 模块标准
- ✅ 独立文件，一个文件一个功能
- ✅ 使用 `import/export` 导入导出
- ✅ 通过构造函数参数传入依赖
- ✅ 不使用 `window.xxx`，通过模块导入
- ✅ 可独立测试

---

## 三阶段迁移策略

| 阶段 | 目标 | 风险 |
|------|------|------|
| 阶段 1 | 代码「ES6 就绪」- 拆分文件、清理依赖 | 低 |
| 阶段 2 | 添加 export，创建统一入口 | 中 |
| 阶段 3 | 切换 type="module"，删除 window 暴露 | 需全面测试 |

---

## 混入模式 → 纯 ES6 类

### 问题模式（混入）
```javascript
// 旧模式：混入
const MyModule = {
    doSomething() {
        const { cards, showToast } = this;  // 依赖 this
        // ...
    }
};

// 使用
Object.assign(SuperBoard.prototype, MyModule);
```

### 目标模式（纯 ES6）
```javascript
// 新模式：纯 ES6 类
class MyModule {
    constructor(board) {
        this.board = board;  // 通过构造函数注入依赖
    }

    doSomething() {
        const { cards } = this.board;  // 数据属性可解构
        this.board.showToast('...');   // 方法调用用 this.board
    }
}

export { MyModule };
```

---

## 关键规则

### 1. 方法调用规则
```javascript
// ❌ 错误：解构方法会丢失 this 上下文
const { showToast, saveToStorage } = this.board;
showToast('消息');  // this 丢失！

// ✅ 正确：方法通过 this.board 调用
this.board.showToast('消息');
this.board.saveToStorage();

// ✅ 正确：数据属性可以解构
const { cards, connections, canvas } = this.board;
```

### 2. 动画回调中的 this
```javascript
// ❌ 错误：在动画回调中解构方法
const animate = () => {
    updateAllConnections.call(this.board);  // 可能失败
};

// ✅ 正确：直接调用
const animate = () => {
    this.board.updateAllConnections();
};
```

### 3. 过渡期兼容
```javascript
class MyModule {
    constructor(board) {
        this.board = board;
    }
}

// 过渡期：保留 window 暴露确保兼容
window.MyModule = MyModule;

// 最终阶段：删除 window 暴露
export { MyModule };
```

---

## 标准模块模板

```javascript
/**
 * 模块名称：ModuleName
 * 职责：功能描述
 * 依赖：列出依赖的 board 属性和方法
 * 
 * 使用方式：
 * const instance = new ModuleName(board);
 */

class ModuleName {
    constructor(board) {
        this.board = board;
    }

    // Getter 示例：访问全局单例
    get supabaseManager() {
        return window.supabaseManager;
    }

    // 方法示例
    doSomething() {
        // 数据属性解构
        const { cards, connections } = this.board;
        
        // 方法调用
        this.board.showToast('操作完成');
        this.board.saveToStorage();
    }
}

export { ModuleName };

console.log('[ModuleName] 模块已加载');
```

---

## app.js 集成模式

```javascript
// 导入模块
import { ModuleName } from './modules/module-name.js';

class SuperBoard {
    constructor() {
        // 声明实例属性
        this.moduleName = null;
    }

    initElements() {
        // 初始化模块实例
        this.moduleName = new ModuleName(this);
    }

    // 代理方法（向后兼容）
    doSomething() {
        if (this.moduleName) {
            return this.moduleName.doSomething();
        }
        console.warn('[App] ModuleName 未初始化');
    }
}

// 删除旧的混入模式
// Object.assign(SuperBoard.prototype, OldMixin);  // 已移除
```

---

## 每次拆分后必做检查

1. **独立运行**：新模块是否能独立运行
2. **导入导出**：导入导出是否正确
3. **功能影响**：原有功能是否受影响
4. **循环依赖**：是否有循环依赖
5. **构建测试**：运行 `npx vite build`
6. **功能测试**：告知用户具体测试内容

---

## 常见问题与解决

### 问题 1：方法调用报 undefined
**原因**：方法被解构后丢失 this 上下文
**解决**：使用 `this.board.methodName()` 调用

### 问题 2：动画中连接线不更新
**原因**：在动画回调中使用 `.call(this.board)` 可能失败
**解决**：直接使用 `this.board.updateAllConnections()`

### 问题 3：空格键等功能异常
**原因**：状态变量在事件绑定时解构，而非事件触发时检查
**解决**：在事件处理函数中实时访问 `this.board.isSpacePressed`

### 问题 4：循环依赖
**原因**：模块 A 依赖 B，B 又依赖 A
**解决**：
- 提取公共部分到第三个模块
- 使用依赖注入而非直接导入
- 延迟导入（在函数内部 import）

---

## 模块复杂度评估

| 复杂度 | this 使用 | 建议 |
|--------|----------|------|
| ⭐ 简单 | < 20 | 直接转换 |
| ⭐⭐ 中等 | 20-50 | 仔细检查依赖 |
| ⭐⭐⭐ 较难 | 50-100 | 分步转换，逐个方法 |
| ⭐⭐⭐⭐ 困难 | > 100 | 考虑进一步拆分 |

---

## 测试清单模板

每个模块重构后需测试：

```markdown
**测试内容**：
- [ ] 核心功能 A
- [ ] 核心功能 B
- [ ] 边界情况
- [ ] 与其他模块的交互
```

---

## 总结

1. **渐进式迁移**：每次只处理一个模块
2. **保持兼容**：过渡期保留旧接口
3. **方法不解构**：方法必须通过 `this.board` 调用
4. **数据可解构**：数据属性可以解构
5. **每步测试**：确保每一步都功能正常
