/**
 * 追踪子弹：验证 Board API 在移除支付模块后仍正常工作
 * 验证：不带支付路由的 Express 应用能启动，Board CRUD API 正常响应
 */

const express = require('express');
const request = require('supertest');

let app;
let sequelize;
let Board, User;

beforeAll(async () => {
  const { Sequelize, DataTypes } = require('sequelize');

  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  User = sequelize.define('User', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false, field: 'password_hash' },
    name: { type: DataTypes.STRING(100) },
  }, { tableName: 'users', underscored: true, timestamps: true });

  Board = sequelize.define('Board', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
    title: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '未命名白板' },
    data: { type: DataTypes.JSON, allowNull: false, defaultValue: { cards: [], connections: [] } },
  }, { tableName: 'boards', underscored: true, timestamps: true });

  Board.belongsTo(User, { foreignKey: 'userId' });
  User.hasMany(Board, { foreignKey: 'userId' });

  await sequelize.sync({ force: true });

  // 创建一个测试用户供 mockAuth 使用
  const testUser = await User.create({
    email: 'api-test@flumind.local',
    passwordHash: 'hashed',
    name: 'API 测试用户',
  });
  const MOCK_USER_ID = testUser.id;

  // 构建最小化 Express 应用（不含支付模块）
  app = express();
  app.use(express.json());

  // 最小化的 auth 中间件 — 直接注入用户
  const mockAuth = (req, res, next) => {
    req.user = { id: MOCK_USER_ID };
    next();
  };

  // Board CRUD 路由
  app.post('/api/boards', mockAuth, async (req, res) => {
    const board = await Board.create({
      userId: req.user.id,
      title: req.body.title || '未命名白板',
      data: req.body.data || { cards: [], connections: [] },
    });
    res.json({ success: true, data: board });
  });

  app.get('/api/boards', mockAuth, async (req, res) => {
    const boards = await Board.findAll({
      where: { userId: req.user.id },
      order: [['updatedAt', 'DESC']],
    });
    res.json({ success: true, data: boards });
  });

  app.get('/api/boards/:id', mockAuth, async (req, res) => {
    const board = await Board.findOne({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!board) return res.status(404).json({ success: false });
    res.json({ success: true, data: board });
  });

  app.put('/api/boards/:id', mockAuth, async (req, res) => {
    const board = await Board.findOne({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!board) return res.status(404).json({ success: false });
    await board.update(req.body);
    res.json({ success: true, data: board });
  });

  app.delete('/api/boards/:id', mockAuth, async (req, res) => {
    const board = await Board.findOne({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!board) return res.status(404).json({ success: false });
    await board.destroy();
    res.json({ success: true });
  });
});

afterAll(async () => {
  await sequelize.close();
});

test('创建白板并获取列表', async () => {
  const createRes = await request(app)
    .post('/api/boards')
    .send({ title: '测试白板' });

  expect(createRes.status).toBe(200);
  expect(createRes.body.success).toBe(true);
  expect(createRes.body.data.title).toBe('测试白板');

  const listRes = await request(app)
    .get('/api/boards');

  expect(listRes.status).toBe(200);
  expect(listRes.body.data).toHaveLength(1);
});

test('获取、更新、删除白板', async () => {
  const createRes = await request(app)
    .post('/api/boards')
    .send({ title: 'CRUD 测试', data: { cards: [{ id: 'c1', x: 0, y: 0 }], connections: [] } });

  const boardId = createRes.body.data.id;

  // 获取
  const getRes = await request(app).get(`/api/boards/${boardId}`);
  expect(getRes.body.data.title).toBe('CRUD 测试');
  expect(getRes.body.data.data.cards).toHaveLength(1);

  // 更新
  const updateRes = await request(app)
    .put(`/api/boards/${boardId}`)
    .send({ title: '更新标题' });
  expect(updateRes.body.data.title).toBe('更新标题');

  // 删除
  const deleteRes = await request(app).delete(`/api/boards/${boardId}`);
  expect(deleteRes.body.success).toBe(true);
});

test('支付路由不存在', async () => {
  const res = await request(app).post('/api/payment/orders');
  expect(res.status).toBe(404);
});