/**
 * 提示词资产控制器
 * 处理提示词资产的增删改查
 */
const { PromptAsset } = require('../models');
const { Op } = require('sequelize');

/**
 * 创建提示词资产
 */
async function createAsset(req, res) {
  try {
    const { short_name, tags, content, image, image_urls, ai_config, source_board_id, source_card_id, card_type } = req.body;

    // 校验简称
    if (!short_name || !short_name.trim()) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_SHORT_NAME', message: '资产简称不能为空' }
      });
    }

    const asset = await PromptAsset.create({
      userId: req.user.id,
      shortName: short_name.trim(),
      tags: tags || [],
      content: content || null,
      image: image || null,
      imageUrls: image_urls || null,
      aiConfig: ai_config || null,
      sourceBoardId: source_board_id || null,
      sourceCardId: source_card_id || null,
      cardType: card_type || 'text'
    });

    return res.status(201).json({
      success: true,
      message: '资产创建成功',
      data: { asset }
    });
  } catch (error) {
    console.error('[PromptAsset] 创建失败:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: '创建资产失败' }
    });
  }
}


/**
 * 查询提示词资产列表
 */
async function getAssets(req, res) {
  try {
    const { search, tag } = req.query;
    const where = { userId: req.user.id };

    // 关键词搜索（模糊匹配 short_name 和 content）
    if (search && search.trim()) {
      const keyword = `%${search.trim()}%`;
      where[Op.or] = [
        { shortName: { [Op.iLike]: keyword } },
        { content: { [Op.iLike]: keyword } }
      ];
    }

    // 标签筛选
    if (tag && tag.trim()) {
      where.tags = { [Op.contains]: [tag.trim()] };
    }

    const assets = await PromptAsset.findAll({
      where,
      order: [['created_at', 'DESC']]
    });

    return res.json({
      success: true,
      data: { assets }
    });
  } catch (error) {
    console.error('[PromptAsset] 查询失败:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: '查询资产失败' }
    });
  }
}

/**
 * 更新提示词资产
 */
async function updateAsset(req, res) {
  try {
    const asset = await PromptAsset.findByPk(req.params.id);
    if (!asset) {
      return res.status(404).json({
        success: false,
        error: { code: 'ASSET_NOT_FOUND', message: '资产不存在' }
      });
    }
    if (asset.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: '无权操作此资产' }
      });
    }

    const { short_name, tags, content } = req.body;
    if (short_name !== undefined) {
      if (!short_name || !short_name.trim()) {
        return res.status(400).json({
          success: false,
          error: { code: 'MISSING_SHORT_NAME', message: '资产简称不能为空' }
        });
      }
      asset.shortName = short_name.trim();
    }
    if (tags !== undefined) asset.tags = tags;
    if (content !== undefined) asset.content = content;

    await asset.save();

    return res.json({
      success: true,
      message: '资产更新成功',
      data: { asset }
    });
  } catch (error) {
    console.error('[PromptAsset] 更新失败:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: '更新资产失败' }
    });
  }
}

/**
 * 删除提示词资产
 */
async function deleteAsset(req, res) {
  try {
    const asset = await PromptAsset.findByPk(req.params.id);
    if (!asset) {
      return res.status(404).json({
        success: false,
        error: { code: 'ASSET_NOT_FOUND', message: '资产不存在' }
      });
    }
    if (asset.userId !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: '无权操作此资产' }
      });
    }

    await asset.destroy();

    return res.json({
      success: true,
      message: '资产删除成功'
    });
  } catch (error) {
    console.error('[PromptAsset] 删除失败:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: '删除资产失败' }
    });
  }
}

module.exports = { createAsset, getAssets, updateAsset, deleteAsset };
