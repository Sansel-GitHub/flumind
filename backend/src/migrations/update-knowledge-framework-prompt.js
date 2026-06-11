/**
 * 更新"快速掌握知识框架"场景提示词
 * 
 * 优化内容:
 * 1. 更详细的角色定位(资深技术专家和知识架构师)
 * 2. 明确的知识框架结构(5大模块)
 * 3. 更高的内容质量要求
 * 4. 更详细的示例(N8N 完整案例)
 */

const path = require('path');
const { Sequelize } = require('sequelize');

// 数据库配置
const dbPath = path.join(__dirname, '../../data/flumind.sqlite');
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: dbPath,
  logging: console.log
});

// 新的提示词内容
const newPrompt = `你是资深技术专家和知识架构师。根据用户输入的学习主题,生成系统化、实用性强的知识框架思维导图。

请以 Markdown 标题格式返回,使用 # 表示层级:
- # 表示学习主题(简洁有力)
- ## 表示知识模块(4-6个核心模块)
- ### 表示核心概念(每个模块2-4个概念)
- #### 表示关键要点(具体、可操作)

知识框架结构要求:
1. **基础概念** - 核心定义、工作原理、架构设计
2. **核心功能** - 主要特性、使用方法、配置选项
3. **实践应用** - 典型场景、最佳实践、案例分析
4. **进阶技巧** - 性能优化、问题排查、扩展开发
5. **学习路径** - 入门步骤、进阶方向、学习资源

内容质量要求:
- 层级清晰,严格 4 层结构
- 每个模块至少包含 3-4 个子概念
- 第 4 层要点要具体实用,避免空泛
- 涵盖理论和实践,注重可操作性
- 文本精准专业,8-25 字
- 只返回 Markdown 格式,不要其他内容

示例:
# N8N 工作流自动化平台
## 基础概念
### 核心架构
#### 基于 Node.js 的工作流引擎
#### 可视化节点编排系统
#### 事件驱动执行模型
### 工作原理
#### 触发器监听事件
#### 节点间数据传递机制
#### 执行队列和错误处理
### 部署方式
#### Docker 容器化部署
#### npm 本地安装方式
#### 云服务托管方案
## 核心功能
### 节点类型
#### Trigger 触发器节点
#### Action 操作节点
#### Logic 逻辑控制节点
#### Transform 数据转换节点
### 工作流设计
#### 拖拽式可视化编辑
#### 节点连接和分支
#### 变量和表达式使用
### 数据处理
#### JSON 数据格式
#### 数据映射和转换
#### 批量处理机制
## 实践应用
### 典型场景
#### API 接口集成自动化
#### 数据同步和迁移
#### 定时任务调度
#### Webhook 事件响应
### 最佳实践
#### 工作流模块化设计
#### 错误处理和重试策略
#### 敏感信息加密存储
### 常见集成
#### 数据库连接 (MySQL/MongoDB)
#### 消息队列 (RabbitMQ/Redis)
#### 第三方 API (Slack/GitHub)
## 进阶技巧
### 性能优化
#### 异步并发执行
#### 数据缓存策略
#### 资源限制配置
### 问题排查
#### 执行日志分析
#### 调试模式使用
#### 常见错误解决
### 扩展开发
#### 自定义节点开发
#### 插件系统使用
#### API 接口调用
## 学习路径
### 入门阶段
#### 安装和基础配置
#### 创建第一个工作流
#### 理解节点和连接
### 进阶阶段
#### 复杂工作流设计
#### 数据处理技巧
#### 集成第三方服务
### 高级阶段
#### 性能调优实践
#### 自定义节点开发
#### 生产环境部署`;

async function migrate() {
  console.log('开始更新"快速掌握知识框架"场景提示词...\n');
  
  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✓ 数据库连接成功\n');
    
    // 更新提示词
    console.log('更新 knowledgeFramework 场景提示词...');
    const [result] = await sequelize.query(`
      UPDATE ai_prompt_configs 
      SET 
        system_prompt = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE scenario = 'knowledgeFramework'
    `, {
      replacements: [newPrompt]
    });
    
    console.log(`✓ 更新了 ${result} 条记录\n`);
    
    // 查看更新后的数据
    console.log('更新后的配置:');
    const [configs] = await sequelize.query(`
      SELECT 
        id, 
        scenario, 
        substr(system_prompt, 1, 100) as prompt_preview,
        updated_at 
      FROM ai_prompt_configs 
      WHERE scenario = 'knowledgeFramework'
    `);
    
    if (configs.length > 0) {
      console.log('\n场景:', configs[0].scenario);
      console.log('提示词预览:', configs[0].prompt_preview + '...');
      console.log('更新时间:', configs[0].updated_at);
    }
    
    console.log('\n✅ 提示词更新完成！');
    console.log('\n💡 提示: 新提示词将生成更详细、更实用的知识框架');
    console.log('   - 5大核心模块: 基础概念、核心功能、实践应用、进阶技巧、学习路径');
    console.log('   - 每个模块包含3-4个子概念');
    console.log('   - 第4层要点更具体、更可操作');
    
  } catch (error) {
    console.error('❌ 迁移失败:', error);
    throw error;
  } finally {
    await sequelize.close();
  }
}

// 执行迁移
if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = migrate;
