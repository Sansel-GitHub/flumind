/**
 * 数据转换器
 * 负责将 AI 生成的数据转换为画布可用的格式
 */

class DataTransformer {
  /**
   * 将 AI 数据转换为画布数据
   * @param {Object} aiData - AI 生成的思维导图数据
   * @param {Map} positions - 节点位置映射
   * @returns {Object} 画布数据（包含 cards 和 connections）
   */
  static transformToCanvasData(aiData, positions) {
    const cards = aiData.nodes.map(node => {
      const pos = positions.get(node.id);
      
      if (!pos) {
        throw new Error(`节点 ${node.id} 没有对应的位置信息`);
      }
      
      // 判断文本长度，决定放在 title 还是 content
      // 如果文本较短（≤30字）或只有一行，放在 title
      // 如果文本较长或有多行，拆分到 title 和 content
      const text = node.text || '';
      const hasLineBreak = text.includes('\n');
      const isShort = text.length <= 30;
      
      let title = '';
      let content = '';
      
      if (hasLineBreak) {
        // 有换行符：第一行作为标题，其余作为内容
        const lines = text.split('\n');
        title = lines[0];
        content = lines.slice(1).join('\n');
      } else if (isShort) {
        // 短文本：全部放在标题
        title = text;
        content = '';
      } else {
        // 长文本：前30字作为标题，其余作为内容
        title = text.substring(0, 30);
        content = text.substring(30);
      }
      
      return {
        id: this.generateCardId(),
        title: title,
        content: content,
        x: pos.x,
        y: pos.y,
        width: 200,
        height: 80,
        color: this.getColorByLevel(node.level),
        fontSize: node.level === 0 ? 18 : 14,
        aiGenerated: true, // 标记为 AI 生成
        aiNodeId: node.id  // 保存原始节点 ID
      };
    });
    
    const connections = aiData.connections.map(conn => {
      const fromCard = cards.find(c => c.aiNodeId === conn.from);
      const toCard = cards.find(c => c.aiNodeId === conn.to);
      
      if (!fromCard || !toCard) {
        console.warn(`连接引用了不存在的卡片: ${conn.from} -> ${conn.to}`);
        return null;
      }
      
      return {
        id: this.generateConnectionId(),
        from: fromCard.id,
        to: toCard.id,
        fromPosition: 'right',
        toPosition: 'left',
        style: 'solid'
      };
    }).filter(conn => conn !== null); // 过滤掉无效连接
    
    return { cards, connections };
  }

  /**
   * 根据层级获取颜色
   * @param {number} level - 节点层级
   * @returns {string} 颜色值
   */
  static getColorByLevel(level) {
    const colors = [
      '#4A90E2', // 根节点 - 蓝色
      '#7ED321', // 第一层 - 绿色
      '#F5A623', // 第二层 - 橙色
      '#BD10E0', // 第三层 - 紫色
      '#50E3C2'  // 第四层 - 青色
    ];
    return colors[level] || colors[colors.length - 1];
  }

  /**
   * 生成唯一的卡片 ID
   * @returns {string} 卡片 ID
   */
  static generateCardId() {
    return `card-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 生成唯一的连接 ID
   * @returns {string} 连接 ID
   */
  static generateConnectionId() {
    return `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 验证画布数据格式
   * @param {Object} canvasData - 画布数据
   * @returns {boolean} 是否有效
   */
  static validateCanvasData(canvasData) {
    if (!canvasData || typeof canvasData !== 'object') {
      throw new Error('画布数据必须是对象');
    }

    if (!Array.isArray(canvasData.cards)) {
      throw new Error('画布数据必须包含 cards 数组');
    }

    if (!Array.isArray(canvasData.connections)) {
      throw new Error('画布数据必须包含 connections 数组');
    }

    // 验证每个卡片
    const cardIds = new Set();
    for (const card of canvasData.cards) {
      if (!card.id) {
        throw new Error('卡片必须包含 id 字段');
      }
      
      // 至少要有 title 或 content 之一
      if (!card.title && !card.content) {
        throw new Error('卡片必须包含 title 或 content 字段');
      }
      
      if (typeof card.x !== 'number' || typeof card.y !== 'number') {
        throw new Error('卡片必须包含有效的 x 和 y 坐标');
      }
      
      cardIds.add(card.id);
    }

    // 验证每个连接
    for (const conn of canvasData.connections) {
      if (!conn.id || !conn.from || !conn.to) {
        throw new Error('连接必须包含 id、from 和 to 字段');
      }
      
      if (!cardIds.has(conn.from) || !cardIds.has(conn.to)) {
        throw new Error(`连接引用了不存在的卡片: ${conn.from} -> ${conn.to}`);
      }
    }

    return true;
  }

  /**
   * 合并画布数据到现有白板
   * @param {Object} existingData - 现有白板数据
   * @param {Object} newData - 新生成的数据
   * @returns {Object} 合并后的数据
   */
  static mergeCanvasData(existingData, newData) {
    return {
      cards: [...(existingData.cards || []), ...(newData.cards || [])],
      connections: [...(existingData.connections || []), ...(newData.connections || [])],
      groups: existingData.groups || [],
      viewport: existingData.viewport || { x: 0, y: 0, zoom: 1 }
    };
  }
}

module.exports = DataTransformer;
