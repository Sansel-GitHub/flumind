/**
 * 模块名称：AIAnimation
 * 职责：AI 执行过程中的动画效果管理
 * 
 * 动画类型：
 * - ai-target: 当前执行的卡片（绿色脉冲）
 * - ai-active: 连接线（紫色高亮）
 */

const CSS_CLASSES = {
    TARGET: 'ai-target',
    ACTIVE: 'ai-active'
};

const SELECTORS = {
    CARD: (id) => `[data-id="${id}"]`,
    CONNECTION: (id) => `[data-connection-id="${id}"]`
};

class AIAnimation {
    static start(cardId, connections = [], cards = []) {
        const cardEl = document.querySelector(SELECTORS.CARD(cardId));
        if (cardEl) {
            cardEl.classList.add(CSS_CLASSES.TARGET);
        }

        connections.forEach(conn => {
            if (conn.to === cardId) {
                conn._aiAnimating = true;
                
                const connEls = document.querySelectorAll(SELECTORS.CONNECTION(conn.id));
                connEls.forEach(el => {
                    if (el.classList.contains('connection')) {
                        el.classList.add(CSS_CLASSES.ACTIVE);
                    }
                });

                const upstreamCardEl = document.querySelector(SELECTORS.CARD(conn.from));
                if (upstreamCardEl) {
                    upstreamCardEl.classList.add(CSS_CLASSES.ACTIVE);
                }
            }
        });
    }

    static stop(cardId, connections = []) {
        const cardEl = document.querySelector(SELECTORS.CARD(cardId));
        if (cardEl) {
            cardEl.classList.remove(CSS_CLASSES.TARGET);
        }

        connections.forEach(conn => {
            if (conn.to === cardId) {
                conn._aiAnimating = false;
                
                const connEls = document.querySelectorAll(SELECTORS.CONNECTION(conn.id));
                connEls.forEach(el => {
                    if (el.classList.contains('connection')) {
                        el.classList.remove(CSS_CLASSES.ACTIVE);
                    }
                });

                const upstreamCardEl = document.querySelector(SELECTORS.CARD(conn.from));
                if (upstreamCardEl) {
                    upstreamCardEl.classList.remove(CSS_CLASSES.ACTIVE);
                }
            }
        });
    }

    static stopAll(connections = []) {
        document.querySelectorAll(`.${CSS_CLASSES.TARGET}`).forEach(el => {
            el.classList.remove(CSS_CLASSES.TARGET);
        });

        document.querySelectorAll(`.${CSS_CLASSES.ACTIVE}`).forEach(el => {
            el.classList.remove(CSS_CLASSES.ACTIVE);
        });

        connections.forEach(conn => {
            conn._aiAnimating = false;
        });
    }

    static updateStatus(cardId, status) {
        const cardEl = document.querySelector(SELECTORS.CARD(cardId));
        if (!cardEl) return;

        const statusIndicator = cardEl.querySelector('.ai-status-indicator');
        if (statusIndicator) {
            statusIndicator.className = 'ai-status-indicator';
            const statusClass = {
                draft: 'status-draft',
                executing: 'status-executing',
                completed: 'status-completed',
                error: 'status-failed',
                failed: 'status-failed'
            }[status];
            if (statusClass) {
                statusIndicator.classList.add(statusClass);
            }
        }

        const executeBtn = cardEl.querySelector('.ai-execute-btn');
        if (executeBtn) {
            if (status === 'executing') {
                executeBtn.innerHTML = '<i class="ri-stop-fill"></i>';
                executeBtn.title = '终止执行';
                executeBtn.dataset.mode = 'stop';
            } else {
                executeBtn.innerHTML = '<i class="ri-play-fill"></i>';
                executeBtn.title = '执行 AI';
                executeBtn.dataset.mode = 'play';
            }
        }
    }
}

export { AIAnimation };
