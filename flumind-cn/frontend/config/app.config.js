export function isAdminUser(user) {
    if (!user) return false;
    return user.role === 'admin';
}

export const API_BASE_URL = (() => {
    if (typeof window === 'undefined') return '/api';
    return window.API_BASE_URL || '/api';
})();
