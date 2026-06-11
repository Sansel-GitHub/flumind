/**
 * 白板路由
 * 处理白板相关的 API 端点
 */

const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const router = express.Router();

const boardController = require('../controllers/boardController');
const { authenticateToken, requireOwnership } = require('../middlewares/auth');
const { Board } = require('../models');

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
  param('id')
    .isUUID()
    .withMessage('无效的白板ID格式'),
  handleValidationErrors
];

/**
 * 创建白板验证规则
 */
const createBoardValidation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage('白板标题长度必须在 1-255 个字符之间'),
  body('data')
    .optional()
    .isObject()
    .withMessage('白板数据必须是有效的对象'),
  body('data.cards')
    .optional()
    .isArray()
    .withMessage('卡片数据必须是数组'),
  body('data.connections')
    .optional()
    .isArray()
    .withMessage('连接数据必须是数组'),
  body('data.groups')
    .optional()
    .isArray()
    .withMessage('分组数据必须是数组'),
  handleValidationErrors
];

/**
 * 更新白板验证规则
 */
const updateBoardValidation = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage('白板标题长度必须在 1-255 个字符之间'),
  body('data')
    .optional()
    .isObject()
    .withMessage('白板数据必须是有效的对象'),
  body('data.cards')
    .optional()
    .isArray()
    .withMessage('卡片数据必须是数组'),
  body('data.connections')
    .optional()
    .isArray()
    .withMessage('连接数据必须是数组'),
  body('data.groups')
    .optional()
    .isArray()
    .withMessage('分组数据必须是数组'),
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
  query('search')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('搜索关键词长度不能超过100个字符'),
  handleValidationErrors
];

/**
 * 批量删除验证规则
 */
const batchDeleteValidation = [
  body('boardIds')
    .isArray({ min: 1, max: 50 })
    .withMessage('白板ID列表必须是包含1-50个元素的数组'),
  body('boardIds.*')
    .isUUID()
    .withMessage('白板ID格式无效'),
  handleValidationErrors
];

// ===== 所有路由都需要认证 =====
router.use(authenticateToken);

// ===== 白板 CRUD 操作 =====

/**
 * POST /api/boards
 * 创建新白板
 */
router.post('/', createBoardValidation, boardController.createBoard);

/**
 * GET /api/boards
 * 获取用户的所有白板（支持分页和搜索）
 */
router.get('/', queryValidation, boardController.getBoards);

/**
 * GET /api/boards/health
 * 白板服务健康检查
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: '白板服务运行正常',
    timestamp: new Date().toISOString(),
    user: req.user ? req.user.id : null
  });
});

/**
 * GET /api/boards/stats
 * 获取白板统计信息
 */
router.get('/stats', boardController.getBoardStats);

/**
 * GET /api/boards/:id
 * 获取特定白板
 */
router.get('/:id', uuidValidation, boardController.getBoard);

/**
 * PUT /api/boards/:id
 * 更新白板
 */
router.put('/:id', 
  uuidValidation.concat(updateBoardValidation), 
  boardController.updateBoard
);

/**
 * DELETE /api/boards/batch
 * 批量删除白板
 */
router.delete('/batch', batchDeleteValidation, boardController.deleteBoardsBatch);

/**
 * DELETE /api/boards/:id
 * 删除白板
 */
router.delete('/:id', uuidValidation, boardController.deleteBoard);

/**
 * POST /api/boards/:id/duplicate
 * 复制白板
 */
router.post('/:id/duplicate', uuidValidation, boardController.duplicateBoard);

module.exports = router;