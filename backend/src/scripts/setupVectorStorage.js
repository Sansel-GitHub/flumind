/**
 * 向量存储设置脚本
 * 根据当前数据库类型设置相应的向量存储功能
 */

const { sequelize } = require('../config/database');
const contextService = require('../services/contextService');
const embeddingService = require('../services/embeddingService');

/**
 * 检查数据库类型和功能
 */
async function checkDatabaseCapabilities() {
  console.log('🔍 检查数据库功能...');
  
  const dialect = sequelize.getDialect();
  console.log(`📊 数据库类型: ${dialect}`);
  
  const capabilities = {
    dialect,
    isPostgreSQL: dialect === 'postgres',
    hasVectorSupport: false,
    hasPgVector: false
  };
  
  if (capabilities.isPostgreSQL) {
    try {
      // 检查 pgvector 扩展
      const [extensions] = await sequelize.query(
        "SELECT * FROM pg_extension WHERE extname = 'vector';"
      );
      
      capabilities.hasPgVector = extensions.length > 0;
      capabilities.hasVectorSupport = capabilities.hasPgVector;
      
      if (capabilities.hasPgVector) {
        console.log('✅ pgvector 扩展已安装');
      } else {
        console.log('❌ pgvector 扩展未安装');
      }
    } catch (error) {
      console.warn('检查 pgvector 扩展失败:', error.message);
    }
  } else {
    console.log('ℹ️  当前使用 SQLite，将启用兼容模式');
  }
  
  return capabilities;
}

/**
 * 设置 PostgreSQL 向量存储
 */
async function setupPostgreSQLVectorStorage() {
  console.log('🐘 设置 PostgreSQL 向量存储...');
  
  try {
    // 运行向量存储迁移
    const migrationsToRun = [
      '001-enable-pgvector.js',
      '002-create-ai-execution-history.js',
      '003-create-context-memory.js'
    ];
    
    for (const migration of migrationsToRun) {
      try {
        console.log(`📦 运行迁移: ${migration}`);
        
        // 动态导入迁移文件
        const migrationPath = `../migrations/${migration}`;
        const migrationModule = require(migrationPath);
        
        await migrationModule.up(sequelize.getQueryInterface(), sequelize);
        console.log(`✅ 迁移 ${migration} 完成`);
        
      } catch (error) {
        if (error.message.includes('already exists') || error.message.includes('relation') && error.message.includes('already exists')) {
          console.log(`ℹ️  迁移 ${migration} 已存在，跳过`);
        } else {
          console.error(`❌ 迁移 ${migration} 失败:`, error.message);
          throw error;
        }
      }
    }
    
    console.log('✅ PostgreSQL 向量存储设置完成');
    return true;
    
  } catch (error) {
    console.error('❌ PostgreSQL 向量存储设置失败:', error.message);
    return false;
  }
}

/**
 * 设置 SQLite 兼容模式
 */
async function setupSQLiteCompatibleMode() {
  console.log('📱 设置 SQLite 兼容模式...');
  
  try {
    // 创建兼容性表
    await contextService.ensureCompatibilityTables();
    
    // 创建 AI 执行历史兼容表
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS ai_execution_history_compat (
        id TEXT PRIMARY KEY,
        board_id TEXT NOT NULL,
        card_id TEXT NOT NULL,
        prompt_text TEXT NOT NULL,
        result_text TEXT,
        model_name TEXT,
        tokens_used INTEGER DEFAULT 0,
        execution_time INTEGER,
        status TEXT DEFAULT 'completed',
        error_message TEXT,
        metadata_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL
      )
    `);
    
    // 创建索引
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_execution_history_compat_board_id 
      ON ai_execution_history_compat(board_id)
    `);
    
    await sequelize.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_execution_history_compat_created_at 
      ON ai_execution_history_compat(created_at)
    `);
    
    console.log('✅ SQLite 兼容模式设置完成');
    return true;
    
  } catch (error) {
    console.error('❌ SQLite 兼容模式设置失败:', error.message);
    return false;
  }
}

/**
 * 测试向量存储功能
 */
async function testVectorStorage() {
  console.log('🧪 测试向量存储功能...');
  
  try {
    // 测试嵌入服务
    const testText = '这是一个测试文本，用于验证向量嵌入功能';
    const embedding = await embeddingService.generateEmbedding(testText);
    
    console.log(`✅ 向量嵌入生成成功，维度: ${embedding.length}`);
    
    // 测试上下文存储
    const testContext = {
      boardId: 'test-board-id',
      contentType: 'card',
      contentId: 'test-card-id',
      contentText: testText,
      metadata: { test: true }
    };
    
    await contextService.storeContext(testContext);
    console.log('✅ 上下文存储测试成功');
    
    // 测试相似度搜索
    const searchResults = await contextService.searchSimilarContext(
      'test-board-id',
      '测试文本',
      { limit: 5 }
    );
    
    console.log(`✅ 相似度搜索测试成功，找到 ${searchResults.length} 个结果`);
    
    // 清理测试数据
    if (sequelize.getDialect() === 'postgres') {
      await sequelize.query(`
        DELETE FROM context_memory WHERE board_id = 'test-board-id'
      `);
    } else {
      await sequelize.query(`
        DELETE FROM context_memory_compat WHERE board_id = 'test-board-id'
      `);
    }
    
    console.log('🧹 测试数据已清理');
    return true;
    
  } catch (error) {
    console.error('❌ 向量存储功能测试失败:', error.message);
    return false;
  }
}

/**
 * 生成设置报告
 */
async function generateSetupReport(capabilities, setupSuccess, testSuccess) {
  console.log('\n📋 向量存储设置报告');
  console.log('='.repeat(50));
  
  // 数据库信息
  console.log(`\n🗄️  数据库信息:`);
  console.log(`   类型: ${capabilities.dialect}`);
  console.log(`   PostgreSQL: ${capabilities.isPostgreSQL ? '✅' : '❌'}`);
  console.log(`   pgvector 扩展: ${capabilities.hasPgVector ? '✅' : '❌'}`);
  console.log(`   向量支持: ${capabilities.hasVectorSupport ? '✅' : '❌'}`);
  
  // 设置状态
  console.log(`\n⚙️  设置状态:`);
  console.log(`   数据库设置: ${setupSuccess ? '✅ 成功' : '❌ 失败'}`);
  console.log(`   功能测试: ${testSuccess ? '✅ 通过' : '❌ 失败'}`);
  
  // 服务状态
  const contextStatus = await contextService.getStatus();
  const embeddingStatus = embeddingService.getStatus();
  
  console.log(`\n📊 服务状态:`);
  console.log(`   上下文服务: ${contextStatus.hasVectorSupport ? '✅ 完整模式' : '⚠️  兼容模式'}`);
  console.log(`   嵌入服务: ${embeddingStatus.apiKeyConfigured ? '✅ 已配置' : '⚠️  未配置API密钥'}`);
  console.log(`   嵌入提供商: ${embeddingStatus.provider}`);
  console.log(`   向量维度: ${embeddingStatus.dimensions}`);
  
  // 功能可用性
  console.log(`\n🚀 功能可用性:`);
  console.log(`   ✅ 上下文存储`);
  console.log(`   ${capabilities.hasVectorSupport ? '✅' : '⚠️ '} 向量相似度搜索`);
  console.log(`   ${embeddingStatus.apiKeyConfigured ? '✅' : '⚠️ '} 智能嵌入生成`);
  console.log(`   ✅ AI 执行历史记录`);
  
  // 建议
  console.log(`\n💡 建议:`);
  
  if (!capabilities.isPostgreSQL) {
    console.log(`   📈 升级建议: 迁移到 PostgreSQL 以获得完整向量搜索功能`);
    console.log(`   📖 参考文档: DATABASE_MIGRATION_GUIDE.md`);
  }
  
  if (!embeddingStatus.apiKeyConfigured) {
    console.log(`   🔑 配置建议: 设置 EMBEDDING_API_KEY 环境变量以启用智能嵌入`);
    console.log(`   🌐 支持的提供商: openai, zhipu, local`);
  }
  
  if (capabilities.isPostgreSQL && !capabilities.hasPgVector) {
    console.log(`   🔧 扩展建议: 安装 pgvector 扩展以启用向量搜索`);
    console.log(`   📦 安装命令: sudo apt install postgresql-14-pgvector`);
  }
  
  console.log(`\n🎉 向量存储设置完成！`);
}

/**
 * 主设置函数
 */
async function main() {
  console.log('🚀 开始向量存储设置');
  console.log('='.repeat(50));
  
  let setupSuccess = false;
  let testSuccess = false;
  
  try {
    // 1. 检查数据库功能
    const capabilities = await checkDatabaseCapabilities();
    
    // 2. 根据数据库类型设置存储
    if (capabilities.isPostgreSQL) {
      setupSuccess = await setupPostgreSQLVectorStorage();
    } else {
      setupSuccess = await setupSQLiteCompatibleMode();
    }
    
    // 3. 测试功能
    if (setupSuccess) {
      testSuccess = await testVectorStorage();
    }
    
    // 4. 生成报告
    await generateSetupReport(capabilities, setupSuccess, testSuccess);
    
    if (setupSuccess && testSuccess) {
      console.log('\n✅ 向量存储设置成功完成！');
      process.exit(0);
    } else {
      console.log('\n⚠️  向量存储设置完成，但存在问题，请检查上述报告');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n💥 向量存储设置失败:', error.message);
    console.log('\n🔧 故障排除建议:');
    console.log('   1. 检查数据库连接配置');
    console.log('   2. 确保数据库服务正在运行');
    console.log('   3. 验证用户权限设置');
    console.log('   4. 查看详细错误日志');
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('脚本执行失败:', error);
    process.exit(1);
  });
}

module.exports = { main };