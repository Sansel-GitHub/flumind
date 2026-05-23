/**
 * 支付宝服务
 * 处理支付宝相关的业务逻辑
 */

const crypto = require('crypto');
const axios = require('axios');
const querystring = require('querystring');
const { alipayConfig, validateAlipayConfig, generateOrderNo } = require('../config/payment');

/**
 * 生成支付宝签名
 * @param {Object} params - 参数对象
 * @param {string} privateKey - 应用私钥
 * @returns {string} 签名
 */
function generateSign(params, privateKey) {
  // 过滤空值并排序
  const sortedParams = Object.keys(params)
    .filter(key => params[key] !== '' && params[key] !== undefined && key !== 'sign')
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');
  
  // 创建签名
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(sortedParams, 'utf8');
  
  // 格式化私钥
  const formattedPrivateKey = formatPrivateKey(privateKey);
  
  return sign.sign(formattedPrivateKey, 'base64');
}

/**
 * 验证支付宝签名
 * @param {Object} params - 参数对象
 * @param {string} publicKey - 支付宝公钥
 * @returns {boolean} 验证结果
 */
function verifySign(params, publicKey) {
  const receivedSign = params.sign;
  delete params.sign;
  delete params.sign_type;
  
  // 过滤空值并排序
  const sortedParams = Object.keys(params)
    .filter(key => params[key] !== '' && params[key] !== undefined)
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');
  
  // 验证签名
  const verify = crypto.createVerify('RSA-SHA256');
  verify.update(sortedParams, 'utf8');
  
  // 格式化公钥
  const formattedPublicKey = formatPublicKey(publicKey);
  
  return verify.verify(formattedPublicKey, receivedSign, 'base64');
}

/**
 * 格式化私钥
 * @param {string} privateKey - 私钥
 * @returns {string} 格式化后的私钥
 */
function formatPrivateKey(privateKey) {
  if (privateKey.includes('-----BEGIN')) {
    return privateKey;
  }
  
  return `-----BEGIN RSA PRIVATE KEY-----\n${privateKey.match(/.{1,64}/g).join('\n')}\n-----END RSA PRIVATE KEY-----`;
}

/**
 * 格式化公钥
 * @param {string} publicKey - 公钥
 * @returns {string} 格式化后的公钥
 */
function formatPublicKey(publicKey) {
  if (publicKey.includes('-----BEGIN')) {
    return publicKey;
  }
  
  return `-----BEGIN PUBLIC KEY-----\n${publicKey.match(/.{1,64}/g).join('\n')}\n-----END PUBLIC KEY-----`;
}

/**
 * 创建支付宝统一收单交易页面接口
 * @param {Object} orderData - 订单数据
 * @returns {Promise<Object>} 支付结果
 */
async function createPagePay(orderData) {
  try {
    // 验证配置
    validateAlipayConfig();
    
    const {
      outTradeNo,
      subject,
      totalAmount,
      body,
      timeoutExpress,
      passbackParams
    } = orderData;
    
    // 构建业务参数
    const bizContent = {
      out_trade_no: outTradeNo || generateOrderNo('AP'),
      product_code: 'FAST_INSTANT_TRADE_PAY',
      subject: subject || '会员充值',
      total_amount: totalAmount,
      body: body || '会员充值服务'
    };
    
    // 添加可选参数
    if (timeoutExpress) bizContent.timeout_express = timeoutExpress;
    if (passbackParams) bizContent.passback_params = passbackParams;
    
    // 构建请求参数
    const params = {
      app_id: alipayConfig.appId,
      method: 'alipay.trade.page.pay',
      charset: alipayConfig.charset,
      sign_type: alipayConfig.signType,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      version: alipayConfig.version,
      notify_url: alipayConfig.notifyUrl,
      return_url: alipayConfig.returnUrl,
      biz_content: JSON.stringify(bizContent)
    };
    
    // 生成签名
    params.sign = generateSign(params, alipayConfig.privateKey);
    
    console.log('支付宝支付请求参数:', params);
    
    // 构建支付URL
    const payUrl = `${alipayConfig.gatewayUrl}?${querystring.stringify(params)}`;
    
    return {
      success: true,
      data: {
        payUrl,
        outTradeNo: bizContent.out_trade_no,
        totalAmount: bizContent.total_amount
      }
    };
    
  } catch (error) {
    console.error('支付宝统一下单失败:', error);
    
    return {
      success: false,
      error: {
        code: 'ALIPAY_ERROR',
        message: error.message || '支付宝下单失败'
      }
    };
  }
}

/**
 * 查询支付宝订单
 * @param {string} outTradeNo - 商户订单号
 * @returns {Promise<Object>} 查询结果
 */
async function queryOrder(outTradeNo) {
  try {
    // 验证配置
    validateAlipayConfig();
    
    // 构建业务参数
    const bizContent = {
      out_trade_no: outTradeNo
    };
    
    // 构建请求参数
    const params = {
      app_id: alipayConfig.appId,
      method: 'alipay.trade.query',
      charset: alipayConfig.charset,
      sign_type: alipayConfig.signType,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      version: alipayConfig.version,
      biz_content: JSON.stringify(bizContent)
    };
    
    // 生成签名
    params.sign = generateSign(params, alipayConfig.privateKey);
    
    // 发送请求
    const response = await axios.post(alipayConfig.gatewayUrl, querystring.stringify(params), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000
    });
    
    // 解析响应
    const result = JSON.parse(response.data);
    const tradeQueryResponse = result.alipay_trade_query_response;
    
    console.log('支付宝查询响应:', tradeQueryResponse);
    
    // 检查返回状态
    if (tradeQueryResponse.code !== '10000') {
      throw new Error(`支付宝查询失败: ${tradeQueryResponse.msg} - ${tradeQueryResponse.sub_msg}`);
    }
    
    return {
      success: true,
      data: {
        tradeStatus: tradeQueryResponse.trade_status,
        outTradeNo: tradeQueryResponse.out_trade_no,
        tradeNo: tradeQueryResponse.trade_no,
        totalAmount: tradeQueryResponse.total_amount,
        gmtPayment: tradeQueryResponse.gmt_payment
      }
    };
    
  } catch (error) {
    console.error('支付宝订单查询失败:', error);
    
    return {
      success: false,
      error: {
        code: 'ALIPAY_QUERY_ERROR',
        message: error.message || '支付宝订单查询失败'
      }
    };
  }
}

/**
 * 关闭支付宝订单
 * @param {string} outTradeNo - 商户订单号
 * @returns {Promise<Object>} 关闭结果
 */
async function closeOrder(outTradeNo) {
  try {
    // 验证配置
    validateAlipayConfig();
    
    // 构建业务参数
    const bizContent = {
      out_trade_no: outTradeNo
    };
    
    // 构建请求参数
    const params = {
      app_id: alipayConfig.appId,
      method: 'alipay.trade.close',
      charset: alipayConfig.charset,
      sign_type: alipayConfig.signType,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      version: alipayConfig.version,
      biz_content: JSON.stringify(bizContent)
    };
    
    // 生成签名
    params.sign = generateSign(params, alipayConfig.privateKey);
    
    // 发送请求
    const response = await axios.post(alipayConfig.gatewayUrl, querystring.stringify(params), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000
    });
    
    // 解析响应
    const result = JSON.parse(response.data);
    const tradeCloseResponse = result.alipay_trade_close_response;
    
    // 检查返回状态
    if (tradeCloseResponse.code !== '10000') {
      throw new Error(`支付宝关闭订单失败: ${tradeCloseResponse.msg} - ${tradeCloseResponse.sub_msg}`);
    }
    
    return {
      success: true,
      data: {
        outTradeNo: tradeCloseResponse.out_trade_no,
        tradeNo: tradeCloseResponse.trade_no
      }
    };
    
  } catch (error) {
    console.error('支付宝关闭订单失败:', error);
    
    return {
      success: false,
      error: {
        code: 'ALIPAY_CLOSE_ERROR',
        message: error.message || '支付宝关闭订单失败'
      }
    };
  }
}

/**
 * 处理支付宝回调通知
 * @param {Object} params - 回调参数
 * @returns {Promise<Object>} 处理结果
 */
async function handleNotify(params) {
  try {
    console.log('支付宝回调通知:', params);
    
    // 验证签名
    const paramsCopy = { ...params };
    if (!verifySign(paramsCopy, alipayConfig.alipayPublicKey)) {
      throw new Error('支付宝回调签名验证失败');
    }
    
    // 检查交易状态
    if (params.trade_status !== 'TRADE_SUCCESS' && params.trade_status !== 'TRADE_FINISHED') {
      throw new Error(`支付宝交易状态异常: ${params.trade_status}`);
    }
    
    return {
      success: true,
      data: {
        outTradeNo: params.out_trade_no,
        tradeNo: params.trade_no,
        totalAmount: params.total_amount,
        gmtPayment: params.gmt_payment,
        passbackParams: params.passback_params
      }
    };
    
  } catch (error) {
    console.error('支付宝回调处理失败:', error);
    
    return {
      success: false,
      error: {
        code: 'ALIPAY_NOTIFY_ERROR',
        message: error.message || '支付宝回调处理失败'
      }
    };
  }
}

/**
 * 生成支付宝回调响应
 * @param {boolean} success - 处理是否成功
 * @returns {string} 响应字符串
 */
function generateNotifyResponse(success = true) {
  return success ? 'success' : 'failure';
}

module.exports = {
  createPagePay,
  queryOrder,
  closeOrder,
  handleNotify,
  generateNotifyResponse,
  generateSign,
  verifySign
};