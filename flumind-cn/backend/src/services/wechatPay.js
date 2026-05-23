/**
 * 微信支付服务
 * 处理微信支付相关的业务逻辑
 */

const crypto = require('crypto');
const axios = require('axios');
const xml2js = require('xml2js');
const { wechatPayConfig, validateWechatConfig, generateOrderNo } = require('../config/payment');

/**
 * 生成微信支付签名
 * @param {Object} params - 参数对象
 * @param {string} apiKey - API密钥
 * @returns {string} 签名
 */
function generateSign(params, apiKey) {
  // 过滤空值并排序
  const sortedParams = Object.keys(params)
    .filter(key => params[key] !== '' && params[key] !== undefined && key !== 'sign')
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');
  
  // 添加API密钥
  const stringSignTemp = `${sortedParams}&key=${apiKey}`;
  
  // MD5签名
  return crypto.createHash('md5').update(stringSignTemp, 'utf8').digest('hex').toUpperCase();
}

/**
 * 验证微信支付签名
 * @param {Object} params - 参数对象
 * @param {string} apiKey - API密钥
 * @returns {boolean} 验证结果
 */
function verifySign(params, apiKey) {
  const receivedSign = params.sign;
  const calculatedSign = generateSign(params, apiKey);
  return receivedSign === calculatedSign;
}

/**
 * 对象转XML
 * @param {Object} obj - 对象
 * @returns {string} XML字符串
 */
function objectToXml(obj) {
  const builder = new xml2js.Builder({
    rootName: 'xml',
    cdata: true,
    headless: true
  });
  return builder.buildObject(obj);
}

/**
 * XML转对象
 * @param {string} xml - XML字符串
 * @returns {Promise<Object>} 对象
 */
async function xmlToObject(xml) {
  const parser = new xml2js.Parser({
    explicitArray: false,
    ignoreAttrs: true
  });
  
  try {
    const result = await parser.parseStringPromise(xml);
    return result.xml;
  } catch (error) {
    throw new Error(`XML解析失败: ${error.message}`);
  }
}

/**
 * 生成随机字符串
 * @param {number} length - 长度
 * @returns {string} 随机字符串
 */
function generateNonceStr(length = 32) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * 创建微信支付统一下单
 * @param {Object} orderData - 订单数据
 * @returns {Promise<Object>} 支付结果
 */
async function createUnifiedOrder(orderData) {
  try {
    // 验证配置
    validateWechatConfig();
    
    const {
      outTradeNo,
      body,
      totalFee,
      spbillCreateIp,
      timeStart,
      timeExpire,
      attach
    } = orderData;
    
    // 构建请求参数
    const params = {
      appid: wechatPayConfig.appId,
      mch_id: wechatPayConfig.mchId,
      nonce_str: generateNonceStr(),
      body: body || '会员充值',
      out_trade_no: outTradeNo || generateOrderNo('WX'),
      total_fee: totalFee,
      spbill_create_ip: spbillCreateIp || '127.0.0.1',
      notify_url: wechatPayConfig.notifyUrl,
      trade_type: wechatPayConfig.tradeType,
      fee_type: wechatPayConfig.feeType
    };
    
    // 添加可选参数
    if (timeStart) params.time_start = timeStart;
    if (timeExpire) params.time_expire = timeExpire;
    if (attach) params.attach = attach;
    
    // 生成签名
    params.sign = generateSign(params, wechatPayConfig.apiKey);
    
    // 转换为XML
    const xmlData = objectToXml(params);
    
    console.log('微信支付请求参数:', params);
    
    // 发送请求
    const response = await axios.post(wechatPayConfig.apiUrl.unifiedOrder, xmlData, {
      headers: {
        'Content-Type': 'application/xml'
      },
      timeout: 10000
    });
    
    // 解析响应
    const result = await xmlToObject(response.data);
    
    console.log('微信支付响应:', result);
    
    // 验证响应签名
    if (!verifySign(result, wechatPayConfig.apiKey)) {
      throw new Error('微信支付响应签名验证失败');
    }
    
    // 检查返回状态
    if (result.return_code !== 'SUCCESS') {
      throw new Error(`微信支付请求失败: ${result.return_msg}`);
    }
    
    if (result.result_code !== 'SUCCESS') {
      throw new Error(`微信支付下单失败: ${result.err_code} - ${result.err_code_des}`);
    }
    
    return {
      success: true,
      data: {
        prepayId: result.prepay_id,
        codeUrl: result.code_url,
        outTradeNo: result.out_trade_no,
        tradeType: result.trade_type
      }
    };
    
  } catch (error) {
    console.error('微信支付统一下单失败:', error);
    
    return {
      success: false,
      error: {
        code: 'WECHAT_PAY_ERROR',
        message: error.message || '微信支付下单失败'
      }
    };
  }
}

/**
 * 查询微信支付订单
 * @param {string} outTradeNo - 商户订单号
 * @returns {Promise<Object>} 查询结果
 */
async function queryOrder(outTradeNo) {
  try {
    // 验证配置
    validateWechatConfig();
    
    // 构建请求参数
    const params = {
      appid: wechatPayConfig.appId,
      mch_id: wechatPayConfig.mchId,
      out_trade_no: outTradeNo,
      nonce_str: generateNonceStr()
    };
    
    // 生成签名
    params.sign = generateSign(params, wechatPayConfig.apiKey);
    
    // 转换为XML
    const xmlData = objectToXml(params);
    
    // 发送请求
    const response = await axios.post(wechatPayConfig.apiUrl.orderQuery, xmlData, {
      headers: {
        'Content-Type': 'application/xml'
      },
      timeout: 10000
    });
    
    // 解析响应
    const result = await xmlToObject(response.data);
    
    // 验证响应签名
    if (!verifySign(result, wechatPayConfig.apiKey)) {
      throw new Error('微信支付查询响应签名验证失败');
    }
    
    // 检查返回状态
    if (result.return_code !== 'SUCCESS') {
      throw new Error(`微信支付查询失败: ${result.return_msg}`);
    }
    
    return {
      success: true,
      data: {
        tradeState: result.trade_state,
        tradeStateDesc: result.trade_state_desc,
        outTradeNo: result.out_trade_no,
        transactionId: result.transaction_id,
        totalFee: result.total_fee,
        timeEnd: result.time_end
      }
    };
    
  } catch (error) {
    console.error('微信支付订单查询失败:', error);
    
    return {
      success: false,
      error: {
        code: 'WECHAT_QUERY_ERROR',
        message: error.message || '微信支付订单查询失败'
      }
    };
  }
}

/**
 * 关闭微信支付订单
 * @param {string} outTradeNo - 商户订单号
 * @returns {Promise<Object>} 关闭结果
 */
async function closeOrder(outTradeNo) {
  try {
    // 验证配置
    validateWechatConfig();
    
    // 构建请求参数
    const params = {
      appid: wechatPayConfig.appId,
      mch_id: wechatPayConfig.mchId,
      out_trade_no: outTradeNo,
      nonce_str: generateNonceStr()
    };
    
    // 生成签名
    params.sign = generateSign(params, wechatPayConfig.apiKey);
    
    // 转换为XML
    const xmlData = objectToXml(params);
    
    // 发送请求
    const response = await axios.post(wechatPayConfig.apiUrl.closeOrder, xmlData, {
      headers: {
        'Content-Type': 'application/xml'
      },
      timeout: 10000
    });
    
    // 解析响应
    const result = await xmlToObject(response.data);
    
    // 验证响应签名
    if (!verifySign(result, wechatPayConfig.apiKey)) {
      throw new Error('微信支付关闭订单响应签名验证失败');
    }
    
    // 检查返回状态
    if (result.return_code !== 'SUCCESS') {
      throw new Error(`微信支付关闭订单失败: ${result.return_msg}`);
    }
    
    return {
      success: true,
      data: {
        resultMsg: result.result_msg || '订单关闭成功'
      }
    };
    
  } catch (error) {
    console.error('微信支付关闭订单失败:', error);
    
    return {
      success: false,
      error: {
        code: 'WECHAT_CLOSE_ERROR',
        message: error.message || '微信支付关闭订单失败'
      }
    };
  }
}

/**
 * 处理微信支付回调通知
 * @param {string} xmlData - 回调XML数据
 * @returns {Promise<Object>} 处理结果
 */
async function handleNotify(xmlData) {
  try {
    // 解析XML数据
    const result = await xmlToObject(xmlData);
    
    console.log('微信支付回调通知:', result);
    
    // 验证签名
    if (!verifySign(result, wechatPayConfig.apiKey)) {
      throw new Error('微信支付回调签名验证失败');
    }
    
    // 检查返回状态
    if (result.return_code !== 'SUCCESS') {
      throw new Error(`微信支付回调失败: ${result.return_msg}`);
    }
    
    if (result.result_code !== 'SUCCESS') {
      throw new Error(`微信支付失败: ${result.err_code} - ${result.err_code_des}`);
    }
    
    return {
      success: true,
      data: {
        outTradeNo: result.out_trade_no,
        transactionId: result.transaction_id,
        totalFee: result.total_fee,
        timeEnd: result.time_end,
        attach: result.attach
      }
    };
    
  } catch (error) {
    console.error('微信支付回调处理失败:', error);
    
    return {
      success: false,
      error: {
        code: 'WECHAT_NOTIFY_ERROR',
        message: error.message || '微信支付回调处理失败'
      }
    };
  }
}

/**
 * 生成微信支付回调响应XML
 * @param {boolean} success - 处理是否成功
 * @param {string} message - 响应消息
 * @returns {string} 响应XML
 */
function generateNotifyResponse(success = true, message = 'OK') {
  const response = {
    return_code: success ? 'SUCCESS' : 'FAIL',
    return_msg: message
  };
  
  return objectToXml(response);
}

module.exports = {
  createUnifiedOrder,
  queryOrder,
  closeOrder,
  handleNotify,
  generateNotifyResponse,
  generateSign,
  verifySign,
  generateNonceStr
};