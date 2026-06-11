/**
 * 数据库迁移验证脚本
 * 验证向量存储配置是否正确
 */

const { sequelize } = require('../config/database');
const path = require('path');
const fs = require('fs');

/**
 * 验证数据库连接
 */
async function validateConnection() {
  console.log('🔗 验证数据库连接...');
  
  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');
    
    const dialect = sequelize.getDialect();
    console.log(`📊 数据库类型: ${dialect}`);
    
    return { success: true, dialect };
  } catch (error) {
    console.error('❌ 数据库连接失败:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * 验证迁移文件
 */
function validateMigrationFiles() {
  console.log('📁 验证迁移文件...');
  
  const migrationsDir = path.join(__dirname, '../migrations');
  const requiredMigrations = [
    '001-enable-pgvector.js',
    '002-create-ai-execution-history.js',
    '003-create-context-memory.js'
  ];
  
  const results = {};
  
  for (const migration of requiredMigrations) {
    const migrationPath = path.join(migrationsDir, migration);
    const exists = fs.existsSync(migrationPath);
    
    results[migration] = {
      exists,
      path: migrationPath
    };
    
    if (exists) {
      console.log(`✅ ${migration} - 存在`);
    } else {
      console.log(`❌ ${migration} - 缺失`);
    }
  }
  
  return results;
}

/**
 * 验证模型文件
 */
function validateModelFiles() {
  console.log('📋 验证模型文件...');
  
  const modelsDir = path.join(__dirname, '../models');
  const requiredModels = [
    'AIExecutionHistory.js',
    'ContextMemory.js'
  ];
  
  const results = {};
  
  for (const model of requiredModels) {
    const modelPath = path.join(modelsDir, model);
    const exists = fs.existsSync(modelPath);
    
    results[model] = {
      exists,
      path: modelPath
    };
    
    if (exists) {
      console.log(`✅ ${model} - 存在`);
      
      // 检查模型内容
      try {
        const modelContent = fs.readFileSync(modelPath, 'utf8');
        const hasVectorSupport = modelContent.includes('vector') || modelContent.includes('embedding');
        results[model].hasVectorSupport = hasVectorSupport;
        
        if (hasVectorSupport) {
          console.log(`   📊 支持向量功能`);
        }
      } catch (error) {
        console.warn(`   ⚠️  读取模型文件失败: ${error.message}`);
      }
    } else {
      console.log(`❌ ${model} - 缺失`);
    }
  }
  
  return results;
}

/**
 * 验证 PostgreSQL 特定功能
 */
async function validatePostgreSQLFeatures() {
  console.log('🐘 验证 PostgreSQL 特定功能...');
  
  const dialect = sequelize.getDialect();
  
  if (dialect !== 'postgres') {
    console.log(`⚠️  当前数据库类型为 ${dialect}，跳过 PostgreSQL 特定验证`);
    return { skipped: true, reason: `非 PostgreSQL 数据库: ${dialect}` };
  }
  
  const results = {};
  
  try {
    // 检查 pgvector 扩展
    const [extensions] = await sequelize.query(
      "SELECT * FROM pg_extension WHERE extname = 'vector';"
    );
    
    results.pgvectorInstalled = extensions.length > 0;
    
    if (results.pgvectorInstalled) {
      console.log('✅ pgvector 扩展已安装');
    } else {
      console.log('❌ pgvector 扩展未安装');
    }
    
    // 检查向量操作符
    if (results.pgvectorInstalled) {
      try {
        await sequelize.query("SELECT '[1,2,3]'::vector <=> '[1,2,4]'::vector as distance;");
        results.vectorOperatorsWork = true;
        console.log('✅ 向量操作符正常工作');
      } catch (error) {
        results.vectorOperatorsWork = false;
        console.log('❌ 向量操作符测试失败:', error.message);
      }
    }
    
  } catch (error) {
    console.error('❌ PostgreSQL 功能验证失败:', error.message);
    results.error = error.message;
  }
  
  return results;
}

/**
 * 验证表结构
 */
async function validateTableStructure() {
  console.log('🏗️  验证表结构...');
  
  const results = {};
  
  try {
    // 检查基础表
    const baseTables = ['users', 'boards'];
    
    for (const table of baseTables) {
      try {
        const [tableInfo] = await sequelize.query(`
          SELECT column_name, data_type, is_nullable
          FROM information_schema.columns 
          WHERE table_name = '${table}'
          ORDER BY ordinal_position;
        `);
        
        results[table] = {
          exists: tableInfo.length > 0,
          columns: tableInfo
        };
        
        if (tableInfo.length > 0) {
          console.log(`✅ ${table} 表存在 (${tableInfo.length} 列)`);
        } else {
          console.log(`❌ ${table} 表不存在`);
        }
      } catch (error) {
        results[table] = { exists: false, error: error.message };
        console.log(`❌ ${table} 表检查失败: ${error.message}`);
      }
    }
    
    // 检查 AI 扩展表
    const aiTables = ['ai_execution_history', 'context_memory'];
    
    for (const table of aiTables) {
      try {
        const [tableInfo] = await sequelize.query(`
          SELECT column_name, data_type, is_nullable
          FROM information_schema.columns 
          WHERE table_name = '${table}'
          ORDER BY ordinal_position;
        `);
        
        results[table] = {
          exists: tableInfo.length > 0,
          columns: tableInfo
        };
        
        if (tableInfo.length > 0) {
          console.log(`✅ ${table} 表存在 (${tableInfo.length} 列)`);
          
          // 检查向量列
          const hasVectorColumn = tableInfo.some(col => 
            col.column_name === 'embedding' && col.data_type === 'USER-DEFINED'
          );
          
          if (hasVectorColumn) {
            console.log(`   📊 包含向量列`);
            results[table].hasVectorColumn = true;
          }
        } else {
          console.log(`⏳ ${table} 表不存在（可能需要运行迁移）`);
        }
      } catch (error) {
        results[table] = { exists: false, error: error.message };
        console.log(`❌ ${table} 表检查失败: ${error.message}`);
      }
    }
    
  } catch (error) {
    console.error('❌ 表结构验证失败:', error.message);
    results.error = error.message;
  }
  
  return results;
}

/**
 * 生成验证报告
 */
function generateReport(validationResults) {
  console.log('\n📋 验证报告');
  console.log('='.repeat(50));
  
  const {
    connection,
    migrationFiles,
    modelFiles,
    postgresFeatures,
    tableStructure
  } = validationResults;
  
  // 连接状态
  console.log(`\n🔗 数据库连接: ${connection.success ? '✅ 成功' : '❌ 失败'}`);
  if (connection.success) {
    console.log(`   类型: ${connection.dialect}`);
  } else {
    console.log(`   错误: ${connection.error}`);
  }
  
  // 迁移文件状态
  console.log('\n📁 迁移文件:');
  Object.entries(migrationFiles).forEach(([file, info]) => {
    console.log(`   ${info.exists ? '✅' : '❌'} ${file}`);
  });
  
  // 模型文件状态
  console.log('\n📋 模型文件:');
  Object.entries(modelFiles).forEach(([file, info]) => {
    console.log(`   ${info.exists ? '✅' : '❌'} ${file}`);
    if (info.hasVectorSupport) {
      console.log(`      📊 支持向量功能`);
    }
  });
  
  // PostgreSQL 功能
  console.log('\n🐘 PostgreSQL 功能:');
  if (postgresFeatures.skipped) {
    console.log(`   ⏭️  跳过: ${postgresFeatures.reason}`);
  } else {
    console.log(`   ${postgresFeatures.pgvectorInstalled ? '✅' : '❌'} pgvector 扩展`);
    if (postgresFeatures.vectorOperatorsWork !== undefined) {
      console.log(`   ${postgresFeatures.vectorOperatorsWork ? '✅' : '❌'} 向量操作符`);
    }
  }
  
  // 表结构
  console.log('\n🏗️  表结构:');
  Object.entries(tableStructure).forEach(([table, info]) => {
    if (info.exists) {
      console.log(`   ✅ ${table} (${info.columns.length} 列)`);
      if (info.hasVectorColumn) {
        console.log(`      📊 包含向量列`);
      }
    } else {
      console.log(`   ${table.startsWith('ai_') ? '⏳' : '❌'} ${table}`);
    }
  });
  
  // 总结
  console.log('\n📊 总结:');
  const allMigrationsExist = Object.values(migrationFiles).every(f => f.exists);
  const allModelsExist = Object.values(modelFiles).every(f => f.exists);
  const basicTablesExist = ['users', 'boards'].every(t => tableStructure[t]?.exists);
  
  console.log(`   迁移文件: ${allMigrationsExist ? '✅ 完整' : '❌ 缺失'}`);
  console.log(`   模型文件: ${allModelsExist ? '✅ 完整' : '❌ 缺失'}`);
  console.log(`   基础表: ${basicTablesExist ? '✅ 存在' : '❌ 缺失'}`);
  
  if (connection.dialect === 'postgres') {
    console.log(`   向量功能: ${postgresFeatures.pgvectorInstalled ? '✅ 可用' : '❌ 不可用'}`);
  }
  
  // 建议
  console.log('\n💡 建议:');
  
  if (!connection.success) {
    console.log('   1. 检查数据库连接配置');
    console.log('   2. 确保数据库服务正在运行');
  }
  
  if (!allMigrationsExist || !allModelsExist) {
    console.log('   1. 确保所有必需文件存在');
    console.log('   2. 检查文件路径和权限');
  }
  
  if (connection.dialect !== 'postgres') {
    console.log('   1. 考虑迁移到 PostgreSQL 以支持向量功能');
    console.log('   2. 参考 DATABASE_MIGRATION_GUIDE.md');
  } else if (!postgresFeatures.pgvectorInstalled) {
    console.log('   1. 安装 pgvector 扩展');
    console.log('   2. 运行 001-enable-pgvector.js 迁移');
  }
  
  if (!basicTablesExist) {
    console.log('   1. 运行数据库迁移创建基础表');
    console.log('   2. 检查应用初始化流程');
  }
  
  const aiTablesExist = ['ai_execution_history', 'context_memory'].every(t => tableStructure[t]?.exists);
  if (!aiTablesExist) {
    console.log('   1. 运行 AI 相关迁移脚本');
    console.log('   2. 执行: node src/scripts/runMigrations.js up');
  }
}

/**
 * 主验证函数
 */
async function main() {
  console.log('🔍 开始数据库迁移验证');
  console.log('='.repeat(50));
  
  const validationResults = {};
  
  try {
    // 1. 验证数据库连接
    validationResults.connection = await validateConnection();
    
    // 2. 验证迁移文件
    validationResults.migrationFiles = validateMigrationFiles();
    
    // 3. 验证模型文件
    validationResults.modelFiles = validateModelFiles();
    
    // 4. 验证 PostgreSQL 功能
    validationResults.postgresFeatures = await validatePostgreSQLFeatures();
    
    // 5. 验证表结构
    validationResults.tableStructure = await validateTableStructure();
    
    // 6. 生成报告
    generateReport(validationResults);
    
  } catch (error) {
    console.error('💥 验证过程失败:', error.message);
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