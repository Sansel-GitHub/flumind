/**
 * 将文本中的链接转换为可点击的 HTML
 * 支持 Markdown 链接 [text](url) 和纯 URL
 * @param {string} text - 原始文本
 * @returns {string} 转换后的 HTML
 */
export function renderContentWithLinks(text) {
    if (!text) return '';
    
    let html = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    
    const linkPlaceholders = [];
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, linkText, url) => {
        if (!/^https?:\/\//i.test(url)) return match;
        const placeholder = `__LINK_PLACEHOLDER_${linkPlaceholders.length}__`;
        linkPlaceholders.push(`<a href="${url}" target="_blank" rel="noopener noreferrer" class="card-link">${linkText}</a>`);
        return placeholder;
    });
    
    html = html.replace(/(https?:\/\/[^\s<]+)/g, (match, url) => {
        if (url.includes('__LINK_PLACEHOLDER_')) return match;
        const placeholder = `__LINK_PLACEHOLDER_${linkPlaceholders.length}__`;
        linkPlaceholders.push(`<a href="${url}" target="_blank" rel="noopener noreferrer" class="card-link">${url}</a>`);
        return placeholder;
    });
    
    linkPlaceholders.forEach((link, index) => {
        html = html.replace(`__LINK_PLACEHOLDER_${index}__`, link);
    });
    
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

export { autoResizeCard } from './resize.js';

export default {
    renderContentWithLinks
};
