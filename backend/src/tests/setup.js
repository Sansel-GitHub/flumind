/**
 * 测试环境设置
 */

const { sequelize } = require('../models');

// 设置测试环境变量
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.DIFY_API_KEY = 'test-dify-api-key';
process.env.DIFY_API_URL = 'http://localhost:8000/v1';
process.env.DIFY_TIMEOUT = '30000';

// 全局测试设置
beforeAll(async () => {
  // 确保数据库连接
  try {
    await sequelize.authenticate();
    console.log('数据库连接成功');
  } catch (error) {
    console.error('数据库连接失败:', error);
    throw error;
  }
});

// 全局测试清理
afterAll(async () => {
  // 关闭数据库连接
  await sequelize.close();
});

// 设置测试超时
jest.setTimeout(30000);

// 模拟 console 方法以减少测试输出噪音
global.console = {
  ...console,
  // 保留 error 和 warn，但静默 log 和 info
  log: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
  warn: console.warn,
  error: console.error,
};