/**
 * Jest 配置 - Bugfix 测试专用
 * 不依赖数据库的纯逻辑测试
 */
module.exports = {
  // 测试环境
  testEnvironment: 'node',
  
  // 测试文件匹配模式
  testMatch: [
    '**/tests/bugfix/**/*.test.js'
  ],
  
  // 测试超时时间（毫秒）
  testTimeout: 30000,
  
  // 详细输出
  verbose: true,
  
  // 根目录
  rootDir: '.',
  
  // 模块路径
  modulePaths: ['<rootDir>'],
  
  // 不加载 setup.js（bugfix 测试不需要数据库）
  setupFilesAfterEnv: [],
  
  // 转换配置
  transform: {},
  
  // 忽略的路径
  testPathIgnorePatterns: [
    '/node_modules/',
    '/uploads/',
    '/data/'
  ]
};
