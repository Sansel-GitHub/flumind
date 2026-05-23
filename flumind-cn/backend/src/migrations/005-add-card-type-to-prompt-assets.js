/**
 * 迁移：为 prompt_assets 表添加 card_type 字段
 * 用于保存卡片的原始类型（text, image, ai-prompt 等）
 */

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('prompt_assets', 'card_type', {
      type: Sequelize.STRING(50),
      allowNull: true,
      defaultValue: 'text',
      comment: '卡片类型：text, image, ai-prompt, ai-result, ai-workflow'
    });
    
    console.log('✓ 已添加 card_type 字段到 prompt_assets 表');
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('prompt_assets', 'card_type');
    console.log('✓ 已移除 prompt_assets 表的 card_type 字段');
  }
};
