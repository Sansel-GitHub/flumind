/**
 * 分享路由
 * 处理白板分享相关的 API 端点
 */

const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const router = express.Router();

const shareController = require('../controllers/shareController');
const { authenticateToken, optionalAuth } = require('../middlewares/auth');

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
 * UUID 验证规则
 */
const uuidValidation = [
  param('boardId')
    .isUUID()
    .withMessage('无效的白板ID格式'),
  handleValidationErrors
];

/**
 * 分享令牌验证规则
 */
const tokenValidation = [
  param('token')
    .isLength({ min: 32, max: 255 })
    .withMessage('无效的分享令牌格式'),
  handleValidationErrors
];

/**
 * 创建分享验证规则
 */
const createShareValidation = [
  body('expiresInDays')
    .optional()
    .isInt({ min: 1, max: 365 })
    .withMessage('过期天数必须是 1-365 之间的整数'),
  handleValidationErrors
];

/**
 * 更新分享过期时间验证规则
 */
const updateExpiryValidation = [
  body('expiresInDays')
    .isInt({ min: 1, max: 365 })
    .withMessage('过期天数必须是 1-365 之间的整数'),
  handleValidationErrors
];

/**
 * 查询参数验证规则
 */
const queryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('页码必须是大于0的整数'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('每页数量必须在 1-100 之间'),
  handleValidationErrors
];

// ===== 公开路由（无需认证） =====

/**
 * GET /api/share/health
 * 分享服务健康检查
 */
router.get('/health', optionalAuth, (req, res) => {
  res.json({
    success: true,
    message: '分享服务运行正常',
    timestamp: new Date().toISOString(),
    user: req.user ? req.user.id : null
  });
});

/**
 * GET /api/share/:token
 * 通过分享令牌获取白板（公开访问）
 */
router.get('/:token', tokenValidation, shareController.getSharedBoard);

// ===== 受保护路由（需要认证） =====

/**
 * POST /api/share/:boardId
 * 为白板创建分享链接
 */
router.post('/:boardId', 
  authenticateToken,
  uuidValidation.concat(createShareValidation),
  shareController.createShareToken
);

/**
 * GET /api/share/:boardId/info
 * 获取白板的分享信息
 */
router.get('/:boardId/info',
  authenticateToken,
  uuidValidation,
  shareController.getBoardShareInfo
);

/**
 * DELETE /api/share/:boardId
 * 取消白板分享（撤销分享令牌）
 */
router.delete('/:boardId',
  authenticateToken,
  uuidValidation,
  shareController.revokeShareToken
);

/**
 * PUT /api/share/:boardId/expiry
 * 更新分享令牌过期时间
 */
router.put('/:boardId/expiry',
  authenticateToken,
  uuidValidation.concat(updateExpiryValidation),
  shareController.updateShareTokenExpiry
);

// ===== 用户分享管理 =====

/**
 * GET /api/share/user/shares
 * 获取用户的所有分享
 */
router.get('/user/shares',
  authenticateToken,
  queryValidation,
  shareController.getUserShares
);

module.exports = router;