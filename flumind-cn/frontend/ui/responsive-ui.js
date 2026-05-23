import { ServiceLocator } from '../core/service-locator.js';

class ResponsiveUI {
    constructor(board) {
        this.board = board;
        this.breakpoint = this.getBreakpoint();
        this.sidebarOpen = false;
        
        this.init();
    }
    
    getBreakpoint() {
        const width = window.innerWidth;
        if (width < 768) return 'mobile';
        if (width <= 1024) return 'tablet';
        return 'desktop';
    }
    
    init() {
        this.createMobileElements();
        this.bindEvents();
        this.updateUI();
        
        if (this.breakpoint === 'mobile') {
            const readOnlyMode = ServiceLocator.has('readOnlyMode') ? ServiceLocator.get('readOnlyMode') : null;
            if (readOnlyMode) readOnlyMode.enable();
        }
    }
    
    createMobileElements() {
        if (!document.querySelector('.sidebar-overlay')) {
            const overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            overlay.addEventListener('click', () => this.closeSidebar());
            document.body.appendChild(overlay);
        }
        
        const toolbarRight = document.querySelector('.toolbar-right');
        if (toolbarRight && !document.querySelector('.hamburger-btn')) {
            const hamburgerBtn = document.createElement('button');
            hamburgerBtn.className = 'hamburger-btn';
            hamburgerBtn.innerHTML = '☰';
            hamburgerBtn.addEventListener('click', () => this.toggleSidebar());
            toolbarRight.insertBefore(hamburgerBtn, toolbarRight.firstChild);
        }
    }
    
    bindEvents() {
        window.addEventListener('resize', () => {
            const oldBreakpoint = this.breakpoint;
            this.breakpoint = this.getBreakpoint();
            
            if (oldBreakpoint !== this.breakpoint) {
                this.updateUI();
            }
        });
        
        window.addEventListener('orientationchange', () => {
            setTimeout(() => this.updateUI(), 100);
        });
    }
    
    updateUI() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.querySelector('.sidebar-overlay');
        const toggleBtn = document.querySelector('.sidebar-toggle-btn');
        
        if (this.breakpoint === 'desktop') {
            if (sidebar) {
                sidebar.classList.remove('mobile-open', 'tablet-open');
                sidebar.style.display = '';
                sidebar.style.transform = '';
            }
            if (overlay) overlay.classList.remove('active');
            this.sidebarOpen = false;
        } else {
            if (sidebar && !this.sidebarOpen) {
                sidebar.classList.remove('mobile-open', 'tablet-open');
            }
        }
        
        if (toggleBtn) {
            toggleBtn.innerHTML = this.sidebarOpen ? '‹' : '›';
        }
    }
    
    toggleSidebar() {
        if (this.sidebarOpen) {
            this.closeSidebar();
        } else {
            this.openSidebar();
        }
    }
    
    openSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.querySelector('.sidebar-overlay');
        const toggleBtn = document.querySelector('.sidebar-toggle-btn');
        
        if (sidebar) {
            if (this.breakpoint === 'mobile') {
                sidebar.classList.add('mobile-open');
            } else {
                sidebar.classList.add('tablet-open');
            }
        }
        if (overlay) overlay.classList.add('active');
        if (toggleBtn) toggleBtn.innerHTML = '‹';
        
        this.sidebarOpen = true;
    }
    
    closeSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.querySelector('.sidebar-overlay');
        const toggleBtn = document.querySelector('.sidebar-toggle-btn');
        
        if (sidebar) {
            sidebar.classList.remove('mobile-open', 'tablet-open');
        }
        if (overlay) overlay.classList.remove('active');
        if (toggleBtn) toggleBtn.innerHTML = '›';
        
        this.sidebarOpen = false;
    }
}

export { ResponsiveUI };

console.log('[ResponsiveUI] 移动端响应式 UI 模块已加载');
