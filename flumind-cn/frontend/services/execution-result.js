/**
 * 模块名称：ExecutionResult
 * 职责：统一处理 AI 执行结果
 * 
 * 返回格式：
 * {
 *   success: boolean,
 *   result: any,
 *   resultType: 'text' | 'image' | 'images' | 'streaming' | 'multi-cards',
 *   metadata: { executionTime, tokensUsed, model, ... }
 * }
 * 
 * 使用方式：
 * import { ExecutionResult } from './services/execution-result.js';
 * ExecutionResult.handle(board, cardId, result);
 */

const ResultType = {
    TEXT: 'text',
    IMAGE: 'image',
    IMAGES: 'images',
    STREAMING: 'streaming',
    MULTI_CARDS: 'multi-cards',
    ERROR: 'error'
};

const ExecutionResult = {
    ResultType,

    handle(board, cardId, result) {
        if (!result.success) {
            return this.handleError(board, cardId, result);
        }

        switch (result.resultType) {
            case ResultType.TEXT:
                return this.handleText(board, cardId, result);
            case ResultType.IMAGE:
                return this.handleImage(board, cardId, result);
            case ResultType.IMAGES:
                return this.handleImages(board, cardId, result);
            case ResultType.STREAMING:
                return this.handleStreaming(board, cardId, result);
            case ResultType.MULTI_CARDS:
                return this.handleMultiCards(board, cardId, result);
            default:
                return this.handleText(board, cardId, result);
        }
    },

    handleText(board, cardId, result) {
        return {
            type: 'text',
            content: result.result,
            metadata: result.metadata
        };
    },

    handleImage(board, cardId, result) {
        const url = Array.isArray(result.result) ? result.result[0] : result.result;
        return {
            type: 'image',
            url,
            metadata: result.metadata
        };
    },

    handleImages(board, cardId, result) {
        const urls = Array.isArray(result.result) ? result.result : [result.result];
        return {
            type: 'images',
            urls,
            metadata: result.metadata
        };
    },

    handleStreaming(board, cardId, result) {
        return {
            type: 'streaming',
            metadata: result.metadata
        };
    },

    handleMultiCards(board, cardId, result) {
        return {
            type: 'multi-cards',
            pendingCards: result.pendingCards || [],
            pendingConnections: result.pendingConnections || [],
            metadata: result.metadata
        };
    },

    handleError(board, cardId, result) {
        return {
            type: 'error',
            message: result.error?.message || '执行失败',
            code: result.error?.code || 'UNKNOWN'
        };
    },

    isImageResult(resultType) {
        return resultType === ResultType.IMAGE || resultType === ResultType.IMAGES;
    },

    isTextResult(resultType) {
        return resultType === ResultType.TEXT;
    },

    isStreamingResult(resultType) {
        return resultType === ResultType.STREAMING;
    }
};

export { ExecutionResult, ResultType };
