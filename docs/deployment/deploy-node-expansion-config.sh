#!/bin/bash

# 部署 node-expansion 配置到服务器
# 这个脚本会在服务器上直接操作数据库添加配置

echo "🚀 开始部署 node-expansion 配置..."

# 服务器信息
SERVER="root@8.129.160.42"
PROJECT_DIR="/opt/flumind-cn"

# 1. 推送代码到服务器
echo "📤 推送代码到服务器..."
git add .
git commit -m "添加 AI 节点追问配置和性能优化" || echo "没有新的更改需要提交"
git push origin master

# 2. 在服务器上拉取代码
echo "📥 服务器拉取最新代码..."
ssh $SERVER "cd $PROJECT_DIR && git pull origin master"

# 3. 在服务器上添加 node-expansion 配置
echo "📝 添加 node-expansion 配置到数据库..."
ssh $SERVER << 'EOF'
cd /opt/flumind-cn/backend

# 创建临时 SQL 脚本
cat > /tmp/add-node-expansion.sql << 'SQL'
-- 检查配置是否已存在
SELECT CASE 
  WHEN EXISTS (SELECT 1 FROM ai_prompt_configs WHERE scenario = 'node-expansion')
  THEN 'UPDATE'
  ELSE 'INSERT'
END as action;

-- 如果不存在则插入
INSERT OR IGNORE INTO ai_prompt_configs (
  id,
  scenario,
  scenario_name,
  system_prompt,
  framework_dimensions,
  parameters,
  is_active,
  version,
  updated_by,
  created_at,
  updated_at
) VALUES (
  lower(hex(randomblob(16))),
  'node-expansion',
  'AI 节点追问',
  '你是一位专业的思维导图助手。用户正在探索一个思维导图节点，需要你基于上下文提供深入的分析和扩展。

你的任务：
1. 仔细理解当前节点的内容和整个思维导图的上下文
2. 基于用户的追问，生成 3-6 个相关的内容块
3. 每个内容块包含一个简洁的标题和详细的内容
4. 内容要有深度、有洞察力、结构化、易理解

输出格式要求：
- 思维导图格式：标题 10 字以内，内容 50-100 字，精炼准确
- 纯文本格式：标题可以稍长，内容详细完整，可包含多个段落

返回格式：
请严格按照以下 JSON 格式返回，不要包含任何其他文本：
{
  "contentBlocks": [
    {
      "title": "内容块标题",
      "content": "内容块正文"
    }
  ]
}

注意事项：
1. 内容要与上下文保持一致
2. 避免重复已有的信息
3. 提供有价值的新见解
4. 保持专业和客观的语气',
  '[]',
  '{"minBlocks":3,"maxBlocks":6,"mindmapTitleMaxLength":10,"mindmapContentLength":{"min":50,"max":100},"textTitleMaxLength":30,"textContentMinLength":100}',
  1,
  1,
  NULL,
  datetime('now'),
  datetime('now')
);

-- 如果已存在则更新
UPDATE ai_prompt_configs 
SET 
  system_prompt = '你是一位专业的思维导图助手。用户正在探索一个思维导图节点，需要你基于上下文提供深入的分析和扩展。

你的任务：
1. 仔细理解当前节点的内容和整个思维导图的上下文
2. 基于用户的追问，生成 3-6 个相关的内容块
3. 每个内容块包含一个简洁的标题和详细的内容
4. 内容要有深度、有洞察力、结构化、易理解

输出格式要求：
- 思维导图格式：标题 10 字以内，内容 50-100 字，精炼准确
- 纯文本格式：标题可以稍长，内容详细完整，可包含多个段落

返回格式：
请严格按照以下 JSON 格式返回，不要包含任何其他文本：
{
  "contentBlocks": [
    {
      "title": "内容块标题",
      "content": "内容块正文"
    }
  ]
}

注意事项：
1. 内容要与上下文保持一致
2. 避免重复已有的信息
3. 提供有价值的新见解
4. 保持专业和客观的语气',
  parameters = '{"minBlocks":3,"maxBlocks":6,"mindmapTitleMaxLength":10,"mindmapContentLength":{"min":50,"max":100},"textTitleMaxLength":30,"textContentMinLength":100}',
  version = version + 1,
  updated_at = datetime('now')
WHERE scenario = 'node-expansion';

-- 验证配置
SELECT scenario, scenario_name, version, is_active 
FROM ai_prompt_configs 
WHERE scenario = 'node-expansion';
SQL

# 执行 SQL 脚本
echo "执行 SQL 脚本..."
sqlite3 data/flumind.sqlite < /tmp/add-node-expansion.sql

# 清理临时文件
rm /tmp/add-node-expansion.sql

echo "✅ 配置已添加/更新"
EOF

# 4. 重启后端服务
echo "🔄 重启后端服务..."
ssh $SERVER "pm2 restart flumind-backend"

# 5. 检查服务状态
echo "📊 检查服务状态..."
ssh $SERVER "pm2 status flumind-backend"

echo ""
echo "✅ 部署完成！"
echo ""
echo "📝 接下来你可以："
echo "1. 访问 https://flumind.cn 测试 AI 节点追问功能"
echo "2. 访问管理后台查看和调整提示词配置"
echo "3. 查看日志: ssh $SERVER 'pm2 logs flumind-backend --lines 50'"
