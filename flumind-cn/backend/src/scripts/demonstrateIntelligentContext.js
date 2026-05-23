/**
 * 智能上下文检索功能演示脚本
 * 展示AI卡片执行时的智能上下文收集和分析功能
 */

const aiCardExecutionService = require('../services/aiCardExecutionService');

// 演示数据：一个复杂的思维导图结构
const demoBoard = {
  id: 'demo-board',
  userId: 'demo-user',
  data: {
    cards: [
      {
        id: 'root-1',
        title: '产品战略规划',
        content: '制定2024年产品发展战略，包括市场定位、技术路线和商业模式',
        x: 100,
        y: 100,
        type: 'text'
      },
      {
        id: 'ai-branch',
        title: 'AI功能模块',
        content: '设计和实现智能化功能，提升用户体验和产品竞争力',
        x: 300,
        y: 50,
        aiType: 'ai-prompt',
        aiStatus: 'draft',
        aiConfig: {
          model: 'gpt-3.5-turbo',
          temperature: 0.7
        }
      },
      {
        id: 'tech-branch',
        title: '技术架构',
        content: '构建稳定可扩展的技术架构，支持业务快速发展',
        x: 300,
        y: 150,
        type: 'text'
      },
      {
        id: 'ai-nlp',
        title: '自然语言处理',
        content: '实现智能对话、文本分析和语义理解功能',
        x: 500,
        y: 20,
        aiType: 'ai-prompt',
        aiStatus: 'draft'
      },
      {
        id: 'ai-vision',
        title: '计算机视觉',
        content: '开发图像识别、视频分析和视觉搜索功能',
        x: 500,
        y: 80,
        aiType: 'ai-prompt',
        aiStatus: 'completed',
        aiResult: '已完成基础的图像识别功能，准确率达到95%'
      },
      {
        id: 'tech-backend',
        title: '后端服务',
        content: '构建高性能的API服务和数据处理系统',
        x: 500,
        y: 120,
        type: 'text'
      },
      {
        id: 'tech-frontend',
        title: '前端界面',
        content: '设计直观易用的用户界面和交互体验',
        x: 500,
        y: 180,
        type: 'text'
      },
      {
        id: 'market-branch',
        title: '市场推广',
        content: '制定市场营销策略，扩大用户基础和品牌影响力',
        x: 300,
        y: 250,
        type: 'text'
      }
    ],
    connections: [
      { id: 'c1', from: 'root-1', to: 'ai-branch', type: 'arrow' },
      { id: 'c2', from: 'root-1', to: 'tech-branch', type: 'arrow' },
      { id: 'c3', from: 'root-1', to: 'market-branch', type: 'arrow' },
      { id: 'c4', from: 'ai-branch', to: 'ai-nlp', type: 'arrow' },
      { id: 'c5', from: 'ai-branch', to: 'ai-vision', type: 'arrow' },
      { id: 'c6', from: 'tech-branch', to: 'tech-backend', type: 'arrow' },
      { id: 'c7', from: 'tech-branch', to: 'tech-frontend', type: 'arrow' }
    ],
    contextConfig: {
      enableMemory: true,
      scenario: 'product-strategy'
    }
  }
};

/**
 * 演示节点关系分析
 */
function demonstrateNodeAnalysis() {
  console.log('\n🔍 ========== 节点关系分析演示 ==========');
  
  const cardId = 'ai-branch';
  const analysis = aiCardExecutionService.analyzeNodeRelationships(cardId, demoBoard.data);
  
  console.log(`\n📍 分析节点: ${analysis.cardId}`);
  console.log(`📝 上下文摘要: ${analysis.contextSummary}`);
  
  console.log('\n🔗 关系统计:');
  console.log(`  - 父节点数量: ${analysis.relationships.parentCount}`);
  console.log(`  - 子节点数量: ${analysis.relationships.childCount}`);
  console.log(`  - 兄弟节点数量: ${analysis.relationships.siblingCount}`);
  console.log(`  - 是否为根节点: ${analysis.relationships.isRootNode}`);
  console.log(`  - 是否为叶子节点: ${analysis.relationships.isLeafNode}`);
  
  console.log('\n👥 相关节点:');
  if (analysis.relatedNodes.parents.length > 0) {
    console.log('  父节点:', analysis.relatedNodes.parents.map(p => p.title).join(', '));
  }
  if (analysis.relatedNodes.children.length > 0) {
    console.log('  子节点:', analysis.relatedNodes.children.map(c => c.title).join(', '));
  }
  if (analysis.relatedNodes.siblings.length > 0) {
    console.log('  兄弟节点:', analysis.relatedNodes.siblings.map(s => s.title).join(', '));
  }
  
  return analysis;
}

/**
 * 演示路径分析
 */
function demonstratePathAnalysis() {
  console.log('\n🛤️  ========== 路径分析演示 ==========');
  
  const cardId = 'ai-nlp';
  const pathAnalysis = aiCardExecutionService.analyzeNodePaths(cardId, demoBoard.data);
  
  console.log(`\n📍 分析节点: ${cardId}`);
  console.log(`📏 最大深度: ${pathAnalysis.maxDepth}层`);
  console.log(`📊 平均深度: ${pathAnalysis.avgDepth}层`);
  console.log(`🌳 路径总数: ${pathAnalysis.pathCount}条`);
  
  console.log('\n🏠 根节点:');
  pathAnalysis.rootNodes.forEach(root => {
    console.log(`  - ${root.title} (${root.id})`);
  });
  
  console.log('\n🛤️  所有路径:');
  pathAnalysis.allPaths.forEach((path, index) => {
    const pathTitles = path.map(nodeId => {
      const card = demoBoard.data.cards.find(c => c.id === nodeId);
      return card ? card.title : nodeId;
    });
    console.log(`  ${index + 1}. ${pathTitles.join(' → ')}`);
  });
  
  console.log('\n⚡ 最短路径:');
  pathAnalysis.shortestPaths.forEach((path, index) => {
    const pathTitles = path.map(nodeId => {
      const card = demoBoard.data.cards.find(c => c.id === nodeId);
      return card ? card.title : nodeId;
    });
    console.log(`  ${index + 1}. ${pathTitles.join(' → ')}`);
  });
  
  return pathAnalysis;
}

/**
 * 演示语义关系分析
 */
function demonstrateSemanticAnalysis() {
  console.log('\n🧠 ========== 语义关系分析演示 ==========');
  
  const cardId = 'ai-branch';
  const semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships(cardId, demoBoard.data);
  
  console.log(`\n📍 分析节点: ${cardId}`);
  console.log(`🔤 提取的关键词: ${semanticAnalysis.currentKeywords.join(', ')}`);
  console.log(`📊 平均相似度: ${(semanticAnalysis.avgSimilarity * 100).toFixed(1)}%`);
  
  console.log('\n🔗 语义连接:');
  semanticAnalysis.semanticConnections.forEach((conn, index) => {
    console.log(`  ${index + 1}. ${conn.title}`);
    console.log(`     相似度: ${(conn.similarity * 100).toFixed(1)}%`);
    console.log(`     共同关键词: ${conn.commonKeywords.join(', ')}`);
    console.log(`     关系类型: ${conn.relationship}`);
  });
  
  return semanticAnalysis;
}

/**
 * 演示上下文质量评估
 */
function demonstrateContextQuality() {
  console.log('\n⭐ ========== 上下文质量评估演示 ==========');
  
  // 创建不同质量的上下文示例
  const contexts = [
    {
      name: '基础上下文',
      context: {
        cardId: 'ai-branch',
        boardId: demoBoard.id,
        userId: demoBoard.userId
      }
    },
    {
      name: '包含节点分析的上下文',
      context: {
        cardId: 'ai-branch',
        boardId: demoBoard.id,
        userId: demoBoard.userId,
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 2 },
          semanticAnalysis: { avgSimilarity: 0.6 }
        }
      }
    },
    {
      name: '包含记忆的上下文',
      context: {
        cardId: 'ai-branch',
        boardId: demoBoard.id,
        userId: demoBoard.userId,
        relatedMemory: [
          { similarity: 0.9, text: '高质量记忆内容' },
          { similarity: 0.8, text: '另一个记忆内容' },
          { similarity: 0.7, text: '第三个记忆内容' }
        ]
      }
    },
    {
      name: '完整增强上下文',
      context: {
        cardId: 'ai-branch',
        boardId: demoBoard.id,
        userId: demoBoard.userId,
        scenario: 'product-strategy',
        memoryEnhanced: true,
        nodeAnalysis: {
          pathAnalysis: { maxDepth: 3 },
          semanticAnalysis: { avgSimilarity: 0.7 }
        },
        relatedMemory: [
          { similarity: 0.9, text: '高质量记忆内容' },
          { similarity: 0.8, text: '另一个记忆内容' },
          { similarity: 0.7, text: '第三个记忆内容' }
        ]
      }
    }
  ];
  
  contexts.forEach(({ name, context }) => {
    const qualityScore = aiCardExecutionService.assessContextQuality(context);
    const qualityLevel = qualityScore >= 80 ? '高' : 
                        qualityScore >= 60 ? '中' : '低';
    
    console.log(`\n📊 ${name}:`);
    console.log(`   质量分数: ${qualityScore}分`);
    console.log(`   质量等级: ${qualityLevel}`);
  });
}

/**
 * 演示上下文字符串构建
 */
function demonstrateContextString() {
  console.log('\n📝 ========== 上下文字符串构建演示 ==========');
  
  const cardId = 'ai-branch';
  
  // 构建完整的增强上下文
  const nodeAnalysis = aiCardExecutionService.analyzeNodeRelationships(cardId, demoBoard.data);
  nodeAnalysis.pathAnalysis = aiCardExecutionService.analyzeNodePaths(cardId, demoBoard.data);
  nodeAnalysis.semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships(cardId, demoBoard.data);
  
  const context = {
    cardId,
    boardId: demoBoard.id,
    userId: demoBoard.userId,
    scenario: 'product-strategy',
    nodeAnalysis,
    relatedMemory: [
      { 
        text: '之前讨论过AI功能需要注重用户体验和技术可行性的平衡', 
        similarity: 0.9, 
        searchType: 'content' 
      },
      { 
        text: '产品战略中强调了AI技术的重要性和市场前景', 
        similarity: 0.8, 
        searchType: 'relationship' 
      }
    ],
    qualityScore: 85
  };
  
  const contextString = aiCardExecutionService.buildContextString(context);
  
  console.log('\n📄 生成的上下文字符串:');
  console.log('─'.repeat(60));
  console.log(contextString);
  console.log('─'.repeat(60));
  
  return contextString;
}

/**
 * 演示完整提示词构建
 */
function demonstrateFullPrompt() {
  console.log('\n🎯 ========== 完整提示词构建演示 ==========');
  
  const cardId = 'ai-branch';
  const userPrompt = '请分析AI功能模块的技术实现方案，包括技术选型、架构设计和开发计划';
  
  // 构建增强上下文
  const nodeAnalysis = aiCardExecutionService.analyzeNodeRelationships(cardId, demoBoard.data);
  nodeAnalysis.pathAnalysis = aiCardExecutionService.analyzeNodePaths(cardId, demoBoard.data);
  nodeAnalysis.semanticAnalysis = aiCardExecutionService.analyzeSemanticRelationships(cardId, demoBoard.data);
  
  const context = {
    cardId,
    scenario: 'product-strategy',
    nodeAnalysis,
    relatedMemory: [
      { 
        text: '技术架构需要考虑可扩展性和性能优化', 
        similarity: 0.9, 
        searchType: 'content' 
      }
    ]
  };
  
  const contextString = aiCardExecutionService.buildContextString(context);
  const fullPrompt = aiCardExecutionService.buildFullPrompt(
    userPrompt,
    contextString,
    'product-strategy',
    nodeAnalysis
  );
  
  console.log('\n📋 生成的完整提示词:');
  console.log('═'.repeat(80));
  console.log(fullPrompt);
  console.log('═'.repeat(80));
  
  return fullPrompt;
}

/**
 * 主演示函数
 */
async function runDemo() {
  console.log('🚀 智能上下文检索功能演示');
  console.log('═'.repeat(50));
  
  try {
    // 1. 节点关系分析演示
    demonstrateNodeAnalysis();
    
    // 2. 路径分析演示
    demonstratePathAnalysis();
    
    // 3. 语义关系分析演示
    demonstrateSemanticAnalysis();
    
    // 4. 上下文质量评估演示
    demonstrateContextQuality();
    
    // 5. 上下文字符串构建演示
    demonstrateContextString();
    
    // 6. 完整提示词构建演示
    demonstrateFullPrompt();
    
    console.log('\n✅ ========== 演示完成 ==========');
    console.log('智能上下文检索功能已成功实现，包括：');
    console.log('  ✓ 节点关系分析（父节点、子节点、兄弟节点）');
    console.log('  ✓ 路径分析（节点深度、根节点路径）');
    console.log('  ✓ 语义关系分析（关键词提取、相似度计算）');
    console.log('  ✓ 上下文质量评估（多维度质量评分）');
    console.log('  ✓ 智能上下文字符串构建（结构化信息组织）');
    console.log('  ✓ 完整提示词构建（智能指导和特征分析）');
    
  } catch (error) {
    console.error('❌ 演示过程中发生错误:', error.message);
    console.error(error.stack);
  }
}

// 如果直接运行此脚本，执行演示
if (require.main === module) {
  runDemo();
}

module.exports = {
  runDemo,
  demonstrateNodeAnalysis,
  demonstratePathAnalysis,
  demonstrateSemanticAnalysis,
  demonstrateContextQuality,
  demonstrateContextString,
  demonstrateFullPrompt
};