/**
 * @module ai.js
 * @description AI 功能路由
 *   1. AI 卡片执行
 *   2. AI 节点追问
 *   3. 连接关系管理
 * @入口 router
 * @核心能力 AI 功能的 HTTP 路由定义
 */

const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middlewares/auth');
const { requireAIPermission } = require('../middlewares/aiPermission');
const { checkAICredits } = require('../middlewares/credits');
const aiController = require('../controllers/aiController');
const aiExpansionController = require('../controllers/aiExpansionController');

router.use(authenticateToken);
router.use(requireAIPermission);

router.get('/scenarios', aiController.getScenarios);

router.post('/expand', checkAICredits, aiExpansionController.expandNode);
router.get('/expansion/history', aiExpansionController.getExpansionHistory);
router.get('/expansion/stats', aiExpansionController.getExpansionStats);

router.post('/cards/execute', checkAICredits, aiController.executeAICard);

router.post('/connections/validate', aiController.validateConnection);
router.post('/connections/analyze', aiController.analyzeConnections);
router.get('/connections/suggestions/:cardId', aiController.getConnectionSuggestions);
router.post('/connections/optimize', aiController.optimizeConnections);

module.exports = router;
