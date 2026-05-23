export const ADMIN_EMAILS = [
    'admin@flumind.cn',
    'dev@flumind.cn'
];

export function isAdminUser(user) {
    if (!user) return false;
    return ADMIN_EMAILS.includes(user.email) || user.role === 'admin';
}

export const API_BASE_URL = (() => {
    if (typeof window === 'undefined') return '/api';
    const hostname = window.location.hostname;
    const isProduction = hostname === 'flumind.cn' || 
                         hostname === 'www.flumind.cn' ||
                         hostname === 'dev.flumind.cn' ||
                         hostname === '8.129.160.42';
    return window.API_BASE_URL || (isProduction ? '/api' : 'http://localhost:3001/api');
})();
