/**
 * Flumind 品牌配置文件
 * 集中管理 Logo、口号、标题等品牌信息
 * 修改此文件即可全局更新品牌元素
 */

const BRAND_CONFIG = {
    // 品牌名称
    name: 'Flumind',
    
    // 英文口号
    slogan: '思想永远自由',
    
    // 浏览器标题
    pageTitle: 'Flumind - 思想永远自由',
    
    // 浏览器标题（带页面名称时的格式）
    pageTitleTemplate: '{page} | Flumind',
    
    // 品牌描述（用于 SEO meta）
    description: 'Flumind - A visual mind mapping tool to capture ideas and connect thoughts.',
    
    // 品牌关键词（用于 SEO）
    keywords: 'mindmap, mind mapping, brainstorming, visual thinking, idea organization, Flumind',
    
    // Logo 字体
    logoFont: "'Kaushan Script', cursive",
    
    // Logo 渐变色（流光效果）
    logoGradient: 'linear-gradient(90deg, #4ade80 0%, #22d3ee 25%, #a78bfa 50%, #f472b6 75%, #4ade80 100%)',
    
    // 主题色（方案1：深蓝渐变）
    colors: {
        // 主背景渐变
        primaryGradient: 'linear-gradient(135deg, #1e3a5f 0%, #0d1b2a 100%)',
        primaryDark: '#0d1b2a',      // 深蓝深色
        primaryLight: '#1e3a5f',     // 深蓝浅色
        
        // Logo 流光色
        logoGreen: '#4ade80',        // 绿色
        logoCyan: '#22d3ee',         // 青色
        logoPurple: '#a78bfa',       // 紫色
        logoPink: '#f472b6',         // 粉色
        
        // 文字色
        textPrimary: '#ffffff',
        textSecondary: 'rgba(255, 255, 255, 0.7)',
        textMuted: 'rgba(255, 255, 255, 0.5)',
    }
};

/**
 * 初始化品牌配置
 * 自动更新页面标题和所有品牌元素
 */
function initBrandConfig() {
    // 更新浏览器标题
    document.title = BRAND_CONFIG.pageTitle;
    
    // 更新所有 Logo 文字
    document.querySelectorAll('.logo-text, .sidebar-logo, .auth-brand-logo').forEach(el => {
        el.textContent = BRAND_CONFIG.name;
    });
    
    // 更新所有口号
    document.querySelectorAll('.sidebar-slogan, .auth-brand-subtitle').forEach(el => {
        el.textContent = BRAND_CONFIG.slogan;
    });
    
    // 更新 meta 描述
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        document.head.appendChild(metaDesc);
    }
    metaDesc.content = BRAND_CONFIG.description;
    
    // 更新 meta 关键词
    let metaKeywords = document.querySelector('meta[name="keywords"]');
    if (!metaKeywords) {
        metaKeywords = document.createElement('meta');
        metaKeywords.name = 'keywords';
        document.head.appendChild(metaKeywords);
    }
    metaKeywords.content = BRAND_CONFIG.keywords;
}

// 页面加载完成后自动初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBrandConfig);
} else {
    initBrandConfig();
}

export { BRAND_CONFIG };
export default BRAND_CONFIG;
