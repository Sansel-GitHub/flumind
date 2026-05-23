/**
 * WebSocket 服务
 * 支持实时状态更新、工作流进度广播、多用户协作
 */

const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { Board } = require('../models');

class WebSocketService {
  constructor() {
    this.wss = null;
    this.clients = new Map(); // 存储客户端连接信息
    this.boardSubscriptions = new Map(); // 存储画板订阅关系
  }

  /**
   * 初始化WebSocket服务器
   * @param {Object} server - HTTP服务器实例
   */
  initialize(server) {
    this.wss = new WebSocket.Server({ 
      server,
      path: '/ws',
      verifyClient: this.verifyClient.bind(this)
    });

    this.wss.on('connection', this.handleConnection.bind(this));
    
    console.log('🔌 WebSocket服务已启动');
  }

  /**
   * 验证客户端连接
   * @param {Object} info - 连接信息
   * @returns {boolean} 是否允许连接
   */
  verifyClient(info) {
    try {
      const url = new URL(info.req.url, 'http://localhost');
      const token = url.searchParams.get('token');
      
      if (!token) {
        console.warn('WebSocket连接被拒绝：缺少token');
        return false;
      }

      // 验证JWT token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      info.req.user = decoded;
      
      return true;
    } catch (error) {
      console.warn('WebSocket连接被拒绝：token无效', error.message);
      return false;
    }
  }

  /**
   * 处理新的WebSocket连接
   * @param {WebSocket} ws - WebSocket连接
   * @param {Object} req - HTTP请求对象
   */
  handleConnection(ws, req) {
    const user = req.user;
    const clientId = this.generateClientId();
    
    // 存储客户端信息
    this.clients.set(clientId, {
      ws,
      userId: user.id,
      userEmail: user.email,
      connectedAt: new Date(),
      subscribedBoards: new Set()
    });

    console.log(`👤 用户 ${user.email} 已连接 WebSocket (${clientId})`);

    // 设置连接属性
    ws.clientId = clientId;
    ws.userId = user.id;

    // 绑定事件处理器
    ws.on('message', (data) => this.handleMessage(clientId, data));
    ws.on('close', () => this.handleDisconnection(clientId));
    ws.on('error', (error) => this.handleError(clientId, error));

    // 发送连接确认
    this.sendToClient(clientId, {
      type: 'connection_established',
      data: {
        clientId,
        serverTime: new Date().toISOString()
      }
    });
  }

  /**
   * 处理客户端消息
   * @param {string} clientId - 客户端ID
   * @param {Buffer} data - 消息数据
   */
  handleMessage(clientId, data) {
    try {
      const message = JSON.parse(data.toString());
      const client = this.clients.get(clientId);
      
      if (!client) return;

      console.log(`📨 收到消息 [${clientId}]:`, message.type);

      switch (message.type) {
        case 'subscribe_board':
          this.handleBoardSubscription(clientId, message.data);
          break;
        
        case 'unsubscribe_board':
          this.handleBoardUnsubscription(clientId, message.data);
          break;
        
        case 'ping':
          this.sendToClient(clientId, { type: 'pong', data: { timestamp: Date.now() } });
          break;
        
        default:
          console.warn(`未知消息类型: ${message.type}`);
      }
    } catch (error) {
      console.error(`处理WebSocket消息失败 [${clientId}]:`, error);
      this.sendToClient(clientId, {
        type: 'error',
        data: { message: '消息格式错误' }
      });
    }
  }

  /**
   * 处理画板订阅
   * @param {string} clientId - 客户端ID
   * @param {Object} data - 订阅数据
   */
  async handleBoardSubscription(clientId, data) {
    const { boardId } = data;
    const client = this.clients.get(clientId);
    
    if (!client || !boardId) return;

    try {
      // 验证用户是否有权限访问该画板
      const board = await Board.findOne({
        where: { id: boardId, userId: client.userId }
      });

      if (!board) {
        this.sendToClient(clientId, {
          type: 'subscription_error',
          data: { boardId, error: '画板不存在或无权限访问' }
        });
        return;
      }

      // 添加订阅
      client.subscribedBoards.add(boardId);
      
      if (!this.boardSubscriptions.has(boardId)) {
        this.boardSubscriptions.set(boardId, new Set());
      }
      this.boardSubscriptions.get(boardId).add(clientId);

      console.log(`📋 客户端 ${clientId} 订阅画板 ${boardId}`);

      // 发送订阅确认
      this.sendToClient(clientId, {
        type: 'board_subscribed',
        data: { boardId }
      });

    } catch (error) {
      console.error(`画板订阅失败 [${clientId}]:`, error);
      this.sendToClient(clientId, {
        type: 'subscription_error',
        data: { boardId, error: error.message }
      });
    }
  }

  /**
   * 处理画板取消订阅
   * @param {string} clientId - 客户端ID
   * @param {Object} data - 取消订阅数据
   */
  handleBoardUnsubscription(clientId, data) {
    const { boardId } = data;
    const client = this.clients.get(clientId);
    
    if (!client || !boardId) return;

    // 移除订阅
    client.subscribedBoards.delete(boardId);
    
    const boardClients = this.boardSubscriptions.get(boardId);
    if (boardClients) {
      boardClients.delete(clientId);
      if (boardClients.size === 0) {
        this.boardSubscriptions.delete(boardId);
      }
    }

    console.log(`📋 客户端 ${clientId} 取消订阅画板 ${boardId}`);

    this.sendToClient(clientId, {
      type: 'board_unsubscribed',
      data: { boardId }
    });
  }

  /**
   * 处理客户端断开连接
   * @param {string} clientId - 客户端ID
   */
  handleDisconnection(clientId) {
    const client = this.clients.get(clientId);
    
    if (client) {
      // 清理画板订阅
      client.subscribedBoards.forEach(boardId => {
        const boardClients = this.boardSubscriptions.get(boardId);
        if (boardClients) {
          boardClients.delete(clientId);
          if (boardClients.size === 0) {
            this.boardSubscriptions.delete(boardId);
          }
        }
      });

      console.log(`👤 用户断开连接: ${client.userEmail} (${clientId})`);
      this.clients.delete(clientId);
    }
  }

  /**
   * 处理连接错误
   * @param {string} clientId - 客户端ID
   * @param {Error} error - 错误对象
   */
  handleError(clientId, error) {
    console.error(`WebSocket连接错误 [${clientId}]:`, error);
  }

  /**
   * 发送消息给特定客户端
   * @param {string} clientId - 客户端ID
   * @param {Object} message - 消息对象
   */
  sendToClient(clientId, message) {
    const client = this.clients.get(clientId);
    
    if (client && client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(JSON.stringify(message));
      } catch (error) {
        console.error(`发送消息失败 [${clientId}]:`, error);
      }
    }
  }

  /**
   * 广播消息给画板的所有订阅者
   * @param {string} boardId - 画板ID
   * @param {Object} message - 消息对象
   */
  /**
   * 向指定用户的所有连接推送消息
   */
  sendToUser(userId, message) {
    this.clients.forEach((client, clientId) => {
      if (client.userId === userId) {
        this.sendToClient(clientId, message);
      }
    });
  }

  /**
   * 向指定用户推送 AI 调试日志
   */
  sendAILog(userId, level, step, content) {
    this.sendToUser(userId, {
      type: 'ai_log',
      data: { level, step, content, timestamp: Date.now() }
    });
  }

  /**
   * 推送结构化 AI 调试日志
   * @param {string} userId - 用户 ID
   * @param {string} executionId - 本次执行唯一 ID
   * @param {string} phase - 阶段名（init/context/prompt/path/api_request/api_response/poll_progress/stream/error/complete）
   * @param {object} payload - 阶段数据
   * @param {number} seq - 序号
   */
  sendAIDebugLog(userId, executionId, phase, payload, seq) {
    this.sendToUser(userId, {
      type: 'ai_debug_log',
      data: { executionId, phase, seq, timestamp: Date.now(), payload }
    });
  }

  broadcastToBoard(boardId, message) {
    const boardClients = this.boardSubscriptions.get(boardId);
    
    if (boardClients) {
      boardClients.forEach(clientId => {
        this.sendToClient(clientId, message);
      });
      
      console.log(`📡 向画板 ${boardId} 的 ${boardClients.size} 个客户端广播消息: ${message.type}`);
    }
  }

  /**
   * 广播AI卡片执行状态
   * @param {string} boardId - 画板ID
   * @param {string} cardId - 卡片ID
   * @param {string} status - 执行状态
   * @param {Object} data - 执行数据
   */
  broadcastCardExecution(boardId, cardId, status, data = {}) {
    this.broadcastToBoard(boardId, {
      type: 'card_execution',
      data: {
        boardId,
        cardId,
        status,
        timestamp: new Date().toISOString(),
        ...data
      }
    });
  }

  /**
   * 获取在线用户统计
   * @returns {Object} 统计信息
   */
  getOnlineStats() {
    const totalClients = this.clients.size;
    const totalBoards = this.boardSubscriptions.size;

    const userStats = {};
    this.clients.forEach(client => {
      userStats[client.userId] = (userStats[client.userId] || 0) + 1;
    });

    return {
      totalClients,
      totalBoards,
      uniqueUsers: Object.keys(userStats).length,
      userConnections: userStats
    };
  }

  /**
   * 生成客户端ID
   * @returns {string} 客户端ID
   */
  generateClientId() {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 清理过期连接
   */
  cleanupConnections() {
    const now = Date.now();
    const timeout = 5 * 60 * 1000; // 5分钟超时

    this.clients.forEach((client, clientId) => {
      if (client.ws.readyState !== WebSocket.OPEN) {
        console.log(`🧹 清理断开的连接: ${clientId}`);
        this.handleDisconnection(clientId);
      } else if (now - client.connectedAt.getTime() > timeout) {
        // 发送ping测试连接
        try {
          client.ws.ping();
        } catch (error) {
          console.log(`🧹 清理超时连接: ${clientId}`);
          client.ws.terminate();
          this.handleDisconnection(clientId);
        }
      }
    });
  }

  /**
   * 启动定期清理任务
   */
  startCleanupTask() {
    setInterval(() => {
      this.cleanupConnections();
    }, 60000); // 每分钟清理一次
  }
}

module.exports = new WebSocketService();