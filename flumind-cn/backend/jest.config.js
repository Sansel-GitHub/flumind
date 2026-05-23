module.exports = {
  // 测试环境 - 使用 node 环境避免 ES 模块问题
  testEnvironment: 'node',
  
  // 测试文件匹配模式
  testMatch: [
    '**/__tests__/**/*.js',
    '**/?(*.)+(spec|test).js'
  ],
  
  // 覆盖率收集
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/**/*.test.js',
    '!src/**/*.spec.js'
  ],
  
  // 测试超时时间（毫秒）
  testTimeout: 10000,
  
  // 详细输出
  verbose: true,
  
  // 根目录
  rootDir: '.',
  
  // 模块路径
  modulePaths: ['<rootDir>'],
  
  // 设置文件
  setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
  
  // 转换配置（如果需要）
  transform: {},
  
  // 忽略的路径
  testPathIgnorePatterns: [
    '/node_modules/',
    '/uploads/',
    '/data/'
  ]
};
