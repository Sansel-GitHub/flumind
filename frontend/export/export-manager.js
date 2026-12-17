/**
 * 模块名称：ExportManager
 */

import { ServiceLocator } from '../core/service-locator.js';

class ExportManager {
    constructor(board, { apiManager } = {}) {
        this.board = board;
        this._apiManager = apiManager;
    }

    get apiManager() {
        if (this._apiManager) return this._apiManager;
        return ServiceLocator.has('api') ? ServiceLocator.get('api') : null;
    }

    getCardsToExport(mode, selectedCardIds) {
        const { cards } = this.board;
        if (mode === 'partial' && selectedCardIds) {
            return cards.filter(card => selectedCardIds.has(card.id));
        }
        return cards;
    }

    getConnectionsToExport(mode, selectedCardIds) {
        const { connections } = this.board;
        if (mode === 'partial' && selectedCardIds) {
            return connections.filter(conn => 
                selectedCardIds.has(conn.from) && selectedCardIds.has(conn.to)
            );
        }
        return connections;
    }

    getGroupsToExport(mode, selectedCardIds) {
        const { cardGroups } = this.board;
        if (mode === 'partial' && selectedCardIds) {
            return cardGroups.filter(group => 
                group.cardIds.some(cardId => selectedCardIds.has(cardId))
            );
        }
        return cardGroups;
    }

    calculateExportBounds(cardsToExport) {
        const { cardsLayer } = this.board;
        
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        
        cardsToExport.forEach(card => {
            const cardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
            if (cardEl) {
                const width = cardEl.offsetWidth || 250;
                const height = cardEl.offsetHeight || 150;
                
                minX = Math.min(minX, card.x);
                minY = Math.min(minY, card.y);
                maxX = Math.max(maxX, card.x + width);
                maxY = Math.max(maxY, card.y + height);
            }
        });
        
        const padding = 100;
        return {
            minX: minX - padding,
            minY: minY - padding,
            maxX: maxX + padding,
            maxY: maxY + padding,
            width: maxX - minX + padding * 2,
            height: maxY - minY + padding * 2
        };
    }

    calculateGroupBounds(cardIds) {
        return this.board.calculateGroupBounds(cardIds);
    }

    generateExportFilename(mode, cardCount) {
        const now = new Date();
        const dateStr = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
            .map(n => String(n).padStart(2, '0')).join('');
        const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '');
        
        if (mode === 'partial') {
            return `partial_export_${cardCount}cards_${dateStr}_${timeStr}.png`;
        }
        return `superboard_${cardCount}cards_${dateStr}_${timeStr}.png`;
    }

    async exportToPNG(options = { mode: 'full', selectedCardIds: null }) {
        const { mode = 'full', selectedCardIds = null } = options;
        const { 
            cards, 
            canvas, 
            cardsLayer, 
            lineStyle, 
            showToast, 
            updateCanvasTransform,
            calculateOptimalPosition,
            getCardConnectorPoint,
            createPathData
        } = this.board;
        
        if (cards.length === 0) {
            showToast.call(this.board, '⚠️ 画布为空，无法导出');
            return;
        }
        
        if (mode === 'partial') {
            if (!selectedCardIds || selectedCardIds.size < 1) {
                showToast.call(this.board, '⚠️ 请至少选中 1 个卡片');
                return;
            }
        }

        const exportBtn = document.getElementById('exportBtn');
        if (exportBtn && exportBtn.disabled) return;

        let exportContainer = null;
        let savedScale = null;
        let savedOffsetX = null;
        let savedOffsetY = null;

        try {
            if (exportBtn) {
                exportBtn.disabled = true;
                exportBtn.textContent = '🔄 导出中...';
            }
            const loadingMessage = mode === 'partial' ? '📸 正在生成局部图片...' : '📸 正在生成高清图片...';
            showToast.call(this.board, loadingMessage);

            savedScale = canvas.scale;
            savedOffsetX = canvas.offsetX;
            savedOffsetY = canvas.offsetY;

            console.log('[导出] 保存画布状态:', { scale: savedScale, offsetX: savedOffsetX, offsetY: savedOffsetY });

            this.board.canvas.scale = 1;
            this.board.canvas.offsetX = 0;
            this.board.canvas.offsetY = 0;
            updateCanvasTransform.call(this.board);

            await new Promise(resolve => setTimeout(resolve, 100));

            const cardsToExport = this.getCardsToExport(mode, selectedCardIds);
            const connectionsToExport = this.getConnectionsToExport(mode, selectedCardIds);
            const groupsToExport = this.getGroupsToExport(mode, selectedCardIds);

            console.log(`[导出] 模式: ${mode}, 卡片数: ${cardsToExport.length}, 连线数: ${connectionsToExport.length}, 组数: ${groupsToExport.length}`);

            const bounds = this.calculateExportBounds(cardsToExport);
            const contentMinX = bounds.minX;
            const contentMinY = bounds.minY;
            const contentWidth = bounds.width;
            const contentHeight = bounds.height;

            console.log('[导出] 内容区域:', `minX=${contentMinX.toFixed(0)}, minY=${contentMinY.toFixed(0)}, width=${contentWidth.toFixed(0)}, height=${contentHeight.toFixed(0)}`);

            const isDarkMode = document.body.classList.contains('dark-mode');
            const backgroundColor = mode === 'partial' 
                ? 'transparent' 
                : (isDarkMode ? '#1a1a1e' : '#ffffff');

            exportContainer = document.createElement('div');
            exportContainer.style.position = 'absolute';
            exportContainer.style.left = '-99999px';
            exportContainer.style.top = '-99999px';
            exportContainer.style.width = contentWidth + 'px';
            exportContainer.style.height = contentHeight + 'px';
            exportContainer.style.backgroundColor = backgroundColor;
            exportContainer.style.overflow = 'hidden';
            document.body.appendChild(exportContainer);

            const exportSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            exportSvg.style.position = 'absolute';
            exportSvg.style.top = '0';
            exportSvg.style.left = '0';
            exportSvg.style.width = '100%';
            exportSvg.style.height = '100%';
            exportSvg.style.pointerEvents = 'none';
            exportSvg.setAttribute('width', contentWidth);
            exportSvg.setAttribute('height', contentHeight);
            exportSvg.setAttribute('viewBox', `0 0 ${contentWidth} ${contentHeight}`);
            exportContainer.appendChild(exportSvg);

            const exportGroupsLayer = document.createElement('div');
            exportGroupsLayer.style.position = 'absolute';
            exportGroupsLayer.style.top = '0';
            exportGroupsLayer.style.left = '0';
            exportGroupsLayer.style.width = '100%';
            exportGroupsLayer.style.height = '100%';
            exportGroupsLayer.style.pointerEvents = 'none';
            exportContainer.appendChild(exportGroupsLayer);

            const exportCardsLayer = document.createElement('div');
            exportCardsLayer.style.position = 'absolute';
            exportCardsLayer.style.top = '0';
            exportCardsLayer.style.left = '0';
            exportCardsLayer.style.width = '100%';
            exportCardsLayer.style.height = '100%';
            exportContainer.appendChild(exportCardsLayer);

            groupsToExport.forEach(group => {
                if (group.element) {
                    const clonedGroup = group.element.cloneNode(true);
                    const groupBounds = this.calculateGroupBounds(group.cardIds);
                    if (groupBounds) {
                        clonedGroup.style.position = 'absolute';
                        clonedGroup.style.left = (groupBounds.x - contentMinX) + 'px';
                        clonedGroup.style.top = (groupBounds.y - contentMinY) + 'px';
                        clonedGroup.style.transform = 'none';
                        exportGroupsLayer.appendChild(clonedGroup);
                    }
                }
            });

            cardsToExport.forEach(card => {
                const originalCardEl = cardsLayer.querySelector(`[data-id="${card.id}"]`);
                if (originalCardEl) {
                    const clonedCard = originalCardEl.cloneNode(true);
                    clonedCard.style.position = 'absolute';
                    clonedCard.style.left = (card.x - contentMinX) + 'px';
                    clonedCard.style.top = (card.y - contentMinY) + 'px';
                    clonedCard.style.transform = 'none';
                    exportCardsLayer.appendChild(clonedCard);
                }
            });

            connectionsToExport.forEach(conn => {
                const fromCard = cardsToExport.find(c => c.id === conn.from);
                const toCard = cardsToExport.find(c => c.id === conn.to);
                if (!fromCard || !toCard) return;

                const fromCardEl = cardsLayer.querySelector(`[data-id="${fromCard.id}"]`);
                const toCardEl = cardsLayer.querySelector(`[data-id="${toCard.id}"]`);

                const optimalFromPos = calculateOptimalPosition.call(this.board, fromCard, toCard);
                const optimalToPos = calculateOptimalPosition.call(this.board, toCard, fromCard);

                const fromPoint = getCardConnectorPoint.call(this.board, fromCard, optimalFromPos, fromCardEl);
                const toPoint = getCardConnectorPoint.call(this.board, toCard, optimalToPos, toCardEl);

                const adjustedFromPoint = {
                    x: fromPoint.x - contentMinX,
                    y: fromPoint.y - contentMinY
                };
                const adjustedToPoint = {
                    x: toPoint.x - contentMinX,
                    y: toPoint.y - contentMinY
                };

                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', createPathData.call(this.board, adjustedFromPoint, adjustedToPoint, optimalFromPos, optimalToPos));
                path.style.fill = 'none';
                path.style.stroke = isDarkMode ? '#4a4a4e' : '#999999';
                path.style.strokeWidth = '2px';
                path.style.strokeLinecap = 'round';
                path.style.strokeLinejoin = 'round';
                if (lineStyle === 'dashed') {
                    path.style.strokeDasharray = '8, 4';
                }
                exportSvg.appendChild(path);
            });

            console.log('[导出] 卡片和连接线已复制到导出容器');

            const isPremium = this.apiManager?.currentUser?.isPremium;
            if (!isPremium) {
                const logoText = document.createElement('div');
                logoText.textContent = 'Flumind';
                logoText.style.position = 'absolute';
                logoText.style.left = '20px';
                logoText.style.top = '20px';
                logoText.style.zIndex = '9999';
                logoText.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
                logoText.style.fontSize = '14px';
                logoText.style.fontWeight = '500';
                logoText.style.letterSpacing = '0.5px';
                logoText.style.color = isDarkMode ? 'rgba(255, 255, 255, 0.5)' : 'rgba(0, 0, 0, 0.4)';
                
                exportContainer.appendChild(logoText);
                console.log('[导出] 已添加 Logo 水印（免费用户）');
            }

            await new Promise(resolve => setTimeout(resolve, 200));

            console.log('[导出] 开始截图...');

            const html2canvas = (await import('html2canvas')).default;
            const canvasEl = await html2canvas(exportContainer, {
                scale: Math.min(3, Math.sqrt(15000000 / (contentWidth * contentHeight)),
                    12000 / Math.max(contentWidth, contentHeight)),
                backgroundColor: backgroundColor,
                logging: false,
                useCORS: true,
                allowTaint: true
            });

            console.log('[导出] 截图完成:', canvasEl.width, 'x', canvasEl.height);

            document.body.removeChild(exportContainer);

            this.board.canvas.scale = savedScale;
            this.board.canvas.offsetX = savedOffsetX;
            this.board.canvas.offsetY = savedOffsetY;
            updateCanvasTransform.call(this.board);

            console.log('[导出] 画布状态已恢复');

            const cardCount = cardsToExport.length;
            const filename = this.generateExportFilename(mode, cardCount);

            const blob = await new Promise(resolve => canvasEl.toBlob(resolve, 'image/png'));
            if (!blob) throw new Error('无法生成 PNG');
            if (this.apiManager?.localDesktop) {
                const written = await this.apiManager.exportPNG(blob, filename);
                if (!written) return;
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            showToast.call(this.board, mode === 'partial' ? '✅ 局部导出成功！' : '✅ 高清图片已导出！');
            return true;

        } catch (error) {
            console.error('[导出] PNG 导出失败:', error);
            
            let errorMessage = '❌ 导出失败，请重试';
            if (error.message) {
                console.error('[导出] 错误详情:', error.message);
                if (error.message.includes('html2canvas')) {
                    errorMessage = '❌ 截图失败，请重试';
                } else if (error.message.includes('Blob')) {
                    errorMessage = '❌ 文件生成失败，请重试';
                }
            }
            showToast.call(this.board, errorMessage);

            if (exportContainer && exportContainer.parentNode) {
                try {
                    document.body.removeChild(exportContainer);
                    console.log('[导出] 已清理临时容器');
                } catch (cleanupError) {
                    console.error('[导出] 清理临时容器失败:', cleanupError);
                }
            }

            if (savedScale !== null && savedOffsetX !== null && savedOffsetY !== null) {
                try {
                    this.board.canvas.scale = savedScale;
                    this.board.canvas.offsetX = savedOffsetX;
                    this.board.canvas.offsetY = savedOffsetY;
                    updateCanvasTransform.call(this.board);
                    console.log('[导出] 画布状态已恢复');
                } catch (restoreError) {
                    console.error('[导出] 恢复画布状态失败:', restoreError);
                }
            }

        } finally {
            if (exportBtn) {
                exportBtn.disabled = false;
                exportBtn.textContent = '📤 导出';
            }
        }
    }
}

export { ExportManager };

console.log('[ExportManager] 导出功能模块已加载');
