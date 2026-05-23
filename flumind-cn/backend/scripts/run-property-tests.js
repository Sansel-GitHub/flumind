#!/usr/bin/env node

/**
 * 运行基于属性的测试脚本
 * 用于执行 Dify API 集成的属性测试
 */

const { execSync } = require('child_process');
const path = require('path');

console.log('🧪 开始运行 Dify API 集成属性测试...\n');

try {
  // 运行属性测试
  const testCommand = 'pnpm test src/tests/properties/difyApiIntegration.test.js --verbose';
  
  console.log(`执行命令: ${testCommand}\n`);
  
  const output = execSync(testCommand, {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
    encoding: 'utf8'
  });
  
  console.log('\n✅ 所有属性测试通过！');
  console.log('\n📊 测试覆盖的属性：');
  console.log('  - 属性 3: Dify API 集成正确性');
  console.log('  - 属性 3.2: 重试机制正确性');
  console.log('  - 属性 3.3: 健康检查正确性');
  console.log('  - 属性 3.4: 连接测试正确性');
  
} catch (error) {
  console.error('\n❌ 属性测试失败：');
  console.error(error.message);
  process.exit(1);
}