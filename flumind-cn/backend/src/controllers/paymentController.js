/**
 * 支付控制器
 * 处理支付相关的 API 请求
 */

const { Payment, User } = require('../models');
const { PAYMENT_CONSTANTS, getPlan, fenToYuan, yuanToFen } = require('../config/payment');
const wechatPayService = require('../services/wechatPay');
const alipayService = require('../services/alipay');
const { createStorageQuotaService } = require('../services/storageQuota');

/**
 * 获取支付套餐列表
 */
async function getPlans(req, res) {
  try {
    const plans = Object.values(PAYMENT_CONSTANTS.PLANS).map(plan => ({
      ...plan,
      priceYuan: fenToYuan(plan.price)
    }));

    return res.json({
      success: true,
      data: {
        plans,
        supportedMethods: [
          {
            method: PAYMENT_CONSTANTS.METHOD.WECHAT,
            name: '微信支付',
            icon: 'wechat'
          },
          {
            method: PAYMENT_CONSTANTS.METHOD.ALIPAY,
            name: '支付宝',
            icon: 'alipay'
          }
        ]
      }
    });
  } catch (error) {
    console.error('获取支付套餐失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'GET_PLANS_ERROR',
        message: '获取支付套餐失败'
      }
    });
  }
}

/**
 * 创建支付订单
 */
async function createOrder(req, res) {
  try {
    const { planId, paymentMethod } = req.body;
    const userId = req.user.id;

    // 验证参数
    if (!planId || !paymentMethod) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PARAMS',
          message: '缺少必要参数'
        }
      });
    }

    // 验证套餐
    let plan;
    try {
      plan = getPlan(planId);
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PLAN',
          message: error.message
        }
      });
    }

    // 验证支付方式
    if (!Object.values(PAYMENT_CONSTANTS.METHOD).includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PAYMENT_METHOD',
          message: '不支持的支付方式'
        }
      });
    }

    // 检查是否有未完成的订单
    const existingOrder = await Payment.findOne({
      where: {
        userId,
        status: PAYMENT_CONSTANTS.STATUS.PENDING
      }
    });

    if (existingOrder) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'PENDING_ORDER_EXISTS',
          message: '您有未完成的订单，请先完成或取消'
        }
      });
    }

    // 生成订单号
    const orderNo = Payment.generateOrderId();

    // 创建支付订单记录
    const payment = await Payment.create({
      userId,
      orderId: orderNo,
      orderNo: orderNo,
      paymentMethod,
      amount: plan.price, // 直接使用分为单位的价格
      productType: 'premium',
      productDuration: plan.duration,
      status: PAYMENT_CONSTANTS.STATUS.PENDING,
      metadata: {
        planId: plan.id,
        planName: plan.name
      }
    });

    // 根据支付方式创建支付订单
    let paymentResult;
    const orderData = {
      outTradeNo: payment.orderNo,
      totalAmount: fenToYuan(payment.amount),
      totalFee: payment.amount, // 微信支付使用分
      body: plan.description || `Flumind ${plan.name}`,
      subject: plan.name,
      spbillCreateIp: req.ip || '127.0.0.1',
      attach: JSON.stringify({ userId, planId: plan.id }),
      passbackParams: JSON.stringify({ userId, planId: plan.id })
    };

    if (paymentMethod === PAYMENT_CONSTANTS.METHOD.WECHAT) {
      // 在测试环境中跳过实际的微信支付调用
      if (process.env.NODE_ENV === 'test') {
        paymentResult = {
          success: true,
          data: {
            prepayId: 'test_prepay_id_' + Date.now(),
            codeUrl: 'weixin://wxpay/bizpayurl?pr=test123'
          }
        };
      } else {
        paymentResult = await wechatPayService.createUnifiedOrder(orderData);
      }
    } else if (paymentMethod === PAYMENT_CONSTANTS.METHOD.ALIPAY) {
      // 在测试环境中跳过实际的支付宝调用
      if (process.env.NODE_ENV === 'test') {
        paymentResult = {
          success: true,
          data: {
            payUrl: 'https://openapi.alipay.com/gateway.do?test=true'
          }
        };
      } else {
        paymentResult = await alipayService.createPagePay(orderData);
      }
    }

    if (!paymentResult.success) {
      // 更新订单状态为失败
      await payment.update({ status: PAYMENT_CONSTANTS.STATUS.FAILED });
      
      return res.status(500).json({
        success: false,
        error: paymentResult.error
      });
    }

    // 更新订单信息
    await payment.update({
      transactionId: paymentResult.data.prepayId || paymentResult.data.payUrl
    });

    return res.status(201).json({
      success: true,
      data: {
        orderId: payment.id,
        orderNo: payment.orderNo,
        plan: {
          id: plan.id,
          name: plan.name,
          price: payment.amount,
          priceYuan: fenToYuan(payment.amount),
          duration: plan.duration
        },
        paymentMethod,
        paymentData: paymentResult.data,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000) // 30分钟过期
      }
    });

  } catch (error) {
    console.error('创建支付订单失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CREATE_ORDER_ERROR',
        message: '创建支付订单失败'
      }
    });
  }
}

/**
 * 查询订单状态
 */
async function queryOrder(req, res) {
  try {
    const { orderNo } = req.params;
    const userId = req.user.id;

    // 查找订单
    const payment = await Payment.findOne({
      where: {
        orderNo,
        userId
      }
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ORDER_NOT_FOUND',
          message: '订单不存在'
        }
      });
    }

    // 如果订单已完成，直接返回
    if (payment.status !== PAYMENT_CONSTANTS.STATUS.PENDING) {
      return res.json({
        success: true,
        data: {
          orderId: payment.id,
          orderNo: payment.orderNo,
          status: payment.status,
          amount: payment.amount,
          amountYuan: fenToYuan(payment.amount),
          paymentMethod: payment.paymentMethod,
          paidAt: payment.paidAt,
          createdAt: payment.createdAt
        }
      });
    }

    // 检查订单是否过期（30分钟）
    const orderTimeout = 30 * 60 * 1000; // 30分钟
    const isExpired = new Date() - payment.createdAt > orderTimeout;
    
    if (isExpired && payment.status === PAYMENT_CONSTANTS.STATUS.PENDING) {
      await payment.update({ status: PAYMENT_CONSTANTS.STATUS.EXPIRED });
      
      return res.json({
        success: true,
        data: {
          orderId: payment.id,
          orderNo: payment.orderNo,
          status: PAYMENT_CONSTANTS.STATUS.EXPIRED,
          amount: payment.amount,
          amountYuan: fenToYuan(payment.amount),
          paymentMethod: payment.paymentMethod,
          createdAt: payment.createdAt
        }
      });
    }

    // 查询第三方支付状态
    let queryResult;
    if (process.env.NODE_ENV === 'test') {
      // 测试环境中模拟查询结果
      queryResult = {
        success: true,
        data: {
          tradeState: 'NOTPAY', // 微信支付未支付状态
          tradeStatus: 'WAIT_BUYER_PAY' // 支付宝等待买家付款状态
        }
      };
    } else {
      if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.WECHAT) {
        queryResult = await wechatPayService.queryOrder(payment.orderNo);
      } else if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.ALIPAY) {
        queryResult = await alipayService.queryOrder(payment.orderNo);
      }
    }

    if (queryResult && queryResult.success) {
      const { data } = queryResult;
      
      // 检查支付状态
      let isPaid = false;
      if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.WECHAT) {
        isPaid = data.tradeState === 'SUCCESS';
      } else if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.ALIPAY) {
        isPaid = data.tradeStatus === 'TRADE_SUCCESS' || data.tradeStatus === 'TRADE_FINISHED';
      }

      if (isPaid) {
        // 更新订单状态
        await payment.update({
          status: PAYMENT_CONSTANTS.STATUS.SUCCESS,
          metadata: {
            ...payment.metadata,
            paidAt: new Date(),
            thirdPartyTransactionId: data.transactionId || data.tradeNo
          }
        });

        // 更新用户会员状态
        const planId = payment.metadata.planId;
        if (planId) {
          await updateUserPremiumStatus(userId, planId);
        }
      }
    }

    // 重新获取订单信息
    await payment.reload();

    return res.json({
      success: true,
      data: {
        orderId: payment.id,
        orderNo: payment.orderNo,
        status: payment.status,
        amount: payment.amount,
        amountYuan: fenToYuan(payment.amount),
        paymentMethod: payment.paymentMethod,
        paidAt: payment.metadata.paidAt,
        createdAt: payment.createdAt
      }
    });

  } catch (error) {
    console.error('查询订单状态失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'QUERY_ORDER_ERROR',
        message: '查询订单状态失败'
      }
    });
  }
}

/**
 * 取消订单
 */
async function cancelOrder(req, res) {
  try {
    const { orderNo } = req.params;
    const userId = req.user.id;

    // 查找订单
    const payment = await Payment.findOne({
      where: {
        orderNo,
        userId
      }
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ORDER_NOT_FOUND',
          message: '订单不存在'
        }
      });
    }

    // 检查订单状态
    if (payment.status !== PAYMENT_CONSTANTS.STATUS.PENDING) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_ORDER_STATUS',
          message: '订单状态不允许取消'
        }
      });
    }

    // 关闭第三方支付订单
    if (process.env.NODE_ENV !== 'test') {
      if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.WECHAT) {
        await wechatPayService.closeOrder(payment.orderNo);
      } else if (payment.paymentMethod === PAYMENT_CONSTANTS.METHOD.ALIPAY) {
        await alipayService.closeOrder(payment.orderNo);
      }
    }

    // 更新订单状态
    await payment.update({ status: PAYMENT_CONSTANTS.STATUS.CANCELLED });

    return res.json({
      success: true,
      data: {
        orderId: payment.id,
        orderNo: payment.orderNo,
        status: payment.status,
        message: '订单已取消'
      }
    });

  } catch (error) {
    console.error('取消订单失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'CANCEL_ORDER_ERROR',
        message: '取消订单失败'
      }
    });
  }
}

/**
 * 微信支付回调
 */
async function wechatNotify(req, res) {
  try {
    const xmlData = req.body;
    
    // 处理微信支付回调
    const result = await wechatPayService.handleNotify(xmlData);
    
    if (!result.success) {
      console.error('微信支付回调处理失败:', result.error);
      return res.send(wechatPayService.generateNotifyResponse(false, result.error.message));
    }

    const { outTradeNo, transactionId, totalFee } = result.data;

    // 查找订单
    const payment = await Payment.findOne({
      where: { orderNo: outTradeNo }
    });

    if (!payment) {
      console.error('微信支付回调：订单不存在', outTradeNo);
      return res.send(wechatPayService.generateNotifyResponse(false, '订单不存在'));
    }

    // 验证金额
    if (payment.amount !== parseInt(totalFee)) {
      console.error('微信支付回调：金额不匹配', { expected: payment.amount, received: totalFee });
      return res.send(wechatPayService.generateNotifyResponse(false, '金额不匹配'));
    }

    // 更新订单状态
    if (payment.status === PAYMENT_CONSTANTS.STATUS.PENDING) {
      await payment.update({
        status: PAYMENT_CONSTANTS.STATUS.SUCCESS,
        metadata: {
          ...payment.metadata,
          paidAt: new Date(),
          thirdPartyTransactionId: transactionId
        }
      });

      // 更新用户会员状态
      const planId = payment.metadata.planId;
      if (planId) {
        await updateUserPremiumStatus(payment.userId, planId);
      }
    }

    return res.send(wechatPayService.generateNotifyResponse(true));

  } catch (error) {
    console.error('微信支付回调处理异常:', error);
    return res.send(wechatPayService.generateNotifyResponse(false, '处理异常'));
  }
}

/**
 * 支付宝回调
 */
async function alipayNotify(req, res) {
  try {
    const params = req.body;
    
    // 处理支付宝回调
    const result = await alipayService.handleNotify(params);
    
    if (!result.success) {
      console.error('支付宝回调处理失败:', result.error);
      return res.send(alipayService.generateNotifyResponse(false));
    }

    const { outTradeNo, tradeNo, totalAmount } = result.data;

    // 查找订单
    const payment = await Payment.findOne({
      where: { orderNo: outTradeNo }
    });

    if (!payment) {
      console.error('支付宝回调：订单不存在', outTradeNo);
      return res.send(alipayService.generateNotifyResponse(false));
    }

    // 验证金额
    const expectedAmount = fenToYuan(payment.amount);
    if (Math.abs(expectedAmount - parseFloat(totalAmount)) > 0.01) {
      console.error('支付宝回调：金额不匹配', { expected: expectedAmount, received: totalAmount });
      return res.send(alipayService.generateNotifyResponse(false));
    }

    // 更新订单状态
    if (payment.status === PAYMENT_CONSTANTS.STATUS.PENDING) {
      await payment.update({
        status: PAYMENT_CONSTANTS.STATUS.SUCCESS,
        metadata: {
          ...payment.metadata,
          paidAt: new Date(),
          thirdPartyTransactionId: tradeNo
        }
      });

      // 更新用户会员状态
      const planId = payment.metadata.planId;
      if (planId) {
        await updateUserPremiumStatus(payment.userId, planId);
      }
    }

    return res.send(alipayService.generateNotifyResponse(true));

  } catch (error) {
    console.error('支付宝回调处理异常:', error);
    return res.send(alipayService.generateNotifyResponse(false));
  }
}

/**
 * 获取用户订单列表
 */
async function getUserOrders(req, res) {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 10, status } = req.query;

    const whereClause = { userId };
    if (status) {
      whereClause.status = status;
    }

    const { count, rows } = await Payment.findAndCountAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    });

    const orders = rows.map(payment => ({
      orderId: payment.id,
      orderNo: payment.orderNo,
      planName: payment.metadata.planName || payment.productType,
      amount: payment.amount,
      amountYuan: fenToYuan(payment.amount),
      paymentMethod: payment.paymentMethod,
      status: payment.status,
      paidAt: payment.metadata.paidAt,
      createdAt: payment.createdAt
    }));

    return res.json({
      success: true,
      data: {
        orders,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          totalPages: Math.ceil(count / parseInt(limit))
        }
      }
    });

  } catch (error) {
    console.error('获取用户订单列表失败:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'GET_ORDERS_ERROR',
        message: '获取订单列表失败'
      }
    });
  }
}

/**
 * 更新用户会员状态
 * @param {string} userId - 用户ID
 * @param {string} planId - 套餐ID
 */
async function updateUserPremiumStatus(userId, planId) {
  try {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new Error('用户不存在');
    }

    const plan = getPlan(planId);
    const now = new Date();
    
    // 计算新的过期时间
    let newExpiresAt;
    if (user.isPremium && user.premiumExpiresAt && user.premiumExpiresAt > now) {
      // 如果用户已经是会员且未过期，在现有基础上延长
      newExpiresAt = new Date(user.premiumExpiresAt.getTime() + plan.duration * 24 * 60 * 60 * 1000);
    } else {
      // 如果用户不是会员或已过期，从现在开始计算
      newExpiresAt = new Date(now.getTime() + plan.duration * 24 * 60 * 60 * 1000);
    }

    // 更新用户会员状态
    await user.update({
      isPremium: 1,
      premiumExpiresAt: newExpiresAt
    });

    // 升级用户存储配额到 5GB
    try {
      const storageQuotaService = createStorageQuotaService(User);
      await storageQuotaService.upgradeQuota(userId, true);
      console.log(`[Payment] 用户 ${userId} 存储配额已升级为会员配额 (5GB)`);
    } catch (quotaError) {
      // 配额升级失败不影响会员状态更新，但记录错误
      console.error(`[Payment] 用户 ${userId} 存储配额升级失败:`, quotaError);
    }

    console.log(`用户 ${userId} 会员状态已更新，过期时间: ${newExpiresAt}`);

  } catch (error) {
    console.error('更新用户会员状态失败:', error);
    throw error;
  }
}

module.exports = {
  getPlans,
  createOrder,
  queryOrder,
  cancelOrder,
  wechatNotify,
  alipayNotify,
  getUserOrders
};