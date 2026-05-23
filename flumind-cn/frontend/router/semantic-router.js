/**
 * @module semantic-router.js
 * @description 语义路由 - 根据提示词内容决定执行路径
 *   1. 路由规则与后端 aiCapabilities.js 保持一致
 *   2. 关键词列表从此文件集中管理（前后端各自维护，但结构统一）
 *   3. 路由类型枚举与后端 ROUTE_RULES 对应
 * @入口 SemanticRouter.route(card, boardData)
 * @核心能力 根据卡片内容自动判断走哪条 AI 路径
 */

const IMAGE_GENERATION_KEYWORDS = [
    '生图', '出图', '画图', '绘图', '作图', '做图',
    '生成图', '生成图片', '图片生成', '生成一张', '生成一幅',
    '做这个', '做一个', '做一张', '做一幅', '帮我做',
    '海报', '生成海报', '设计图', '概念图', '效果图', '渲染图',
    '字体设计', '排版设计', '视觉设计', '平面设计',
    'ip设计', 'ip形象', '角色设计', '吉祥物', '卡通形象', '品牌设计',
    'logo设计', '插画', '插图', '手绘', '漫画', '3d插画',
    'generate image', 'create image', 'draw', 'poster',
    'ip design', 'character design', 'mascot', 'illustration', 'logo design'
];

const VISION_KEYWORDS = [
    '分析图片', '识别图片',
    '分析这张图片', '识别这张图片', '倒推这张图片',
    '倒推提示词', '描述这张图片', '图片提示词',
    '这张图的提示词', '图的提示词', '描述图',
    'describe this image', 'analyze this image', 'what is this image'
];

const RouteType = {
    TEXT_TO_TEXT: 'text-to-text',
    TEXT_TO_IMAGE: 'text-to-image',
    IMAGE_TO_IMAGE: 'image-to-image',
    IMAGE_VISION: 'image-vision'
};

const SemanticRouter = {
    RouteType,

    isTextToImagePrompt(prompt) {
        if (!prompt) return false;
        const lowerPrompt = prompt.toLowerCase();
        return IMAGE_GENERATION_KEYWORDS.some(kw => lowerPrompt.includes(kw));
    },

    isVisionPrompt(prompt) {
        if (!prompt) return false;
        const lowerPrompt = prompt.toLowerCase();
        return VISION_KEYWORDS.some(kw => lowerPrompt.includes(kw))
            || (lowerPrompt.includes('图片') && lowerPrompt.includes('提示词'));
    },

    collectUpstreamImages(cardId, boardData) {
        const { cards = [], connections = [] } = boardData;
        const incomingConns = connections.filter(conn => conn.to === cardId);
        const images = [];

        for (const conn of incomingConns) {
            const upstreamCard = cards.find(c => c.id === conn.from);
            if (upstreamCard?.image) {
                const imgUrl = Array.isArray(upstreamCard.image) 
                    ? upstreamCard.image[0] 
                    : upstreamCard.image;
                if (imgUrl && !imgUrl.startsWith('blob:')) {
                    images.push({ url: imgUrl, cardId: upstreamCard.id });
                }
            }
        }

        return images;
    },

    route(card, boardData = { cards: [], connections: [] }) {
        if (!card) {
            return { type: RouteType.TEXT_TO_TEXT, reason: '无卡片数据' };
        }

        const prompt = card.content || card.title || '';
        const upstreamImages = this.collectUpstreamImages(card.id, boardData);
        const hasUpstreamImages = upstreamImages.length > 0;

        console.log('[SemanticRouter] 路由判断 - 卡片ID:', card.id);
        console.log('[SemanticRouter] 路由判断 - 提示词:', prompt);
        console.log('[SemanticRouter] 路由判断 - 上游图片数量:', upstreamImages.length, upstreamImages);
        console.log('[SemanticRouter] 路由判断 - 是图像识别提示词?', this.isVisionPrompt(prompt));
        console.log('[SemanticRouter] 路由判断 - 是文生图提示词?', this.isTextToImagePrompt(prompt));

        if (hasUpstreamImages) {
            if (this.isVisionPrompt(prompt)) {
                const result = { 
                    type: RouteType.IMAGE_VISION, 
                    reason: '上游有图片 + 识别关键词',
                    imageCount: upstreamImages.length 
                };
                console.log('[SemanticRouter] 路由结果 - 图像识别:', result);
                return result;
            }
            const result = { 
                type: RouteType.IMAGE_TO_IMAGE, 
                reason: '上游有图片，默认图生图',
                imageCount: upstreamImages.length 
            };
            console.log('[SemanticRouter] 路由结果 - 图生图:', result);
            return result;
        }

        if (this.isTextToImagePrompt(prompt)) {
            const result = { 
                type: RouteType.TEXT_TO_IMAGE, 
                reason: '提示词包含生图关键词' 
            };
            console.log('[SemanticRouter] 路由结果 - 文生图:', result);
            return result;
        }

        const result = { 
            type: RouteType.TEXT_TO_TEXT, 
            reason: '纯文字提示词' 
        };
        console.log('[SemanticRouter] 路由结果 - 文生文:', result);
        return result;
    },

    getRouteDescription(routeType) {
        const descriptions = {
            [RouteType.TEXT_TO_TEXT]: '📝 文生文 → 智谱',
            [RouteType.TEXT_TO_IMAGE]: '🎨 文生图 → 即梦',
            [RouteType.IMAGE_TO_IMAGE]: '🖼️ 图生图 → 即梦',
            [RouteType.IMAGE_VISION]: '👁️ 图像识别 → 硅基流动'
        };
        return descriptions[routeType] || '❓ 未知路由';
    }
};

export { SemanticRouter, RouteType };
