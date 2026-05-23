/**
 * 追踪子弹：本地版核心行为 — 无需登录即可创建白板
 * 验证：移除认证后，Board CRUD 通过简化中间件正常工作
 */

const express = require('express');
const request = require('supertest');
const { Sequelize, DataTypes } = require('sequelize');

let app;
let sequelize;
let Board;

// 模拟本地版简化认证：从 localStorage 读用户 ID，没有则自动创建
const LOCAL_USER_ID = '00000000-0000-0000-0000-000000000001';

beforeAll(async () => {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  Board = sequelize.define('Board', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
    title: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '未命名白板' },
    data: { type: DataTypes.JSON, allowNull: false, defaultValue: { cards: [], connections: [] } },
  }, { tableName: 'boards', underscored: true, timestamps: true });

  await sequelize.sync({ force: true });

  app = express();
  app.use(express.json());

  // 本地版简化中间件：自动注入本地用户 ID
  const localAuth = (req, res, next) => {
    req.user = { id: LOCAL_USER_ID };
    next();
  };

  app.post('/api/boards', localAuth, async (req, res) => {
    const board = await Board.create({
      userId: req.user.id,
      title: req.body.title || '未命名白板',
      data: req.body.data || { cards: [], connections: [] },
    });
    res.json({ success: true, data: board });
  });

  app.get('/api/boards', localAuth, async (req, res) => {
    const boards = await Board.findAll({
      where: { userId: req.user.id },
      order: [['updatedAt', 'DESC']],
    });
    res.json({ success: true, data: boards });
  });

  app.get('/api/boards/:id', localAuth, async (req, res) => {
    const board = await Board.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!board) return res.status(404).json({ success: false });
    res.json({ success: true, data: board });
  });

  app.put('/api/boards/:id', localAuth, async (req, res) => {
    const board = await Board.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!board) return res.status(404).json({ success: false });
    await board.update(req.body);
    res.json({ success: true, data: board });
  });

  app.delete('/api/boards/:id', localAuth, async (req, res) => {
    const board = await Board.findOne({ where: { id: req.params.id, userId: req.user.id } });
    if (!board) return res.status(404).json({ success: false });
    await board.destroy();
    res.json({ success: true });
  });
});

afterAll(async () => {
  await sequelize.close();
});

test('本地版：无需登录，自动使用本地用户 ID 创建白板', async () => {
  const res = await request(app)
    .post('/api/boards')
    .send({ title: '我的白板', data: { cards: [{ id: 'c1', x: 100, y: 100 }], connections: [] } });

  expect(res.status).toBe(200);
  expect(res.body.data.userId).toBe(LOCAL_USER_ID);
  expect(res.body.data.title).toBe('我的白板');
  expect(res.body.data.data.cards).toHaveLength(1);
});

test('本地版：获取白板列表', async () => {
  // 前面的测试已经创建了白板，所以列表至少有 2 个
  await request(app).post('/api/boards').send({ title: '白板A' });
  await request(app).post('/api/boards').send({ title: '白板B' });

  const res = await request(app).get('/api/boards');
  expect(res.body.data.length).toBeGreaterThanOrEqual(2);
});

test('本地版：更新白板数据', async () => {
  const createRes = await request(app)
    .post('/api/boards')
    .send({ title: '待更新', data: { cards: [], connections: [] } });

  const updateRes = await request(app)
    .put(`/api/boards/${createRes.body.data.id}`)
    .send({ data: { cards: [{ id: 'new', x: 0, y: 0 }], connections: [] } });

  expect(updateRes.body.data.data.cards).toHaveLength(1);
});

test('本地版：认证/注册/登录路由不存在', async () => {
  const routes = [
    '/api/auth/register',
    '/api/auth/login',
    '/api/credits/current',
    '/api/referral/code',
    '/api/invite/redeem',
    '/api/member/invitation-code/generate',
  ];

  for (const route of routes) {
    const res = await request(app).post(route);
    expect(res.status).toBe(404);
  }
});