/**
 * 服务器启动文件
 * 启动 Express 服务器并初始化数据库连接
 */

require('dotenv').config();
const { app, initializeApp } = require('./app');
const { initializeDatabase, closeDatabase } = require('./models');

const PORT = process.env.PORT || 3001;

/**
 * 启动服务器
 */
async function startServer() {
  try {
    console.log('🚀 启动 Flumind 后端服务...');

    // 初始化数据库
    await initializeDatabase();

    // 初始化应用
    await initializeApp();

    // 启动服务器
    const server = app.listen(PORT, () => {
      console.log(`✅ 服务器运行在端口 ${PORT}`);
      console.log(`🌐 健康检查: http://localhost:${PORT}/health`);
      console.log(`📚 API 基础路径: http://localhost:${PORT}/api`);
      console.log(`🔌 WebSocket 路径: ws://localhost:${PORT}/ws`);
    });

    // 初始化 WebSocket 服务
    const websocketService = require('./services/websocketService');
    websocketService.initialize(server);
    websocketService.startCleanupTask();

    // 优雅关闭处理
    const gracefulShutdown = async (signal) => {
      console.log(`\n📡 收到 ${signal} 信号，开始优雅关闭...`);
      
      server.close(async () => {
        console.log('🔌 HTTP 服务器已关闭');
        
        try {
          await closeDatabase();
          console.log('✅ 优雅关闭完成');
          process.exit(0);
        } catch (error) {
          console.error('❌ 关闭过程中发生错误:', error);
          process.exit(1);
        }
      });

      // 强制关闭超时
      setTimeout(() => {
        console.error('⏰ 强制关闭超时，立即退出');
        process.exit(1);
      }, 10000);
    };

    // 监听关闭信号
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // 监听未捕获的异常
    process.on('uncaughtException', (error) => {
      console.error('❌ 未捕获的异常:', error);
      gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      console.error('❌ 未处理的 Promise 拒绝:', reason);
      console.error('Promise:', promise);
      gracefulShutdown('unhandledRejection');
    });

    return server;
  } catch (error) {
    console.error('❌ 启动服务器失败:', error);
    process.exit(1);
  }
}

// 如果直接运行此文件，则启动服务器
if (require.main === module) {
  startServer();
}

module.exports = { startServer };