/**
 * 模块名称：文本解析器
 * 职责：将用户输入的纯文本解析为层级树结构
 * 
 * 支持格式：
 * - 缩进格式（空格/Tab）
 * - Markdown 标题格式
 * - 浮墨风格列表符号（•、○、▪ 等）
 * 
 * 使用方式：
 * import { TextParser } from './utils/text-parser.js';
 * const parser = new TextParser();
 * const result = parser.parse(text);
 */
class TextParser {
    constructor() {
        this.indentUnits = {
            spaces2: 2,
            spaces4: 4,
            tab: 1
        };
    }

    parse(text) {
        if (!text || text.trim() === '') {
            return {
                nodes: [],
                totalCount: 0,
                maxDepth: 0,
                format: 'indent'
            };
        }

        const format = this.detectFormat(text);
        const lines = text.split('\n').filter(line => line.trim() !== '');

        let nodes = [];

        if (format === 'markdown') {
            nodes = this.parseMarkdownHeadings(lines);
        } else {
            nodes = this.parseIndentedText(lines);
        }

        const totalCount = this.countNodes(nodes);
        const maxDepth = this.getMaxDepth(nodes);

        return {
            nodes,
            totalCount,
            maxDepth,
            format
        };
    }

    detectFormat(text) {
        const lines = text.split('\n').filter(line => line.trim() !== '');

        if (lines.length === 0) {
            return 'indent';
        }

        const markdownLines = lines.filter(line => /^\s*#{1,6}\s+/.test(line));

        if (markdownLines.length === lines.length) {
            return 'markdown';
        } else if (markdownLines.length > 0) {
            return 'markdown';
        }

        return 'indent';
    }

    parseIndentedText(lines) {
        const nodes = [];
        const stack = [];

        const bulletLevelMap = {
            '•': 1,
            '●': 1,
            '○': 2,
            '◦': 2,
            '▪': 3,
            '■': 3,
            '▫': 4,
            '□': 4,
            '◆': 1,
            '◇': 2,
            '►': 1,
            '▻': 2,
        };
        
        const hasBulletMarkers = lines.some(line => {
            const trimmed = line.trim();
            for (const bullet of Object.keys(bulletLevelMap)) {
                if (trimmed.startsWith(bullet + ' ') || trimmed.startsWith(bullet + '\t')) {
                    return true;
                }
            }
            return false;
        });

        const lineIndents = lines.map(line => {
            const leadingWhitespace = line.match(/^(\s*)/)[1];
            const normalized = leadingWhitespace.replace(/\t/g, '    ');
            const content = line.trim();
            
            let bulletLevel = 0;
            if (hasBulletMarkers) {
                for (const [bullet, level] of Object.entries(bulletLevelMap)) {
                    if (content.startsWith(bullet + ' ') || content.startsWith(bullet + '\t') || content.startsWith(bullet)) {
                        bulletLevel = level;
                        break;
                    }
                }
            }
            
            return {
                indent: normalized.length,
                content: content,
                bulletLevel: bulletLevel
            };
        }).filter(item => item.content);

        let indentToLevel;
        if (hasBulletMarkers) {
            indentToLevel = null;
        } else {
            const uniqueIndents = [...new Set(lineIndents.map(item => item.indent))].sort((a, b) => a - b);
            indentToLevel = new Map();
            uniqueIndents.forEach((indent, index) => {
                indentToLevel.set(indent, index + 1);
            });
        }

        lineIndents.forEach((item, index) => {
            let level;
            if (hasBulletMarkers && item.bulletLevel > 0) {
                level = item.bulletLevel;
            } else if (indentToLevel) {
                level = indentToLevel.get(item.indent);
            } else {
                level = 1;
            }
            
            const text = this.stripListMarkers(item.content);

            if (!text) return;

            const node = {
                id: `node-${Date.now()}-${index}`,
                text: text,
                level: level,
                children: []
            };

            if (level === 1) {
                nodes.push(node);
                stack.length = 0;
                stack.push({ node, level });
            } else {
                while (stack.length > 0 && stack[stack.length - 1].level >= level) {
                    stack.pop();
                }

                if (stack.length > 0) {
                    const parent = stack[stack.length - 1].node;
                    parent.children.push(node);
                    node.parent = parent;
                } else {
                    nodes.push(node);
                }

                stack.push({ node, level });
            }
        });

        return nodes;
    }

    detectIndentUnit(lines) {
        let hasTab = false;
        let hasSpaces = false;
        const spaceIndents = [];
        
        for (const line of lines) {
            const leadingWhitespace = line.match(/^(\s*)/)[1];
            if (!leadingWhitespace) continue;
            
            if (leadingWhitespace.includes('\t')) {
                hasTab = true;
            }
            
            const pureSpaces = leadingWhitespace.replace(/\t/g, '');
            if (pureSpaces.length > 0) {
                hasSpaces = true;
                spaceIndents.push(pureSpaces.length);
            }
        }
        
        if (hasTab) {
            if (spaceIndents.length > 0) {
                const minSpaceIndent = Math.min(...spaceIndents);
                if (minSpaceIndent <= 2) return -2;
                if (minSpaceIndent <= 4) return -4;
                return -minSpaceIndent;
            }
            return -1;
        }
        
        if (spaceIndents.length === 0) {
            return 2;
        }
        
        const minIndent = Math.min(...spaceIndents);
        if (minIndent <= 2) return 2;
        if (minIndent <= 4) return 4;
        return minIndent;
    }

    parseMarkdownHeadings(lines) {
        const nodes = [];
        const stack = [];
        
        const indentUnit = this.detectIndentUnit(lines);

        lines.forEach((line, index) => {
            const match = line.match(/^\s*(#{1,6})\s+(.+)$/);

            let level, text;

            if (match) {
                level = match[1].length;
                text = match[2].trim();
            } else {
                const indentInfo = this.getIndentLevel(line, indentUnit);
                level = indentInfo.level + 1;
                text = this.stripListMarkers(indentInfo.content);
            }

            if (!text) return;

            const node = {
                id: `node-${Date.now()}-${index}`,
                text: text,
                level: level,
                children: []
            };

            if (level === 1) {
                nodes.push(node);
                stack.length = 0;
                stack.push({ node, level });
            } else {
                while (stack.length > 0 && stack[stack.length - 1].level >= level) {
                    stack.pop();
                }

                if (stack.length > 0) {
                    const parent = stack[stack.length - 1].node;
                    parent.children.push(node);
                    node.parent = parent;
                } else {
                    nodes.push(node);
                }

                stack.push({ node, level });
            }
        });

        return nodes;
    }

    getIndentLevel(line, indentUnit = 2) {
        const leadingWhitespace = line.match(/^(\s*)/)[1];
        const content = line.trim();

        if (!leadingWhitespace) {
            return { level: 0, content };
        }

        const tabCount = (leadingWhitespace.match(/\t/g) || []).length;
        const pureSpaces = leadingWhitespace.replace(/\t/g, '');
        const spaceCount = pureSpaces.length;

        let level = 0;

        if (indentUnit < 0) {
            level = tabCount;
            
            if (indentUnit < -1 && spaceCount > 0) {
                const spaceUnit = Math.abs(indentUnit);
                level += Math.floor(spaceCount / spaceUnit);
            } else if (indentUnit === -1 && spaceCount > 0) {
                level += Math.floor(spaceCount / 4);
            }
        } else {
            const totalSpaces = tabCount * indentUnit + spaceCount;
            level = Math.floor(totalSpaces / indentUnit);
        }

        return { level, content };
    }

    stripListMarkers(text) {
        return text
            .replace(/^[-*]\s+/, '')
            .replace(/^\d+\.\s+/, '')
            .replace(/^[•●○◦▪■▫□◆◇►▻]\s*/, '')
            .trim();
    }

    prettyPrint(nodes) {
        const lines = [];

        const printNode = (node, depth) => {
            const indent = '  '.repeat(depth);
            lines.push(indent + node.text);

            if (node.children && node.children.length > 0) {
                node.children.forEach(child => printNode(child, depth + 1));
            }
        };

        nodes.forEach(node => printNode(node, 0));

        return lines.join('\n');
    }

    countNodes(nodes) {
        let count = 0;

        const countRecursive = (nodeList) => {
            nodeList.forEach(node => {
                count++;
                if (node.children && node.children.length > 0) {
                    countRecursive(node.children);
                }
            });
        };

        countRecursive(nodes);
        return count;
    }

    getMaxDepth(nodes) {
        if (nodes.length === 0) return 0;

        let maxDepth = 0;

        const getDepth = (nodeList, currentDepth) => {
            nodeList.forEach(node => {
                maxDepth = Math.max(maxDepth, currentDepth);
                if (node.children && node.children.length > 0) {
                    getDepth(node.children, currentDepth + 1);
                }
            });
        };

        getDepth(nodes, 1);
        return maxDepth;
    }
}

export { TextParser };

console.log('[TextParser] 模块已加载');
