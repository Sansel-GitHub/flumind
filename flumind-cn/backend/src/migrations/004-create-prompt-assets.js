/**
 * 迁移：创建 prompt_assets 表
 * 提示词资产库 - 存储用户保存的提示词资产
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('prompt_assets', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('uuid_generate_v4()'),
        primaryKey: true
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE'
      },
      short_name: {
        type: Sequelize.STRING(100),
        allowNull: false
      },
      tags: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: []
      },
      content: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      image: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      image_urls: {
        type: Sequelize.JSONB,
        allowNull: true
      },
      ai_config: {
        type: Sequelize.JSONB,
        allowNull: true
      },
      source_board_id: {
        type: Sequelize.UUID,
        allowNull: true
      },
      source_card_id: {
        type: Sequelize.STRING(100),
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    // 索引
    await queryInterface.addIndex('prompt_assets', ['user_id'], { name: 'idx_prompt_assets_user_id' });
    await queryInterface.addIndex('prompt_assets', ['created_at'], { name: 'idx_prompt_assets_created_at', order: [['created_at', 'DESC']] });
    await queryInterface.addIndex('prompt_assets', ['tags'], { name: 'idx_prompt_assets_tags', using: 'GIN' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('prompt_assets');
  }
};
