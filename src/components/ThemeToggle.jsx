import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { MoonStar, SunMedium } from 'lucide-react';
import { useEffect, useState } from 'react';
import { applyTheme, getStoredTheme, toggleTheme } from '../utils/theme';
export function ThemeToggle({ className = '' }) {
    const [theme, setTheme] = useState('light');
    useEffect(() => {
        const storedTheme = getStoredTheme();
        setTheme(storedTheme);
        applyTheme(storedTheme);
    }, []);
    return (_jsxs("button", { type: "button", onClick: () => setTheme((current) => toggleTheme(current)), className: `inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/80 px-3 py-2 text-sm font-medium text-gray-700 shadow-sm backdrop-blur-md transition-all duration-300 hover:scale-[1.02] hover:shadow-lg dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-100 ${className}`, title: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', children: [theme === 'dark' ? _jsx(SunMedium, { className: "h-4 w-4" }) : _jsx(MoonStar, { className: "h-4 w-4" }), _jsx("span", { children: theme === 'dark' ? 'Light' : 'Dark' })] }));
}
