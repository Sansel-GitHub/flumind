/**
 * 七牛云实际上传测试脚本
 * 测试完整的上传流程
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const qiniu = require('qiniu');
const qiniuStorage = require('../services/qiniuStorage');
const { qiniuConfig, isQiniuEnabled } = require('../config/qiniu');

async function testActualUpload() {
  console.log('========================================');
  console.log('七牛云实际上传测试');
  console.log('========================================\n');

  if (!isQiniuEnabled()) {
    console.log('❌ 七牛云服务未启用');
    return;
  }

  // 创建测试图片（1x1 像素的 PNG）
  const testImagePath = path.join(__dirname, 'test-image.png');
  
  // 1x1 透明 PNG 的 base64
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const pngBuffer = Buffer.from(pngBase64, 'base64');
  
  fs.writeFileSync(testImagePath, pngBuffer);
  console.log('1. 创建测试图片:', testImagePath);
  console.log('   文件大小:', pngBuffer.length, '字节\n');

  try {
    // 2. 生成上传凭证
    console.log('2. 生成上传凭证...');
    const testUserId = 'test-upload-user';
    const tokenData = qiniuStorage.generateUploadToken(testUserId, { filename: 'test-image.png' });
    
    if (!tokenData) {
      console.log('   ❌ 生成上传凭证失败');
      return;
    }
    
    console.log('   ✅ 上传凭证生成成功');
    console.log('   文件 Key:', tokenData.key);
    console.log('');

    // 3. 上传文件到七牛云
    console.log('3. 上传文件到七牛云...');
    
    const formUploader = new qiniu.form_up.FormUploader(new qiniu.conf.Config({
      zone: qiniu.zone[`Zone_${qiniuConfig.zone}`] || qiniu.zone.Zone_z2
    }));
    const putExtra = new qiniu.form_up.PutExtra();
    
    const uploadResult = await new Promise((resolve, reject) => {
      formUploader.putFile(
        tokenData.token,
        tokenData.key,
        testImagePath,
        putExtra,
        (err, body, info) => {
          if (err) {
            reject(err);
          } else {
            resolve({ body, info });
          }
        }
      );
    });

    if (uploadResult.info.statusCode === 200) {
      console.log('   ✅ 文件上传成功！');
      console.log('   响应状态:', uploadResult.info.statusCode);
      console.log('   文件 Hash:', uploadResult.body.hash);
      console.log('   文件 Key:', uploadResult.body.key);
      
      // 4. 生成 CDN URL
      const cdnUrl = qiniuStorage.generateCdnUrl(uploadResult.body.key);
      console.log('   CDN URL:', cdnUrl);
      console.log('');

      // 5. 验证文件是否可访问
      console.log('4. 验证文件可访问性...');
      const https = require('http'); // 使用 http 因为 CDN 域名是 http
      
      await new Promise((resolve) => {
        https.get(cdnUrl, (res) => {
          if (res.statusCode === 200) {
            console.log('   ✅ 文件可以正常访问');
            console.log('   Content-Type:', res.headers['content-type']);
            console.log('   Content-Length:', res.headers['content-length'], '字节');
          } else {
            console.log('   ⚠️ 文件访问状态:', res.statusCode);
          }
          resolve();
        }).on('error', (err) => {
          console.log('   ❌ 访问文件失败:', err.message);
          resolve();
        });
      });
      console.log('');

      // 6. 删除测试文件
      console.log('5. 清理测试文件...');
      const deleteResult = await qiniuStorage.deleteFile(uploadResult.body.key);
      
      if (deleteResult.success) {
        console.log('   ✅ 七牛云文件删除成功');
      } else {
        console.log('   ⚠️ 七牛云文件删除失败:', deleteResult.error);
      }
    } else {
      console.log('   ❌ 文件上传失败');
      console.log('   响应状态:', uploadResult.info.statusCode);
      console.log('   响应内容:', uploadResult.body);
    }

  } catch (error) {
    console.log('❌ 测试过程中发生错误:', error.message);
    console.log(error.stack);
  } finally {
    // 清理本地测试文件
    if (fs.existsSync(testImagePath)) {
      fs.unlinkSync(testImagePath);
      console.log('\n6. 本地测试文件已清理');
    }
  }

  console.log('\n========================================');
  console.log('上传测试完成！');
  console.log('========================================');
}

// 运行测试
testActualUpload().catch(console.error);
