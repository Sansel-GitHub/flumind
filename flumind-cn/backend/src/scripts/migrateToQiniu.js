#!/usr/bin/env node

/**
 * 本地图片迁移到七牛云脚本
 * 
 * 功能：
 * - 扫描本地 uploads 目录
 * - 上传文件到七牛云
 * - 更新数据库中的图片 URL
 * - 支持增量迁移（跳过已迁移的文件）
 * 
 * 使用方法：
 * node src/scripts/migrateToQiniu.js [--dry-run] [--force]
 * 
 * 参数：
 * --dry-run  只扫描不执行迁移
 * --force    强制重新迁移所有文件
 */

require('dotenv').config();

const fs = require('fs').promises;
const path = require('path');
const qiniu = require('qiniu');
const { qiniuConfig, isQiniuEnabled, getZone } = require('../config/qiniu');
const { initializeDatabase, Board, User } = require('../models');

// 命令行参数
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isForce = args.includes('--force');

// 上传目录
const UPLOADS_DIR = path.join(__dirname, '../../uploads');

// 迁移状态记录文件
const MIGRATION_STATE_FILE = path.join(__dirname, '../../data/migration-state.json');

// 七牛云配置
let mac = null;
let config = null;
let formUploader = null;
let putExtra = null;

/**
 * 初始化七牛云 SDK
 */
function initQiniuSDK() {
  if (!isQiniuEnabled()) {
    console.error('❌ 七牛云配置不完整，无法执行迁移');
    console.log('请确保以下环境变量已配置：');
    console.log('  - QINIU_ACCESS_KEY');
    console.log('  - QINIU_SECRET_KEY');
    console.log('  - QINIU_BUCKET');
    console.log('  - QINIU_CDN_DOMAIN');
    process.exit(1);
  }

  mac = new qiniu.auth.digest.Mac(qiniuConfig.accessKey, qiniuConfig.secretKey);
  config = new qiniu.conf.Config();
  
  // 设置存储区域
  const zoneMap = {
    'z0': qiniu.zone.Zone_z0,
    'z1': qiniu.zone.Zone_z1,
    'z2': qiniu.zone.Zone_z2,
    'na0': qiniu.zone.Zone_na0,
    'as0': qiniu.zone.Zone_as0
  };
  config.zone = zoneMap[getZone()] || qiniu.zone.Zone_z2;
  
  formUploader = new qiniu.form_up.FormUploader(config);
  putExtra = new qiniu.form_up.PutExtra();
  
  console.log('✅ 七牛云 SDK 初始化成功');
  console.log(`   Bucket: ${qiniuConfig.bucket}`);
  console.log(`   Zone: ${getZone()}`);
}

/**
 * 加载迁移状态
 */
async function loadMigrationState() {
  try {
    const data = await fs.readFile(MIGRATION_STATE_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    return { migratedFiles: {}, lastRun: null };
  }
}

/**
 * 保存迁移状态
 */
async function saveMigrationState(state) {
  const dir = path.dirname(MIGRATION_STATE_FILE);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(MIGRATION_STATE_FILE, JSON.stringify(state, null, 2));
}

/**
 * 扫描本地上传目录
 */
async function scanLocalFiles() {
  try {
    const files = await fs.readdir(UPLOADS_DIR);
    const imageFiles = files.filter(file => {
      const ext = path.extname(file).toLowerCase();
      return ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext);
    });
    
    console.log(`📁 扫描到 ${imageFiles.length} 个图片文件`);
    return imageFiles;
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log('📁 uploads 目录不存在，无需迁移');
      return [];
    }
    throw error;
  }
}

/**
 * 上传单个文件到七牛云
 */
async function uploadFileToQiniu(localFilename) {
  const localPath = path.join(UPLOADS_DIR, localFilename);
  
  // 生成七牛云 Key（保持原文件名，添加 legacy/ 前缀）
  const key = `legacy/${localFilename}`;
  
  // 生成上传凭证
  const putPolicy = new qiniu.rs.PutPolicy({
    scope: `${qiniuConfig.bucket}:${key}`
  });
  const uploadToken = putPolicy.uploadToken(mac);
  
  return new Promise((resolve, reject) => {
    formUploader.putFile(uploadToken, key, localPath, putExtra, (err, body, info) => {
      if (err) {
        reject(err);
        return;
      }
      
      if (info.statusCode === 200) {
        const cdnUrl = `${qiniuConfig.cdnDomain}/${key}`;
        resolve({ success: true, key, cdnUrl, hash: body.hash });
      } else {
        reject(new Error(`上传失败: HTTP ${info.statusCode}`));
      }
    });
  });
}

/**
 * 更新数据库中的图片 URL
 */
async function updateDatabaseUrls(urlMapping) {
  let updatedCount = 0;
  
  // 获取所有白板
  const boards = await Board.findAll();
  
  for (const board of boards) {
    let data = board.data;
    let modified = false;
    
    if (data && data.cards) {
      for (const card of data.cards) {
        if (card.image) {
          // 检查是否是本地 URL
          const localUrlMatch = card.image.match(/\/api\/upload\/files\/([^?]+)/);
          if (localUrlMatch) {
            const filename = localUrlMatch[1];
            if (urlMapping[filename]) {
              card.image = urlMapping[filename];
              modified = true;
            }
          }
        }
      }
    }
    
    if (modified) {
      await board.update({ data });
      updatedCount++;
    }
  }
  
  return updatedCount;
}

/**
 * 获取文件大小
 */
async function getFileSize(filePath) {
  const stats = await fs.stat(filePath);
  return stats.size;
}

/**
 * 格式化文件大小
 */
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + units[i];
}

/**
 * 主迁移函数
 */
async function migrate() {
  console.log('');
  console.log('🚀 开始本地图片迁移到七牛云');
  console.log('================================');
  
  if (isDryRun) {
    console.log('⚠️  DRY RUN 模式：只扫描不执行迁移');
  }
  if (isForce) {
    console.log('⚠️  FORCE 模式：强制重新迁移所有文件');
  }
  console.log('');
  
  // 初始化
  initQiniuSDK();
  await initializeDatabase();
  
  // 加载迁移状态
  const state = isForce ? { migratedFiles: {}, lastRun: null } : await loadMigrationState();
  
  // 扫描本地文件
  const localFiles = await scanLocalFiles();
  
  if (localFiles.length === 0) {
    console.log('✅ 没有需要迁移的文件');
    return;
  }
  
  // 过滤已迁移的文件
  const filesToMigrate = localFiles.filter(file => !state.migratedFiles[file]);
  const skippedCount = localFiles.length - filesToMigrate.length;
  
  if (skippedCount > 0) {
    console.log(`⏭️  跳过 ${skippedCount} 个已迁移的文件`);
  }
  
  if (filesToMigrate.length === 0) {
    console.log('✅ 所有文件已迁移完成');
    return;
  }
  
  console.log(`📤 准备迁移 ${filesToMigrate.length} 个文件`);
  console.log('');
  
  // 统计
  let successCount = 0;
  let failCount = 0;
  let totalSize = 0;
  const urlMapping = {};
  
  // 逐个迁移
  for (let i = 0; i < filesToMigrate.length; i++) {
    const filename = filesToMigrate[i];
    const localPath = path.join(UPLOADS_DIR, filename);
    
    try {
      const fileSize = await getFileSize(localPath);
      totalSize += fileSize;
      
      process.stdout.write(`[${i + 1}/${filesToMigrate.length}] ${filename} (${formatSize(fileSize)})... `);
      
      if (isDryRun) {
        console.log('✓ (dry run)');
        successCount++;
        continue;
      }
      
      const result = await uploadFileToQiniu(filename);
      
      // 记录 URL 映射
      urlMapping[filename] = result.cdnUrl;
      
      // 更新迁移状态
      state.migratedFiles[filename] = {
        key: result.key,
        cdnUrl: result.cdnUrl,
        hash: result.hash,
        migratedAt: new Date().toISOString()
      };
      
      console.log('✓');
      successCount++;
      
    } catch (error) {
      console.log(`✗ ${error.message}`);
      failCount++;
    }
  }
  
  // 更新数据库
  if (!isDryRun && Object.keys(urlMapping).length > 0) {
    console.log('');
    console.log('📝 更新数据库中的图片 URL...');
    const updatedBoards = await updateDatabaseUrls(urlMapping);
    console.log(`   更新了 ${updatedBoards} 个白板`);
  }
  
  // 保存迁移状态
  if (!isDryRun) {
    state.lastRun = new Date().toISOString();
    await saveMigrationState(state);
  }
  
  // 输出统计
  console.log('');
  console.log('================================');
  console.log('📊 迁移统计：');
  console.log(`   成功: ${successCount}`);
  console.log(`   失败: ${failCount}`);
  console.log(`   跳过: ${skippedCount}`);
  console.log(`   总大小: ${formatSize(totalSize)}`);
  console.log('');
  
  if (failCount > 0) {
    console.log('⚠️  部分文件迁移失败，请检查错误信息后重新运行');
    process.exit(1);
  } else {
    console.log('✅ 迁移完成！');
  }
}

// 执行迁移
migrate().catch(error => {
  console.error('❌ 迁移失败:', error);
  process.exit(1);
});
