/**
 * 支付配置
 * 微信支付和支付宝的配置信息
 */

require('dotenv').config();

// 微信支付配置
const wechatPayConfig = {
  // 应用ID
  appId: process.env.WECHAT_APP_ID || '',
  
  // 商户号
  mchId: process.env.WECHAT_MCH_ID || '',
  
  // API密钥
  apiKey: process.env.WECHAT_API_KEY || '',
  
  // API证书路径（用于退款等操作）
  certPath: process.env.WECHAT_CERT_PATH || '',
  keyPath: process.env.WECHAT_KEY_PATH || '',
  
  // 回调地址
  notifyUrl: process.env.WECHAT_NOTIFY_URL || 'http://localhost:3001/api/payment/wechat/notify',
  
  // 支付类型
  tradeType: 'NATIVE', // 扫码支付
  
  // 货币类型
  feeType: 'CNY',
  
  // API地址
  apiUrl: {
    unifiedOrder: 'https://api.mch.weixin.qq.com/pay/unifiedorder',
    orderQuery: 'https://api.mch.weixin.qq.com/pay/orderquery',
    closeOrder: 'https://api.mch.weixin.qq.com/pay/closeorder',
    refund: 'https://api.mch.weixin.qq.com/secapi/pay/refund',
    refundQuery: 'https://api.mch.weixin.qq.com/pay/refundquery'
  }
};

// 支付宝配置
const alipayConfig = {
  // 应用ID
  appId: process.env.ALIPAY_APP_ID || '',
  
  // 应用私钥
  privateKey: process.env.ALIPAY_PRIVATE_KEY || '',
  
  // 支付宝公钥
  alipayPublicKey: process.env.ALIPAY_PUBLIC_KEY || '',
  
  // 网关地址
  gatewayUrl: process.env.ALIPAY_GATEWAY_URL || 'https://openapi.alipay.com/gateway.do',
  
  // 回调地址
  notifyUrl: process.env.ALIPAY_NOTIFY_URL || 'http://localhost:3001/api/payment/alipay/notify',
  returnUrl: process.env.ALIPAY_RETURN_URL || 'http://localhost:3000/payment/success',
  
  // 签名类型
  signType: 'RSA2',
  
  // 字符集
  charset: 'utf-8',
  
  // 版本
  version: '1.0',
  
  // 数据格式
  format: 'JSON'
};

// 支付相关常量
const PAYMENT_CONSTANTS = {
  // 支付状态
  STATUS: {
    PENDING: 'pending',     // 待支付
    PAID: 'success',        // 已支付 (与Payment模型保持一致)
    SUCCESS: 'success',     // 已支付 (别名)
    FAILED: 'failed',       // 支付失败
    CANCELLED: 'cancelled', // 已取消
    REFUNDED: 'refunded',   // 已退款
    EXPIRED: 'expired'      // 已过期
  },
  
  // 支付方式
  METHOD: {
    WECHAT: 'wechat',
    ALIPAY: 'alipay'
  },
  
  // 订单超时时间（分钟）
  ORDER_TIMEOUT: 30,
  
  // 会员套餐
  PLANS: {
    MONTHLY: {
      id: 'monthly',
      name: '月度会员',
      price: 1900, // 分为单位，19.00元
      duration: 30, // 天数
      description: '30天会员权限'
    },
    QUARTERLY: {
      id: 'quarterly',
      name: '季度会员',
      price: 4900, // 分为单位，49.00元
      duration: 90, // 天数
      description: '90天会员权限，更优惠'
    },
    YEARLY: {
      id: 'yearly',
      name: '年度会员',
      price: 15900, // 分为单位，159.00元
      duration: 365, // 天数
      description: '365天会员权限，最优惠'
    }
  }
};

/**
 * 验证微信支付配置
 */
function validateWechatConfig() {
  const required = ['appId', 'mchId', 'apiKey'];
  const missing = required.filter(key => !wechatPayConfig[key]);
  
  if (missing.length > 0) {
    throw new Error(`微信支付配置缺失: ${missing.join(', ')}`);
  }
  
  return true;
}

/**
 * 验证支付宝配置
 */
function validateAlipayConfig() {
  const required = ['appId', 'privateKey', 'alipayPublicKey'];
  const missing = required.filter(key => !alipayConfig[key]);
  
  if (missing.length > 0) {
    throw new Error(`支付宝配置缺失: ${missing.join(', ')}`);
  }
  
  return true;
}

/**
 * 获取会员套餐信息
 * @param {string} planId - 套餐ID
 * @returns {Object} 套餐信息
 */
function getPlan(planId) {
  const plan = PAYMENT_CONSTANTS.PLANS[planId.toUpperCase()];
  if (!plan) {
    throw new Error(`无效的套餐ID: ${planId}`);
  }
  return plan;
}

/**
 * 格式化金额（元转分）
 * @param {number} yuan - 元
 * @returns {number} 分
 */
function yuanToFen(yuan) {
  return Math.round(yuan * 100);
}

/**
 * 格式化金额（分转元）
 * @param {number} fen - 分
 * @returns {number} 元
 */
function fenToYuan(fen) {
  return Math.round(fen) / 100;
}

/**
 * 生成订单号
 * @param {string} prefix - 前缀
 * @returns {string} 订单号
 */
function generateOrderNo(prefix = 'FL') {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}${timestamp}${random}`;
}

module.exports = {
  wechatPayConfig,
  alipayConfig,
  PAYMENT_CONSTANTS,
  validateWechatConfig,
  validateAlipayConfig,
  getPlan,
  yuanToFen,
  fenToYuan,
  generateOrderNo
};