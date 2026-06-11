/**
 * 本地版认证路由
 * 自动注册/登录默认用户，无需密码
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const JWT_SECRET = process.env.JWT_SECRET || 'local-dev-' + require('crypto').randomBytes(16).toString('hex');
if (!process.env.JWT_SECRET) {
  console.warn('[Auth] ⚠️  未设置 JWT_SECRET 环境变量，使用随机临时密钥。建议在 .env 中设置固定值。');
}
const DEFAULT_EMAIL = 'local@flumind.local';
const DEFAULT_PASSWORD = 'local';

async function ensureLocalUser() {
  let user = await User.findByEmail(DEFAULT_EMAIL);
  if (!user) {
    user = await User.createUser({
      email: DEFAULT_EMAIL,
      password: DEFAULT_PASSWORD,
    });
    console.log('✅ 本地默认用户已创建');
  }
  return user;
}

// 注册（本地版：自动创建默认用户）
router.post('/register', async (req, res) => {
  try {
    const user = await ensureLocalUser();
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '365d' }
    );
    res.json({
      success: true,
      data: { accessToken: token, user: user.toSafeJSON() },
    });
  } catch (error) {
    console.error('[Auth] 注册失败:', error);
    res.status(500).json({ success: false, error: { message: error.message } });
  }
});

// 登录（本地版：直接登录默认用户）
router.post('/login', async (req, res) => {
  try {
    const user = await ensureLocalUser();
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      JWT_SECRET,
      { expiresIn: '365d' }
    );
    res.json({
      success: true,
      data: { accessToken: token, user: user.toSafeJSON() },
    });
  } catch (error) {
    console.error('[Auth] 登录失败:', error);
    res.status(500).json({ success: false, error: { message: error.message } });
  }
});

// 获取当前用户
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, error: { message: '未登录' } });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findByPk(decoded.userId);
    if (!user) {
      return res.status(401).json({ success: false, error: { message: '用户不存在' } });
    }
    res.json({ success: true, data: { user: user.toSafeJSON() } });
  } catch (error) {
    res.status(401).json({ success: false, error: { message: 'Token 无效' } });
  }
});

// 登出
router.post('/logout', (req, res) => {
  res.json({ success: true, message: '已登出' });
});

module.exports = router;
