// theme-init.js — runs immediately in <head> to prevent flash of wrong theme
(function() {
    var theme = localStorage.getItem('celesti_theme') || 'light';
    if (theme === 'system') {
        theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
    }
})();
