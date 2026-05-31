import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { Shield, Eye, EyeOff, Mail, Lock, AlertCircle, LogOut, ArrowLeft } from 'lucide-react';
import { login, logout, getCurrentUser } from '../../utils/auth';
import { normalizeRole, isAdminPortalRole } from '../../utils/roles';
import { ThemeToggle } from '../../components/ThemeToggle';
export function AdminLogin({ onLogin, onLogout, isAuthenticated, onBack }) {
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        // Basic validation
        if (!formData.email.trim()) {
            setError('Email is required');
            setIsLoading(false);
            return;
        }
        if (!formData.password.trim()) {
            setError('Password is required');
            setIsLoading(false);
            return;
        }
        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email)) {
            setError('Please enter a valid email address');
            setIsLoading(false);
            return;
        }
        try {
const response = await login(formData.email, formData.password, 'admin');
if (response.error) {
                const errorMessage = response.details ? `${response.error} (${response.details})` : response.error;
                setError(errorMessage);
            }
            else if (response.data) {
                if (!isAdminPortalRole(normalizeRole(response.data.user.role))) {
                    setError('This account is not allowed to access the Admin Portal.');
                    return;
                }
// Successful login
                onLogin(true);
                setFormData({ email: '', password: '' });
            }
            else {
                console.warn('AdminLogin: login returned no error and no data', response);
                setError('Login failed. Please try again.');
            }
        }
        catch (error) {
            console.error('AdminLogin: login threw exception', error);
            setError(error instanceof Error ? error.message : 'Login failed. Please try again.');
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleLogout = async () => {
        try {
            await logout();
        }
        catch (error) {
            console.error('Logout error:', error);
        }
        setFormData({ email: '', password: '' });
        setError('');
        setShowPassword(false);
        if (onLogout) {
            onLogout();
        }
    };
    if (isAuthenticated) {
        const currentUser = getCurrentUser();
        const adminEmail = currentUser?.email || 'Unknown User';
        return (_jsx("div", { className: "min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50 flex items-center justify-center p-4 transition-colors duration-300 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950", children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl p-5 sm:p-8 max-w-md w-full mx-4", children: [_jsx("div", { className: "flex justify-end mb-4", children: _jsx(ThemeToggle, {}) }), _jsxs("div", { className: "text-center", children: [_jsx("div", { className: "w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4", children: _jsx(Shield, { className: "w-8 h-8 text-green-600" }) }), _jsx("h2", { className: "text-2xl font-bold text-gray-900 mb-2", children: "Already Logged In" }), _jsx("p", { className: "text-gray-600 mb-1", children: "You are currently authenticated as" }), _jsx("p", { className: "text-lg font-semibold text-blue-600 mb-6", children: adminEmail }), _jsxs("button", { onClick: handleLogout, className: "w-full px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium flex items-center justify-center gap-2 transition-colors", children: [_jsx(LogOut, { className: "w-5 h-5" }), "Logout"] })] })] }) }));
    }
    return (_jsx("div", { className: "min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50 flex items-center justify-center p-4 transition-colors duration-300 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950", children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl p-8 max-w-md w-full mx-4", children: [_jsxs("div", { className: "flex items-center justify-between mb-8", children: [_jsx(ThemeToggle, {}), onBack ? (_jsxs("button", { type: "button", onClick: onBack, className: "px-3 py-2 text-gray-700 hover:text-gray-900 font-medium flex items-center gap-2", children: [_jsx(ArrowLeft, { className: "w-5 h-5" }), "Back"] })) : (_jsx("div", {}))] }), _jsxs("div", { className: "text-center mb-8", children: [_jsx("div", { className: "w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4", children: _jsx(Shield, { className: "w-8 h-8 text-blue-600" }) }), _jsx("h2", { className: "text-2xl font-bold text-gray-900 mb-2", children: "Admin Sign In" }), _jsx("p", { className: "text-gray-600", children: "Enter your credentials to access the admin dashboard" })] }), _jsxs("form", { onSubmit: handleSubmit, className: "space-y-6", children: [error && (_jsxs("div", { className: "flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg", children: [_jsx(AlertCircle, { className: "w-4 h-4 text-red-600 flex-shrink-0" }), _jsx("span", { className: "text-sm text-red-700", children: error })] })), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Email Address" }), _jsxs("div", { className: "relative", children: [_jsx(Mail, { className: "absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" }), _jsx("input", { type: "email", required: true, value: formData.email, onChange: (e) => setFormData({ ...formData, email: e.target.value }), className: "w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "admin@ithelpdesk.com", disabled: isLoading })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Password" }), _jsxs("div", { className: "relative", children: [_jsx(Lock, { className: "absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" }), _jsx("input", { type: showPassword ? 'text' : 'password', required: true, value: formData.password, onChange: (e) => setFormData({ ...formData, password: e.target.value }), className: "w-full pl-10 pr-12 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "Enter your password", disabled: isLoading }), _jsx("button", { type: "button", onClick: () => setShowPassword(!showPassword), className: "absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors", disabled: isLoading, children: showPassword ? _jsx(EyeOff, { className: "w-5 h-5" }) : _jsx(Eye, { className: "w-5 h-5" }) })] })] }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 font-medium flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed", children: isLoading ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" }), _jsx("span", { children: "Signing In..." })] })) : (_jsxs(_Fragment, { children: [_jsx(Shield, { className: "w-5 h-5" }), _jsx("span", { children: "Sign In" })] })) })] })] }) }));
}
