import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExportManager } from '../export/export-manager.js';

describe('ExportManager', () => {
    let exportManager;
    let mockBoard;

    beforeEach(() => {
        mockBoard = {
            cards: [],
            connections: [],
            canvas: { offsetX: 0, offsetY: 0, scale: 1 },
            cardsLayer: {
                querySelector: vi.fn(() => ({
                    offsetWidth: 200,
                    offsetHeight: 150,
                    style: {}
                })),
                querySelectorAll: vi.fn(() => [])
            },
            connectionsLayer: {
                querySelectorAll: vi.fn(() => [])
            },
            showToast: vi.fn(),
            lineStyle: 'bezier',
            updateCanvasTransform: vi.fn(),
            calculateOptimalPosition: vi.fn(() => 'right'),
            getCardConnectorPoint: vi.fn(() => ({ x: 100, y: 75 })),
            createPathData: vi.fn(() => 'M 0 0 L 100 100')
        };
        exportManager = new ExportManager(mockBoard);
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(exportManager.board).toBe(mockBoard);
        });
    });

    describe('exportToPNG', () => {
        it('空画布时应显示提示', async () => {
            mockBoard.cards = [];
            await exportManager.exportToPNG();
            expect(mockBoard.showToast).toHaveBeenCalledWith('⚠️ 画布为空，无法导出');
        });
    });
});
