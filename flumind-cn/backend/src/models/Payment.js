/**
 * 支付记录模型
 * 存储用户的支付交易记录
 */

const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const Payment = sequelize.define('Payment', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      comment: '支付记录唯一标识'
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE',
      comment: '支付用户ID'
    },
    orderId: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: {
        name: 'payments_order_id_unique',
        msg: '订单号已存在'
      },
      field: 'order_id',
      comment: '订单号（系统生成）'
    },
    orderNo: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: {
        name: 'payments_order_no_unique',
        msg: '订单编号已存在'
      },
      field: 'order_no',
      comment: '订单编号（对外显示）'
    },
    paymentMethod: {
      type: DataTypes.ENUM('wechat', 'alipay'),
      allowNull: false,
      field: 'payment_method',
      validate: {
        isIn: {
          args: [['wechat', 'alipay']],
          msg: '支付方式必须是 wechat 或 alipay'
        }
      },
      comment: '支付方式'
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      validate: {
        min: {
          args: [0.01],
          msg: '支付金额必须大于 0.01 元'
        },
        max: {
          args: [99999.99],
          msg: '支付金额不能超过 99999.99 元'
        }
      },
      comment: '支付金额（元）'
    },
    status: {
      type: DataTypes.ENUM('pending', 'success', 'failed', 'cancelled'),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: {
          args: [['pending', 'success', 'failed', 'cancelled']],
          msg: '支付状态必须是 pending、success、failed 或 cancelled'
        }
      },
      comment: '支付状态'
    },
    transactionId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'transaction_id',
      comment: '第三方支付平台的交易ID'
    },
    productType: {
      type: DataTypes.STRING(50),
      allowNull: true,
      defaultValue: 'premium',
      field: 'product_type',
      comment: '购买的产品类型'
    },
    productDuration: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 30,
      field: 'product_duration',
      comment: '产品有效期（天数）'
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {},
      comment: '额外的支付元数据'
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
      comment: '创建时间'
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
      comment: '更新时间'
    }
  }, {
    tableName: 'payments',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['order_id']
      },
      {
        unique: true,
        fields: ['order_no']
      },
      {
        fields: ['user_id']
      },
      {
        fields: ['status']
      },
      {
        fields: ['payment_method']
      },
      {
        fields: ['created_at']
      },
      {
        fields: ['user_id', 'status']
      }
    ]
  });

  // 实例方法：检查支付是否成功
  Payment.prototype.isSuccessful = function() {
    return this.status === 'success';
  };

  // 实例方法：检查支付是否待处理
  Payment.prototype.isPending = function() {
    return this.status === 'pending';
  };

  // 实例方法：检查支付是否失败
  Payment.prototype.isFailed = function() {
    return this.status === 'failed';
  };

  // 实例方法：标记支付成功
  Payment.prototype.markAsSuccess = async function(transactionId, metadata = {}) {
    this.status = 'success';
    this.transactionId = transactionId;
    this.metadata = { ...this.metadata, ...metadata };
    return await this.save();
  };

  // 实例方法：标记支付失败
  Payment.prototype.markAsFailed = async function(reason, metadata = {}) {
    this.status = 'failed';
    this.metadata = { 
      ...this.metadata, 
      ...metadata,
      failureReason: reason 
    };
    return await this.save();
  };

  // 实例方法：获取支付描述
  Payment.prototype.getDescription = function() {
    const methodNames = {
      wechat: '微信支付',
      alipay: '支付宝'
    };
    
    const productNames = {
      premium: 'Flumind 会员'
    };

    const method = methodNames[this.paymentMethod] || this.paymentMethod;
    const product = productNames[this.productType] || this.productType;
    
    return `${product} - ${method}`;
  };

  // 类方法：生成订单号
  Payment.generateOrderId = function() {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `FL${timestamp}${random}`;
  };

  // 类方法：创建支付订单
  Payment.createOrder = async function(orderData) {
    const {
      userId,
      paymentMethod,
      amount,
      productType = 'premium',
      productDuration = 30,
      metadata = {}
    } = orderData;

    const orderId = this.generateOrderId();

    return await this.create({
      userId,
      orderId,
      orderNo: orderId, // 添加orderNo字段
      paymentMethod,
      amount,
      productType,
      productDuration,
      metadata,
      status: 'pending'
    });
  };

  // 类方法：根据订单号查找支付记录
  Payment.findByOrderId = async function(orderId) {
    return await this.findOne({
      where: { orderId },
      include: [{
        model: sequelize.models.User,
        as: 'user',
        attributes: ['id', 'email', 'isPremium', 'premiumExpiresAt']
      }]
    });
  };

  // 类方法：获取用户的支付历史
  Payment.getPaymentHistory = async function(userId, options = {}) {
    const { limit = 20, offset = 0, status = null } = options;
    
    const whereClause = { userId };
    if (status) {
      whereClause.status = status;
    }

    return await this.findAndCountAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      attributes: [
        'id', 'orderId', 'paymentMethod', 'amount', 
        'status', 'productType', 'productDuration', 
        'createdAt', 'updatedAt'
      ]
    });
  };

  // 类方法：获取支付统计信息
  Payment.getPaymentStats = async function(options = {}) {
    const { startDate, endDate, paymentMethod } = options;
    
    const whereClause = {
      status: 'success'
    };

    if (startDate && endDate) {
      whereClause.createdAt = {
        [sequelize.Sequelize.Op.between]: [startDate, endDate]
      };
    }

    if (paymentMethod) {
      whereClause.paymentMethod = paymentMethod;
    }

    const stats = await this.findAll({
      where: whereClause,
      attributes: [
        'paymentMethod',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'totalAmount']
      ],
      group: ['paymentMethod'],
      raw: true
    });

    return stats;
  };

  // 定义关联关系
  Payment.associate = function(models) {
    // 支付记录属于某个用户
    Payment.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
  };

  // 添加beforeCreate钩子
  Payment.addHook('beforeCreate', (payment, options) => {
    // 自动生成订单号
    if (!payment.orderNo) {
      payment.orderNo = Payment.generateOrderId();
    }
    if (!payment.orderId) {
      payment.orderId = payment.orderNo;
    }
  });

  return Payment;
};