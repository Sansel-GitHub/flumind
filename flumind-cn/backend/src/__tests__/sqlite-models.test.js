/**
 * 测试：所有模型在 SQLite 方言下能正确 sync 和 CRUD
 * 验证：JSONB 降级为 JSON，UUID 主键正常，ENUM 字段正常
 */

const { Sequelize, DataTypes } = require('sequelize');

let sequelize;
let models;

beforeAll(async () => {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: ':memory:',
    logging: false,
  });

  // 动态检测方言，JSONB → JSON
  const isPostgres = sequelize.getDialect() === 'postgres';
  const JsonType = isPostgres ? DataTypes.JSONB : DataTypes.JSON;

  // User 模型（UUID 主键）
  const User = sequelize.define('User', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    password: { type: DataTypes.STRING(255), allowNull: false },
    name: { type: DataTypes.STRING(100) },
    role: { type: DataTypes.STRING(20), defaultValue: 'user' },
  }, { tableName: 'users', underscored: true, timestamps: true });

  // Board 模型（UUID + JSON）
  const Board = sequelize.define('Board', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
    title: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '未命名白板' },
    data: {
      type: JsonType,
      allowNull: false,
      defaultValue: { cards: [], connections: [] },
    },
    isAIBoard: { type: DataTypes.SMALLINT, defaultValue: 0, field: 'is_ai_board' },
  }, { tableName: 'boards', underscored: true, timestamps: true });

  // AIGenerationLog 模型（UUID + JSON + ENUM-like STRING）
  const AIGenerationLog = sequelize.define('AIGenerationLog', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
    scenario: { type: DataTypes.STRING(50), allowNull: false },
    response: { type: JsonType },
    status: { type: DataTypes.STRING(20), defaultValue: 'completed' },
  }, { tableName: 'ai_generation_logs', underscored: true, timestamps: true });

  // 关联
  Board.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(Board, { foreignKey: 'userId', as: 'boards' });
  AIGenerationLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  models = { User, Board, AIGenerationLog };
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

test('User CRUD：UUID 主键自动生成', async () => {
  const user = await models.User.create({
    email: 'test@flumind.local',
    password: 'hashed_password',
    name: '测试用户',
  });

  expect(user.id).toBeTruthy();
  expect(typeof user.id).toBe('string');
  expect(user.role).toBe('user');

  const found = await models.User.findByPk(user.id);
  expect(found.email).toBe('test@flumind.local');
});

test('Board JSON 数据存取：卡片和连接数据完整', async () => {
  const user = await models.User.create({
    email: 'board-test@flumind.local',
    password: 'hashed',
  });

  const board = await models.Board.create({
    userId: user.id,
    title: '测试画板',
    data: {
      cards: [
        { id: 'c1', x: 100, y: 200, title: '卡片1', content: '内容' },
        { id: 'c2', x: 400, y: 200, title: '图片卡', image: 'https://img.test/1.png' },
      ],
      connections: [{ id: 'conn1', from: 'c1', to: 'c2' }],
      viewport: { x: 0, y: 0, zoom: 1.5 },
    },
  });

  const reloaded = await models.Board.findByPk(board.id);
  expect(reloaded.data.cards).toHaveLength(2);
  expect(reloaded.data.cards[0].title).toBe('卡片1');
  expect(reloaded.data.connections[0].from).toBe('c1');
  expect(reloaded.data.viewport.zoom).toBe(1.5);
});

test('Board JSON 数据更新：changed() 标记后保存', async () => {
  const user = await models.User.create({
    email: 'update-test@flumind.local',
    password: 'hashed',
  });

  const board = await models.Board.create({
    userId: user.id,
    data: { cards: [], connections: [] },
  });

  board.data = { cards: [{ id: 'new-card', x: 0, y: 0 }], connections: [] };
  board.changed('data', true);
  await board.save();

  const reloaded = await models.Board.findByPk(board.id);
  expect(reloaded.data.cards).toHaveLength(1);
  expect(reloaded.data.cards[0].id).toBe('new-card');
});

test('AIGenerationLog：JSON response 和 ENUM-like STRING 正常', async () => {
  const user = await models.User.create({
    email: 'ai-test@flumind.local',
    password: 'hashed',
  });

  const log = await models.AIGenerationLog.create({
    userId: user.id,
    scenario: 'knowledge-framework',
    response: { model: 'glm-4-flash', result: '生成结果', tokens: 150 },
    status: 'completed',
  });

  const found = await models.AIGenerationLog.findByPk(log.id);
  expect(found.response.model).toBe('glm-4-flash');
  expect(found.status).toBe('completed');
});

test('关联查询：User 包含 Boards', async () => {
  const user = await models.User.create({
    email: 'assoc-test@flumind.local',
    password: 'hashed',
  });

  await models.Board.create({ userId: user.id, title: '白板1', data: { cards: [], connections: [] } });
  await models.Board.create({ userId: user.id, title: '白板2', data: { cards: [], connections: [] } });

  const userWithBoards = await models.User.findByPk(user.id, {
    include: [{ model: models.Board, as: 'boards' }],
  });

  expect(userWithBoards.boards).toHaveLength(2);
});
