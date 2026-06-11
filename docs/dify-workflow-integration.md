# Dify 工作流集成到资产库

## 功能概述

将 Dify 工作流文件（.yml）集成到前端资产库中，用户可以：
- 在资产库中浏览所有可用的工作流
- 查看工作流详情（名称、描述、节点数量等）
- 将工作流导入到白板作为卡片
- 搜索和筛选工作流

## 实现架构

### 后端部分

1. **控制器** (`backend/src/controllers/difyWorkflowController.js`)
   - `getWorkflows()` - 获取工作流列表
   - `getWorkflowByName()` - 获取单个工作流详情
   - 自动读取 `dify-workflows/` 目录下的 .yml 文件
   - 使用 js-yaml 解析工作流数据

2. **路由** (`backend/src/routes/difyWorkflows.js`)
   - `GET /api/dify-workflows` - 获取工作流列表（支持搜索）
   - `GET /api/dify-workflows/:name` - 获取单个工作流详情

3. **依赖**
   - 新增 `js-yaml` 用于解析 YAML 文件

### 前端部分

1. **资产库面板** (`frontend/prompt-asset-library.js`)
   - 新增"工作流"标签页
   - `loadWorkflows()` - 加载工作流列表
   - `_renderWorkflowList()` - 渲染工作流卡片
   - `_handleWorkflowImport()` - 导入工作流到白板
   - `_handleWorkflowView()` - 查看工作流详情

2. **样式** (`frontend/style.css`)
   - `.asset-panel-tabs` - 标签页样式
   - `.workflow-card` - 工作流卡片样式
   - `.workflow-detail-modal` - 工作流详情对话框样式

## 使用方法

### 1. 添加新的工作流

将 Dify 导出的 .yml 文件放到 `dify-workflows/` 目录下：

```bash
cp 你的工作流.yml dify-workflows/
```

工作流文件格式示例：
```yaml
app:
  name: 文章配图提示词生成器
  description: 输入一篇文章，自动分析语义，生成封面提示词
  icon: 🤖
  mode: workflow
workflow:
  graph:
    nodes: [...]
```

### 2. 在前端使用

1. 点击工具栏的"资产库"按钮
2. 切换到"工作流"标签页
3. 浏览可用的工作流
4. 点击"导入"按钮将工作流添加到白板
5. 或点击"查看详情"了解工作流信息

### 3. 工作流卡片

导入到白板的工作流卡片包含：
- 标题：工作流图标 + 名称
- 内容：工作流描述
- 类型：`ai-workflow`
- 配置：完整的工作流数据存储在 `aiConfig.workflowData`

## API 接口

### 获取工作流列表

```http
GET /api/dify-workflows?search=关键词
Authorization: Bearer <token>
```

响应：
```json
{
  "success": true,
  "data": {
    "workflows": [
      {
        "name": "文章配图提示词生成器",
        "description": "输入一篇文章，自动分析语义...",
        "icon": "🤖",
        "mode": "workflow",
        "fileName": "文章配图提示词生成器.yml",
        "nodeCount": 5,
        "data": { ... }
      }
    ]
  }
}
```

### 获取单个工作流

```http
GET /api/dify-workflows/:name
Authorization: Bearer <token>
```

## 文件清单

### 新增文件
- `backend/src/controllers/difyWorkflowController.js` - 工作流控制器
- `backend/src/routes/difyWorkflows.js` - 工作流路由
- `docs/dify-workflow-integration.md` - 本文档

### 修改文件
- `backend/src/app.js` - 注册工作流路由
- `backend/package.json` - 添加 js-yaml 依赖
- `frontend/prompt-asset-library.js` - 添加工作流标签页和功能
- `frontend/style.css` - 添加工作流相关样式

## 测试

### 后端测试

```bash
# 启动后端服务
cd backend
pnpm run dev

# 测试 API（需要先登录获取 token）
curl -H "Authorization: Bearer <token>" http://localhost:3002/api/dify-workflows
```

### 前端测试

1. 启动前端服务
2. 登录系统
3. 打开资产库
4. 切换到"工作流"标签页
5. 验证工作流列表显示正常
6. 测试导入功能

## 注意事项

1. 工作流文件必须是有效的 YAML 格式
2. 工作流文件必须包含 `app` 字段
3. 所有工作流文件存放在 `dify-workflows/` 目录
4. 导入的工作流卡片类型为 `ai-workflow`
5. 工作流数据完整保存在卡片的 `aiConfig` 中

## 后续扩展

可以考虑的功能扩展：
- 支持工作流的在线编辑
- 支持工作流的版本管理
- 支持工作流的分类和标签
- 支持工作流的执行和调试
- 支持工作流的分享和导出
