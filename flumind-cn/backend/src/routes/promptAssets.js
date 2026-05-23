/**
 * 提示词资产路由
 */
const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middlewares/auth');
const promptAssetController = require('../controllers/promptAssetController');

// 所有接口需要 JWT 认证
router.use(authenticateToken);

router.post('/', promptAssetController.createAsset);
router.get('/', promptAssetController.getAssets);
router.put('/:id', promptAssetController.updateAsset);
router.delete('/:id', promptAssetController.deleteAsset);

module.exports = router;
