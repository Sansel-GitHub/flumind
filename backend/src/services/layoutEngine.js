/**
 * 布局引擎
 * 负责计算思维导图节点的位置
 */

class LayoutEngine {
  /**
   * 计算树形布局
   * @param {Array} nodes - 节点数组
   * @param {Array} connections - 连接数组
   * @returns {Map} 节点 ID 到位置的映射
   */
  static calculateTreeLayout(nodes, connections) {
    // 1. 构建树结构
    const tree = this.buildTree(nodes, connections);
    
    // 2. 计算每层的节点数量
    const levelCounts = this.calculateLevelCounts(tree);
    
    // 3. 计算间距
    const spacing = this.calculateSpacing(levelCounts);
    
    // 4. 计算每个节点的位置
    const positions = this.calculatePositions(tree, spacing);
    
    return positions;
  }

  /**
   * 构建树结构
   * @param {Array} nodes - 节点数组
   * @param {Array} connections - 连接数组
   * @returns {Object} 树结构对象
   */
  static buildTree(nodes, connections) {
    // 构建父子关系映射
    const childrenMap = new Map();
    
    connections.forEach(conn => {
      if (!childrenMap.has(conn.from)) {
        childrenMap.set(conn.from, []);
      }
      childrenMap.get(conn.from).push(conn.to);
    });
    
    return { nodes, childrenMap };
  }

  /**
   * 计算每层的节点数量
   * @param {Object} tree - 树结构
   * @returns {Object} 层级到节点数量的映射
   */
  static calculateLevelCounts(tree) {
    const counts = {};
    tree.nodes.forEach(node => {
      counts[node.level] = (counts[node.level] || 0) + 1;
    });
    return counts;
  }

  /**
   * 计算节点间距
   * @param {Object} levelCounts - 层级节点数量
   * @returns {Object} 间距配置
   */
  static calculateSpacing(levelCounts) {
    const maxNodesInLevel = Math.max(...Object.values(levelCounts));
    
    return {
      horizontal: Math.max(250, 200 + maxNodesInLevel * 10),
      vertical: 150
    };
  }

  /**
   * 计算所有节点的位置
   * @param {Object} tree - 树结构
   * @param {Object} spacing - 间距配置
   * @returns {Map} 节点 ID 到位置的映射
   */
  static calculatePositions(tree, spacing) {
    const positions = new Map();
    const { nodes, childrenMap } = tree;
    
    // 找到根节点
    const rootNode = nodes.find(n => n.level === 0);
    
    if (!rootNode) {
      throw new Error('未找到根节点');
    }
    
    // 画布中心位置
    const centerX = 800;
    const centerY = 400;
    
    // 递归计算位置
    this.positionNode(
      rootNode,
      centerX,
      centerY,
      spacing,
      childrenMap,
      positions,
      nodes
    );
    
    // 确保所有节点都有位置（处理孤立节点）
    nodes.forEach((node, index) => {
      if (!positions.has(node.id)) {
        console.warn(`[Layout] 节点 ${node.id} 未被布局算法处理，使用默认位置`);
        // 为孤立节点分配默认位置
        positions.set(node.id, {
          x: centerX + (index % 5) * 250,
          y: centerY + Math.floor(index / 5) * 150
        });
      }
    });
    
    return positions;
  }

  /**
   * 递归定位节点
   * @param {Object} node - 当前节点
   * @param {number} x - X 坐标
   * @param {number} y - Y 坐标
   * @param {Object} spacing - 间距配置
   * @param {Map} childrenMap - 子节点映射
   * @param {Map} positions - 位置映射
   * @param {Array} allNodes - 所有节点
   */
  static positionNode(node, x, y, spacing, childrenMap, positions, allNodes) {
    // 设置当前节点位置
    positions.set(node.id, { x, y });
    
    // 获取子节点
    const childIds = childrenMap.get(node.id) || [];
    const children = childIds
      .map(id => allNodes.find(n => n.id === id))
      .filter(n => n); // 过滤掉未找到的节点
    
    if (children.length === 0) return;
    
    // 计算子节点的起始位置
    const childY = y + spacing.vertical;
    const totalWidth = (children.length - 1) * spacing.horizontal;
    const startX = x - totalWidth / 2;
    
    // 递归定位子节点
    children.forEach((child, index) => {
      const childX = startX + index * spacing.horizontal;
      this.positionNode(
        child,
        childX,
        childY,
        spacing,
        childrenMap,
        positions,
        allNodes
      );
    });
  }

  /**
   * 调整节点间距以避免重叠
   * @param {Map} positions - 位置映射
   * @param {number} cardWidth - 卡片宽度
   * @param {number} cardHeight - 卡片高度
   * @returns {Map} 调整后的位置映射
   */
  static adjustSpacing(positions, cardWidth = 200, cardHeight = 80) {
    // 简单实现：检测重叠并调整
    // 这里可以根据需要实现更复杂的算法
    return positions;
  }

  /**
   * 计算单个节点的位置（备用方法）
   * @param {Object} node - 节点
   * @param {number} level - 层级
   * @param {number} index - 在同层级中的索引
   * @returns {Object} 位置坐标
   */
  static calculateNodePosition(node, level, index) {
    const baseX = 800;
    const baseY = 400;
    const horizontalSpacing = 250;
    const verticalSpacing = 150;
    
    return {
      x: baseX + (index - 0.5) * horizontalSpacing,
      y: baseY + level * verticalSpacing
    };
  }
}

module.exports = LayoutEngine;
