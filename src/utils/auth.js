// Authentication utilities for frontend
// Now uses API client with backend JWT handling
import { apiClient } from './api';
// Login function using API
export const login = async (email, password, portal) => {
    return await apiClient.login(email, password, portal);
};
// Logout function using API
export const logout = async () => {
    return await apiClient.logout();
};
// Authentication check using API client
export const isAuthenticated = () => {
    return apiClient.isAuthenticated();
};
// Get current authenticated user
export const getCurrentUser = () => {
    return apiClient.getCurrentUser();
};
// Legacy storage utilities (for backward compatibility during migration)
export const setAuthToken = (token) => {
    // This is now handled by apiClient
    console.warn('setAuthToken is deprecated, use apiClient instead');
};
export const getAuthToken = () => {
    // This is now handled by apiClient
    console.warn('getAuthToken is deprecated, use apiClient instead');
    return localStorage.getItem('authToken');
};
export const clearAuthToken = () => {
    // This is now handled by apiClient
    console.warn('clearAuthToken is deprecated, use apiClient instead');
    localStorage.removeItem('authToken');
    localStorage.removeItem('tokenExpiry');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
};
export const setAuthUser = (email, role) => {
    // This is now handled by apiClient
    console.warn('setAuthUser is deprecated, use apiClient instead');
    localStorage.setItem('userEmail', email);
    localStorage.setItem('userRole', role);
};
export const getAuthUser = () => {
    // This is now handled by apiClient
    console.warn('getAuthUser is deprecated, use apiClient instead');
    return {
        email: localStorage.getItem('userEmail'),
        role: localStorage.getItem('userRole')
    };
};
