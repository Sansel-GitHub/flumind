/**
 * 追踪子弹测试：SQLite 初始化 + Board CRUD
 * 验证：用 SQLite 方言启动 Sequelize，能创建 Board 表并正确存取数据
 */

const { Sequelize, DataTypes } = require('sequelize');

let sequelize;
let Board;

beforeAll(async () => {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  // 最小化 Board 模型定义 — 只包含核心字段，验证 SQLite 兼容性
  Board = sequelize.define('Board', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: '未命名白板',
    },
    data: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: { cards: [], connections: [] },
    },
    isAIBoard: {
      type: DataTypes.SMALLINT,
      defaultValue: 0,
      field: 'is_ai_board',
    },
  }, {
    tableName: 'boards',
    underscored: true,
    timestamps: true,
  });

  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

test('创建白板并读取，UUID 主键和 JSON 数据正确存取', async () => {
  const userId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  const created = await Board.create({
    userId,
    title: '测试白板',
    data: {
      cards: [{ id: 'card-1', x: 100, y: 200, title: '卡片1' }],
      connections: [{ id: 'conn-1', from: 'card-1', to: 'card-2' }],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
  });

  // UUID 主键已自动生成
  expect(created.id).toBeTruthy();
  expect(typeof created.id).toBe('string');

  // JSON 数据完整存取
  expect(created.data.cards).toHaveLength(1);
  expect(created.data.cards[0].title).toBe('卡片1');
  expect(created.data.connections).toHaveLength(1);
  expect(created.data.viewport.zoom).toBe(1);
});

test('更新白板 JSON 数据后重新读取，数据一致', async () => {
  const userId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  const board = await Board.create({
    userId,
    title: '更新测试',
    data: { cards: [], connections: [] },
  });

  // 模拟 Board.updateData 行为：修改 JSON 字段后标记 changed
  board.data = {
    ...board.data,
    cards: [{ id: 'c1', x: 50, y: 50 }],
  };
  board.changed('data', true);
  await board.save();

  // 重新从数据库读取
  const reloaded = await Board.findByPk(board.id);
  expect(reloaded.data.cards).toHaveLength(1);
  expect(reloaded.data.cards[0].id).toBe('c1');
});

test('按 userId 查询白板列表', async () => {
  const userA = '11111111-aaaa-bbbb-cccc-dddddddddddd';
  const userB = '22222222-aaaa-bbbb-cccc-dddddddddddd';

  await Board.create({ userId: userA, title: 'A的白板1', data: { cards: [], connections: [] } });
  await Board.create({ userId: userA, title: 'A的白板2', data: { cards: [], connections: [] } });
  await Board.create({ userId: userB, title: 'B的白板1', data: { cards: [], connections: [] } });

  const userABoards = await Board.findAll({ where: { userId: userA } });
  expect(userABoards).toHaveLength(2);

  const userBBoards = await Board.findAll({ where: { userId: userB } });
  expect(userBBoards).toHaveLength(1);
});

test('删除白板', async () => {
  const userId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  const board = await Board.create({
    userId,
    title: '待删除',
    data: { cards: [], connections: [] },
  });

  await board.destroy();

  const found = await Board.findByPk(board.id);
  expect(found).toBeNull();
});
