# 贡献指南

感谢你考虑为 Flumind 做出贡献！我们欢迎所有形式的贡献。

## 🤝 如何贡献

### 报告 Bug

如果你发现了 Bug，请：

1. 检查 [Issues](https://github.com/YOUR_USERNAME/flumind/issues) 确认问题是否已被报告
2. 如果没有，创建新的 Issue，包含：
   - 清晰的标题和描述
   - 重现步骤
   - 预期行为和实际行为
   - 截图（如果适用）
   - 环境信息（操作系统、浏览器、Node.js 版本等）

### 提出新功能

如果你有新功能的想法：

1. 先创建一个 Issue 讨论这个功能
2. 说明为什么需要这个功能
3. 描述你期望的行为
4. 等待维护者反馈后再开始开发

### 提交代码

#### 开发流程

1. **Fork 仓库**
   ```bash
   # 在 GitHub 上点击 Fork 按钮
   ```

2. **克隆你的 Fork**
   ```bash
   git clone https://github.com/YOUR_USERNAME/flumind.git
   cd flumind
   ```

3. **创建功能分支**
   ```bash
   git checkout -b feature/your-feature-name
   # 或
   git checkout -b fix/your-bug-fix
   ```

4. **安装依赖**
   ```bash
   cd backend
   pnpm install
   ```

5. **进行修改**
   - 遵循现有的代码风格
   - 添加必要的测试
   - 更新相关文档

6. **运行测试**
   ```bash
   pnpm test
   ```

7. **提交更改**
   ```bash
   git add .
   git commit -m "feat: 添加新功能描述"
   ```

8. **推送到你的 Fork**
   ```bash
   git push origin feature/your-feature-name
   ```

9. **创建 Pull Request**
   - 在 GitHub 上打开 Pull Request
   - 填写 PR 模板
   - 等待代码审查

#### 提交信息规范

我们使用 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

- `feat:` 新功能
- `fix:` Bug 修复
- `docs:` 文档更新
- `style:` 代码格式（不影响代码运行）
- `refactor:` 重构
- `test:` 测试相关
- `chore:` 构建过程或辅助工具的变动

示例：
```
feat: 添加导出为 PDF 功能
fix: 修复拖拽时的位置偏移问题
docs: 更新 API 文档
```

### 代码风格

- 使用 2 空格缩进
- 使用单引号
- 添加适当的注释
- 保持函数简短和单一职责
- 遵循 ESLint 规则

### 测试要求

- 新功能必须包含测试
- Bug 修复应该包含回归测试
- 确保所有测试通过
- 保持测试覆盖率

## 📝 Pull Request 检查清单

提交 PR 前，请确认：

- [ ] 代码遵循项目的代码风格
- [ ] 已添加必要的测试
- [ ] 所有测试通过
- [ ] 已更新相关文档
- [ ] 提交信息遵循规范
- [ ] 没有引入新的警告或错误
- [ ] 已在本地测试过功能

## 🔍 代码审查流程

1. 维护者会审查你的 PR
2. 可能会要求修改
3. 修改后推送到同一分支
4. 审查通过后会被合并

## 💬 交流渠道

- GitHub Issues：Bug 报告和功能请求
- GitHub Discussions：一般讨论和问题
- Email：support@flumind.com

## 📜 行为准则

请阅读我们的 [行为准则](CODE_OF_CONDUCT.md)，所有贡献者都需要遵守。

## 🙏 感谢

感谢所有为 Flumind 做出贡献的开发者！

你的贡献将被记录在 [贡献者列表](https://github.com/YOUR_USERNAME/flumind/graphs/contributors) 中。
