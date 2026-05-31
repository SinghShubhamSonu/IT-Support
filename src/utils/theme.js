const THEME_STORAGE_KEY = 'helpdeskTheme';
export function getStoredTheme() {
    if (typeof window === 'undefined')
        return 'light';
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
        return stored;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function applyTheme(theme) {
    if (typeof document === 'undefined')
        return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem(THEME_STORAGE_KEY, theme);
}
export function toggleTheme(currentTheme) {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    return nextTheme;
}
