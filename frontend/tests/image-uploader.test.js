import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ImageUploader } from '../upload/image-uploader.js';

describe('ImageUploader', () => {
    let imageUploader;
    let mockBoard;
    let mockApiManager;
    let mockSupabaseManager;

    beforeEach(() => {
        mockApiManager = {
            currentUser: { id: 'user1', name: 'Test User' },
            uploadImage: vi.fn(() => Promise.resolve('https://example.com/image.webp'))
        };
        
        mockSupabaseManager = {
            triggerAutoSave: vi.fn()
        };
        
        mockBoard = {
            cards: [],
            uploadingCount: 0,
            showToast: vi.fn(),
            createCard: vi.fn(() => ({ id: 'new-card' })),
            updateCard: vi.fn(),
            saveToStorage: vi.fn(),
            cardsLayer: {
                querySelector: vi.fn(() => ({
                    querySelector: vi.fn(() => ({ src: '' })),
                    classList: { add: vi.fn(), remove: vi.fn() }
                }))
            }
        };
        imageUploader = new ImageUploader(mockBoard, {
            apiManager: mockApiManager,
            supabaseManager: mockSupabaseManager
        });
    });

    describe('constructor', () => {
        it('应该正确初始化 board 引用', () => {
            expect(imageUploader.board).toBe(mockBoard);
        });

        it('应该正确接收注入的 apiManager', () => {
            expect(imageUploader.apiManager).toBe(mockApiManager);
        });

        it('应该正确接收注入的 supabaseManager', () => {
            expect(imageUploader.supabaseManager).toBe(mockSupabaseManager);
        });

        it('没有注入 apiManager 时应该返回 null', () => {
            const uploader = new ImageUploader(mockBoard, {});
            expect(uploader.apiManager).toBeNull();
        });
    });

    describe('compressImage', () => {
        it('应该存在 compressImage 方法', () => {
            expect(typeof imageUploader.compressImage).toBe('function');
        });
    });

    describe('uploadImageToStorageInBackground', () => {
        it('应该存在 uploadImageToStorageInBackground 方法', () => {
            expect(typeof imageUploader.uploadImageToStorageInBackground).toBe('function');
        });
    });
});
