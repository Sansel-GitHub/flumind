/**
 * Express 应用主文件
 * 配置中间件、路由和错误处理
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const { ensureUploadDir } = require('./services/fileStorage');

// 导入路由
const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/boards');
const shareRoutes = require('./routes/share');
const uploadRoutes = require('./routes/upload');
const paymentRoutes = require('./routes/payment');
const adminRoutes = require('./routes/admin');
const inviteRoutes = require('./routes/invite');
const feedbackRoutes = require('./routes/feedback');
const referralRoutes = require('./routes/referral');
const adminReferralRoutes = require('./routes/adminReferral');
const aiRoutes = require('./routes/ai');
const memberRoutes = require('./routes/member');
const creditsRoutes = require('./routes/credits');
const storageRoutes = require('./routes/storage');

// 创建 Express 应用
const app = express();

// 信任代理（用于部署在反向代理后面）
app.set('trust proxy', 1);

// 安全中间件
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS 配置
const allowedOrigins = [
  'http://localhost:8888',
  'http://localhost:8080',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:5176',
  'http://localhost:5177',
  'http://localhost:3000',
  'http://dev.flumind.cn',
  'https://dev.flumind.cn',
  'http://flumind.cn',
  'https://flumind.cn',
  process.env.CORS_ORIGIN
].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// 请求日志
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('combined'));
}

// 解析请求体
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Flumind 后端服务运行正常',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0'
  });
});

// API 路由
app.use('/api/auth', authRoutes);
app.use('/api/boards', boardRoutes);
app.use('/api/share', shareRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/invite', inviteRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/referral', referralRoutes);
app.use('/api/admin/referral', adminReferralRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/ai/context', require('./routes/aiContext'));
app.use('/api/member', memberRoutes);
app.use('/api/credits', creditsRoutes);
app.use('/api/storage', storageRoutes);
app.use('/api/prompt-assets', require('./routes/promptAssets'));

// 静态文件服务（上传的文件）
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 404 处理
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `路径 ${req.originalUrl} 不存在`
    }
  });
});

// AI 错误处理中间件（在全局错误处理之前）
const { aiErrorHandler } = require('./middlewares/aiErrorHandler');
app.use(aiErrorHandler);

// 全局错误处理中间件
app.use((error, req, res, next) => {
  console.error('全局错误处理:', error);

  // Sequelize 验证错误
  if (error.name === 'SequelizeValidationError') {
    const validationErrors = error.errors.map(err => ({
      field: err.path,
      message: err.message,
      value: err.value
    }));

    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: '数据验证失败',
        details: validationErrors
      }
    });
  }

  // Sequelize 唯一约束错误
  if (error.name === 'SequelizeUniqueConstraintError') {
    const field = error.errors[0]?.path || 'unknown';
    return res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_ERROR',
        message: `${field} 已存在`,
        field
      }
    });
  }

  // Sequelize 外键约束错误
  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'FOREIGN_KEY_ERROR',
        message: '关联数据不存在'
      }
    });
  }

  // JWT 错误
  if (error.name === 'JsonWebTokenError') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: '无效的认证令牌'
      }
    });
  }

  if (error.name === 'TokenExpiredError') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'TOKEN_EXPIRED',
        message: '认证令牌已过期'
      }
    });
  }

  // 语法错误（JSON 解析等）
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: '请求数据格式错误'
      }
    });
  }

  // 默认服务器错误
  const statusCode = error.statusCode || error.status || 500;
  const message = process.env.NODE_ENV === 'production' 
    ? '服务器内部错误' 
    : error.message || '未知错误';

  res.status(statusCode).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message,
      ...(process.env.NODE_ENV !== 'production' && { stack: error.stack })
    }
  });
});

// 初始化应用
async function initializeApp() {
  try {
    // 确保上传目录存在
    await ensureUploadDir();
    console.log('✅ 应用初始化完成');
  } catch (error) {
    console.error('❌ 应用初始化失败:', error);
    throw error;
  }
}

module.exports = { app, initializeApp };