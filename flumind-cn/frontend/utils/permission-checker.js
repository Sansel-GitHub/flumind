/**
 * AI 功能权限检查器
 * 
 * 使用方式：
 * import { PermissionChecker } from './utils/permission-checker.js';
 * const canUse = PermissionChecker.canUseAIFeature(user);
 */
class PermissionChecker {
    static isAdmin(userEmail) {
        if (!userEmail) return false;
        const adminEmails = ['sansel@zhiyubrand.com', 'b@11.com'];
        return adminEmails.includes(userEmail.toLowerCase());
    }

    static canUseAIFeature(user) {
        return true;
    }
}

export { PermissionChecker };

console.log('[PermissionChecker] 权限检查器模块已加载');
