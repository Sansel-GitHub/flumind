# 系统配置管理功能

## 功能概述

在管理后台添加了"⚙️ 系统配置"标签页，允许管理员直接通过 Web 界面管理系统配置，无需本地修改代码再提交 Git。

## 功能列表

### 1. 新用户引导画板管理

**功能**：管理新用户首次访问时看到的演示画板

**操作**：
- 查看当前模板状态（卡片数量）
- 上传新的引导画板 JSON 文件
- 下载当前模板
- 预览模板内容

**文件位置**：`frontend/demoBoardTemplate.json`

**使用流程**：
1. 在前端制作好引导画板
2. 导出 JSON 文件
3. 在管理后台上传
4. 系统自动保存到服务器

### 2. 首页提示文本配置

**功能**：修改工具栏上显示的快捷键提示文本

**操作**：
- 编辑提示文本内容
- 设置快捷键文档链接
- 保存并立即生效

**文件位置**：`frontend/index.html` (class="hint")

**示例**：
```
提示文本: N或双击创建 | shift多选与框选 | 右键卡片探索功能
文档链接: https://zhiyubrand.feishu.cn/wiki/...
```

### 3. 推广海报管理

**功能**：管理用户在"参与推广"弹窗中看到的海报图片

**操作**：
- 预览当前海报
- 上传新海报（支持所有图片格式）
- 下载当前海报

**文件位置**：`frontend/images/referral-poster.png`

**建议尺寸**：800x1200px 或类似竖版比例

## 技术实现

### 前端

**文件**：`frontend/flumind-mgmt-dashboard-x7k9p2w5.html`

**新增内容**：
- 系统配置标签页 UI
- JavaScript 函数：
  - `loadSystemConfig()` - 加载配置
  - `uploadDemoTemplate()` - 上传演示模板
  - `saveHintText()` - 保存提示文本
  - `uploadPoster()` - 上传海报
  - 等等...

### 后端

**新增文件**：`backend/src/routes/admin/systemConfig.js`

**API 端点**：

1. **POST** `/api/admin/system-config/demo-template`
   - 保存演示模板 JSON
   - 写入 `frontend/demoBoardTemplate.json`

2. **GET** `/api/admin/system-config/hint-text`
   - 从 `index.html` 读取当前提示文本

3. **POST** `/api/admin/system-config/hint-text`
   - 更新 `index.html` 中的提示文本

4. **POST** `/api/admin/system-config/poster`
   - 上传海报图片
   - 保存到 `frontend/images/referral-poster.png`

**依赖**：
- `multer` - 处理文件上传（已安装）
- `fs.promises` - 文件系统操作

## 使用方法

### 访问管理后台

1. 打开 https://flumind.cn/flumind-mgmt-dashboard-x7k9p2w5.html
2. 输入管理员密码登录
3. 点击"⚙️ 系统配置"标签页

### 更新新用户引导画板

1. 在前端创建引导画板
2. 点击"导出"按钮，下载 JSON 文件
3. 在管理后台"新用户引导画板"部分
4. 选择 JSON 文件
5. 点击"📤 上传并保存"
6. 等待上传完成提示

### 修改首页提示文本

1. 在"首页提示文本"部分
2. 编辑提示文本和链接
3. 点击"💾 保存提示文本"
4. 刷新前端页面查看效果

### 更换推广海报

1. 准备新的海报图片（建议 800x1200px）
2. 在"推广海报"部分
3. 选择图片文件
4. 点击"📤 上传并保存"
5. 等待上传完成提示

## 注意事项

### 安全性

- 所有操作都需要管理员权限
- 使用 Bearer Token 认证
- 文件大小限制：10MB

### 文件格式

- 演示模板：必须是有效的 JSON 格式，包含 `data.cards` 字段
- 海报图片：支持所有图片格式（PNG、JPG、WebP 等）

### 自动生效

- **演示模板**：上传后立即生效，新用户注册时使用
- **提示文本**：保存后需要刷新前端页面
- **推广海报**：上传后立即生效（可能需要清除浏览器缓存）

## 优势

1. **无需本地开发环境**：直接在浏览器中操作
2. **无需 Git 操作**：不需要提交代码、推送、部署
3. **即时生效**：修改后立即在服务器上生效
4. **可视化操作**：提供预览、下载等辅助功能
5. **降低门槛**：非技术人员也可以管理配置

## 后续扩展

可以继续添加更多配置项：

- Logo 和品牌配置
- 邮件模板配置
- 系统公告配置
- 功能开关配置
- 等等...

## 部署说明

### 首次部署

```bash
# 1. 提交代码
git add .
git commit -m "添加系统配置管理功能"
git push origin master

# 2. 服务器拉取并重启
ssh root@8.129.160.42 "cd /opt/flumind-cn && git pull origin master && pm2 restart flumind-backend"
```

### 验证功能

1. 访问管理后台
2. 点击"⚙️ 系统配置"标签页
3. 检查各项功能是否正常显示
4. 尝试上传测试文件

---

**创建时间**：2024-02-09  
**版本**：1.0.0  
**作者**：Kiro AI Assistant
