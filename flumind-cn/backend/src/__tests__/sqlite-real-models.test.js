/**
 * 测试：实际的模型文件（Board.js 等）在 SQLite 下能正确工作
 * 这是真正的端到端追踪子弹 — 用真实的模型定义 + SQLite
 */

const { Sequelize, DataTypes } = require('sequelize');

let sequelize;
let Board;
let User;

beforeAll(async () => {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  // 加载真实的 Board 模型定义
  const BoardModel = require('../models/Board');
  Board = BoardModel(sequelize);

  // 最小化 User 模型（Board 依赖 userId）
  User = sequelize.define('User', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: { type: DataTypes.STRING(255), unique: true },
  }, { tableName: 'users', underscored: true, timestamps: true });

  Board.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

test('真实 Board 模型：创建白板并读取完整数据', async () => {
  const user = await User.create({ email: 'real@flumind.local' });

  const board = await Board.create({
    userId: user.id,
    title: '真实模型测试',
    data: {
      cards: [
        { id: 'card-1', x: 100, y: 100, title: '文字卡', content: 'Hello' },
        { id: 'card-2', x: 400, y: 100, aiType: 'ai-prompt', content: '生成图片', aiStatus: 'draft' },
      ],
      connections: [{ id: 'conn-1', from: 'card-1', to: 'card-2' }],
      groups: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
  });

  const found = await Board.findByPk(board.id);
  expect(found.data.cards).toHaveLength(2);
  expect(found.data.cards[1].aiType).toBe('ai-prompt');
  expect(found.data.connections[0].from).toBe('card-1');
});

test('真实 Board 模型：updateData 实例方法正常', async () => {
  const user = await User.create({ email: 'update@flumind.local' });

  const board = await Board.create({
    userId: user.id,
    title: '更新测试',
    data: { cards: [], connections: [], groups: [] },
  });

  await board.updateData({
    cards: [{ id: 'c1', x: 0, y: 0, title: '新卡片' }],
    connections: [],
  });

  const reloaded = await Board.findByPk(board.id);
  expect(reloaded.data.cards).toHaveLength(1);
  expect(reloaded.data.cards[0].title).toBe('新卡片');
});

test('真实 Board 模型：addCard 实例方法正常', async () => {
  const user = await User.create({ email: 'addcard@flumind.local' });

  const board = await Board.create({
    userId: user.id,
    title: '添加卡片测试',
    data: { cards: [], connections: [], groups: [] },
  });

  await board.addCard({ title: '通过方法添加', content: '内容', x: 50, y: 50 });

  const reloaded = await Board.findByPk(board.id);
  expect(reloaded.data.cards).toHaveLength(1);
  expect(reloaded.data.cards[0].title).toBe('通过方法添加');
});

test('真实 Board 模型：createBoard 类方法正常', async () => {
  const user = await User.create({ email: 'classmethod@flumind.local' });

  const board = await Board.createBoard(user.id, { title: '类方法创建' });

  const found = await Board.findByPk(board.id);
  expect(found.title).toBe('类方法创建');
  expect(found.data.cards).toEqual([]);
});
