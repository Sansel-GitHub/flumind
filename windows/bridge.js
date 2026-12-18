// Match the Mac desktop storage interface. Only the local top-level page can call it.
(() => {
    if (window !== top || location.href !== 'https://flumind.invalid/index.html') return;
    const pending = new Map();
    let sequence = 0;
    chrome.webview.addEventListener('message', ({data}) => {
        const promise = pending.get(data.seq);
        if (!promise) return;
        pending.delete(data.seq);
        if (data.error) promise.reject(new Error(data.error));
        else promise.resolve(data.value);
    });
    const storage = {
        postMessage(request) {
            return new Promise((resolve, reject) => {
                const seq = ++sequence;
                pending.set(seq, { resolve, reject });
                try { chrome.webview.postMessage({seq, request}); }
                catch (err) { pending.delete(seq); reject(err); }
            });
        }
    };
    window.webkit = { messageHandlers: { storage } };
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelector('#closeEditModal').textContent = 'Esc / Ctrl+Enter';
        document.querySelector('[data-mode="grid"] .option-desc').textContent = 'Ctrl+Shift+L';
    });
    // Keep card copy/paste separate from regular text editing.
    document.addEventListener('keydown', e => {
        if (e.ctrlKey && e.key.toLowerCase() === 'c' && !e.altKey && !e.shiftKey) {
            const text = window.flumindCopy?.();
            if (text) {
                e.preventDefault();
                e.stopImmediatePropagation();
                navigator.clipboard.writeText(text).catch(() => {});
            }
        }
    }, true);
})();
