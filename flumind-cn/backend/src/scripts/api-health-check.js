/**
 * API 端点健康检查脚本
 * 测试所有关键 API 端点的功能
 */

require('dotenv').config();
const axios = require('axios');

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3002';
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60));
}

const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  errors: []
};

let authToken = null;
let testUserId = null;
let testBoardId = null;

async function runApiTest(name, testFn) {
  testResults.total++;
  try {
    await testFn();
    testResults.passed++;
    log(`✅ ${name}`, 'green');
    return true;
  } catch (error) {
    testResults.failed++;
    testResults.errors.push({ name, error: error.message });
    log(`❌ ${name}: ${error.message}`, 'red');
    return false;
  }
}

async function checkBasicHealth() {
  logSection('1. 基础健康检查');

  await runApiTest('服务器健康检查端点', async () => {
    const response = await axios.get(`${BASE_URL}/health`);
    if (response.status !== 200 || !response.data.success) {
      throw new Error('健康检查失败');
    }
    log(`  版本: ${response.data.version}`, 'cyan');
  });
}

async function checkAuthEndpoints() {
  logSection('2. 认证功能测试');

  const testEmail = `test_${Date.now()}@example.com`;
  const testPassword = 'Test123456!';

  await runApiTest('用户注册', async () => {
    const response = await axios.post(`${BASE_URL}/api/auth/register`, {
      email: testEmail,
      password: testPassword,
      username: 'TestUser'
    });
    
    if (response.status !== 201 || !response.data.success) {
      throw new Error('注册失败');
    }
    
    authToken = response.data.data.token;
    testUserId = response.data.data.user.id;
    log(`  用户 ID: ${testUserId}`, 'cyan');
  });

  await runApiTest('用户登录', async () => {
    const response = await axios.post(`${BASE_URL}/api/auth/login`, {
      email: testEmail,
      password: testPassword
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('登录失败');
    }
    
    authToken = response.data.data.token;
  });

  await runApiTest('获取当前用户信息', async () => {
    const response = await axios.get(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取用户信息失败');
    }
    
    if (response.data.data.email !== testEmail) {
      throw new Error('用户信息不匹配');
    }
  });
}

async function checkBoardEndpoints() {
  logSection('3. 画板功能测试');

  await runApiTest('创建画板', async () => {
    const response = await axios.post(
      `${BASE_URL}/api/boards`,
      {
        title: '测试画板',
        content: { nodes: [], edges: [] },
        is_public: false
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    if (response.status !== 201 || !response.data.success) {
      throw new Error('创建画板失败');
    }
    
    testBoardId = response.data.data.id;
    log(`  画板 ID: ${testBoardId}`, 'cyan');
  });

  await runApiTest('获取画板列表', async () => {
    const response = await axios.get(`${BASE_URL}/api/boards`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取画板列表失败');
    }
    
    if (!Array.isArray(response.data.data)) {
      throw new Error('返回数据格式错误');
    }
    
    log(`  画板数量: ${response.data.data.length}`, 'cyan');
  });

  await runApiTest('获取单个画板', async () => {
    const response = await axios.get(`${BASE_URL}/api/boards/${testBoardId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取画板失败');
    }
    
    if (response.data.data.id !== testBoardId) {
      throw new Error('画板 ID 不匹配');
    }
  });

  await runApiTest('更新画板', async () => {
    const response = await axios.put(
      `${BASE_URL}/api/boards/${testBoardId}`,
      {
        title: '更新后的画板',
        content: { nodes: [{ id: '1', type: 'text' }], edges: [] }
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('更新画板失败');
    }
    
    if (response.data.data.title !== '更新后的画板') {
      throw new Error('画板标题未更新');
    }
  });

  await runApiTest('画板 JSON 内容验证', async () => {
    const response = await axios.get(`${BASE_URL}/api/boards/${testBoardId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const content = response.data.data.content;
    if (typeof content === 'string') {
      throw new Error('content 应该是对象，不是字符串');
    }
    
    if (!content.nodes || !Array.isArray(content.nodes)) {
      throw new Error('content.nodes 格式错误');
    }
  });
}

async function checkAIEndpoints() {
  logSection('4. AI 功能测试');

  await runApiTest('获取 AI 提示词配置列表', async () => {
    const response = await axios.get(`${BASE_URL}/api/ai/prompts`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取 AI 配置失败');
    }
    
    log(`  配置数量: ${response.data.data.length}`, 'cyan');
  });
}

async function checkOtherEndpoints() {
  logSection('5. 其他功能测试');

  await runApiTest('获取用户积分', async () => {
    const response = await axios.get(`${BASE_URL}/api/credits/balance`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取积分失败');
    }
    
    log(`  当前积分: ${response.data.data.credits}`, 'cyan');
  });

  await runApiTest('获取积分交易记录', async () => {
    const response = await axios.get(`${BASE_URL}/api/credits/transactions`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取交易记录失败');
    }
  });

  await runApiTest('提交反馈', async () => {
    const testEmail = `test_${Date.now()}@example.com`;
    const response = await axios.post(
      `${BASE_URL}/api/feedback`,
      {
        type: 'bug',
        content: 'API 测试反馈',
        contact: testEmail
      },
      { headers: { Authorization: `Bearer ${authToken}` } }
    );
    
    if (response.status !== 201 || !response.data.success) {
      throw new Error('提交反馈失败');
    }
  });
}

async function checkDataIsolation() {
  logSection('6. 数据隔离测试');

  const testEmail2 = `test2_${Date.now()}@example.com`;
  let authToken2 = null;

  await runApiTest('创建第二个测试用户', async () => {
    const response = await axios.post(`${BASE_URL}/api/auth/register`, {
      email: testEmail2,
      password: 'Test123456!',
      username: 'TestUser2'
    });
    
    if (response.status !== 201 || !response.data.success) {
      throw new Error('注册失败');
    }
    
    authToken2 = response.data.data.token;
  });

  await runApiTest('用户数据隔离验证', async () => {
    const response = await axios.get(`${BASE_URL}/api/boards`, {
      headers: { Authorization: `Bearer ${authToken2}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('获取画板列表失败');
    }
    
    const boards = response.data.data;
    const hasUser1Board = boards.some(b => b.id === testBoardId);
    
    if (hasUser1Board) {
      throw new Error('数据隔离失败：用户2能看到用户1的画板');
    }
  });
}

async function cleanup() {
  logSection('7. 清理测试数据');

  await runApiTest('删除测试画板', async () => {
    const response = await axios.delete(`${BASE_URL}/api/boards/${testBoardId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    if (response.status !== 200 || !response.data.success) {
      throw new Error('删除画板失败');
    }
  });

  log('  注意：测试用户未删除，请手动清理数据库', 'yellow');
}

async function main() {
  console.log('\n');
  log('╔════════════════════════════════════════════════════════════╗', 'cyan');
  log('║     API 端点健康检查                                        ║', 'cyan');
  log('║     API Endpoints Health Check                             ║', 'cyan');
  log('╚════════════════════════════════════════════════════════════╝', 'cyan');
  log(`\n测试目标: ${BASE_URL}\n`, 'cyan');
  
  const startTime = Date.now();
  
  try {
    await checkBasicHealth();
    await checkAuthEndpoints();
    await checkBoardEndpoints();
    await checkAIEndpoints();
    await checkOtherEndpoints();
    await checkDataIsolation();
    await cleanup();
    
  } catch (error) {
    log(`\n严重错误: ${error.message}`, 'red');
    console.error(error);
  }
  
  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  
  logSection('测试结果汇总');
  console.log(`总测试数: ${testResults.total}`);
  log(`通过: ${testResults.passed}`, 'green');
  if (testResults.failed > 0) {
    log(`失败: ${testResults.failed}`, 'red');
  }
  console.log(`耗时: ${duration}秒\n`);
  
  if (testResults.errors.length > 0) {
    logSection('错误详情');
    testResults.errors.forEach((err, index) => {
      console.log(`${index + 1}. ${err.name}`);
      log(`   ${err.error}`, 'red');
    });
    console.log('');
  }
  
  if (testResults.failed === 0) {
    log('🎉 所有 API 测试通过！', 'green');
    process.exit(0);
  } else {
    log(`❌ 发现 ${testResults.failed} 个 API 问题！`, 'red');
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error('API 健康检查执行失败:', error);
    process.exit(1);
  });
}

module.exports = { main };
