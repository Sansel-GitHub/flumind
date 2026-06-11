/**
 * 创建上下文记忆表
 * 使用 pgvector 扩展存储向量嵌入，用于智能上下文检索
 */

const { QueryInterface, DataTypes } = require('sequelize');

module.exports = {
  /**
   * 创建 context_memory 表
   */
  async up(queryInterface, Sequelize) {
    console.log('创建上下文记忆表...');
    
    try {
      const dialect = queryInterface.sequelize.getDialect();
      
      // 检查是否为 PostgreSQL
      if (dialect !== 'postgres') {
        console.log('⚠️  警告：当前数据库不是 PostgreSQL，将创建不带向量功能的简化版本');
        
        // 为非 PostgreSQL 数据库创建简化版本
        await queryInterface.createTable('context_memory', {
          id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            comment: '上下文记录唯一标识'
          },
          board_id: {
            type: DataTypes.UUID,
            allowNull: false,
            references: {
              model: 'boards',
              key: 'id'
            },
            onDelete: 'CASCADE',
            comment: '关联的画板ID'
          },
          content_type: {
            type: DataTypes.ENUM('card', 'connection', 'workflow'),
            allowNull: false,
            comment: '内容类型'
          },
          content_id: {
            type: DataTypes.STRING(255),
            allowNull: false,
            comment: '内容ID（卡片ID、连接ID等）'
          },
          content_text: {
            type: DataTypes.TEXT,
            allowNull: false,
            comment: '内容文本'
          },
          metadata: {
            type: DataTypes.JSONB,
            defaultValue: {},
            comment: '额外的元数据'
          },
          created_at: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            comment: '创建时间'
          }
        }, {
          comment: '上下文记忆表（简化版本，不支持向量搜索）'
        });
        
        console.log('✅ 上下文记忆表创建成功（简化版本）');
        return;
      }

      // 验证 pgvector 扩展是否已安装
      const [extensions] = await queryInterface.sequelize.query(
        "SELECT * FROM pg_extension WHERE extname = 'vector';"
      );
      
      if (extensions.length === 0) {
        console.log('⚠️  pgvector 扩展未安装，创建不带向量功能的简化版本');
        // 创建简化版本（无向量列和向量索引）
        await queryInterface.createTable('context_memory', {
          id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
            comment: '上下文记录唯一标识'
          },
          board_id: {
            type: DataTypes.UUID,
            allowNull: false,
            references: {
              model: 'boards',
              key: 'id'
            },
            onDelete: 'CASCADE',
            comment: '关联的画板ID'
          },
          content_type: {
            type: DataTypes.ENUM('card', 'connection', 'workflow'),
            allowNull: false,
            comment: '内容类型'
          },
          content_id: {
            type: DataTypes.STRING(255),
            allowNull: false,
            comment: '内容ID（卡片ID、连接ID等）'
          },
          content_text: {
            type: DataTypes.TEXT,
            allowNull: false,
            comment: '内容文本'
          },
          metadata: {
            type: DataTypes.JSONB,
            defaultValue: {},
            comment: '额外的元数据'
          },
          created_at: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: DataTypes.NOW,
            comment: '创建时间'
          }
        }, {
          comment: '上下文记忆表（简化版本，不支持向量搜索）'
        });
        console.log('✅ 上下文记忆表创建成功（简化版本）');
        return;
      }

      // 为 PostgreSQL 创建完整版本（包含向量功能）
      await queryInterface.createTable('context_memory', {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          comment: '上下文记录唯一标识'
        },
        board_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: 'boards',
            key: 'id'
          },
          onDelete: 'CASCADE',
          comment: '关联的画板ID'
        },
        content_type: {
          type: DataTypes.ENUM('card', 'connection', 'workflow'),
          allowNull: false,
          comment: '内容类型'
        },
        content_id: {
          type: DataTypes.STRING(255),
          allowNull: false,
          comment: '内容ID（卡片ID、连接ID等）'
        },
        content_text: {
          type: DataTypes.TEXT,
          allowNull: false,
          comment: '内容文本'
        },
        metadata: {
          type: DataTypes.JSONB,
          defaultValue: {},
          comment: '额外的元数据'
        },
        created_at: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
          comment: '创建时间'
        }
      }, {
        comment: '上下文记忆表'
      });

      // 添加向量列（使用原生 SQL，因为 Sequelize 不直接支持 vector 类型）
      console.log('添加向量嵌入列...');
      await queryInterface.sequelize.query(`
        ALTER TABLE context_memory 
        ADD COLUMN embedding vector(1536) COMMENT '向量嵌入（OpenAI embedding 维度）';
      `);

      // 创建索引以提高查询性能
      console.log('创建上下文记忆表索引...');
      
      // 按画板ID查询的索引
      await queryInterface.addIndex('context_memory', ['board_id'], {
        name: 'idx_context_memory_board_id'
      });

      // 按内容类型查询的索引
      await queryInterface.addIndex('context_memory', ['content_type'], {
        name: 'idx_context_memory_content_type'
      });

      // 按内容ID查询的索引
      await queryInterface.addIndex('context_memory', ['content_id'], {
        name: 'idx_context_memory_content_id'
      });

      // 复合索引：按画板和内容类型查询
      await queryInterface.addIndex('context_memory', ['board_id', 'content_type'], {
        name: 'idx_context_memory_board_content_type'
      });

      // 向量相似度搜索索引（使用 ivfflat 算法）
      console.log('创建向量相似度搜索索引...');
      await queryInterface.sequelize.query(`
        CREATE INDEX idx_context_memory_embedding 
        ON context_memory 
        USING ivfflat (embedding vector_cosine_ops) 
        WITH (lists = 100);
      `);

      console.log('✅ 上下文记忆表创建成功（完整版本，支持向量搜索）');

    } catch (error) {
      console.error('❌ 创建上下文记忆表失败:', error.message);
      
      // 提供具体的错误解决建议
      if (error.message.includes('pgvector')) {
        console.log('💡 解决建议：请先安装并启用 pgvector 扩展');
        console.log('   1. 安装 pgvector: sudo apt install postgresql-14-pgvector');
        console.log('   2. 运行迁移: node src/scripts/runMigrations.js 001-enable-pgvector');
      }
      
      throw error;
    }
  },

  /**
   * 删除 context_memory 表
   */
  async down(queryInterface, Sequelize) {
    console.log('删除上下文记忆表...');
    
    try {
      const dialect = queryInterface.sequelize.getDialect();
      
      if (dialect === 'postgres') {
        // 删除向量索引
        try {
          await queryInterface.sequelize.query('DROP INDEX IF EXISTS idx_context_memory_embedding;');
        } catch (error) {
          console.warn('删除向量索引失败（可能不存在）:', error.message);
        }
      }

      // 删除其他索引
      try {
        await queryInterface.removeIndex('context_memory', 'idx_context_memory_board_id');
        await queryInterface.removeIndex('context_memory', 'idx_context_memory_content_type');
        await queryInterface.removeIndex('context_memory', 'idx_context_memory_content_id');
        await queryInterface.removeIndex('context_memory', 'idx_context_memory_board_content_type');
      } catch (error) {
        console.warn('删除索引失败（可能不存在）:', error.message);
      }

      // 删除表
      await queryInterface.dropTable('context_memory');
      
      console.log('✅ 上下文记忆表删除成功');

    } catch (error) {
      console.error('❌ 删除上下文记忆表失败:', error.message);
      throw error;
    }
  }
};