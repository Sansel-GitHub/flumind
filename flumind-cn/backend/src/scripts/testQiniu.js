/**
 * 七牛云服务测试脚本
 * 用于验证七牛云配置和基本功能
 */

require('dotenv').config();

const qiniuStorage = require('../services/qiniuStorage');
const { qiniuConfig, isQiniuEnabled, formatFileSize } = require('../config/qiniu');

async function testQiniuService() {
  console.log('========================================');
  console.log('七牛云存储服务测试');
  console.log('========================================\n');

  // 1. 检查配置
  console.log('1. 检查七牛云配置...');
  console.log('   Access Key:', qiniuConfig.accessKey ? '✅ 已配置' : '❌ 未配置');
  console.log('   Secret Key:', qiniuConfig.secretKey ? '✅ 已配置' : '❌ 未配置');
  console.log('   Bucket:', qiniuConfig.bucket || '❌ 未配置');
  console.log('   CDN Domain:', qiniuConfig.cdnDomain || '❌ 未配置');
  console.log('   Zone:', qiniuConfig.zone || '❌ 未配置');
  console.log('   服务状态:', isQiniuEnabled() ? '✅ 已启用' : '❌ 未启用');
  console.log('');

  if (!isQiniuEnabled()) {
    console.log('❌ 七牛云服务未启用，请检查环境变量配置');
    return;
  }

  // 2. 测试生成上传凭证
  console.log('2. 测试生成上传凭证...');
  try {
    const testUserId = 'test-user-123';
    const tokenData = qiniuStorage.generateUploadToken(testUserId, { filename: 'test.jpg' });
    
    if (tokenData) {
      console.log('   ✅ 上传凭证生成成功');
      console.log('   Token 长度:', tokenData.token.length, '字符');
      console.log('   文件 Key:', tokenData.key);
      console.log('   上传地址:', tokenData.uploadUrl);
      console.log('   过期时间:', tokenData.expires, '秒');
    } else {
      console.log('   ❌ 上传凭证生成失败');
    }
  } catch (error) {
    console.log('   ❌ 上传凭证生成错误:', error.message);
  }
  console.log('');

  // 3. 测试 CDN URL 生成
  console.log('3. 测试 CDN URL 生成...');
  try {
    const testKey = 'users/test-user-123/1234567890_abc123.jpg';
    const cdnUrl = qiniuStorage.generateCdnUrl(testKey);
    
    console.log('   ✅ CDN URL 生成成功');
    console.log('   文件 Key:', testKey);
    console.log('   CDN URL:', cdnUrl);
  } catch (error) {
    console.log('   ❌ CDN URL 生成错误:', error.message);
  }
  console.log('');

  // 4. 测试获取上传地址
  console.log('4. 测试获取上传地址...');
  try {
    const uploadUrl = qiniuStorage.getUploadUrl();
    console.log('   ✅ 上传地址:', uploadUrl);
  } catch (error) {
    console.log('   ❌ 获取上传地址错误:', error.message);
  }
  console.log('');

  // 5. 测试文件 Key 生成
  console.log('5. 测试文件 Key 生成...');
  try {
    const testUserId = 'user-456';
    const key1 = qiniuStorage.generateFileKey(testUserId, 'photo.png');
    const key2 = qiniuStorage.generateFileKey(testUserId, 'image.jpeg');
    const key3 = qiniuStorage.generateFileKey(testUserId);
    
    console.log('   ✅ 文件 Key 生成成功');
    console.log('   Key 1 (png):', key1);
    console.log('   Key 2 (jpeg):', key2);
    console.log('   Key 3 (默认):', key3);
  } catch (error) {
    console.log('   ❌ 文件 Key 生成错误:', error.message);
  }
  console.log('');

  // 6. 测试从 URL 提取 Key
  console.log('6. 测试从 URL 提取 Key...');
  try {
    const testUrl = `${qiniuConfig.cdnDomain}/users/test/1234567890_abc.jpg`;
    const extractedKey = qiniuStorage.extractKeyFromUrl(testUrl);
    
    console.log('   ✅ Key 提取成功');
    console.log('   原始 URL:', testUrl);
    console.log('   提取的 Key:', extractedKey);
  } catch (error) {
    console.log('   ❌ Key 提取错误:', error.message);
  }
  console.log('');

  // 7. 测试存储配额配置
  console.log('7. 存储配额配置...');
  const { storageQuotaConfig } = require('../config/qiniu');
  console.log('   免费用户配额:', formatFileSize(storageQuotaConfig.freeUserQuota));
  console.log('   会员用户配额:', formatFileSize(storageQuotaConfig.premiumUserQuota));
  console.log('   警告阈值:', storageQuotaConfig.warningThreshold + '%');
  console.log('');

  console.log('========================================');
  console.log('测试完成！');
  console.log('========================================');
}

// 运行测试
testQiniuService().catch(console.error);
