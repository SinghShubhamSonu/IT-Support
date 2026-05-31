import { jsx as _jsx } from "react/jsx-runtime";
import { useState, useEffect, useRef } from 'react';
import { UserDashboard } from './pages/UserDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { AdminLogin } from './pages/AdminLogin';
import { UserLogin } from './pages/UserLogin';
import { apiClient } from '../utils/api';
import { normalizeRole, isAdminPortalRole, isUserPortalRole } from '../utils/roles';
import { applyTheme, getStoredTheme } from '../utils/theme';
export function Router() {
    const [currentUser, setCurrentUser] = useState(null);
    const [currentView, setCurrentView] = useState('landing');
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [currentUserProfile, setCurrentUserProfile] = useState(null);
    const [authReady, setAuthReady] = useState(false);
    const authExpiryTimerRef = useRef(null);
    const clearAuthExpiryTimer = () => {
        if (authExpiryTimerRef.current) {
            window.clearTimeout(authExpiryTimerRef.current);
            authExpiryTimerRef.current = null;
        }
    };
    const scheduleAuthExpiry = () => {
        clearAuthExpiryTimer();
        if (!apiClient.isAuthenticated()) {
            return;
        }
        const expiry = apiClient.getTokenExpiryDate();
        if (!expiry) {
            return;
        }
        const delay = expiry.getTime() - Date.now();
        if (delay <= 0) {
            handleLogout();
            return;
        }
        authExpiryTimerRef.current = window.setTimeout(() => {
            handleLogout();
        }, delay);
    };
    // Check authentication on mount against the backend token, not browser-only flags.
    useEffect(() => {
        let cancelled = false;
        applyTheme(getStoredTheme());
        apiClient.loadTokenFromStorage();
        async function validateSession() {
            if (!apiClient.isAuthenticated()) {
                if (!cancelled) {
                    setAuthReady(true);
                }
                return;
            }
            const res = await apiClient.getMe();
            if (cancelled || !res.data?.user) {
                if (!cancelled) {
                    setAuthReady(true);
                }
                return;
            }
            const role = normalizeRole(res.data.user.role);
            const userPortalFlag = sessionStorage.getItem('userAuthenticated') === 'true';
            const adminPortalFlag = sessionStorage.getItem('adminAuthenticated') === 'true';
            if (userPortalFlag && isUserPortalRole(role)) {
                setIsAuthenticated(true);
                setCurrentUser(role === 'master' ? 'master' : 'user');
                setCurrentView('user');
                return;
            }
            if (adminPortalFlag && isAdminPortalRole(role)) {
                setIsAuthenticated(true);
                setCurrentUser(role === 'super_admin' || role === 'master' ? role : 'admin');
                setCurrentView('admin');
                return;
            }
            if (role === 'user') {
                setIsAuthenticated(true);
                setCurrentUser('user');
                setCurrentView('user');
                sessionStorage.setItem('userAuthenticated', 'true');
            }
            else if (isAdminPortalRole(role)) {
                setIsAuthenticated(true);
                setCurrentUser(role === 'super_admin' || role === 'master' ? role : 'admin');
                setCurrentView('admin');
                sessionStorage.setItem('adminAuthenticated', 'true');
            }
            if (!cancelled) {
                setAuthReady(true);
            }
        }
        void validateSession();
        return () => {
            cancelled = true;
        };
    }, []);
    useEffect(() => {
        if (currentView === 'user' || currentView === 'admin') {
            scheduleAuthExpiry();
        }
        else {
            clearAuthExpiryTimer();
        }
        return () => clearAuthExpiryTimer();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentView, isAuthenticated]);
    const handleLogin = (role) => {
        if (role === 'user') {
            setCurrentUser('user');
            setCurrentView('user-login');
        }
        else if (role === 'admin') {
            setCurrentView('admin-login');
        }
    };
    const handleUserLogin = (success, profile = null) => {
        if (success) {
            const authRole = normalizeRole(apiClient.getCurrentUser()?.role || 'user');
            setCurrentUser(authRole === 'master' ? 'master' : 'user');
            setCurrentView('user');
            // keep compatibility with existing auth util (token-based) but also gate views in this router
            sessionStorage.setItem('userAuthenticated', 'true');
            setIsAuthenticated(true);
            setAuthReady(true);
            if (profile) {
                const normalizedProfile = {
                    email: profile.email || '',
                    role: profile.role || authRole,
                    name: profile.name || '',
                    displayName: profile.displayName || profile.display_name || '',
                    designation: profile.designation || '',
                    contact_number: profile.contact_number || '',
                    department: profile.department || '',
                };
                setCurrentUserProfile(normalizedProfile);
if (normalizedProfile.email) localStorage.setItem('userEmail', normalizedProfile.email);
                if (normalizedProfile.role) localStorage.setItem('userRole', normalizedProfile.role);
                if (normalizedProfile.name) localStorage.setItem('userName', normalizedProfile.name);
                if (normalizedProfile.contact_number) localStorage.setItem('userPhone', normalizedProfile.contact_number);
                if (normalizedProfile.designation) localStorage.setItem('userDesignation', normalizedProfile.designation);
                if (normalizedProfile.department) localStorage.setItem('userDepartment', normalizedProfile.department);
            }
            else {
                // Fetch full profile immediately and store missing fields so forms can read them
                void (async () => {
                    try {
                        const profileRes = await apiClient.getMe();
if (profileRes.data?.user) {
                            const u = profileRes.data.user;
setCurrentUserProfile(u);
                            if (u.email) localStorage.setItem('userEmail', u.email);
                            if (u.role) localStorage.setItem('userRole', u.role);
                            if (u.name) localStorage.setItem('userName', u.name);
                            if (u.contact_number) localStorage.setItem('userPhone', u.contact_number);
                            if (u.designation) localStorage.setItem('userDesignation', u.designation);
                            if (u.department) localStorage.setItem('userDepartment', u.department);
                        } else {
                            console.warn('⚠️ Router: No user data in getMe response');
                        }
                    }
                    catch (e) {
                        console.warn('Failed to fetch profile after login', e);
                    }
                })();
            }
        }
        else {
            setCurrentUser(null);
            setCurrentView('landing');
            sessionStorage.removeItem('userAuthenticated');
            setIsAuthenticated(false);
            setCurrentUserProfile(null);
        }
    };
    const handleAdminLogin = (success) => {
        if (success) {
            const authRole = normalizeRole(apiClient.getCurrentUser()?.role || 'admin');
            setCurrentUser(authRole === 'super_admin' || authRole === 'master' ? authRole : 'admin');
            setCurrentView('admin');
            setIsAuthenticated(true);
            sessionStorage.setItem('adminAuthenticated', 'true');
            setAuthReady(true);
        }
        else {
            setCurrentUser(null);
            setCurrentView('landing');
            sessionStorage.removeItem('adminAuthenticated');
            setIsAuthenticated(false);
        }
    };
    const handleLogout = () => {
        clearAuthExpiryTimer();
        void apiClient.logout();
        setCurrentUser(null);
        setCurrentView('landing');
        setIsAuthenticated(false);
        setCurrentUserProfile(null);
        sessionStorage.removeItem('adminAuthenticated');
        sessionStorage.removeItem('userAuthenticated');
        sessionStorage.removeItem('adminEmail');
    };
    if (currentView === 'landing') {
        return _jsx(LandingPage, { onLogin: handleLogin });
    }
    if (currentView === 'user-login') {
        const userAuthenticated = sessionStorage.getItem('userAuthenticated') === 'true';
        return (_jsx(UserLogin, { onBack: () => {
                setCurrentUser(null);
                setCurrentView('landing');
            }, onLogin: handleUserLogin, isAuthenticated: userAuthenticated }));
    }
    if (currentView === 'user') {
        const userAuthenticated = sessionStorage.getItem('userAuthenticated') === 'true';
        if (userAuthenticated) {
            return (_jsx(ErrorBoundary, { fallbackTitle: "User Dashboard failed to load", children: _jsx(UserDashboard, { onLogout: handleLogout, profile: currentUserProfile }) }));
        }
        // Not authenticated: force login screen
        setCurrentView('user-login');
        return (_jsx(UserLogin, { onBack: () => {
                setCurrentUser(null);
                setCurrentView('landing');
            }, onLogin: handleUserLogin, isAuthenticated: false }));
    }
    if (currentView === 'admin-login') {
        return (_jsx(AdminLogin, { onLogin: handleAdminLogin, onLogout: handleLogout, isAuthenticated: isAuthenticated, onBack: () => {
                setCurrentUser(null);
                setCurrentView('landing');
                setIsAuthenticated(false);
            } }));
    }
    if (currentView === 'admin') {
        if (isAuthenticated && sessionStorage.getItem('adminAuthenticated') === 'true') {
            return (_jsx(ErrorBoundary, { fallbackTitle: "Admin Dashboard failed to load", children: _jsx(AdminDashboard, { onLogout: handleLogout }) }));
        }
        else {
            setCurrentView('admin-login');
            return (_jsx(AdminLogin, { onLogin: handleAdminLogin, onLogout: handleLogout, isAuthenticated: false, onBack: () => {
                    setCurrentUser(null);
                    setCurrentView('landing');
                    setIsAuthenticated(false);
                } }));
        }
    }
    return _jsx(LandingPage, { onLogin: handleLogin });
}
