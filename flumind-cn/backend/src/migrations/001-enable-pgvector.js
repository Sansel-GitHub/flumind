/**
 * 启用 pgvector 扩展
 * 用于向量存储和相似度搜索
 */

const { QueryInterface, DataTypes } = require('sequelize');

module.exports = {
  /**
   * 启用 pgvector 扩展
   */
  async up(queryInterface, Sequelize) {
    console.log('启用 pgvector 扩展...');
    
    try {
      // 检查是否为 PostgreSQL
      const dialect = queryInterface.sequelize.getDialect();
      if (dialect !== 'postgres') {
        console.log('跳过 pgvector 扩展：当前数据库不是 PostgreSQL');
        return;
      }

      // 启用 pgvector 扩展
      await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS vector;');
      console.log('✅ pgvector 扩展已启用');

      // 验证扩展是否成功安装
      const [results] = await queryInterface.sequelize.query(
        "SELECT * FROM pg_extension WHERE extname = 'vector';"
      );
      
      if (results.length > 0) {
        console.log('✅ pgvector 扩展验证成功');
      } else {
        throw new Error('pgvector 扩展安装失败');
      }

    } catch (error) {
      console.error('❌ 启用 pgvector 扩展失败:', error.message);
      
      // 如果是权限问题，提供解决建议
      if (error.message.includes('permission denied')) {
        console.log('💡 解决建议：请确保数据库用户有创建扩展的权限');
        console.log('   可以使用超级用户执行：CREATE EXTENSION IF NOT EXISTS vector;');
      }
      
      // 如果是扩展不存在，提供安装建议
      if (error.message.includes('could not open extension control file')) {
        console.log('💡 解决建议：请先安装 pgvector 扩展');
        console.log('   Ubuntu/Debian: sudo apt install postgresql-14-pgvector');
        console.log('   CentOS/RHEL: sudo yum install pgvector');
        console.log('   macOS: brew install pgvector');
      }
      
      // 本地开发环境可能没有 pgvector，跳过而不中断迁移
      if (error.message.includes('not available') || error.message.includes('could not open')) {
        console.log('⚠️  pgvector 不可用，跳过此迁移（AI 向量搜索功能将不可用）');
        return;
      }
      throw error;
    }
  },

  /**
   * 禁用 pgvector 扩展（回滚）
   */
  async down(queryInterface, Sequelize) {
    console.log('禁用 pgvector 扩展...');
    
    try {
      const dialect = queryInterface.sequelize.getDialect();
      if (dialect !== 'postgres') {
        console.log('跳过：当前数据库不是 PostgreSQL');
        return;
      }

      // 注意：通常不建议在生产环境中删除扩展
      // 因为可能有其他表依赖此扩展
      console.log('⚠️  警告：删除 pgvector 扩展可能影响其他依赖此扩展的表');
      
      // 检查是否有表使用 vector 类型
      const [vectorTables] = await queryInterface.sequelize.query(`
        SELECT table_name, column_name 
        FROM information_schema.columns 
        WHERE data_type = 'USER-DEFINED' 
        AND udt_name = 'vector';
      `);

      if (vectorTables.length > 0) {
        console.log('❌ 无法删除 pgvector 扩展：以下表仍在使用 vector 类型：');
        vectorTables.forEach(table => {
          console.log(`   - ${table.table_name}.${table.column_name}`);
        });
        throw new Error('存在依赖 vector 类型的表，无法删除扩展');
      }

      await queryInterface.sequelize.query('DROP EXTENSION IF EXISTS vector;');
      console.log('✅ pgvector 扩展已禁用');

    } catch (error) {
      console.error('❌ 禁用 pgvector 扩展失败:', error.message);
      throw error;
    }
  }
};