# Flumind AI 功能总览

> 写给 vibe coding 的人看的。不讲废话，直接说清楚每块是什么、在哪、怎么跑。

---

## 一、整体思路

Flumind 的 AI 功能核心是 **"AI 卡片流"**：

```
[普通卡片 / 图片卡片]  →  [AI 卡片]  →  [结果卡片]
      上游输入               执行节点        输出
```

用户在画布上把卡片用箭头连起来，AI 卡片会读取所有上游卡片的内容（文字 + 图片），然后调用 AI 生成结果，自动创建新的结果卡片。

---

## 二、AI 卡片类型

| aiType | 说明 |
|--------|------|
| `ai-prompt` | 主力类型，用户写 prompt，执行后生成文字或图片 |
| `ai-result` | 结果卡片，由系统自动创建，不需要手动建 |

---

## 三、执行路由（最重要）

执行一张 AI 卡片时，后端会根据上游输入自动判断走哪条路：

```
有上游图片？
├── 是 → prompt 含识别关键词（识别图片/分析图片/OCR...）？
│         ├── 是 → Vision 理解模式（硅基流动 Qwen-VL）
│         └── 否 → 图生图模式（即梦 Jimeng）
└── 否 → 纯文字模式
          ├── Dify 已配置？ → 走 Dify
          └── 否 → 走智谱 AI（GLM）
```

**关键文件**：`backend/src/services/aiCardExecutionService.js`  
**关键方法**：`executeAICard()`，从第 25 行开始

---

## 四、接入的 AI 服务

### 1. 智谱 AI（GLM）
- 用途：纯文字生成（兜底）
- 模型：`glm-4-flash`（可配置）
- 环境变量：`ZHIPU_API_KEY`、`ZHIPU_MODEL`
- 文件：`aiCardExecutionService.js` → `callZhipuAI()`

### 2. Dify
- 用途：纯文字生成（优先于智谱，支持场景化 prompt 管理）
- 环境变量：`DIFY_API_KEY`
- 文件：`backend/src/services/difyService.js`
- 说明：Dify 配置了就走 Dify，没配置走智谱

### 3. 即梦（Jimeng / 火山引擎）
- 用途：文生图、图生图
- API：火山引擎视觉 API（`visual.volcengineapi.com`）
- 环境变量：`VOLC_ACCESS_KEY`、`VOLC_SECRET_KEY`
- 文件：`backend/src/services/jimengService.js`
- 说明：异步任务，提交后轮询结果（最多 60 秒）

### 4. 硅基流动（SiliconFlow）
- 用途：Vision 图片理解（读图、OCR、分析图片内容）
- 模型：`Qwen/Qwen2.5-VL-32B-Instruct`（可配置）
- 环境变量：`SILICONFLOW_API_KEY`、`SILICONFLOW_VISION_MODEL`
- 文件：`backend/src/services/siliconflowService.js`

---

## 五、图片存储（七牛云）

AI 生成的图片不直接存在服务器，流程是：

```
即梦返回临时 URL
    → 后端异步转存到七牛云 CDN
    → 通过 WebSocket 推送新 URL 给前端
    → 前端更新卡片图片地址
```

- 文件：`backend/src/services/qiniuStorage.js`
- WebSocket 消息类型：`image_urls_updated`
- 前端处理：`frontend/ai-debug-panel.js` → `websocketManager.on('image_urls_updated')`

---

## 六、前端执行流程

入口：用户点击 AI 卡片上的 ▶ 按钮，或右键 → 新建 AI 卡片后执行。

**关键文件**：`frontend/app.js`  
**关键方法**：`executeAICard(cardId)`，约第 14717 行

执行步骤：
1. 收集上游图片卡片，等待 blob URL 上传完成（最多 15 秒）
2. 把图片转成 base64 或直接用七牛云 URL
3. 收集上游文字卡片内容
4. 启动拓扑动画（连线流光 + 卡片脉冲）
5. POST `/api/ai/cards/execute`
6. 根据返回的 `resultType` 创建结果卡片：
   - `text` → 文字结果卡片
   - `image` → 单图卡片
   - `images` → 弹出多图选择面板
7. 清除拓扑动画

---

## 七、拓扑动画

AI 执行时，参与的卡片和连线会高亮：

- 上游卡片：紫色脉冲边框（`.card.ai-active`）
- 目标 AI 卡片：绿色脉冲边框（`.card.ai-target`）
- 连线：紫色流光动画（`.connection.ai-active`，`stroke-dashoffset` 动画）

CSS 在 `frontend/style.css` → `/* ===== AI 执行拓扑动画 ===== */`  
JS 方法：`startAITopologyAnimation()` / `stopAITopologyAnimation()`

---

## 八、右键菜单创建 AI 卡片

三种场景：

| 操作 | 行为 |
|------|------|
| 空白处右键 → 新建 AI 卡片 | 在右键位置创建，不连线 |
| 卡片上右键 → 新建 AI 卡片 | 创建并连接该卡片 |
| 多选卡片后右键 → 新建 AI 卡片 | 创建并连接所有选中卡片，放在选中区域右侧中间 |

JS 方法：`createAICardFromContext(sourceCardId, canvasX, canvasY)`

---

## 九、AI 调试面板

右侧悬浮的 `AI LOG` 面板，实时显示每次 AI 执行的内部日志：

- 初始化 → 图片检测 → 模式判断 → 提示词优化 → 生图/文字生成 → 完成
- 通过 WebSocket 接收后端推送的 `ai_log` 消息
- 文件：`frontend/ai-debug-panel.js`
- 仅管理员可见（当前已对所有人开放，可按需收回）

---

## 十、环境变量速查

```bash
# 智谱 AI
ZHIPU_API_KEY=
ZHIPU_MODEL=glm-4-flash

# Dify（可选，配了就优先走）
DIFY_API_KEY=
DIFY_BASE_URL=

# 硅基流动（Vision）
SILICONFLOW_API_KEY=
SILICONFLOW_VISION_MODEL=Qwen/Qwen2.5-VL-32B-Instruct

# 即梦（图生图/文生图）
VOLC_ACCESS_KEY=
VOLC_SECRET_KEY=

# 七牛云（图片 CDN）
QINIU_ACCESS_KEY=
QINIU_SECRET_KEY=
QINIU_BUCKET=
QINIU_DOMAIN=
```

---

## 十一、关键文件索引

```
backend/src/services/
├── aiCardExecutionService.js   # 核心：路由判断 + 执行调度
├── difyService.js              # Dify 文字生成
├── jimengService.js            # 即梦图生图
├── siliconflowService.js       # 硅基流动 Vision
├── qiniuStorage.js             # 七牛云图片存储
└── websocketService.js         # 推送 ai_log / image_urls_updated

frontend/
├── app.js                      # executeAICard / createAICardFromContext / 拓扑动画
├── ai-debug-panel.js           # AI 调试面板 UI
└── style.css                   # 拓扑动画 CSS
```
