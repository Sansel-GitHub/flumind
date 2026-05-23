/**
 * 认证路由
 * 处理用户认证相关的 API 端点
 */

const express = require('express');
const { body, validationResult } = require('express-validator');
const router = express.Router();

const authController = require('../controllers/authController');
const { authenticateToken } = require('../middlewares/auth');

/**
 * 输入验证中间件
 */
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: '输入验证失败',
        details: errors.array()
      }
    });
  }
  next();
}

/**
 * 用户注册验证规则
 */
const registerValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('请输入有效的邮箱地址'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('密码长度至少为 6 个字符'),
  handleValidationErrors
];

/**
 * 用户登录验证规则
 */
const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('请输入有效的邮箱地址'),
  body('password')
    .notEmpty()
    .withMessage('密码不能为空'),
  handleValidationErrors
];

/**
 * 修改密码验证规则
 */
const changePasswordValidation = [
  body('currentPassword')
    .notEmpty()
    .withMessage('当前密码不能为空'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('新密码长度至少为 6 个字符')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('新密码必须包含大小写字母和数字'),
  handleValidationErrors
];

/**
 * 更新用户信息验证规则
 */
const updateProfileValidation = [
  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('请输入有效的邮箱地址'),
  handleValidationErrors
];

// ===== 公开路由（无需认证） =====

/**
 * POST /api/auth/register
 * 用户注册
 */
router.post('/register', registerValidation, authController.register);

/**
 * POST /api/auth/login
 * 用户登录
 */
router.post('/login', loginValidation, authController.login);

/**
 * POST /api/auth/refresh
 * 刷新令牌
 */
router.post('/refresh', [
  body('refreshToken')
    .notEmpty()
    .withMessage('刷新令牌不能为空'),
  handleValidationErrors
], authController.refreshToken);

// ===== 受保护路由（需要认证） =====

/**
 * GET /api/auth/me
 * 获取当前用户信息
 */
router.get('/me', authenticateToken, authController.getCurrentUser);

/**
 * POST /api/auth/logout
 * 用户登出
 */
router.post('/logout', authenticateToken, authController.logout);

/**
 * PUT /api/auth/password
 * 修改密码
 */
router.put('/password', authenticateToken, changePasswordValidation, authController.changePassword);

/**
 * PUT /api/auth/profile
 * 更新用户信息
 */
router.put('/profile', authenticateToken, updateProfileValidation, authController.updateProfile);

// ===== 健康检查路由 =====

/**
 * GET /api/auth/health
 * 认证服务健康检查
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: '认证服务运行正常',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;