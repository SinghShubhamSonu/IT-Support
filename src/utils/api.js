// API client for IT Helpdesk Dashboard
// Replaces localStorage/sessionStorage with MySQL backend
export const API_BASE_URL = import.meta.env?.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3002/api' : '/api');

// Production-only logging guard for frontend
const isDev = import.meta.env.DEV;
const frontendLogger = {
  log: (...args) => isDev && console.log(...args),
  warn: (...args) => isDev && console.warn(...args),
  error: (...args) => isDev && console.error(...args),
  debug: (...args) => isDev && console.debug(...args),
};
const DEFAULT_REQUEST_TIMEOUT_MS = Number(import.meta.env?.VITE_API_TIMEOUT_MS || 15000);
const DEFAULT_REQUEST_RETRIES = Number(import.meta.env?.VITE_API_RETRIES || 2);

class ApiClient {
    decodeTokenPayload(token) {
        try {
            const parts = String(token || '').split('.');
            if (parts.length < 2) {
                return null;
            }
            const payloadB64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
            const padded = payloadB64.padEnd(payloadB64.length + (4 - (payloadB64.length % 4)) % 4, '=');
            const payload = JSON.parse(atob(padded));
            return payload && typeof payload === 'object' ? payload : null;
        }
        catch {
            return null;
        }
    }
    getTokenExpiryDate() {
        const expiry = localStorage.getItem('tokenExpiry');
        if (!expiry) {
            const payload = this.token ? this.decodeTokenPayload(this.token) : null;
            if (payload?.exp) {
                return new Date(payload.exp * 1000);
            }
            return null;
        }
        const expiryDate = new Date(expiry);
        return Number.isNaN(expiryDate.getTime()) ? null : expiryDate;
    }
    isTokenExpired() {
        const expiry = this.getTokenExpiryDate();
        return !!expiry && expiry.getTime() <= Date.now();
    }
    // Auth/Profile methods
    async getMe() {
        return this.request(`/auth/me`);
    }
    // Admin: create employee user
    async adminCreateUser(payload) {
        return this.request('/admin/create-user', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    // Admin: delete employee user (match by name + email and delete from DB)
    async adminDeleteUser(payload) {
        return this.request('/admin/delete-user', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    // Admin: update user details
    async adminUpdateUser(payload) {
        return this.request('/admin/update-user', {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
    }
    // Admin: change user password
    async adminChangePassword(payload) {
        return this.request('/admin/change-password', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    async adminGetUsers() {
        return this.request('/admin/users');
    }
    async adminGetUserPasswordInfo(userId) {
        return this.request(`/admin/users/${userId}/password-info`);
    }
    constructor() {
        this.token = null;
        this.loadTokenFromStorage();
    }
    loadTokenFromStorage() {
        if (this.token) {
            return this.token;
        }
        this.token = localStorage.getItem('authToken');
        if (this.token && this.isTokenExpired()) {
            this.clearTokenFromStorage();
            return null;
        }
        return this.token;
    }
    saveTokenToStorage(token) {
        this.token = token;
        localStorage.setItem('authToken', token);
        const payload = this.decodeTokenPayload(token);
        if (payload?.exp) {
            localStorage.setItem('tokenExpiry', new Date(payload.exp * 1000).toISOString());
        }
        else {
            localStorage.removeItem('tokenExpiry');
        }
    }
    clearTokenFromStorage() {
        this.token = null;
        localStorage.removeItem('authToken');
        localStorage.removeItem('tokenExpiry');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userName');
    }
    async request(endpoint, options = {}) {
        // Keep in-memory token authoritative, and fall back to storage only when needed.
        if (!this.token) {
            this.loadTokenFromStorage();
        }
        const url = `${API_BASE_URL}${endpoint}`;
        const method = String(options.method || 'GET').toUpperCase();
        const canRetry = ['GET', 'HEAD', 'OPTIONS'].includes(method);
        const maxAttempts = canRetry ? Math.max(1, DEFAULT_REQUEST_RETRIES + 1) : 1;
        const headers = {
            'Content-Type': 'application/json',
        };
        if (this.token) {
            if (this.isTokenExpired()) {
                this.clearTokenFromStorage();
                return {
                    error: 'Session expired',
                    details: 'Your login session has expired. Please sign in again.'
                };
            }
            headers.Authorization = `Bearer ${this.token}`;


}
        else {
}
        try {
            let lastError = null;
            for (let attempt = 0; attempt < maxAttempts; attempt++) {
                const controller = new AbortController();
                const timeoutId = globalThis.setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS);
                try {
                    const response = await fetch(url, {
                        ...options,
                        method,
                        headers,
                        credentials: 'include',
                        signal: controller.signal,
                    });
                    globalThis.clearTimeout(timeoutId);
                    const contentType = response.headers.get('content-type') || '';
                    let data;
                    if (contentType.includes('application/json')) {
                        data = await response.json();
                    }
                    else {
                        const text = await response.text();
                        data = {
                            error: response.status === 429 ? 'Too many requests' : (text || 'Unexpected server response'),
                            details: response.status === 429 ? 'Please try again later.' : text,
                        };
                    }
                    if (!response.ok) {
                        if (response.status === 401 || response.status === 403) {
                            this.clearTokenFromStorage();
                        }
                        const errObj = data;
                        return {
                            error: errObj.error || `HTTP error! status: ${response.status}` ,
                            details: errObj.details || errObj.raw,
                        };
                    }
                    return { data };
                }
                catch (error) {
                    globalThis.clearTimeout(timeoutId);
                    lastError = error;
                    const shouldRetry = canRetry && attempt < maxAttempts - 1 && error instanceof Error && (error.name === 'AbortError' || error.message.includes('fetch failed') || error.message.includes('Failed to fetch') || error.message.includes('ECONNRESET') || error.message.includes('ETIMEDOUT'));
                    if (!shouldRetry) {
                        throw error;
                    }
                    const backoffMs = 300 * (attempt + 1);
                    await new Promise((resolve) => globalThis.setTimeout(resolve, backoffMs));
                }
            }
            throw lastError || new Error('Request failed');
        }
        catch (error) {
            frontendLogger.error('API request failed:', endpoint, error);
            frontendLogger.error("Error details:", {
                name: error instanceof Error ? error.name : 'Unknown',
                message: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined
            });
            // Provide more detailed error information
            if (error instanceof Error) {
                if (error.message.includes('fetch failed') || error.message.includes('Failed to fetch')) {
                    return {
                        error: 'Cannot connect to backend server. Please ensure the backend is running on port 3002.',
                        details: error.message
                    };
                }
                if (error.message.includes('ECONNREFUSED')) {
                    return {
                        error: 'Backend server is not running. Please start the backend server.',
                        details: error.message
                    };
                }
                return { error: error.message, details: error.message };
            }
            return { error: 'Network error', details: String(error) };
        }
    }
    // Authentication methods
    async login(email, password, portal) {
const response = await this.request('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password, portal }),
        });
        if (response.data) {
this.saveTokenToStorage(response.data.token);
            // Save token payload metadata only; passwords are never stored in browser storage.
            localStorage.setItem('userEmail', response.data.user.email);
            localStorage.setItem('userRole', response.data.user.role);
            localStorage.setItem('userName', response.data.user.name);
            const displayName = String(response.data.user.displayName || '');
            const [designationFromDisplay, phoneFromDisplay] = displayName.split('|');
            const resolvedDesignation = String(response.data.user.designation || designationFromDisplay || '').trim();
            const resolvedPhone = String(response.data.user.contact_number || phoneFromDisplay || '').trim();
            if (resolvedDesignation) {
                localStorage.setItem('userDesignation', resolvedDesignation);
            }
            if (resolvedPhone) {
                localStorage.setItem('userPhone', resolvedPhone);
            }
            if (response.data.user.department) {
                localStorage.setItem('userDepartment', response.data.user.department);
            }
}
        else {
}
        return response;
    }
    async logout() {
        const response = await this.request('/auth/logout', {
            method: 'POST',
        });
        this.clearTokenFromStorage();
        return response;
    }
    isAuthenticated() {
        return !!this.token && !this.isTokenExpired();
    }
    async ensureAuthenticated(email, password) {
        if (this.isAuthenticated()) {
            return {
                data: {
                    token: this.token,
                    user: {
                        email: localStorage.getItem('userEmail') || email,
                        role: localStorage.getItem('userRole') || 'admin',
                        name: localStorage.getItem('userName') || 'Admin User',
                    },
                },
            };
        }
        return this.login(email, password);
    }
    getCurrentUser() {
        if (!this.token)
            return null;
        const storedEmail = localStorage.getItem('userEmail') || '';
        const storedRole = localStorage.getItem('userRole') || '';
        const storedName = localStorage.getItem('userName') || '';
        // If storage already has data, use it
        if (storedEmail && storedRole && storedName) {
            return {
                email: storedEmail,
                role: storedRole,
                name: storedName,
            };
        }
        // Fallback: decode JWT payload (no network needed)
        // JWT format: header.payload.signature
        try {
            const parts = this.token.split('.');
            if (parts.length < 2)
                return null;
            const payloadB64 = parts[1]
                .replace(/-/g, '+')
                .replace(/_/g, '/');
            // Pad base64 if needed
            const padded = payloadB64.padEnd(payloadB64.length + (4 - (payloadB64.length % 4)) % 4, '=');
            const json = atob(padded);
            const payload = JSON.parse(json);
            const email = payload.email || storedEmail;
            const role = payload.role || storedRole;
            const name = payload.name || storedName;
            if (!email && !role && !name)
                return null;
            return {
                email: email || '',
                role: role || '',
                name: name || '',
            };
        }
        catch {
            return {
                email: storedEmail,
                role: storedRole,
                name: storedName,
            };
        }
    }
    // Tickets methods
    async getTickets(params) {
        const queryParams = new URLSearchParams();
        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                if (value)
                    queryParams.append(key, value);
            });
        }
        return this.request(`/tickets?${queryParams.toString()}`);
    }
    async getTicket(ticketId) {
        return this.request(`/tickets/${ticketId}`);
    }
    async getTicketApprovals(ticketId) {
        return this.request(`/tickets/${ticketId}/approvals`);
    }
    async submitTicketApproval(ticketId, payload) {
        return this.request(`/tickets/${ticketId}/approvals`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }
    async createTicket(ticketData, attachments) {
        const formData = new FormData();
        // Add ticket fields
        Object.entries(ticketData).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                if (Array.isArray(value) || (value && typeof value === 'object')) {
                    formData.append(key, JSON.stringify(value));
                }
                else {
                    formData.append(key, String(value));
                }
}
            else {
}
        });
// Add files if any
        if (attachments) {
            attachments.forEach((file, index) => {
                formData.append(`attachments`, file);
            });
        }
        const url = `${API_BASE_URL}/tickets`;
        const headers = {};
        // Ensure latest token is loaded (in case it changed elsewhere)
        this.loadTokenFromStorage();
        // Validate and log authentication

if (this.token) {
            headers.Authorization = `Bearer ${this.token}`;
}
        else {
            frontendLogger.error('❌ No authentication token available');
            return { error: 'Authentication required' };
        }
        // Validate request data



try {
            const response = await fetch(url, {
                method: 'POST',
                headers,
                body: formData,
            });
            const data = await response.json();
            if (!response.ok) {
                if (response.status === 401 || response.status === 403) {
                    this.clearTokenFromStorage();
                }
                const errObj = data;
                return {
                    error: errObj.error || `HTTP error! status: ${response.status}`,
                    details: errObj.details || errObj.raw,
                };
            }
            const pagination = {
                totalCount: Number(response.headers.get('X-Total-Count') || '0') || undefined,
                limit: Number(response.headers.get('X-Page-Limit') || '0') || undefined,
                skip: Number(response.headers.get('X-Page-Skip') || '0') || undefined,
            };
            return { data, meta: pagination };
        }
        catch (error) {
            frontendLogger.error('Create ticket failed:', error);
            return { error: error instanceof Error ? error.message : 'Network error' };
        }
    }
    async updateTicket(ticketId, updates) {
        return this.request(`/tickets/${ticketId}`, {
            method: 'PUT',
            body: JSON.stringify(updates),
        });
    }
    async deleteTicket(ticketId) {
        return this.request(`/tickets/${ticketId}`, {
            method: 'DELETE',
        });
    }
    async bulkDeleteTickets(ticketIds) {
        return this.request('/tickets/bulk-delete', {
            method: 'POST',
            body: JSON.stringify({ ids: ticketIds }),
        });
    }
    async getTicketComments(ticketId) {
        return this.request(`/tickets/${ticketId}/comments`);
    }
    async addTicketComment(ticketId, comment, isInternal = false) {
        return this.request(`/tickets/${ticketId}/comments`, {
            method: 'POST',
            body: JSON.stringify({ comment, isInternal }),
        });
    }
    // IT Engineers methods
    async getEngineers(params) {
        const queryParams = new URLSearchParams();
        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '') {
                    queryParams.append(key, String(value));
                }
            });
        }
        const query = queryParams.toString();
        return this.request(`/engineers${query ? `?${query}` : ''}`);
    }
    async addEngineer(engineerData) {
        return this.request('/engineers', {
            method: 'POST',
            body: JSON.stringify(engineerData),
        });
    }
    async updateEngineer(engineerId, updates) {
        return this.request(`/engineers/${engineerId}`, {
            method: 'PUT',
            body: JSON.stringify(updates),
        });
    }
    async deleteEngineer(engineerId) {
        const deleteResponse = await this.request(`/engineers/${engineerId}`, {
            method: 'DELETE',
        });
        if (deleteResponse.error &&
            typeof deleteResponse.details === 'string' &&
            (deleteResponse.details.includes('Cannot DELETE /api/engineers/') ||
                deleteResponse.details.includes('<!DOCTYPE html>') ||
                deleteResponse.details.includes('404'))) {
            return this.request(`/engineers/${engineerId}/delete`, {
                method: 'POST',
            });
        }
        return deleteResponse;
    }
    // Dashboard methods
    async getDashboardStats() {
        return this.request('/dashboard/stats');
    }
    async getExportCollections() {
        return this.request('/admin/export/collections');
    }
    async exportData(collectionName, format) {
        const response = await fetch(`${API_BASE_URL}/admin/export/data`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
            },
            body: JSON.stringify({ collectionName, format }),
            credentials: 'include',
        });
        if (!response.ok) {
            let message = 'Export failed';
            try {
                const payload = await response.json();
                message = payload.error || payload.details || message;
            }
            catch {
                const text = await response.text();
                message = text || message;
            }
            throw new Error(message);
        }
        return response.blob();
    }
    // Health check
    async healthCheck() {
        return this.request('/health');
    }
    // File upload URL helper
    getFileUrl(filename) {
        return `${API_BASE_URL.replace('/api', '')}/uploads/${filename}`;
    }
}
// Create singleton instance
export const apiClient = new ApiClient();
