/**
 * 测试：资产库卡片类型保持
 * 验证卡片从资产库导入时类型不会被改变
 */

const { PromptAsset } = require('../models');

describe('资产库卡片类型保持', () => {
  const testUserId = '00000000-0000-0000-0000-000000000001';
  
  // 测试数据
  const testAssets = [
    {
      shortName: '文字卡片测试',
      cardType: 'text',
      content: '这是一个文字卡片',
      tags: ['测试']
    },
    {
      shortName: '图片卡片测试',
      cardType: 'image',
      image: 'https://example.com/image.jpg',
      tags: ['测试']
    },
    {
      shortName: 'AI提示词卡片测试',
      cardType: 'ai-prompt',
      content: '生成一篇文章',
      aiConfig: { model: 'glm-4-flash' },
      tags: ['测试']
    },
    {
      shortName: '旧资产兼容性测试',
      cardType: null, // 模拟旧数据没有 cardType
      content: '旧资产内容',
      tags: ['测试']
    }
  ];
  
  let createdAssets = [];
  
  beforeAll(async () => {
    // 创建测试资产
    for (const data of testAssets) {
      const asset = await PromptAsset.create({
        userId: testUserId,
        ...data
      });
      createdAssets.push(asset);
    }
  });
  
  afterAll(async () => {
    // 清理测试数据
    for (const asset of createdAssets) {
      await asset.destroy();
    }
  });
  
  test('文字卡片类型应该保持为 text', async () => {
    const asset = createdAssets[0];
    expect(asset.cardType).toBe('text');
  });
  
  test('图片卡片类型应该保持为 image', async () => {
    const asset = createdAssets[1];
    expect(asset.cardType).toBe('image');
  });
  
  test('AI提示词卡片类型应该保持为 ai-prompt', async () => {
    const asset = createdAssets[2];
    expect(asset.cardType).toBe('ai-prompt');
  });
  
  test('旧资产没有 cardType 时应该默认为 text', async () => {
    const asset = createdAssets[3];
    // 数据库默认值为 'text'
    expect(asset.cardType).toBe('text');
  });
  
  test('查询资产时应该包含 cardType 字段', async () => {
    const assets = await PromptAsset.findAll({
      where: { userId: testUserId }
    });
    
    assets.forEach(asset => {
      expect(asset).toHaveProperty('cardType');
      expect(typeof asset.cardType).toBe('string');
    });
  });
});

console.log('✅ 资产库卡片类型保持测试已准备就绪');
console.log('运行测试: pnpm test asset-card-type-preservation.test.js');
