/**
 * 支付路由
 * 处理支付相关的 API 端点
 */

const express = require('express');
const { authenticateToken, createUserRateLimit } = require('../middlewares/auth');
const {
  getPlans,
  createOrder,
  queryOrder,
  cancelOrder,
  wechatNotify,
  alipayNotify,
  getUserOrders
} = require('../controllers/paymentController');

const router = express.Router();

// 创建支付相关的速率限制
const paymentRateLimit = createUserRateLimit(20, 15 * 60 * 1000); // 15分钟内最多20次请求

/**
 * @route GET /api/payment/plans
 * @desc 获取支付套餐列表
 * @access Public
 */
router.get('/plans', getPlans);

/**
 * @route POST /api/payment/orders
 * @desc 创建支付订单
 * @access Private
 */
router.post('/orders',
  authenticateToken,
  paymentRateLimit,
  createOrder
);

/**
 * @route GET /api/payment/orders/:orderNo
 * @desc 查询订单状态
 * @access Private
 */
router.get('/orders/:orderNo',
  authenticateToken,
  queryOrder
);

/**
 * @route POST /api/payment/orders/:orderNo/cancel
 * @desc 取消订单
 * @access Private
 */
router.post('/orders/:orderNo/cancel',
  authenticateToken,
  paymentRateLimit,
  cancelOrder
);

/**
 * @route GET /api/payment/orders
 * @desc 获取用户订单列表
 * @access Private
 */
router.get('/orders',
  authenticateToken,
  getUserOrders
);

/**
 * @route POST /api/payment/wechat/notify
 * @desc 微信支付回调通知
 * @access Public (No Auth Required)
 */
router.post('/wechat/notify', 
  express.raw({ type: 'application/xml' }), // 微信支付回调是XML格式
  wechatNotify
);

/**
 * @route POST /api/payment/alipay/notify
 * @desc 支付宝回调通知
 * @access Public (No Auth Required)
 */
router.post('/alipay/notify',
  express.urlencoded({ extended: true }), // 支付宝回调是表单格式
  alipayNotify
);

module.exports = router;