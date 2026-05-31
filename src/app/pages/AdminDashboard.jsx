import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { Ticket as TicketIcon, Clock, CheckCircle2, XCircle, AlertCircle, User, Tag, Search, Activity, LogOut, Shield, Edit, Save, X, Filter, Package, Mail, Phone, Building, Briefcase, File, Download, Paperclip, Settings, UserCircle, Users, Trash2, ToggleLeft, ToggleRight, UserPlus, Eye, EyeOff } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { normalizeRole, getManageableUserRoles, canApproveProcurement } from '../../utils/roles';
import { ThemeToggle } from '../../components/ThemeToggle';

// Production-only logging for frontend
const isDev = import.meta.env.DEV;
const logger = {
  log: (...args) => isDev && console.log(...args),
  error: (...args) => isDev && console.error(...args),
  warn: (...args) => isDev && console.warn(...args),
};

// Debounce utility for search term changes
const createDebounce = (fn, delay = 300) => {
  let timeoutId;
  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
};

const SPECIAL_MASTER_EMAIL = 'master@ithelpdesk.com';
const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const isSpecialMasterEmail = (value) => normalizeEmail(value) === SPECIAL_MASTER_EMAIL;
// Initialize team members - start with empty system
const initializeTeamMembers = () => [];
let teamMembers = initializeTeamMembers();
// Helper function to get engineer by name - prioritize exact name matches
const getTeamMemberByName = (name) => {
    if (!name || name.trim() === '')
        return undefined;
    // Search for engineer in the itEngineers array
    const engineer = itEngineers.find(engineer => engineer.name === name.trim() &&
        engineer.isActive);
    // If engineer found, convert to TeamMember format for compatibility
    if (engineer) {
        return {
            id: engineer.id,
            name: engineer.name,
            displayName: engineer.name,
            email: engineer.email,
            role: engineer.role
        };
    }
    return undefined;
};
// Helper function to update team member display name
const updateTeamMemberDisplayName = (id, displayName) => {
    const memberIndex = teamMembers.findIndex(member => member.id === id);
    if (memberIndex !== -1) {
        // Update the in-memory array used for display only
        teamMembers[memberIndex].displayName = displayName;
    }
};
// Helper function to get team member by id - no demo members available
const getTeamMemberById = (id) => {
    // System starts empty - no demo members available
    // Only return members that have been explicitly added
    return teamMembers.find(member => member.id === id);
};
// Engineers are loaded from MongoDB through the API.
const initializeEngineers = () => [];
let itEngineers = initializeEngineers();
// Helper functions for engineer management
const getActiveEngineers = () => {
    return itEngineers.filter(engineer => engineer.isActive);
};
const addEngineer = (engineer) => {
    const newEngineer = {
        ...engineer,
        id: `eng-${Date.now()}`,
        isActive: true
    };
    itEngineers.push(newEngineer);
    saveEngineersToStorage();
    return newEngineer;
};
const updateEngineer = (id, updates) => {
    const index = itEngineers.findIndex(e => e.id === id);
    if (index !== -1) {
        itEngineers[index] = { ...itEngineers[index], ...updates };
        saveEngineersToStorage();
        return true;
    }
    return false;
};
const deleteEngineer = (id) => {
    const index = itEngineers.findIndex(e => e.id === id);
    if (index !== -1) {
        itEngineers.splice(index, 1);
        saveEngineersToStorage();
        return true;
    }
    return false;
};
const saveEngineersToStorage = () => {
    // Kept for compatibility with existing call sites; MongoDB is the source of truth.
};
// Refresh engineers from storage (for real-time updates)
const refreshEngineers = () => {
    itEngineers = initializeEngineers();
};
const normalizeEngineers = (items = []) => items.map((engineer) => ({
    id: String(engineer.id),
    name: engineer.display_name || engineer.name,
    email: engineer.email,
    role: engineer.role || 'IT Engineer',
    isActive: engineer.isActive ?? Boolean(engineer.is_active),
})).filter((engineer) => engineer.email && engineer.name);
const resolveEngineerName = (value) => {
    const raw = String(value || '').trim();
    if (!raw)
        return '';
    const normalized = normalizeEmail(raw);
    const byEmail = itEngineers.find((engineer) => normalizeEmail(engineer.email) === normalized);
    if (byEmail)
        return byEmail.name || byEmail.email || '';
    const byName = itEngineers.find((engineer) => engineer.name === raw);
    if (byName)
        return byName.name || byName.email || '';
    return '';
};
const normalizeTicketAssignees = (ticket) => {
    const rawAssignees = Array.isArray(ticket.assignees) ? ticket.assignees : [];
    const normalized = rawAssignees.map((assignee) => {
        const email = String(assignee?.email || assignee?.assignee_email || '').trim();
        const name = String(assignee?.name || assignee?.assignee_name || '').trim() || resolveEngineerName(email || assignee?.name || assignee?.assignee_email || '');
        return { email, name };
    }).filter((assignee) => assignee.email || assignee.name);
    if (normalized.length > 0) {
        const seen = new Set();
        return normalized.filter((assignee) => {
            const key = (assignee.email || assignee.name).toLowerCase();
            if (!key || seen.has(key))
                return false;
            seen.add(key);
            return true;
        });
    }
    const fallbackEmail = String(ticket.assignee_email || ticket.assigneeEmail || '').trim();
    const fallbackName = String(ticket.assignee_name || ticket.assigneeName || '').trim() || resolveEngineerName(fallbackEmail || ticket.assignee || '');
    if (!fallbackEmail && !fallbackName) {
        return [];
    }
    return [{ email: fallbackEmail, name: fallbackName }];
};
const normalizeTicketFromApi = (ticket) => ({
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    status: ticket.status,
    priority: ticket.priority,
    assignee: ticket.assignee_name || ticket.assignee_email || ticket.assignee || '',
    assigneeName: ticket.assignee_name || resolveEngineerName(ticket.assignee_email || ticket.assignee || ticket.assignee_name) || '',
    assigneeEmail: ticket.assignee_email || '',
    assignees: normalizeTicketAssignees(ticket),
    createdAt: ticket.created_at,
    updatedAt: ticket.updated_at,
    category: ticket.category || '',
    createdBy: ticket.user_name || ticket.created_by || 'Unknown',
    userName: ticket.user_name || '',
    email: ticket.user_email || '',
    userEmail: ticket.user_email || '',
    phone: ticket.phone || '',
    userPhone: ticket.phone || '',
    department: ticket.department || '',
    userDepartment: ticket.department || '',
    designation: ticket.designation || '',
    userDesignation: ticket.designation || '',
    dueDate: ticket.due_date || undefined,
    procurementRequest: ticket.procurement_request || 'No',
    procurementItem: ticket.procurement_item || '',
    resolution: ticket.resolution || '',
    attachments: [],
});
const getTicketAssigneeEmails = (ticket) => normalizeTicketAssignees(ticket).map((assignee) => assignee.email).filter(Boolean);
const getTicketPrimaryAssignee = (ticket) => normalizeTicketAssignees(ticket)[0] || { email: '', name: '' };
function StatusBadge({ status }) {
    const statusConfig = {
        open: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Open', icon: Clock },
        'in-progress': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'In Progress', icon: Activity },
        resolved: { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', label: 'Resolved', icon: CheckCircle2 },
        closed: { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200', label: 'Resolved', icon: CheckCircle2 }
    };
    const config = statusConfig[status];
    const Icon = config.icon;
    return (_jsxs("span", { className: `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${config.bg} ${config.text} ${config.border}`, children: [_jsx(Icon, { className: "w-3 h-3" }), config.label] }));
}
function PriorityBadge({ priority }) {
    const priorityConfig = {
        low: { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200', label: 'Low' },
        medium: { bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200', label: 'Medium' },
        high: { bg: 'bg-orange-50', text: 'text-orange-600', border: 'border-orange-200', label: 'High' },
        urgent: { bg: 'bg-red-50', text: 'text-red-600', border: 'border-red-200', label: 'Urgent' }
    };
    const config = priorityConfig[priority];
    return (_jsxs("span", { className: `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${config.bg} ${config.text} ${config.border}`, children: [_jsx(AlertCircle, { className: "w-3 h-3" }), config.label] }));
}
function ProcurementBadge({ status, approvals }) {
    if (!status) {
        return (_jsxs("span", { className: "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-yellow-50 text-yellow-700 border-yellow-200", children: [_jsx(Clock, { className: "w-3 h-3" }), "Pending Approval"] }));
    }
    if (status === 'pending') {
        return (_jsxs("span", { className: "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-yellow-50 text-yellow-700 border-yellow-200", children: [_jsx(Clock, { className: "w-3 h-3" }), "Pending Approval"] }));
    }
    const statusConfig = {
        'pending': {
            bg: 'bg-yellow-50',
            text: 'text-yellow-700',
            border: 'border-yellow-200',
            label: 'Pending',
            icon: Clock
        },
        'saloni-approved': {
            bg: 'bg-blue-50',
            text: 'text-blue-700',
            border: 'border-blue-200',
            label: 'Saloni Approved',
            icon: CheckCircle2
        },
        'ankit-approved': {
            bg: 'bg-indigo-50',
            text: 'text-indigo-700',
            border: 'border-indigo-200',
            label: 'Ankit Approved',
            icon: CheckCircle2
        },
        'both-approved': {
            bg: 'bg-green-50',
            text: 'text-green-700',
            border: 'border-green-200',
            label: 'Both Approved',
            icon: CheckCircle2
        },
        'rejected': {
            bg: 'bg-red-50',
            text: 'text-red-700',
            border: 'border-red-200',
            label: 'Rejected',
            icon: XCircle
        },
        'completed': {
            bg: 'bg-green-50',
            text: 'text-green-700',
            border: 'border-green-200',
            label: 'Completed',
            icon: CheckCircle2
        },
        // Legacy support
        'it-head-approved': {
            bg: 'bg-blue-50',
            text: 'text-blue-700',
            border: 'border-blue-200',
            label: 'IT Head Approved',
            icon: CheckCircle2
        },
        'hod-approved': {
            bg: 'bg-indigo-50',
            text: 'text-indigo-700',
            border: 'border-indigo-200',
            label: 'HOD Approved',
            icon: CheckCircle2
        }
    };
    const config = statusConfig[status] || statusConfig['pending'];
    const Icon = config.icon;
    return (_jsxs("span", { className: `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border ${config.bg} ${config.text} ${config.border}`, children: [_jsx(Icon, { className: "w-3 h-3" }), config.label] }));
}
function AssignedTo({ assignee, assigneeName, assigneeEmail, assignees = [] }) {
    const entries = Array.isArray(assignees) ? assignees.filter((entry) => entry && (entry.email || entry.name)) : [];
    if (entries.length > 0) {
        return (_jsx("div", { className: "flex flex-wrap gap-2", children: entries.map((entry, index) => {
                const displayName = String(entry.name || '').trim() || resolveEngineerName(entry.email || '') || String(entry.email || '').trim() || 'Assigned';
                const displayEmail = String(entry.email || '').trim();
                const initials = displayName
                    .split(' ')
                    .filter(Boolean)
                    .map((n) => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();
                return (_jsxs("div", { className: "min-w-[160px] rounded-lg border border-green-200 bg-white px-3 py-2 shadow-sm", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-gradient-to-br from-green-500 to-teal-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-xs font-bold", children: initials }) }), _jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "truncate text-sm font-medium text-gray-900", children: displayName }), displayEmail && _jsx("p", { className: "truncate text-xs text-gray-500", children: displayEmail })] })] })] }, `${displayEmail || displayName}-${index}`));
            }) }));
    }
    // Prefer explicit assigneeName from MongoDB, then resolve by email/name.
    const directName = String(assigneeName || '').trim();
    const directEmail = String(assigneeEmail || '').trim();
    const resolvedFromEmail = resolveEngineerName(directEmail);
    const resolvedFromAssignee = resolveEngineerName(assignee);
    const displayName = directName || resolvedFromEmail || resolvedFromAssignee;
    const displayEmail = directEmail || (String(assignee || '').includes('@') ? String(assignee || '').trim() : '');
    if (displayName) {
        const initials = displayName
            .split(' ')
            .filter(Boolean)
            .map((n) => n[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();
        return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-gradient-to-br from-green-500 to-teal-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-xs font-bold", children: initials }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: displayName }), displayEmail && _jsx("p", { className: "text-xs text-gray-500", children: displayEmail })] })] }));
    }
    if (!assignee || assignee.trim() === '') {
        return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center", children: _jsx(User, { className: "w-4 h-4 text-gray-500" }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-500", children: "Unassigned" }), _jsx("p", { className: "text-xs text-gray-400", children: "No engineer assigned" })] })] }));
    }
    const raw = assignee.trim();
    const assigneeLower = raw.toLowerCase();
    const engineer =
        // match email
        itEngineers.find((e) => e.email.toLowerCase() === assigneeLower) ||
            // match name
            itEngineers.find((e) => e.name === raw);
    // If engineer is found, display their full information
    if (engineer) {
        const initials = engineer.name
            .split(' ')
            .filter(Boolean)
            .map((n) => n[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();
        return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-gradient-to-br from-green-500 to-teal-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-xs font-bold", children: initials }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: engineer.name }), _jsx("p", { className: "text-xs text-gray-500", children: engineer.email })] })] }));
    }
    // If no engineer found, display the exact assignee value that was saved (legacy / free text)
    const cleanAssignee = raw;
    const initials = cleanAssignee
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase();
    return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-gradient-to-br from-orange-500 to-red-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-xs font-bold", children: initials }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: cleanAssignee }), _jsx("p", { className: "text-xs text-gray-500", children: "Legacy Assignment" })] })] }));
}
function RemoveUserModal({ onClose, onDeleted, allowedRoles }) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [form, setForm] = useState({ name: '', email: '', role: '' });
    const handleRemove = async () => {
        setError(null);
        const name = form.name.trim();
        const email = form.email.trim();
        const role = form.role.trim();
        if (!name || !email) {
            setError('Name and Email are required.');
            return;
        }
        setIsLoading(true);
        try {
            const res = await apiClient.adminDeleteUser({ name, email, role: role || undefined });
            if (!res.data) {
                setError(res.error || 'Failed to remove user');
                return;
            }
            onDeleted();
            onClose();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to remove user');
        }
        finally {
            setIsLoading(false);
        }
    };
    return (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsx("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-md mx-4", children: _jsxs("div", { className: "p-6", children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900", children: "Remove Employee User" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), error && (_jsx("div", { className: "text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4", children: error })), _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "User Name" }), _jsx("input", { value: form.name, onChange: (e) => setForm((p) => ({ ...p, name: e.target.value })), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", placeholder: "e.g. Ankit", disabled: isLoading })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "User Email" }), _jsx("input", { value: form.email, onChange: (e) => setForm((p) => ({ ...p, email: e.target.value })), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", placeholder: "e.g. ankit@company.com", disabled: isLoading })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsxs("select", { value: form.role, onChange: (e) => setForm((p) => ({ ...p, role: e.target.value })), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", disabled: isLoading, children: [_jsx("option", { value: "", children: "Any matching role" }), allowedRoles.map((role) => (_jsx("option", { value: role, children: role === 'super_admin' ? 'Super Admin' : role === 'master' ? 'Master' : role === 'admin' ? 'Admin' : 'User' }, role)))] })] }), _jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsx("button", { onClick: handleRemove, disabled: isLoading, className: "flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-60", children: isLoading ? 'Removing...' : 'Remove User' }), _jsx("button", { onClick: () => {
                                            if (isLoading)
                                                return;
                                            onClose();
                                        }, disabled: isLoading, className: "px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-60", children: "Cancel" })] })] })] }) }) }));
}
function ProfileSettings({ isOpen, onClose }) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [profile, setProfile] = useState(null);
    // Create user modal state
    const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
    const [createdUser, setCreatedUser] = useState(null);
    const [createForm, setCreateForm] = useState({
        designation: '',
        name: '',
        mobile: '',
        mail: '',
        password: '',
        role: 'user',
    });
    const [showCreatePassword, setShowCreatePassword] = useState(false);
    const [managedUsers, setManagedUsers] = useState([]);
    const [editingUserId, setEditingUserId] = useState(null);
    const [editUserForm, setEditUserForm] = useState({
        designation: '',
        name: '',
        mobile: '',
        mail: '',
        role: 'user',
    });
    const [passwordUserId, setPasswordUserId] = useState(null);
    const [newPassword, setNewPassword] = useState('');
    const [passwordInfoByUserId, setPasswordInfoByUserId] = useState({});
    const [passwordInfoLoadingId, setPasswordInfoLoadingId] = useState(null);
    // Export functionality state
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [exportCollections, setExportCollections] = useState([]);
    const [selectedCollection, setSelectedCollection] = useState('users');
    const [exportFormat, setExportFormat] = useState('csv');
    const [isExporting, setIsExporting] = useState(false);
    const handleExportData = async () => {
        if (!selectedCollection) {
            setError('Please select a collection to export');
            return;
        }
        setIsExporting(true);
        setError(null);
        try {
            const blob = await apiClient.exportData(selectedCollection, exportFormat);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${selectedCollection}-export.${exportFormat === 'csv' ? 'csv' : 'xlsx'}`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            setIsExportOpen(false);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to export data');
        }
        finally {
            setIsExporting(false);
        }
    };
    const loadExportCollections = async () => {
        try {
            const res = await apiClient.getExportCollections();
            if (res.data)
                setExportCollections(res.data.collections || []);
        }
        catch (err) {
            console.error('Failed to load collections:', err);
        }
    };
    const loadManagedUsers = async () => {
        const res = await apiClient.adminGetUsers();
        if (res.error) {
            setError(res.details ? `${res.error} (${res.details})` : res.error);
            return;
        }
        const visibleUsers = (res.data || [])
            .filter((user) => String(user.role || '').toLowerCase() !== 'engineer')
            .filter((user) => isExactMasterLogin || !isSpecialMasterEmail(user.email))
            .sort((a, b) => {
            const aPriority = isSpecialMasterEmail(a.email) ? 1 : 0;
            const bPriority = isSpecialMasterEmail(b.email) ? 1 : 0;
            if (aPriority !== bPriority) {
                return bPriority - aPriority;
            }
            return String(a.name || '').localeCompare(String(b.name || ''));
        });
        setManagedUsers(visibleUsers);
    };
    useEffect(() => {
        let cancelled = false;
        async function load() {
            if (!isOpen)
                return;
            setError(null);
            setIsLoading(true);
            setCreatedUser(null);
            setIsCreateUserOpen(false);
            setProfile(null);
            try {
                const res = await apiClient.getMe();
                if (cancelled)
                    return;
                setProfile({
                    email: res.data?.user.email || '',
                    role: res.data?.user.role || '',
                    name: res.data?.user.name || '',
                    designation: res.data?.user.designation ?? null,
                    contactNumber: res.data?.user.contact_number ?? null,
                    password_last_2_digits: null,
                });
                await loadManagedUsers();
            }
            catch (e) {
                if (cancelled)
                    return;
                setError(e instanceof Error ? e.message : 'Failed to load profile');
            }
            finally {
                if (!cancelled)
                    setIsLoading(false);
            }
        }
        void load();
        return () => {
            cancelled = true;
        };
    }, [isOpen]);
    const handleOpenCreateUser = () => {
        setCreatedUser(null);
        setCreateForm({ designation: '', name: '', mobile: '', mail: '', password: '', role: 'user' });
        setShowCreatePassword(false);
        setIsCreateUserOpen(true);
    };
    const [isRemoveUserOpen, setIsRemoveUserOpen] = useState(false);
    const currentUserEmail = normalizeEmail(profile?.email || apiClient.getCurrentUser()?.email || localStorage.getItem('userEmail') || '');
    const isExactMasterLogin = currentUserEmail === SPECIAL_MASTER_EMAIL;
    const handleCreateUser = async () => {
        setError(null);
        setIsLoading(true);
        setCreatedUser(null);
        try {
            const res = await apiClient.adminCreateUser({
                name: createForm.name,
                designation: createForm.designation,
                email: createForm.mail,
                phone: createForm.mobile,
                password: createForm.password,
                role: createForm.role,
            });
            if (!res.data) {
                setError(res.error || 'Failed to create user');
                return;
            }
            setCreatedUser(res.data.user);
            await loadManagedUsers();
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to create user');
        }
        finally {
            setIsLoading(false);
        }
    };
    const parseDesignation = (displayName) => {
        return String(displayName || '').split('|')[0] || '';
    };
    const startEditUser = (user) => {
        if (isSpecialMasterEmail(user.email) && !isExactMasterLogin) {
            setError('Only master@ithelpdesk.com can edit this master account.');
            return;
        }
        setEditingUserId(user.id);
        setEditUserForm({
            designation: parseDesignation(user.display_name),
            name: user.name,
            mobile: user.contact_number || '',
            mail: user.email,
            role: user.role,
        });
        setPasswordUserId(null);
        setNewPassword('');
    };
    const handleTogglePasswordInfo = async (user) => {
        setError(null);
        if (isSpecialMasterEmail(user.email) && !isExactMasterLogin) {
            setError('Only master@ithelpdesk.com can view this password information.');
            return;
        }
        if (passwordInfoByUserId[user.id]) {
            setPasswordInfoByUserId((prev) => {
                const next = { ...prev };
                delete next[user.id];
                return next;
            });
            return;
        }
        if (allowedManagedRoles.length === 0) {
            setError('You do not have permission to view password information');
            return;
        }
        setPasswordInfoLoadingId(user.id);
        try {
            const res = await apiClient.adminGetUserPasswordInfo(user.id);
            if (res.error || !res.data) {
                setError(res.details ? `${res.error} (${res.details})` : (res.error || 'Failed to load password information'));
                return;
            }
            setPasswordInfoByUserId((prev) => ({
                ...prev,
                [user.id]: {
                    passwordDisplay: res.data.passwordDisplay,
                    message: res.data.message,
                },
            }));
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to load password information');
        }
        finally {
            setPasswordInfoLoadingId(null);
        }
    };
    const handleUpdateUser = async () => {
        if (!editingUserId)
            return;
        const editingUser = managedUsers.find((user) => user.id === editingUserId);
        if (editingUser && isSpecialMasterEmail(editingUser.email) && !isExactMasterLogin) {
            setError('Only master@ithelpdesk.com can update this master account.');
            return;
        }
        setError(null);
        setIsLoading(true);
        try {
            const res = await apiClient.adminUpdateUser({
                userId: editingUserId,
                name: editUserForm.name,
                designation: editUserForm.designation,
                email: editUserForm.mail,
                phone: editUserForm.mobile,
                role: editUserForm.role,
            });
            if (res.error) {
                setError(res.details ? `${res.error} (${res.details})` : res.error);
                return;
            }
            await loadManagedUsers();
            setEditingUserId(null);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to update user');
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleChangeUserPassword = async () => {
        if (!passwordUserId)
            return;
        const passwordUser = managedUsers.find((user) => user.id === passwordUserId);
        if (passwordUser && isSpecialMasterEmail(passwordUser.email) && !isExactMasterLogin) {
            setError('Only master@ithelpdesk.com can update this password.');
            return;
        }
        setError(null);
        setIsLoading(true);
        try {
            const res = await apiClient.adminChangePassword({
                userId: passwordUserId,
                newPassword,
            });
            if (res.error) {
                setError(res.details ? `${res.error} (${res.details})` : res.error);
                return;
            }
            setPasswordUserId(null);
            setNewPassword('');
            setPasswordInfoByUserId((prev) => {
                const next = { ...prev };
                delete next[passwordUserId];
                return next;
            });
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Failed to change password');
        }
        finally {
            setIsLoading(false);
        }
    };
    const last2 = profile?.password_last_2_digits ? String(profile.password_last_2_digits) : '••';
    const allowedManagedRoles = getManageableUserRoles(profile?.role);
    const isMasterViewer = normalizeRole(profile?.role) === 'master';
    const shouldHideSpecialMasterDetails = isMasterViewer && !isExactMasterLogin;
    return (_jsx("div", { className: `fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 ${isOpen ? '' : 'hidden'}`, children: _jsx("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-hidden", children: _jsxs("div", { className: "p-6 max-h-[90vh] overflow-y-auto", children: [_jsxs("div", { className: "flex flex-col gap-3 border-b border-gray-200 pb-4 sm:flex-row sm:items-center sm:justify-between lg:items-center", children: [_jsx("h2", { className: "text-xl font-semibold text-gray-900", children: "Admin Profile" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), isLoading && (_jsx("div", { className: "text-sm text-gray-600 mb-4", children: "Loading..." })), error && (_jsx("div", { className: "text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4", children: error })), !isLoading && profile && !isCreateUserOpen && (_jsxs("div", { className: "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-6", children: [_jsxs("div", { className: "space-y-6", children: [_jsxs("div", { className: "flex w-full flex-col gap-4 lg:flex-row lg:items-center", children: [_jsx("div", { className: "w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-lg font-bold", children: profile.name.split(' ').filter(Boolean).map(n => n[0]).join('') }) }), _jsxs("div", { children: [_jsx("h3", { className: "text-lg font-medium text-gray-900", children: profile.name }), _jsx("p", { className: "text-sm text-gray-500", children: profile.designation || profile.role })] })] }), _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "flex items-center gap-3 text-sm", children: [_jsx(Mail, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-600", children: profile.email })] }), _jsxs("div", { className: "flex items-center gap-3 text-sm", children: [_jsx(UserCircle, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsxs("span", { className: "text-gray-600", children: ["Contact: ", profile.contactNumber || '-'] })] }), _jsxs("div", { className: "flex items-center gap-3 text-sm", children: [_jsx(Shield, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsxs("span", { className: "text-gray-600", children: ["Current Password: ", _jsxs("span", { className: "font-mono", children: ["\u2022\u2022", last2] })] })] })] }), _jsxs("div", { className: "space-y-3 pt-1", children: [_jsxs("button", { onClick: handleOpenCreateUser, className: "w-full flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors", children: [_jsx(UserPlus, { className: "w-4 h-4" }), "Create User (Employee)"] }), _jsxs("button", { onClick: () => setIsRemoveUserOpen(true), className: "w-full flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-60", disabled: isLoading, children: [_jsx(Trash2, { className: "w-4 h-4" }), "Remove User"] })] })] }), _jsxs("div", { className: "space-y-3 min-w-0", children: [_jsxs("div", { className: "flex flex-col sm:flex-row sm:items-center justify-between gap-2", children: [_jsx("h4", { className: "text-sm font-semibold text-gray-900", children: "User Management" }), _jsxs("div", { className: "flex gap-2 flex-wrap", children: [_jsx("button", { onClick: () => void loadManagedUsers(), className: "text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors", disabled: isLoading, children: "Refresh" }), _jsxs("button", { onClick: () => {
                                                            loadExportCollections();
                                                            setIsExportOpen(true);
                                                        }, className: "text-xs px-3 py-1 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors flex items-center gap-1", disabled: isLoading, children: [_jsx(Download, { className: "w-3 h-3" }), "Export Data"] })] })] }), _jsx("div", { className: "max-h-[52vh] overflow-y-auto space-y-2 pr-1", children: managedUsers.map((user) => (_jsxs("div", { className: "border border-gray-200 rounded-lg p-3", children: [editingUserId === user.id ? (_jsxs("div", { className: "space-y-2", children: [_jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-2", children: [_jsx("input", { value: editUserForm.name, onChange: (e) => setEditUserForm({ ...editUserForm, name: e.target.value }), className: "w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg", placeholder: "Name" }), _jsx("input", { value: editUserForm.mail, onChange: (e) => setEditUserForm({ ...editUserForm, mail: e.target.value }), className: "w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg", placeholder: "Email" }), _jsx("input", { value: editUserForm.mobile, onChange: (e) => setEditUserForm({ ...editUserForm, mobile: e.target.value }), className: "w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg", placeholder: "Mobile" }), _jsx("input", { value: editUserForm.designation, onChange: (e) => setEditUserForm({ ...editUserForm, designation: e.target.value }), className: "w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg", placeholder: "Designation" }), _jsx("select", { value: editUserForm.role, onChange: (e) => setEditUserForm({ ...editUserForm, role: e.target.value }), className: "w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg sm:col-span-2", children: allowedManagedRoles.map((role) => (_jsx("option", { value: role, children: role === 'super_admin' ? 'Super Admin' : role === 'master' ? 'Master' : role === 'admin' ? 'Admin' : 'User' }, role))) })] }), _jsxs("div", { className: "flex flex-col sm:flex-row gap-2", children: [_jsx("button", { onClick: handleUpdateUser, disabled: isLoading, className: "flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors", children: "Save" }), _jsx("button", { onClick: () => setEditingUserId(null), disabled: isLoading, className: "px-3 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors", children: "Cancel" })] })] })) : (_jsxs("div", { className: "flex flex-col xl:flex-row xl:items-center justify-between gap-3", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: user.name }), _jsxs("p", { className: "text-xs text-gray-500 break-all", children: [shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email) ? 'Protected master account' : user.email, " \u00B7 ", user.role] })] }), _jsxs("div", { className: "grid grid-cols-2 sm:flex sm:flex-wrap gap-2 shrink-0", children: [!(shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email)) && _jsx("button", { onClick: () => startEditUser(user), className: "px-2 py-1 bg-blue-100 text-blue-600 rounded hover:bg-blue-200 text-xs", children: "Edit" }), !(shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email)) && _jsx("button", { onClick: () => { setPasswordUserId(user.id); setNewPassword(''); setEditingUserId(null); }, className: "px-2 py-1 bg-amber-100 text-amber-700 rounded hover:bg-amber-200 text-xs", children: "Password" }), !(shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email)) && allowedManagedRoles.length > 0 && (_jsxs("button", { onClick: () => void handleTogglePasswordInfo(user), disabled: passwordInfoLoadingId === user.id, className: "col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 text-xs disabled:opacity-60", title: passwordInfoByUserId[user.id] ? 'Hide password information' : 'Show password information', children: [passwordInfoByUserId[user.id] ? _jsx(EyeOff, { className: "w-3 h-3" }) : _jsx(Eye, { className: "w-3 h-3" }), passwordInfoLoadingId === user.id ? 'Loading' : (passwordInfoByUserId[user.id] ? 'Hide' : 'Show')] }))] })] })), passwordUserId === user.id && !(shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email)) && (_jsxs("div", { className: "mt-3 flex flex-col sm:flex-row gap-2", children: [_jsx("input", { type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), className: "flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg", placeholder: "New password" }), _jsx("button", { onClick: handleChangeUserPassword, disabled: isLoading, className: "px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors", children: "Update" })] })), passwordInfoByUserId[user.id] && !(shouldHideSpecialMasterDetails && isSpecialMasterEmail(user.email)) && (_jsxs("div", { className: "mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600", children: [_jsxs("div", { className: "flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2", children: [_jsx("span", { className: "font-medium text-gray-800", children: "Password:" }), _jsx("span", { className: "font-mono text-gray-900", children: passwordInfoByUserId[user.id].passwordDisplay || 'Not viewable' })] }), _jsx("p", { className: "mt-1", children: passwordInfoByUserId[user.id].message })] }))] }, user.id))) })] })] })), isRemoveUserOpen && (_jsx(RemoveUserModal, { onClose: () => setIsRemoveUserOpen(false), onDeleted: () => setIsRemoveUserOpen(false), allowedRoles: allowedManagedRoles })), isExportOpen && (_jsxs("div", { className: "space-y-4 mb-6 p-4 border border-blue-200 bg-blue-50 rounded-lg", children: [_jsxs("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between", children: [_jsxs("h3", { className: "text-lg font-semibold text-gray-900 flex items-center gap-2", children: [_jsx(Download, { className: "w-5 h-5 text-blue-600" }), "Export Data"] }), _jsx("button", { onClick: () => setIsExportOpen(false), className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Collection" }), _jsx("select", { value: selectedCollection, onChange: (e) => setSelectedCollection(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent", children: exportCollections.map(col => (_jsx("option", { value: col.name, children: col.label }, col.name))) }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "Select the data collection to export" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Format" }), _jsxs("select", { value: exportFormat, onChange: (e) => setExportFormat(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent", children: [_jsx("option", { value: "csv", children: "CSV" }), _jsx("option", { value: "excel", children: "Excel (XLSX)" })] }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "Choose the export file format" })] })] }), _jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: handleExportData, disabled: isExporting, className: "flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60 flex items-center justify-center gap-2", children: [_jsx(Download, { className: "w-4 h-4" }), isExporting ? 'Exporting...' : 'Export Now'] }), _jsx("button", { onClick: () => setIsExportOpen(false), className: "px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors", children: "Cancel" })] })] })), isCreateUserOpen && (_jsxs("div", { className: "space-y-5", children: [_jsxs("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900", children: "Create Employee User" }), _jsx("button", { onClick: () => setIsCreateUserOpen(false), className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), !createdUser ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-3", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Designation" }), _jsx("input", { value: createForm.designation, onChange: (e) => setCreateForm({ ...createForm, designation: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "User Name" }), _jsx("input", { value: createForm.name, onChange: (e) => setCreateForm({ ...createForm, name: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Mobile Number" }), _jsx("input", { value: createForm.mobile, onChange: (e) => setCreateForm({ ...createForm, mobile: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { value: createForm.mail, onChange: (e) => setCreateForm({ ...createForm, mail: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsx("select", { value: createForm.role, onChange: (e) => setCreateForm({ ...createForm, role: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", children: allowedManagedRoles.map((role) => (_jsx("option", { value: role, children: role === 'super_admin' ? 'Super Admin' : role === 'master' ? 'Master' : role === 'admin' ? 'Admin' : 'User' }, role))) })] }), _jsxs("div", { className: "md:col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Password" }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: showCreatePassword ? 'text' : 'password', value: createForm.password, onChange: (e) => setCreateForm({ ...createForm, password: e.target.value }), className: "w-full px-3 py-2 pr-11 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent" }), _jsx("button", { type: "button", onClick: () => setShowCreatePassword((prev) => !prev), className: "absolute inset-y-0 right-0 px-3 text-gray-500 hover:text-gray-700 transition-colors", title: showCreatePassword ? 'Hide password' : 'Show password', children: showCreatePassword ? _jsx(EyeOff, { className: "w-4 h-4" }) : _jsx(Eye, { className: "w-4 h-4" }) })] }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "Admin raw password will be hashed & saved by backend." })] })] }), _jsxs("div", { className: "flex flex-col sm:flex-row gap-2", children: [_jsx("button", { onClick: handleCreateUser, disabled: isLoading, className: "flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-60", children: isLoading ? 'Creating...' : 'Create User' }), _jsx("button", { onClick: () => {
                                                    setIsCreateUserOpen(false);
                                                    setCreatedUser(null);
                                                }, className: "px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors", children: "Cancel" })] })] })) : (_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-lg p-3", children: [_jsx("p", { className: "text-sm font-medium text-green-800", children: "User Created" }), _jsxs("div", { className: "mt-2 text-sm text-green-900 space-y-1", children: [_jsxs("div", { children: [_jsx("span", { className: "font-medium", children: "User ID:" }), " ", createdUser.id] }), _jsxs("div", { children: [_jsx("span", { className: "font-medium", children: "Email:" }), " ", createdUser.email] }), _jsxs("div", { children: [_jsx("span", { className: "font-medium", children: "Password (last 2 digits):" }), ' ', _jsxs("span", { className: "font-mono", children: ["\u2022\u2022", createdUser.password_last_2_digits] })] })] })] }), _jsx("button", { onClick: () => {
                                            setIsCreateUserOpen(false);
                                            setCreatedUser(null);
                                        }, className: "w-full px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors", children: "Done" })] }))] }))] }) }) }));
}
function EngineerManagement({ isOpen, onClose }) {
    const [engineers, setEngineers] = useState([]);
    const [isAddingEngineer, setIsAddingEngineer] = useState(false);
    const [editingEngineer, setEditingEngineer] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        role: ''
    });
    useEffect(() => {
        if (isOpen) {
            void loadEngineers();
        }
    }, [isOpen]);
    const loadEngineers = async () => {
        const loadedEngineers = [];
        let skip = 0;
        while (true) {
            const response = await apiClient.getEngineers({ limit: '500', skip: String(skip) });
            if (!response.data)
                break;
            const pageItems = Array.isArray(response.data)
                ? response.data
                : Array.isArray(response.data.items)
                    ? response.data.items
                    : [];
            const apiEngineers = normalizeEngineers(pageItems);
            loadedEngineers.push(...apiEngineers);
            if (apiEngineers.length < 500) {
                break;
            }
            skip += 500;
        }
        itEngineers = loadedEngineers;
        setEngineers(loadedEngineers);
    };
    const handleAddEngineer = async () => {
        if (formData.name.trim() && formData.email.trim() && formData.role.trim()) {
            const response = await apiClient.addEngineer({ ...formData, isActive: true });
            if (response.error) {
                alert(response.details || response.error);
                return;
            }
            await loadEngineers();
            setFormData({ name: '', email: '', role: '' });
            setIsAddingEngineer(false);
        }
    };
    const handleUpdateEngineer = async () => {
        if (editingEngineer && formData.name.trim() && formData.email.trim() && formData.role.trim()) {
            const response = await apiClient.updateEngineer(Number(editingEngineer.id), formData);
            if (response.error) {
                alert(response.details || response.error);
                return;
            }
            await loadEngineers();
            setFormData({ name: '', email: '', role: '' });
            setEditingEngineer(null);
        }
    };
    const handleDeleteEngineer = async (id) => {
        if (window.confirm('Are you sure you want to delete this engineer?')) {
            const response = await apiClient.deleteEngineer(Number(id));
            if (response.error) {
                alert(response.details || response.error);
                return;
            }
            await loadEngineers();
        }
    };
    const handleToggleStatus = async (id) => {
        const engineer = engineers.find(e => e.id === id);
        if (engineer) {
            const response = await apiClient.updateEngineer(Number(id), { isActive: !engineer.isActive });
            if (response.error) {
                alert(response.details || response.error);
                return;
            }
            await loadEngineers();
        }
    };
    const startEdit = (engineer) => {
        setEditingEngineer(engineer);
        setFormData({
            name: engineer.name,
            email: engineer.email,
            role: engineer.role
        });
    };
    const cancelEdit = () => {
        setEditingEngineer(null);
        setIsAddingEngineer(false);
        setFormData({ name: '', email: '', role: '' });
    };
    if (!isOpen)
        return null;
    return (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsx("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto", children: _jsxs("div", { className: "p-6", children: [_jsxs("div", { className: "flex flex-col gap-3 border-b border-gray-200 pb-4 sm:flex-row sm:items-center sm:justify-between", children: [_jsx("h2", { className: "text-xl font-semibold text-gray-900", children: "IT Engineers Management" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), _jsx("div", { className: "mb-6", children: _jsxs("button", { onClick: () => setIsAddingEngineer(true), className: "flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors", children: [_jsx(UserPlus, { className: "w-4 h-4" }), "Add New Engineer"] }) }), (isAddingEngineer || editingEngineer) && (_jsxs("div", { className: "bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6", children: [_jsx("h3", { className: "text-lg font-medium text-gray-900 mb-4", children: editingEngineer ? 'Edit Engineer' : 'Add New Engineer' }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-3 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Name" }), _jsx("input", { type: "text", value: formData.name, onChange: (e) => setFormData({ ...formData, name: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", placeholder: "Engineer name" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { type: "email", value: formData.email, onChange: (e) => setFormData({ ...formData, email: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", placeholder: "engineer@company.com" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsx("input", { type: "text", value: formData.role, onChange: (e) => setFormData({ ...formData, role: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent", placeholder: "Job role" })] })] }), _jsxs("div", { className: "flex gap-2 mt-4", children: [_jsxs("button", { onClick: editingEngineer ? handleUpdateEngineer : handleAddEngineer, className: "flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors", children: [_jsx(Save, { className: "w-4 h-4" }), editingEngineer ? 'Update' : 'Add'] }), _jsxs("button", { onClick: cancelEdit, className: "flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors", children: [_jsx(X, { className: "w-4 h-4" }), "Cancel"] })] })] })), _jsxs("div", { className: "space-y-3", children: [_jsxs("h3", { className: "text-lg font-medium text-gray-900", children: ["Engineers List (", engineers.length, ")"] }), engineers.length === 0 ? (_jsx("p", { className: "text-gray-500 text-center py-8", children: "No engineers added yet. Click \"Add New Engineer\" to get started." })) : (_jsx("div", { className: "grid gap-3", children: engineers.map((engineer) => (_jsx("div", { className: "bg-white border border-gray-200 rounded-lg p-4", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { className: "flex w-full flex-col gap-4 xl:flex-row xl:items-center", children: [_jsx("div", { className: "w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center", children: _jsx("span", { className: "text-white text-sm font-bold", children: engineer.name.split(' ').map(n => n[0]).join('') }) }), _jsxs("div", { children: [_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("p", { className: "font-medium text-gray-900", children: engineer.name }), engineer.isActive ? (_jsx("span", { className: "px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full", children: "Active" })) : (_jsx("span", { className: "px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full", children: "Inactive" }))] }), _jsx("p", { className: "text-sm text-gray-500", children: engineer.role }), _jsx("p", { className: "text-sm text-gray-500", children: engineer.email })] })] }), _jsxs("div", { className: "flex w-full flex-col gap-3 sm:flex-row sm:items-center", children: [_jsx("button", { onClick: () => handleToggleStatus(engineer.id), className: `p-2 rounded-lg transition-colors ${engineer.isActive
                                                            ? 'bg-green-100 text-green-600 hover:bg-green-200'
                                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`, title: engineer.isActive ? 'Deactivate' : 'Activate', children: engineer.isActive ? _jsx(ToggleRight, { className: "w-4 h-4" }) : _jsx(ToggleLeft, { className: "w-4 h-4" }) }), _jsx("button", { onClick: () => startEdit(engineer), className: "p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors", title: "Edit", children: _jsx(Edit, { className: "w-4 h-4" }) }), _jsx("button", { onClick: () => handleDeleteEngineer(engineer.id), className: "p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors", title: "Delete", children: _jsx(Trash2, { className: "w-4 h-4" }) })] })] }) }, engineer.id))) }))] }), _jsx("div", { className: "bg-blue-50 border border-blue-200 rounded-lg p-3 mt-6", children: _jsxs("p", { className: "text-xs text-blue-600", children: [_jsx("strong", { children: "Note:" }), " Only active engineers will be available for ticket assignment in the user portal. Engineers can be activated/deactivated or removed as needed."] }) })] }) }) }));
}
function ProcurementWidget({ ticket, viewMode, }) {
    const [isLoading, setIsLoading] = useState(false);
    const [approvals, setApprovals] = useState(null);
    const [error, setError] = useState(null);
    const currentUserRole = localStorage.getItem('userRole');
    const currentUserEmail = localStorage.getItem('userEmail');
    const approverType = currentUserRole === 'saloni' ? 'saloni' : currentUserRole === 'manager' ? 'manager' : null;
    // Only show for admin view users who are saloni/manager
    if (viewMode !== 'admin' || !approverType)
        return null;
    useEffect(() => {
        let cancelled = false;
        async function load() {
            setError(null);
            try {
                setIsLoading(true);
                const res = await apiClient.getTicketApprovals(ticket.id);
                if (cancelled)
                    return;
                if (!res.data?.approvals) {
                    setApprovals(null);
                    return;
                }
                setApprovals(res.data.approvals);
            }
            catch (e) {
                if (cancelled)
                    return;
                setError(e instanceof Error ? e.message : 'Failed to load approvals');
            }
            finally {
                if (!cancelled)
                    setIsLoading(false);
            }
        }
        void load();
        return () => {
            cancelled = true;
        };
    }, [ticket.id]);
    const getMyStatusLabel = () => {
        if (!approvals)
            return 'Loading...';
        const value = approverType === 'saloni' ? approvals.saloni : approvals.manager;
        if (value === null || value === undefined)
            return 'Pending';
        return value ? 'Approved' : 'Rejected';
    };
    const handleDecision = async (approved) => {
        try {
            setError(null);
            setIsLoading(true);
            await apiClient.submitTicketApproval(ticket.id, {
                approverType,
                approved,
                comment: '',
            });
            const refetch = await apiClient.getTicketApprovals(ticket.id);
            setApprovals(refetch.data?.approvals ?? null);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Approval failed');
        }
        finally {
            setIsLoading(false);
        }
    };
    // Task select (per your requirement). For now, only supports the current ticket.
    const [taskMode, setTaskMode] = useState('this-ticket');
    const handleApproveAll = async () => {
        // Approve all for the current approver role.
        if (taskMode === 'this-ticket') {
            await handleDecision(true);
        }
    };
    return (_jsx("div", { className: "w-full flex flex-col gap-2 sm:ml-4 sm:items-end", children: _jsxs("div", { className: "w-full max-w-full rounded-xl border border-gray-200 bg-white/95 p-3 shadow-sm sm:max-w-md lg:w-80", children: [_jsxs("div", { className: "mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { className: "text-sm font-semibold text-gray-900", children: ["Approval \u00C2\u00B7 ", approverType === 'saloni' ? 'Saloni' : 'Manager'] }), _jsx("span", { className: "text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700 border border-gray-200", children: getMyStatusLabel() })] }), error && (_jsx("div", { className: "text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2 mb-2", children: error })), _jsxs("div", { className: "flex items-center gap-2 mb-3", children: [_jsx("label", { className: "text-xs text-gray-600 whitespace-nowrap", children: "Task:" }), _jsx("select", { value: taskMode, onChange: (e) => setTaskMode(e.target.value), className: "flex-1 px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none", disabled: isLoading, children: _jsx("option", { value: "this-ticket", children: "This Ticket" }) })] }), _jsxs("div", { className: "grid grid-cols-1 gap-2 sm:grid-cols-3", children: [_jsxs("button", { disabled: isLoading, onClick: handleApproveAll, className: "col-span-1 px-2 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center justify-center gap-1", children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve All"] }), _jsx("button", { disabled: isLoading, onClick: () => handleDecision(true), className: "col-span-1 px-2 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center justify-center gap-1", title: "Approve", children: "OK" }), _jsxs("button", { disabled: isLoading, onClick: () => handleDecision(false), className: "col-span-1 px-2 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium flex items-center justify-center gap-1", title: "Reject", children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }), _jsxs("div", { className: "mt-2 text-[11px] text-gray-500", children: ["Logged in: ", currentUserEmail ? currentUserEmail : '-'] })] }) }));
}
function FileAttachments({ attachments }) {
    if (!attachments || attachments.length === 0) {
        return null;
    }
    const formatFileSize = (bytes) => {
        if (bytes < 1024)
            return bytes + ' B';
        if (bytes < 1024 * 1024)
            return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };
    const getFileIcon = (type) => {
        if (type.startsWith('image/')) {
            return _jsx(File, { className: "w-4 h-4 text-green-600" });
        }
        else if (type === 'application/pdf') {
            return _jsx(File, { className: "w-4 h-4 text-red-600" });
        }
        return _jsx(File, { className: "w-4 h-4 text-gray-600" });
    };
    const handleDownload = (file) => {
        // In a real app, this would trigger a download from the server
        if (file.url.startsWith('data:')) {
            // For base64 images, create a download link
            const link = document.createElement('a');
            link.href = file.url;
            link.download = file.name;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
        else {
            // For other files, open in new tab (in a real app, this would be a download URL)
            window.open(file.url, '_blank');
        }
    };
    return (_jsxs("div", { className: "bg-orange-50 border border-orange-200 rounded-lg p-3 mb-4", children: [_jsxs("div", { className: "flex items-center gap-2 mb-3", children: [_jsx(Paperclip, { className: "w-4 h-4 text-orange-600" }), _jsxs("p", { className: "text-sm font-medium text-orange-800", children: ["Attachments (", attachments.length, ")"] })] }), _jsx("div", { className: "space-y-2", children: attachments.map((file) => (_jsxs("div", { className: "flex items-center justify-between p-2 bg-white rounded border border-orange-100", children: [_jsxs("div", { className: "flex items-center gap-3", children: [getFileIcon(file.type), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: file.name }), _jsx("p", { className: "text-xs text-gray-500", children: formatFileSize(file.size) })] })] }), _jsxs("button", { onClick: () => handleDownload(file), className: "flex items-center gap-1 px-2 py-1 text-xs bg-orange-600 text-white rounded hover:bg-orange-700 transition-colors", children: [_jsx(Download, { className: "w-3 h-3" }), "Download"] })] }, file.id))) })] }));
}
function TicketDetailModal({ ticket, isOpen, onClose, viewMode, onProcurementApproval, canDeleteTicket, onDeleteTicket }) {
    const [resolutionComments, setResolutionComments] = useState([]);
    const [resolutionComment, setResolutionComment] = useState('');
    const [commentError, setCommentError] = useState(null);
    const [isCommentLoading, setIsCommentLoading] = useState(false);
    useEffect(() => {
        let cancelled = false;
        async function loadComments() {
            if (!isOpen || !ticket || ticket.status !== 'resolved') {
                setResolutionComments([]);
                return;
            }
            const res = await apiClient.getTicketComments(ticket.id);
            if (cancelled)
                return;
            if (res.error) {
                setCommentError(res.details ? `${res.error} (${res.details})` : res.error);
                return;
            }
            setResolutionComments(res.data || []);
        }
        void loadComments();
        return () => {
            cancelled = true;
        };
    }, [isOpen, ticket?.id, ticket?.status]);
    const handleAddResolutionComment = async () => {
        if (!ticket || !resolutionComment.trim())
            return;
        setCommentError(null);
        setIsCommentLoading(true);
        try {
            const res = await apiClient.addTicketComment(ticket.id, resolutionComment.trim(), false);
            if (res.error) {
                setCommentError(res.details ? `${res.error} (${res.details})` : res.error);
                return;
            }
            setResolutionComment('');
            const refresh = await apiClient.getTicketComments(ticket.id);
            setResolutionComments(refresh.data || []);
        }
        finally {
            setIsCommentLoading(false);
        }
    };
    if (!isOpen || !ticket)
        return null;
    const formatFileSize = (bytes) => {
        if (bytes < 1024)
            return bytes + ' B';
        if (bytes < 1024 * 1024)
            return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };
    const getFileIcon = (type) => {
        if (type.startsWith('image/')) {
            return _jsx(File, { className: "w-5 h-5 text-green-600" });
        }
        else if (type === 'application/pdf') {
            return _jsx(File, { className: "w-5 h-5 text-red-600" });
        }
        return _jsx(File, { className: "w-5 h-5 text-gray-600" });
    };
    return (_jsx("div", { className: "fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4", children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl w-full max-w-[96vw] max-h-[94vh] overflow-hidden sm:max-w-4xl dark:border dark:border-slate-800 dark:bg-slate-900", children: [_jsx("div", { className: "rounded-t-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-4 sm:px-8 sm:py-6", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-2xl font-bold text-white", children: "Ticket Details" }), _jsxs("p", { className: "text-blue-100 mt-1", children: ["Ticket ID: ", ticket.id] })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [canDeleteTicket && (_jsx("button", { onClick: () => void onDeleteTicket(ticket.id), className: "rounded-lg bg-white/15 px-3 py-2 text-sm font-medium text-white transition-all duration-300 hover:bg-white/25", title: "Delete ticket permanently", children: "Delete" })), _jsx("button", { onClick: onClose, className: "p-2 hover:bg-white/20 rounded-lg transition-colors", children: _jsx(X, { className: "w-6 h-6 text-white" }) }), _jsx(ProcurementWidget, { ticket: ticket, viewMode: viewMode })] })] }) }), _jsxs("div", { className: "max-h-[calc(94vh-8rem)] space-y-6 overflow-y-auto p-4 sm:p-6 lg:p-8 lg:space-y-8 dark:bg-slate-900", children: [_jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center", children: [_jsx(StatusBadge, { status: ticket.status }), _jsx(PriorityBadge, { priority: ticket.priority }), _jsxs("div", { className: "flex items-center gap-2 text-sm text-gray-500", children: [_jsx(Clock, { className: "w-4 h-4" }), _jsxs("span", { children: ["Created: ", ticket.createdAt] }), _jsx("span", { className: "text-gray-400", children: "-" }), _jsxs("span", { children: ["Due: ", ticket.dueDate || '-'] })] }), ticket.updatedAt && (_jsxs("div", { className: "flex items-center gap-2 text-sm text-gray-500", children: [_jsx(Edit, { className: "w-4 h-4" }), _jsxs("span", { children: ["Updated: ", ticket.updatedAt] })] }))] }), _jsxs("div", { className: "bg-blue-50 border border-blue-200 rounded-xl p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800", children: [_jsxs("h3", { className: "mb-4 flex items-center gap-2 text-base font-semibold text-blue-900 sm:text-lg dark:text-blue-100", children: [_jsx(UserCircle, { className: "w-5 h-5" }), "User Information"] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Full Name" }), _jsx("p", { className: "text-gray-900 font-medium dark:text-slate-100", children: ticket.createdBy || 'N/A' })] }), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Email Address" }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Mail, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-900 dark:text-slate-100", children: ticket.userEmail || 'N/A' })] })] }), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Phone Number" }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Phone, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-900 dark:text-slate-100", children: ticket.userPhone || 'N/A' })] })] })] }), _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Department" }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Building, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-900 dark:text-slate-100", children: ticket.userDepartment || 'N/A' })] })] }), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Designation" }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Briefcase, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-900 dark:text-slate-100", children: ticket.userDesignation || 'N/A' })] })] }), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-blue-600 uppercase tracking-wide dark:text-blue-300", children: "Category" }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Tag, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-gray-900 dark:text-slate-100", children: ticket.category })] })] })] })] })] }), _jsxs("div", { className: "bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900", children: [_jsxs("h3", { className: "mb-4 flex items-center gap-2 text-base font-semibold text-gray-900 sm:text-lg dark:text-slate-100", children: [_jsx(AlertCircle, { className: "w-5 h-5" }), "Issue Details"] }), _jsxs("div", { className: "max-h-[calc(94vh-5rem)] space-y-4 overflow-y-auto pt-4", children: [_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-gray-600 uppercase tracking-wide", children: "Title" }), _jsx("h4", { className: "text-xl font-semibold text-gray-900 mt-1 dark:text-slate-100", children: ticket.title })] }), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-gray-600 uppercase tracking-wide", children: "Description" }), _jsx("p", { className: "text-gray-700 mt-2 leading-relaxed bg-white p-4 rounded-lg border border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100", children: ticket.description })] })] })] }), _jsxs("div", { className: "bg-indigo-50 border border-indigo-200 rounded-xl p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800", children: [_jsxs("h3", { className: "text-lg font-semibold text-indigo-900 mb-4 flex items-center gap-2 dark:text-indigo-100", children: [_jsx(Users, { className: "w-5 h-5" }), "Assignment Information"] }), _jsx("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-indigo-600 uppercase tracking-wide dark:text-indigo-300", children: "Assigned To" }), _jsx("div", { className: "mt-2", children: _jsx(AssignedTo, { assignee: ticket.assignee, assigneeName: ticket.assigneeName, assigneeEmail: ticket.assigneeEmail, assignees: ticket.assignees }) })] }) })] }), ticket.status === 'resolved' && (_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-xl p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800", children: [_jsxs("h3", { className: "text-lg font-semibold text-green-900 mb-4 flex items-center gap-2 dark:text-green-100", children: [_jsx(CheckCircle2, { className: "w-5 h-5" }), "Resolution Comments"] }), commentError && (_jsx("div", { className: "text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3 mb-4", children: commentError })), _jsx("div", { className: "space-y-3 mb-4", children: resolutionComments.length === 0 ? (_jsx("p", { className: "text-sm text-green-700 dark:text-green-200", children: "No resolution comments yet." })) : (resolutionComments.map((item) => (_jsxs("div", { className: "bg-white border border-green-200 rounded-lg p-3 dark:border-slate-700 dark:bg-slate-900", children: [_jsx("p", { className: "text-sm text-green-800 dark:text-green-100", children: item.comment }), _jsxs("p", { className: "text-xs text-green-600 mt-1 dark:text-green-300", children: [item.author_name || item.author_email, " \u00B7 ", item.created_at] })] }, item.id)))) }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [_jsx("textarea", { value: resolutionComment, onChange: (e) => setResolutionComment(e.target.value), className: "flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent h-20 resize-none", placeholder: "Add a resolution comment..." }), _jsx("button", { onClick: handleAddResolutionComment, disabled: isCommentLoading || !resolutionComment.trim(), className: "px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-60", children: "Add" })] })] })), ticket.procurementRequest && ticket.procurementRequest !== 'No' && (_jsxs("div", { className: "bg-purple-50 border border-purple-200 rounded-xl p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800", children: [_jsxs("h3", { className: "text-lg font-semibold text-purple-900 mb-4 flex items-center gap-2 dark:text-purple-100", children: [_jsx(Package, { className: "w-5 h-5" }), "Procurement Request"] }), _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-purple-600 uppercase tracking-wide dark:text-purple-300", children: "Request Type" }), _jsx("p", { className: "text-purple-900 font-medium mt-1 dark:text-purple-100", children: ticket.procurementRequest })] }), ticket.procurementItem && (_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-purple-600 uppercase tracking-wide dark:text-purple-300", children: "Selected Items" }), _jsx("p", { className: "text-purple-900 font-medium mt-1 dark:text-purple-100", children: ticket.procurementItem })] })), _jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-purple-600 uppercase tracking-wide dark:text-purple-300", children: "Status" }), _jsx("div", { className: "mt-2", children: _jsx(ProcurementBadge, { status: ticket.procurementStatus, approvals: ticket.procurementApprovals }) })] }), ticket.procurementRequest && (_jsxs("div", { className: "mt-4 space-y-3", children: [(() => {
return null;
                                                })(), !ticket.procurementApprovals && (_jsxs("div", { className: "text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-3", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(AlertCircle, { className: "w-4 h-4" }), _jsx("span", { className: "font-medium", children: "Approval system initializing..." })] }), _jsx("div", { className: "text-xs text-amber-700 mt-1", children: "Please refresh the page if this persists." })] })), ticket.procurementApprovals && (_jsx(_Fragment, { children: _jsxs("div", { className: "bg-purple-100 border border-purple-200 rounded-lg p-3", children: [_jsx("div", { className: "text-sm font-medium text-purple-800 mb-3", children: "Procurement Approval Workflow" }), (ticket.procurementApprovals.saloni !== undefined || ticket.procurementApprovals.ankit !== undefined) ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex items-center justify-between text-sm mb-3", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center border-2 border-purple-300", children: _jsx(User, { className: "w-4 h-4 text-purple-600" }) }), _jsxs("div", { children: [_jsx("span", { className: "text-purple-900 font-semibold text-base", children: "Saloni Ma'am" }), _jsx("div", { className: "text-xs text-purple-600 font-medium", children: "Procurement Approver" })] })] }), _jsxs("div", { className: "flex items-center gap-3", children: [_jsx("span", { className: `font-medium px-3 py-1.5 rounded-full text-sm border ${ticket.procurementApprovals.saloni
                                                                                            ? 'bg-green-100 text-green-700 border-green-300'
                                                                                            : 'bg-gray-100 text-gray-600 border-gray-300'}`, children: ticket.procurementApprovals.saloni === true ? 'Approved' : ticket.procurementApprovals.saloni === false ? 'Rejected' : 'Pending' }), viewMode === 'admin' && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                        isOpen: true,
                                                                                                        ticketId: ticket.id,
                                                                                                        approverType: 'saloni',
                                                                                                        approved: true,
                                                                                                        comment: ''
                                                                                                    });
                                                                                                }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${ticket.procurementApprovals.saloni
                                                                                                    ? 'bg-green-600 hover:bg-green-700'
                                                                                                    : 'bg-green-600 hover:bg-green-700'}`, children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                        isOpen: true,
                                                                                                        ticketId: ticket.id,
                                                                                                        approverType: 'saloni',
                                                                                                        approved: false,
                                                                                                        comment: ''
                                                                                                    });
                                                                                                }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${!ticket.procurementApprovals.saloni
                                                                                                    ? 'bg-red-600 hover:bg-red-700'
                                                                                                    : 'bg-red-600 hover:bg-red-700'}`, children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] }), _jsxs("div", { className: "flex items-center justify-between text-sm", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center border-2 border-purple-300", children: _jsx(User, { className: "w-4 h-4 text-purple-600" }) }), _jsxs("div", { children: [_jsx("span", { className: "text-purple-900 font-semibold text-base", children: "Ankit Sir" }), _jsx("div", { className: "text-xs text-purple-600 font-medium", children: "Procurement Approver" })] })] }), _jsxs("div", { className: "flex items-center gap-3", children: [_jsx("span", { className: `font-medium px-3 py-1.5 rounded-full text-sm border ${ticket.procurementApprovals.ankit
                                                                                            ? 'bg-green-100 text-green-700 border-green-300'
                                                                                            : 'bg-gray-100 text-gray-600 border-gray-300'}`, children: ticket.procurementApprovals.ankit === true ? 'Approved' : ticket.procurementApprovals.ankit === false ? 'Rejected' : 'Pending' }), viewMode === 'admin' && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                        isOpen: true,
                                                                                                        ticketId: ticket.id,
                                                                                                        approverType: 'ankit',
                                                                                                        approved: true,
                                                                                                        comment: ''
                                                                                                    });
                                                                                                }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${ticket.procurementApprovals.ankit
                                                                                                    ? 'bg-green-600 hover:bg-green-700'
                                                                                                    : 'bg-green-600 hover:bg-green-700'}`, children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                        isOpen: true,
                                                                                                        ticketId: ticket.id,
                                                                                                        approverType: 'ankit',
                                                                                                        approved: false,
                                                                                                        comment: ''
                                                                                                    });
                                                                                                }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${!ticket.procurementApprovals.ankit
                                                                                                    ? 'bg-red-600 hover:bg-red-700'
                                                                                                    : 'bg-red-600 hover:bg-red-700'}`, children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex items-center justify-between text-sm mb-3", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center border-2 border-purple-300", children: _jsx(User, { className: "w-4 h-4 text-purple-600" }) }), _jsxs("div", { children: [_jsx("span", { className: "text-purple-900 font-semibold text-base", children: "Saloni Ma'am" }), _jsx("div", { className: "text-xs text-purple-600 font-medium", children: "Procurement Approver" })] })] }), _jsxs("div", { className: "flex items-center gap-3", children: [_jsx("span", { className: "font-medium px-3 py-1.5 rounded-full text-sm bg-gray-100 text-gray-600 border border-gray-300", children: "Pending" }), viewMode === 'admin' && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
onProcurementApproval(ticket.id, 'saloni', true);
                                                                                                }, className: "px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors font-medium shadow-sm flex items-center gap-1", children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
onProcurementApproval(ticket.id, 'saloni', false);
                                                                                                }, className: "px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors font-medium shadow-sm flex items-center gap-1", children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] }), _jsxs("div", { className: "flex items-center justify-between text-sm", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx("div", { className: "w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center border-2 border-purple-300", children: _jsx(User, { className: "w-4 h-4 text-purple-600" }) }), _jsxs("div", { children: [_jsx("span", { className: "text-purple-900 font-semibold text-base", children: "Ankit Sir" }), _jsx("div", { className: "text-xs text-purple-600 font-medium", children: "Procurement Approver" })] })] }), _jsxs("div", { className: "flex items-center gap-3", children: [_jsx("span", { className: "font-medium px-3 py-1.5 rounded-full text-sm bg-gray-100 text-gray-600 border border-gray-300", children: "Pending" }), viewMode === 'admin' && ticket.procurementStatus !== 'rejected' && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
onProcurementApproval(ticket.id, 'ankit', true);
                                                                                                }, className: "px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors font-medium shadow-sm flex items-center gap-1", children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
onProcurementApproval(ticket.id, 'ankit', false);
                                                                                                }, className: "px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors font-medium shadow-sm flex items-center gap-1", children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] })] }))] }) }))] }))] })] })), ticket.attachments && ticket.attachments.length > 0 && (_jsxs("div", { className: "bg-orange-50 border border-orange-200 rounded-xl p-6", children: [_jsxs("h3", { className: "text-lg font-semibold text-orange-900 mb-4 flex items-center gap-2", children: [_jsx(Paperclip, { className: "w-5 h-5" }), "Attachments (", ticket.attachments.length, ")"] }), _jsx("div", { className: "space-y-3", children: ticket.attachments.map((file) => (_jsxs("div", { className: "flex items-center justify-between p-4 bg-white rounded-lg border border-orange-100", children: [_jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center", children: [getFileIcon(file.type), _jsxs("div", { children: [_jsx("p", { className: "font-medium text-gray-900", children: file.name }), _jsx("p", { className: "text-sm text-gray-500", children: formatFileSize(file.size) })] })] }), _jsxs("button", { onClick: () => {
                                                    if (file.url.startsWith('data:')) {
                                                        const link = document.createElement('a');
                                                        link.href = file.url;
                                                        link.download = file.name;
                                                        document.body.appendChild(link);
                                                        link.click();
                                                        document.body.removeChild(link);
                                                    }
                                                    else {
                                                        window.open(file.url, '_blank');
                                                    }
                                                }, className: "flex items-center gap-2 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors", children: [_jsx(Download, { className: "w-4 h-4" }), "Download"] })] }, file.id))) })] })), ticket.resolution && (_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-xl p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-800", children: [_jsxs("h3", { className: "text-lg font-semibold text-green-900 mb-4 flex items-center gap-2 dark:text-green-100", children: [_jsx(CheckCircle2, { className: "w-5 h-5" }), "Resolution"] }), _jsx("p", { className: "text-green-700 bg-white p-4 rounded-lg border border-green-200", children: ticket.resolution })] }))] }), _jsx("div", { className: "rounded-b-2xl border-t border-gray-200 bg-gray-50 px-4 py-4 sm:px-8 sm:py-6", children: _jsx("div", { className: "flex justify-end", children: _jsx("button", { onClick: onClose, className: "px-6 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700 font-medium transition-colors", children: "Close" }) }) })] }) }));
}
function TicketEditModal({ ticket, isOpen, onClose, onSave }) {
    const [editData, setEditData] = useState({
        status: ticket?.status || 'open',
        priority: ticket?.priority || 'medium',
        assigneeEmails: Array.isArray(ticket?.assignees) && ticket.assignees.length > 0
            ? ticket.assignees.map((assignee) => assignee.email).filter(Boolean)
            : ticket?.assigneeEmail
                ? [ticket.assigneeEmail]
                : ticket?.assignee
                    ? [ticket.assignee]
                    : [],
        dueDate: ticket?.dueDate || '',
        resolution: ticket?.resolution || ''
    });
    if (!isOpen || !ticket)
        return null;
    const handleSave = () => {
        const dueDateValue = editData.dueDate?.trim() ? editData.dueDate.trim() : undefined;
        const updatedTicket = {
            ...ticket,
            status: editData.status,
            priority: editData.priority,
            assigneeEmails: editData.assigneeEmails,
            dueDate: dueDateValue,
            resolution: editData.resolution,
            updatedAt: new Date().toLocaleString()
        };
        onSave(updatedTicket);
        onClose();
    };
        return (_jsx("div", { className: "fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4", children: _jsxs("div", { className: "bg-white rounded-2xl p-4 w-full max-w-[96vw] max-h-[94vh] overflow-hidden sm:max-w-2xl lg:max-w-3xl", children: [_jsxs("div", { className: "flex flex-col gap-3 border-b border-gray-200 pb-4 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("h2", { className: "text-xl font-bold text-gray-900 break-words sm:text-2xl", children: ["Edit Ticket ", ticket.id] }), _jsx("button", { onClick: onClose, className: "self-start rounded-lg p-2 transition-colors hover:bg-gray-100", children: _jsx(X, { className: "w-5 h-5 text-gray-500" }) })] }), _jsxs("div", { className: "max-h-[calc(94vh-5rem)] space-y-4 overflow-y-auto pt-4", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 mb-2", children: ticket.title }), _jsx("p", { className: "text-gray-600 mb-4", children: ticket.description }), _jsxs("div", { className: "flex items-center gap-4 text-sm text-gray-500 mb-6", children: [_jsxs("span", { children: ["Created by: ", ticket.createdBy] }), _jsxs("span", { children: ["Category: ", ticket.category] }), _jsxs("span", { children: ["Created: ", ticket.createdAt] })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 sm:grid-cols-2", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Status" }), _jsxs("select", { value: editData.status, onChange: (e) => setEditData({ ...editData, status: e.target.value }), className: "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent", children: [_jsx("option", { value: "open", children: "Open" }), _jsx("option", { value: "in-progress", children: "In Progress" }), _jsx("option", { value: "resolved", children: "Resolved" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Priority" }), _jsxs("select", { value: editData.priority, onChange: (e) => setEditData({ ...editData, priority: e.target.value }), className: "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent", children: [_jsx("option", { value: "low", children: "Low" }), _jsx("option", { value: "medium", children: "Medium" }), _jsx("option", { value: "high", children: "High" }), _jsx("option", { value: "urgent", children: "Urgent" })] })] })] }), _jsxs("div", { className: "mt-4", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Due Date" }), _jsx("input", { type: "date", value: editData.dueDate || '', onChange: (e) => setEditData({ ...editData, dueDate: e.target.value }), className: "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Assigned Engineers" }), _jsx("div", { className: "grid max-h-56 grid-cols-1 gap-3 overflow-y-auto rounded-lg border border-gray-200 p-3 sm:grid-cols-2", children: getActiveEngineers().length > 0 ? getActiveEngineers().map((engineer) => {
                const engineerEmail = String(engineer.email || "").trim();
                const isSelected = Array.isArray(editData.assigneeEmails) && editData.assigneeEmails.includes(engineerEmail);
                return (_jsxs("label", { className: "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors " + (isSelected ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white hover:bg-gray-50"), children: [_jsx("input", { type: "checkbox", checked: isSelected, onChange: () => setEditData((prev) => ({
                                ...prev,
                                assigneeEmails: isSelected
                                    ? prev.assigneeEmails.filter((email) => email !== engineerEmail)
                                    : [...prev.assigneeEmails, engineerEmail],
                            })), className: "mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" }), _jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: engineer.name }), _jsxs("p", { className: "text-xs text-gray-500", children: [engineer.email, " ? ", engineer.role] })] })] }, engineer.id));
            }) : _jsx("p", { className: "text-sm text-gray-500", children: "No active engineers available right now." }) }), _jsxs("p", { className: "mt-2 text-xs text-gray-500", children: ["Selected engineers: ", Array.isArray(editData.assigneeEmails) && editData.assigneeEmails.length > 0 ? editData.assigneeEmails.map((email) => {
                        const engineer = getActiveEngineers().find((item) => item.email === email);
                        return engineer ? engineer.name + " (" + engineer.email + ")" : email;
                    }).join(', ') : 'Unassigned'] })] }), editData.status === 'resolved' && (_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Resolution" }), _jsx("textarea", { value: editData.resolution, onChange: (e) => setEditData({ ...editData, resolution: e.target.value }), className: "w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent h-24", placeholder: "Describe how this ticket was resolved..." })] })), _jsxs("div", { className: "flex flex-col gap-3 pt-4 sm:flex-row", children: [_jsxs("button", { onClick: handleSave, className: "inline-flex w-full flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 sm:w-auto", children: [_jsx(Save, { className: "w-4 h-4" }), "Save Changes"] }), _jsx("button", { onClick: onClose, className: "inline-flex w-full flex-1 items-center justify-center rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-700 hover:bg-gray-300 sm:w-auto", children: "Cancel" })] })] })] }) }));
}
export function AdminDashboard({ onLogout }) {
    const currentUserRole = normalizeRole(apiClient.getCurrentUser()?.role || 'admin');
    const canSeeApprovalButtons = canApproveProcurement(currentUserRole);
    const canDeleteTickets = currentUserRole === 'master';
    const [tickets, setTickets] = useState([]);
    const [activeFilter, setActiveFilter] = useState('all');
    const [editingTicket, setEditingTicket] = useState(null);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [priorityFilter, setPriorityFilter] = useState('all');
    const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
    const [profileUpdateTrigger, setProfileUpdateTrigger] = useState(0);
    const [viewMode, setViewMode] = useState('admin');
    const [currentEngineerName, setCurrentEngineerName] = useState('');
    const [isEngineerModalOpen, setIsEngineerModalOpen] = useState(false);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [selectedTicketIds, setSelectedTicketIds] = useState([]);
    const [ticketPage, setTicketPage] = useState(0);
    const [ticketPageSize] = useState(25);
    const [ticketTotalCount, setTicketTotalCount] = useState(0);
    const [isTicketLoading, setIsTicketLoading] = useState(false);
    // For demo purposes, we'll use the first team member as the current admin
    // In a real app, this would come from authentication
    const currentAdminId = '1'; // Sarah Chen
    const isDefaultAdminStatus = (status) => status === 'open' || status === 'in-progress' || status === 'pending';
    const ENGINEER_PAGE_SIZE = 500;
    const TICKET_PAGE_SIZE = 500;
    // Initialize current engineer name for engineer view
    useEffect(() => {
        const currentAdmin = getTeamMemberById(currentAdminId);
        if (currentAdmin) {
            setCurrentEngineerName(currentAdmin.name);
        }
    }, [currentAdminId, profileUpdateTrigger]);
    useEffect(() => {
        let cancelled = false;
        const loadEngineersFromApi = async () => {
            const loadedEngineers = [];
            let skip = 0;
            while (!cancelled) {
                const response = await apiClient.getEngineers({ limit: String(ENGINEER_PAGE_SIZE), skip: String(skip) });
                if (cancelled || !response.data)
                    return;
                const pageItems = Array.isArray(response.data)
                    ? response.data
                    : Array.isArray(response.data.items)
                        ? response.data.items
                        : [];
                const apiEngineers = normalizeEngineers(pageItems);
                loadedEngineers.push(...apiEngineers);
                if (apiEngineers.length < ENGINEER_PAGE_SIZE) {
                    break;
                }
                skip += ENGINEER_PAGE_SIZE;
            }
            if (cancelled)
                return;
            itEngineers = loadedEngineers;
            setProfileUpdateTrigger(prev => prev + 1);
        };
        void loadEngineersFromApi();
        return () => {
            cancelled = true;
        };
    }, []);
    // Clean up existing ticket data to ensure single assignments
    const cleanupTicketAssignments = () => {
        setTickets(prevTickets => prevTickets.map(ticket => {
            const rawAssignee = ticket.assignee;
            if (rawAssignee && rawAssignee.trim()) {
                // Clean up any multiple assignments and keep only the first one
                const cleanAssignee = rawAssignee
                    .trim()
                    .split(',')[0]
                    .split(';')[0]
                    .split(' and ')[0]
                    .trim();
                return { ...ticket, assignee: cleanAssignee };
            }
            return ticket;
        }));
    };
    // Load tickets from MongoDB on component mount
    useEffect(() => {
        void loadTicketsFromApi();
        return () => { };
    }, []);
    // Load tickets from the API.
    const loadTicketsPage = async (pageIndex = 0, opts = {}) => {
        const { keepSelection = false } = opts;
        try {
            setIsTicketLoading(true);
            const query = {
                limit: String(TICKET_PAGE_SIZE),
                skip: String(Math.max(pageIndex, 0) * TICKET_PAGE_SIZE),
            };
            if (searchTerm.trim()) {
                query.search = searchTerm.trim();
            }
            if (priorityFilter !== 'all') {
                query.priority = priorityFilter;
            }
            if (activeFilter !== 'all') {
                query.status = activeFilter;
            }
            const apiResponse = await apiClient.getTickets(query);
            const responseTickets = Array.isArray(apiResponse.data)
                ? apiResponse.data
                : Array.isArray(apiResponse.data?.items)
                    ? apiResponse.data.items
                    : [];
            const apiTickets = responseTickets.map(normalizeTicketFromApi);
            const enrichedTickets = await enrichTicketApprovals(apiTickets);
            setTickets(enrichedTickets);
            setTicketPage(pageIndex);
            setTicketTotalCount(Number(apiResponse.meta?.totalCount || enrichedTickets.length || 0));
            if (!keepSelection) {
                setSelectedTicketIds((current) => current.filter((id) => enrichedTickets.some((ticket) => ticket.id === id)));
            }
        }
        catch (error) {
            logger.error('Error loading tickets:', error);
            setTickets([]);
            setTicketTotalCount(0);
        }
        finally {
            setIsTicketLoading(false);
        }
    };
    const loadTicketsFromApi = async () => {
        await loadTicketsPage(0);
    };
    // Manual ticket reload function for debugging
    const reloadTickets = () => {
void loadTicketsFromApi();
    };
    // Debounced search and filter reload - avoid excessive API calls
    useEffect(() => {
        const debouncedLoad = createDebounce(() => {
            void loadTicketsPage(0);
        }, 400);
        
        // Trigger reload when search term or filters change
        debouncedLoad();
        
        return () => {
            // Cleanup debounce on unmount
        };
    }, [searchTerm, activeFilter, priorityFilter, viewMode]);
    // Comment Display Component
    const CommentDisplay = ({ approvals }) => {
        if (!approvals)
            return null;
        return (_jsxs("div", { className: "mt-2 space-y-2", children: [approvals.saloniComment && (_jsxs("div", { className: "bg-blue-50 border border-blue-200 rounded-lg p-2", children: [_jsxs("div", { className: "flex items-center gap-2 mb-1", children: [_jsx("div", { className: "w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center border border-blue-300", children: _jsx(User, { className: "w-3 h-3 text-blue-600" }) }), _jsx("span", { className: "text-blue-700 font-medium text-sm", children: "Saloni Ma'am Comment:" })] }), _jsx("p", { className: "text-sm text-blue-600", children: approvals.saloniComment })] })), approvals.ankitComment && (_jsxs("div", { className: "bg-indigo-50 border border-indigo-200 rounded-lg p-2", children: [_jsxs("div", { className: "flex items-center gap-2 mb-1", children: [_jsx("div", { className: "w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center border border-indigo-300", children: _jsx(User, { className: "w-3 h-3 text-indigo-600" }) }), _jsx("span", { className: "text-indigo-700 font-medium text-sm", children: "Ankit Sir Comment:" })] }), _jsx("p", { className: "text-sm text-indigo-600", children: approvals.ankitComment })] }))] }));
    };
    // Resolution Comment Dialog Component
    const ResolutionDialog = () => {
        if (!resolutionDialog.isOpen)
            return null;
        const handleSubmit = () => {
            if (!resolutionDialog.comment.trim()) {
                alert('Please provide a resolution comment before closing the ticket.');
                return;
            }
            // Update ticket with resolution comment and closed status
            const newTickets = tickets.map(t => t.id === resolutionDialog.ticketId
                ? {
                    ...t,
                    status: 'closed',
                    resolution: resolutionDialog.comment.trim(),
                    updatedAt: new Date().toLocaleString()
                }
                : t);
            setTickets(newTickets);
            commitTicketsState(newTickets);
            // Close dialog
            setResolutionDialog({ isOpen: false, ticketId: '', comment: '' });
        };
        const handleCancel = () => {
            setResolutionDialog({ isOpen: false, ticketId: '', comment: '' });
        };
        return (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsxs("div", { className: "bg-white rounded-xl p-4 w-full max-w-[92vw] mx-4 sm:p-6 sm:max-w-md", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 mb-4", children: "Close Ticket - Resolution Required" }), _jsxs("div", { className: "mb-4", children: [_jsxs("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: ["Resolution Comment ", _jsx("span", { className: "text-red-500", children: "*" })] }), _jsx("textarea", { value: resolutionDialog.comment, onChange: (e) => setResolutionDialog({ ...resolutionDialog, comment: e.target.value }), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent h-32 resize-none", placeholder: "Describe the steps taken to resolve this issue...", required: true }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "A resolution comment is required before closing the ticket." })] }), _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row", children: [_jsxs("button", { onClick: handleSubmit, className: "flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center justify-center gap-2", children: [_jsx(CheckCircle2, { className: "w-4 h-4" }), "Close Ticket"] }), _jsx("button", { onClick: handleCancel, className: "inline-flex w-full flex-1 items-center justify-center rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-700 hover:bg-gray-300 sm:w-auto", children: "Cancel" })] })] }) }));
    };
    // State for resolution comment dialog
    const [resolutionDialog, setResolutionDialog] = useState({ isOpen: false, ticketId: '', comment: '' });
    // State for comment dialog
    const [commentDialog, setCommentDialog] = useState({ isOpen: false, ticketId: '', approverType: 'saloni', approved: false, comment: '' });
    const enrichTicketApprovals = async (items) => {
        return Promise.all(items.map(async (item) => {
            if (!item.procurementRequest || item.procurementRequest === 'No')
                return item;
            const res = await apiClient.getTicketApprovals(item.id);
            const approvalData = res.data?.approvals;
            if (!approvalData) {
                return {
                    ...item,
                    procurementStatus: item.procurementStatus || 'pending',
                    procurementApprovals: item.procurementApprovals || { saloni: false, ankit: false },
                };
            }
            const saloni = approvalData.saloni === true;
            const ankit = approvalData.manager === true;
            const rejected = approvalData.saloni === false || approvalData.manager === false;
            return {
                ...item,
                procurementStatus: rejected ? 'rejected' : saloni && ankit ? 'both-approved' : saloni ? 'saloni-approved' : ankit ? 'ankit-approved' : 'pending',
                procurementApprovals: {
                    saloni: approvalData.saloni === null ? undefined : approvalData.saloni,
                    ankit: approvalData.manager === null ? undefined : approvalData.manager,
                    saloniComment: approvalData.saloniComment || undefined,
                    ankitComment: approvalData.managerComment || undefined,
                },
            };
        }));
    };
    // Ticket persistence is handled by MongoDB through the API.
    const commitTicketsState = (updatedTickets) => {
        setTickets(updatedTickets);
    };
    // Clean up ticket assignments on component mount
    useEffect(() => {
        cleanupTicketAssignments();
    }, []);
    const filteredTickets = tickets.filter(ticket => {
        // For engineer view, only show tickets assigned to the current engineer.
        if (viewMode === 'engineer' && currentEngineerName) {
            const ticketAssignees = normalizeTicketAssignees(ticket);
            const assignedEngineer = getActiveEngineers().find(engineer => engineer.name === currentEngineerName &&
                ticketAssignees.some((assignee) => assignee.email?.toLowerCase() === engineer.email.toLowerCase() || assignee.name === engineer.name));
            if (!assignedEngineer) {
                return false;
            }
        }
        return true;
    });
    const totalStats = {
        total: ticketTotalCount || tickets.length,
        open: tickets.filter(t => t.status === 'open').length,
        inProgress: tickets.filter(t => t.status === 'in-progress').length,
        resolved: tickets.filter(t => t.status === 'resolved').length,
        closed: tickets.filter(t => t.status === 'closed').length,
        urgent: tickets.filter(t => t.priority === 'urgent').length,
        assigned: tickets.filter(t => normalizeTicketAssignees(t).length > 0).length,
        unassigned: tickets.filter(t => normalizeTicketAssignees(t).length === 0).length
    };
    // Active stats for display (exclude closed tickets for admin view)
    const activeStats = {
        total: ticketTotalCount || tickets.length,
        open: tickets.filter(t => t.status === 'open').length,
        inProgress: tickets.filter(t => t.status === 'in-progress').length,
        resolved: tickets.filter(t => t.status === 'resolved').length,
        closed: tickets.filter(t => t.status === 'closed').length,
        urgent: tickets.filter(t => t.priority === 'urgent').length,
        assigned: tickets.filter(t => normalizeTicketAssignees(t).length > 0).length,
        unassigned: tickets.filter(t => normalizeTicketAssignees(t).length === 0).length
    };
    const stats = {
        open: filteredTickets.filter(t => t.status === 'open').length,
        inProgress: filteredTickets.filter(t => t.status === 'in-progress').length,
        resolved: filteredTickets.filter(t => t.status === 'resolved').length,
        closed: filteredTickets.filter(t => t.status === 'closed').length,
        urgent: filteredTickets.filter(t => t.priority === 'urgent').length
    };
    const totalTicketPages = Math.max(1, Math.ceil((ticketTotalCount || 0) / ticketPageSize));
    const resolvedTicketIds = tickets.filter((ticket) => ticket.status === 'resolved').map((ticket) => ticket.id);
    const selectedResolvedCount = tickets.filter((ticket) => selectedTicketIds.includes(ticket.id) && ticket.status === 'resolved').length;
    const handleEditTicket = (ticket) => {
        setEditingTicket(ticket);
        setIsEditModalOpen(true);
    };
    const handleViewTicket = (ticket) => {
        setSelectedTicket(ticket);
        setIsDetailModalOpen(true);
    };
    const pruneSelectedTickets = (nextTickets) => {
        const nextIds = new Set(nextTickets.map((ticket) => ticket.id));
        setSelectedTicketIds((current) => current.filter((id) => nextIds.has(id)));
    };
    const refreshTicketsAndPruneSelection = async () => {
        await refreshTicketsFromApi();
        pruneSelectedTickets(tickets);
    };
    const handleDeleteTicket = async (ticketId) => {
        if (!canDeleteTickets) {
            alert('Only master can delete tickets.');
            return;
        }
        const ticket = tickets.find((item) => item.id === ticketId);
        if (!ticket)
            return;
        const confirmed = window.confirm(`Delete ticket ${ticket.id}? This will permanently remove the ticket and related comments, approvals, and attachments.`);
        if (!confirmed)
            return;
        const response = await apiClient.deleteTicket(ticketId);
        if (response.error) {
            alert(response.details || response.error);
            return;
        }
        if (selectedTicket?.id === ticketId) {
            setSelectedTicket(null);
            setIsDetailModalOpen(false);
        }
        setSelectedTicketIds((current) => current.filter((id) => id !== ticketId));
        await refreshTicketsFromApi();
    };
    const handleDeleteSelectedResolvedTickets = async () => {
        if (!canDeleteTickets) {
            alert('Only master can delete tickets.');
            return;
        }
        const resolvedSelectedIds = tickets
            .filter((ticket) => selectedTicketIds.includes(ticket.id) && ticket.status === 'resolved')
            .map((ticket) => ticket.id);
        if (resolvedSelectedIds.length === 0) {
            alert('Select at least one resolved ticket.');
            return;
        }
        const confirmed = window.confirm(`Delete ${resolvedSelectedIds.length} resolved ticket(s)? This action is permanent.`);
        if (!confirmed)
            return;
        const response = await apiClient.bulkDeleteTickets(resolvedSelectedIds);
        if (response.error) {
            alert(response.details || response.error);
            return;
        }
        if (selectedTicket && resolvedSelectedIds.includes(selectedTicket.id)) {
            setSelectedTicket(null);
            setIsDetailModalOpen(false);
        }
        setSelectedTicketIds((current) => current.filter((id) => !resolvedSelectedIds.includes(id)));
        await refreshTicketsFromApi();
    };
    const handleDeleteAllResolvedTickets = async () => {
        if (!canDeleteTickets) {
            alert('Only master can delete tickets.');
            return;
        }
        const resolvedTicketIds = tickets.filter((ticket) => ticket.status === 'resolved').map((ticket) => ticket.id);
        if (resolvedTicketIds.length === 0) {
            alert('No resolved tickets found.');
            return;
        }
        const confirmed = window.confirm(`Delete all ${resolvedTicketIds.length} resolved ticket(s)? This is permanent.`);
        if (!confirmed)
            return;
        const response = await apiClient.bulkDeleteTickets(resolvedTicketIds);
        if (response.error) {
            alert(response.details || response.error);
            return;
        }
        if (selectedTicket && resolvedTicketIds.includes(selectedTicket.id)) {
            setSelectedTicket(null);
            setIsDetailModalOpen(false);
        }
        setSelectedTicketIds((current) => current.filter((id) => !resolvedTicketIds.includes(id)));
        await refreshTicketsFromApi();
    };
    const refreshTicketsFromApi = async () => {
        await loadTicketsPage(ticketPage, { keepSelection: true });
    };
    const handleSaveTicket = async (updatedTicket) => {
        const assigneeEmails = Array.isArray(updatedTicket.assigneeEmails)
            ? updatedTicket.assigneeEmails.map((email) => String(email || '').trim()).filter(Boolean)
            : getTicketAssigneeEmails(updatedTicket);
        const assigneeEntries = assigneeEmails.map((email) => {
            const engineer = getActiveEngineers().find((item) => item.email.toLowerCase() === email.toLowerCase());
            return {
                email,
                name: engineer?.name || resolveEngineerName(email) || email,
            };
        });
        updatedTicket.assignees = assigneeEntries;
        updatedTicket.assigneeEmail = assigneeEntries[0]?.email || '';
        updatedTicket.assigneeName = assigneeEntries[0]?.name || '';
        updatedTicket.assignee = assigneeEntries[0]?.name || assigneeEntries[0]?.email || '';
        // Persist to backend
        const response = await apiClient.updateTicket(updatedTicket.id, {
            status: updatedTicket.status,
            priority: updatedTicket.priority,
            assigneeEmails,
            assignees: assigneeEntries,
            due_date: updatedTicket.dueDate?.trim() ? updatedTicket.dueDate.trim() : undefined,
        });
        if (response.error) {
            alert(response.details || response.error);
            return;
        }
        // Re-fetch so UI shows DB truth
        await refreshTicketsFromApi();
        setIsEditModalOpen(false);
    };
    // NOTE: there are multiple refreshTicketsFromApi declarations in this file.
    // We rename this one to avoid TS duplicate identifier errors.
    const refreshTicketsFromApiLegacy = async () => {
        await loadTicketsPage(ticketPage, { keepSelection: true });
    };
    const handleQuickAssign = async (ticketId, assignee) => {
        const assigneeEmails = Array.isArray(assignee)
            ? assignee.map((value) => String(value || '').trim()).filter(Boolean)
            : [String(assignee || '').trim()].filter(Boolean);
        const assigneeEntries = assigneeEmails.map((email) => {
            const engineer = getActiveEngineers().find((item) => item.email.toLowerCase() === email.toLowerCase());
            return {
                email,
                name: engineer?.name || resolveEngineerName(email) || email,
            };
        });
        try {
            const response = await apiClient.updateTicket(ticketId, {
                assigneeEmails,
                assignees: assigneeEntries,
            });
            if (response.error) {
                alert(response.details || response.error);
                return;
            }
            setTickets(prevTickets => {
                const nextTickets = prevTickets.map(ticket => ticket.id === ticketId
                    ? {
                        ...ticket,
                        assignee: assigneeEntries[0]?.name || assigneeEntries[0]?.email || '',
                        assigneeName: assigneeEntries[0]?.name || '',
                        assigneeEmail: assigneeEntries[0]?.email || '',
                        assignees: assigneeEntries,
                        updatedAt: new Date().toLocaleString(),
                    }
                    : ticket);
                return nextTickets;
            });
            await refreshTicketsFromApi();
        }
        catch (e) {
            console.error('handleQuickAssign error:', e);
            alert('Failed to assign ticket. Please try again.');
        }
    };
    const handleQuickStatusChange = async (ticketId, status) => {
        // If closing ticket, require resolution comment
        if (status === 'closed') {
            const ticket = tickets.find(t => t.id === ticketId);
            if (ticket) {
                if (ticket.resolution && ticket.resolution.trim()) {
                    try {
                        await apiClient.updateTicket(ticketId, { status });
                        await refreshTicketsFromApi();
                    }
                    catch (e) {
                        console.error('handleQuickStatusChange close error:', e);
                        alert('Failed to update status. Please try again.');
                    }
                }
                else {
                    setResolutionDialog({
                        isOpen: true,
                        ticketId: ticketId,
                        comment: ''
                    });
                }
            }
            return;
        }
        try {
            await apiClient.updateTicket(ticketId, { status });
            await refreshTicketsFromApi();
        }
        catch (e) {
            console.error('handleQuickStatusChange error:', e);
            alert('Failed to update status. Please try again.');
        }
    };
    const handleProcurementApproval = async (ticketId, approverType, approved, comment) => {





// Only super admin and master can approve/reject procurement requests
        if (!canSeeApprovalButtons) {
            console.error('REJECT ACTION FAILED: Current role cannot approve procurement requests');
            console.warn('Current role:', currentUserRole);
            return;
        }
        const ticket = tickets.find(t => t.id === ticketId);
        if (!ticket) {
            console.error('REJECT ACTION FAILED: Ticket not found:', ticketId);
            return;
        }
        if (!ticket.procurementRequest || ticket.procurementRequest === 'No') {
            console.error('REJECT ACTION FAILED: No procurement request for ticket:', ticketId);
            return;
        }
        try {
            const res = await apiClient.submitTicketApproval(ticketId, {
                approverType: approverType === 'ankit' ? 'manager' : 'saloni',
                approved,
                comment,
            });
            if (res.error) {
                alert(res.details ? `${res.error} (${res.details})` : res.error);
                return;
            }
            await refreshTicketsFromApi();
            return;
        }
        catch (e) {
            console.error('Procurement approval API error:', e);
            alert('Failed to save procurement approval. Please try again.');
            return;
        }
const newTickets = tickets.map(t => {
            if (t.id === ticketId && t.procurementRequest && t.procurementRequest !== 'No') {
                // Initialize approvals object if it doesn't exist
                const currentApprovals = t.procurementApprovals || { saloni: false, ankit: false };
                const updatedApprovals = {
                    ...currentApprovals,
                    [approverType]: approved
                };
                // Add comment if provided
                if (comment && comment.trim()) {
                    const commentField = `${approverType}Comment`;
                    updatedApprovals[commentField] = comment.trim();
}
// Determine new procurement status - Enhanced for flexible status changes
                let newStatus = 'pending';
                if (!approved) {
                    // Rejection logic - always set to rejected regardless of current status
                    newStatus = 'rejected';



}
                else {
                    // Approval logic - calculate based on current approvals
                    if (updatedApprovals.saloni && updatedApprovals.ankit) {
                        newStatus = 'both-approved'; // Both approved
                    }
                    else if (updatedApprovals.saloni) {
                        newStatus = 'saloni-approved'; // Only Saloni approved
                    }
                    else if (updatedApprovals.ankit) {
                        newStatus = 'ankit-approved'; // Only Ankit approved
                    }
                    else {
                        // No approvals yet, keep as pending
                        newStatus = 'pending';
                    }



}

const updatedTicket = {
                    ...t,
                    procurementApprovals: updatedApprovals,
                    procurementStatus: newStatus,
                    updatedAt: new Date().toLocaleString()
                };
return updatedTicket;
            }
            return t;
        });
setTickets(newTickets);
commitTicketsState(newTickets);
    };
    return (_jsxs("div", { className: "relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-50 via-slate-100 to-indigo-50 transition-colors duration-300 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950", children: [_jsxs("div", { className: "pointer-events-none absolute inset-0 overflow-hidden", children: [_jsx("div", { className: "absolute -top-24 left-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl animate-pulse-slower" }), _jsx("div", { className: "absolute top-40 right-[-80px] h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl animate-pulse-slower" })] }), _jsx("header", { className: "luxury-header sticky top-0 z-20 border-b border-white/40 bg-white/75 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/70", children: _jsx("div", { className: "px-4 py-3 sm:px-8 sm:py-4", children: _jsxs("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("div", { className: "h-14 w-14 rounded-xl bg-white/95 p-2 shadow-lg ring-1 ring-slate-200/80 transition-all duration-300 sm:h-20 sm:w-20 dark:bg-slate-800/95 dark:ring-white/10", children: _jsx("img", { src: "/logo.png", alt: "SK Khetan IT HELP DESK Logo", className: "h-full w-full object-contain dark:brightness-125 dark:contrast-125 dark:drop-shadow-[0_0_12px_rgba(255,255,255,0.22)]", onError: (e) => {
                                                // Fallback to original icon if image fails to load
                                                const target = e.target;
                                                target.style.display = 'none';
                                                target.parentElement.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-6 h-6 text-indigo-600"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>';
                                            } }) }), _jsxs("div", { children: [_jsx("h1", { className: "text-lg font-semibold text-gray-900 sm:text-xl", children: "SK Khetan Admin Portal" }), _jsx("p", { className: "text-xs text-gray-500", children: "IT Helpdesk Management" })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-3 sm:gap-4", children: [_jsx(ThemeToggle, {}), _jsxs("div", { className: "flex items-center gap-2 text-sm text-gray-600", children: [_jsx(Shield, { className: "w-4 h-4" }), _jsx("span", { children: viewMode === 'admin' ? 'Administrator' : currentEngineerName })] }), _jsxs("div", { className: "flex items-center gap-2 bg-gray-100 rounded-lg p-1", children: [_jsx("button", { onClick: () => setViewMode('admin'), className: `px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${viewMode === 'admin'
                                                    ? 'bg-white text-gray-900 shadow-sm'
                                                    : 'text-gray-600 hover:text-gray-900'}`, children: "Admin View" }), _jsx("button", { onClick: () => setViewMode('engineer'), className: `px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${viewMode === 'engineer'
                                                    ? 'bg-white text-gray-900 shadow-sm'
                                                    : 'text-gray-600 hover:text-gray-900'}`, children: "My Tickets" })] }), _jsxs("button", { onClick: () => setIsEngineerModalOpen(true), className: "flex items-center gap-2 px-4 py-2 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors", children: [_jsx(Users, { className: "w-4 h-4" }), _jsx("span", { children: "Engineers" })] }), _jsxs("button", { onClick: () => setIsProfileModalOpen(true), className: "flex items-center gap-2 px-4 py-2 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors", children: [_jsx(Settings, { className: "w-4 h-4" }), _jsx("span", { children: "Profile" })] }), _jsxs("button", { onClick: onLogout, className: "flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors", children: [_jsx(LogOut, { className: "w-4 h-4" }), _jsx("span", { children: "Logout" })] })] })] }) }) }), _jsxs("main", { className: "p-4 sm:p-6 lg:p-8", children: [_jsxs("div", { className: "grid grid-cols-1 gap-3 mb-8 sm:grid-cols-2 lg:grid-cols-5 sm:gap-4 animate-fade-in-up-delayed", children: [_jsx("div", { className: "luxury-surface h-full min-h-[120px] bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4 dark:from-slate-900 dark:to-slate-800 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs text-blue-600 font-medium", children: viewMode === 'admin' ? 'Active Tickets' : 'Total Tickets' }), _jsx("p", { className: "text-2xl font-semibold text-blue-700 mt-1", children: activeStats.total }), _jsx("p", { className: "text-xs text-blue-500 mt-1", children: viewMode === 'admin' ? 'Current tickets' : 'All tickets' })] }), _jsx("div", { className: "w-12 h-12 bg-blue-200 rounded-full flex items-center justify-center", children: _jsx(TicketIcon, { className: "w-6 h-6 text-blue-700" }) })] }) }), _jsx("div", { className: "luxury-surface h-full min-h-[120px] bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4 dark:from-slate-900 dark:to-slate-800 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs text-blue-600 font-medium", children: "Open" }), _jsx("p", { className: "text-2xl font-semibold text-blue-700 mt-1", children: activeStats.open }), _jsx("p", { className: "text-xs text-blue-500 mt-1", children: viewMode === 'engineer' ? 'My open' : 'All open' })] }), _jsx("div", { className: "w-12 h-12 bg-blue-200 rounded-full flex items-center justify-center", children: _jsx(Clock, { className: "w-6 h-6 text-blue-700" }) })] }) }), _jsx("div", { className: "luxury-surface h-full min-h-[120px] bg-gradient-to-br from-amber-50 to-amber-100 border border-amber-200 rounded-xl p-4 dark:from-slate-900 dark:to-slate-800 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs text-amber-600 font-medium", children: "In Progress" }), _jsx("p", { className: "text-2xl font-semibold text-amber-700 mt-1", children: activeStats.inProgress }), _jsx("p", { className: "text-xs text-amber-500 mt-1", children: viewMode === 'engineer' ? 'My active' : 'All active' })] }), _jsx("div", { className: "w-12 h-12 bg-amber-200 rounded-full flex items-center justify-center", children: _jsx(Activity, { className: "w-6 h-6 text-amber-700" }) })] }) }), _jsx("div", { className: "luxury-surface h-full min-h-[120px] bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-4 dark:from-slate-900 dark:to-slate-800 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs text-green-600 font-medium", children: "Resolved" }), _jsx("p", { className: "text-2xl font-semibold text-green-700 mt-1", children: activeStats.resolved }), _jsx("p", { className: "text-xs text-green-500 mt-1", children: viewMode === 'engineer' ? 'My completed' : 'All completed' })] }), _jsx("div", { className: "w-12 h-12 bg-green-200 rounded-full flex items-center justify-center", children: _jsx(CheckCircle2, { className: "w-6 h-6 text-green-700" }) })] }) }), _jsx("div", { className: "luxury-surface h-full min-h-[120px] bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-xl p-4 dark:from-slate-900 dark:to-slate-800 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs text-purple-600 font-medium", children: "Assigned" }), _jsx("p", { className: "text-2xl font-semibold text-purple-700 mt-1", children: activeStats.assigned }), _jsxs("p", { className: "text-xs text-purple-500 mt-1", children: [activeStats.unassigned, " unassigned"] })] }), _jsx("div", { className: "w-12 h-12 bg-purple-200 rounded-full flex items-center justify-center", children: _jsx(Users, { className: "w-6 h-6 text-purple-700" }) })] }) })] }), _jsx("div", { className: "luxury-surface bg-white rounded-xl p-4 mb-6 shadow-sm border border-gray-200 animate-fade-in-up-delayed-2 dark:bg-slate-900 dark:border-slate-800", children: _jsx("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between", children: _jsxs("div", { className: "flex w-full flex-col gap-3 lg:flex-row lg:flex-nowrap lg:items-center lg:gap-4", children: [_jsxs("div", { className: "relative w-full min-w-0 lg:w-96 xl:w-[28rem]", children: [_jsx(Search, { className: "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" }), _jsx("input", { type: "search", placeholder: "Search tickets...", value: searchTerm, onChange: (e) => setSearchTerm(e.target.value), className: "w-full min-w-0 pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent" })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Filter, { className: "w-4 h-4 text-gray-500" }), _jsxs("select", { value: priorityFilter, onChange: (e) => setPriorityFilter(e.target.value), className: "w-full sm:w-auto lg:w-56 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent", children: [_jsx("option", { value: "all", children: "All Priorities" }), _jsx("option", { value: "urgent", children: "Urgent" }), _jsx("option", { value: "high", children: "High" }), _jsx("option", { value: "medium", children: "Medium" }), _jsx("option", { value: "low", children: "Low" })] })] }), _jsx("div", { className: "flex w-full flex-wrap gap-2 lg:flex-nowrap lg:w-auto lg:justify-start", children: viewMode === 'admin' ? (['all', 'open', 'in-progress', 'resolved'].map((status) => (_jsx("button", { onClick: () => setActiveFilter(status), className: `min-w-[72px] flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-colors sm:flex-none sm:px-4 sm:text-sm ${activeFilter === status
                                                ? 'bg-indigo-600 text-white'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`, children: status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' ') }, status)))) : (['all', 'open', 'in-progress', 'resolved'].map((status) => (_jsx("button", { onClick: () => setActiveFilter(status), className: `px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeFilter === status
                                                ? 'bg-indigo-600 text-white'
                                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`, children: status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' ') }, status)))) })] }) }) }), canDeleteTickets && (_jsx("div", { className: "luxury-surface mb-6 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-cyan-50 p-4 shadow-sm dark:border-indigo-900/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 animate-fade-in-up-delayed-3", children: _jsxs("div", { className: "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-indigo-900 dark:text-indigo-100", children: "Master ticket control" }), _jsxs("p", { className: "text-xs text-gray-600 dark:text-gray-300", children: ["Selected resolved tickets: ", selectedResolvedCount, " | All resolved tickets: ", resolvedTicketIds.length] })] }), _jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: handleDeleteSelectedResolvedTickets, disabled: selectedResolvedCount === 0, className: "inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50", children: [_jsx(Trash2, { className: "h-4 w-4" }), "Delete Selected Resolved"] }), _jsxs("button", { onClick: handleDeleteAllResolvedTickets, disabled: resolvedTicketIds.length === 0, className: "inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50", children: [_jsx(Trash2, { className: "h-4 w-4" }), "Delete All Resolved"] })] })] }) })), _jsxs("div", { className: "mb-4 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-gray-900 dark:text-gray-100", children: "Ticket Pagination" }), _jsxs("p", { className: "text-xs text-gray-500 dark:text-gray-400", children: ["Showing page ", ticketPage + 1, " of ", totalTicketPages, " | ", ticketTotalCount, " total tickets"] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("button", { onClick: () => void loadTicketsPage(Math.max(ticketPage - 1, 0), { keepSelection: true }), disabled: ticketPage <= 0 || isTicketLoading, className: "rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Previous" }), _jsx("button", { onClick: () => void loadTicketsPage(Math.min(ticketPage + 1, totalTicketPages - 1), { keepSelection: true }), disabled: ticketPage >= totalTicketPages - 1 || isTicketLoading || ticketTotalCount === 0, className: "rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Next" })] })] }), _jsx("div", { className: "space-y-4 animate-fade-in-up-delayed-3", children: filteredTickets.map((ticket) => (_jsx("div", { className: "luxury-surface h-full min-h-[300px] bg-white/90 border border-gray-200 rounded-2xl p-6 lg:min-h-[320px] lg:p-7 hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5 dark:bg-slate-900/85 dark:border-slate-800", children: _jsxs("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between", children: [_jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-3 mb-3", children: [canDeleteTickets && (_jsx("label", { className: "inline-flex items-center", children: _jsx("input", { type: "checkbox", checked: selectedTicketIds.includes(ticket.id), onChange: () => {
                                                                if (ticket.status !== 'resolved')
                                                                    return;
                                                                setSelectedTicketIds((current) => current.includes(ticket.id)
                                                                    ? current.filter((id) => id !== ticket.id)
                                                                    : [...current, ticket.id]);
                                                            }, disabled: ticket.status !== 'resolved', title: ticket.status === 'resolved' ? 'Select ticket for bulk delete' : 'Only resolved tickets can be selected for bulk delete', className: "h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed" }) })), _jsx("span", { className: "px-3 py-1 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold cursor-pointer hover:bg-gray-200 transition-colors", onClick: () => handleViewTicket(ticket), title: "Click to view details", children: ticket.id }), _jsx(StatusBadge, { status: ticket.status }), _jsx(PriorityBadge, { priority: ticket.priority })] }), _jsx("h3", { className: "text-xl font-semibold text-gray-900 mb-2", children: ticket.title }), _jsx("p", { className: "text-sm text-gray-600 mb-4 leading-relaxed", children: ticket.description }), (ticket.userEmail || ticket.userPhone || ticket.userDepartment || ticket.userDesignation) && (_jsxs("div", { className: "bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4", children: [_jsx("p", { className: "text-sm font-medium text-blue-800 mb-2", children: "User Information:" }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-2 text-sm", children: [ticket.userEmail && (_jsxs("div", { className: "flex items-center gap-2 text-blue-700", children: [_jsx(Mail, { className: "w-3 h-3" }), _jsx("span", { children: ticket.userEmail })] })), ticket.userPhone && (_jsxs("div", { className: "flex items-center gap-2 text-blue-700", children: [_jsx(Phone, { className: "w-3 h-3" }), _jsx("span", { children: ticket.userPhone })] })), ticket.userDepartment && (_jsxs("div", { className: "flex items-center gap-2 text-blue-700", children: [_jsx(Building, { className: "w-3 h-3" }), _jsx("span", { children: ticket.userDepartment })] })), ticket.userDesignation && (_jsxs("div", { className: "flex items-center gap-2 text-blue-700", children: [_jsx(Briefcase, { className: "w-3 h-3" }), _jsx("span", { children: ticket.userDesignation })] }))] })] })), ticket.procurementRequest && ticket.procurementRequest !== 'No' && viewMode === 'admin' && (_jsxs("div", { className: "bg-purple-50 border border-purple-200 rounded-lg p-3 mb-4", children: [_jsxs("div", { className: "mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx(Package, { className: "w-4 h-4 text-purple-600" }), _jsxs("p", { className: "text-sm font-medium text-purple-800", children: ["Procurement Request: ", ticket.procurementRequest] })] }), _jsx(ProcurementBadge, { status: ticket.procurementStatus, approvals: ticket.procurementApprovals })] }), ticket.procurementRequest && (_jsxs("div", { className: "mt-3 space-y-2", children: [(() => {
return null;
                                                            })(), !ticket.procurementApprovals && (_jsx("div", { className: "text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded p-2", children: _jsxs("div", { className: "flex items-center gap-1", children: [_jsx(AlertCircle, { className: "w-3 h-3" }), _jsx("span", { className: "font-medium", children: "Initializing approval system..." })] }) })), ticket.procurementApprovals && (_jsx(_Fragment, { children: (ticket.procurementApprovals.saloni !== undefined || ticket.procurementApprovals.ankit !== undefined) ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex flex-col gap-2 rounded-lg border border-purple-200 bg-purple-50 p-2 text-xs mb-1 sm:flex-row sm:items-center sm:justify-between lg:flex-row lg:items-center", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("div", { className: "w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center border border-purple-300", children: _jsx(User, { className: "w-3 h-3 text-purple-600" }) }), _jsx("span", { className: "text-purple-700 font-medium", children: "Saloni Ma'am:" })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("span", { className: `font-medium px-2 py-1 rounded-full text-xs border ${ticket.procurementApprovals.saloni ? 'text-green-600 bg-green-50 border-green-200' : 'text-gray-500 bg-gray-50 border-gray-200'}`, children: ticket.procurementApprovals.saloni === true ? 'Approved' : ticket.procurementApprovals.saloni === false ? 'Rejected' : 'Pending' }), viewMode === 'admin' && canSeeApprovalButtons && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                            isOpen: true,
                                                                                                            ticketId: ticket.id,
                                                                                                            approverType: 'saloni',
                                                                                                            approved: true,
                                                                                                            comment: ''
                                                                                                        });
                                                                                                    }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${ticket.procurementApprovals.saloni
                                                                                                        ? 'bg-green-600 hover:bg-green-700'
                                                                                                        : 'bg-green-600 hover:bg-green-700'}`, children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                            isOpen: true,
                                                                                                            ticketId: ticket.id,
                                                                                                            approverType: 'saloni',
                                                                                                            approved: false,
                                                                                                            comment: ''
                                                                                                        });
                                                                                                    }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${!ticket.procurementApprovals.saloni
                                                                                                        ? 'bg-red-600 hover:bg-red-700'
                                                                                                        : 'bg-red-600 hover:bg-red-700'}`, children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] }), _jsxs("div", { className: "flex flex-col gap-2 rounded-lg border border-purple-200 bg-purple-50 p-2 text-xs sm:flex-row sm:items-center sm:justify-between lg:flex-row lg:items-center", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("div", { className: "w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center border border-purple-300", children: _jsx(User, { className: "w-3 h-3 text-purple-600" }) }), _jsx("span", { className: "text-purple-700 font-medium", children: "Ankit Sir:" })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("span", { className: `font-medium px-2 py-1 rounded-full text-xs border ${ticket.procurementApprovals.ankit ? 'text-green-600 bg-green-50 border-green-200' : 'text-gray-500 bg-gray-50 border-gray-200'}`, children: ticket.procurementApprovals.ankit === true ? 'Approved' : ticket.procurementApprovals.ankit === false ? 'Rejected' : 'Pending' }), viewMode === 'admin' && canSeeApprovalButtons && (_jsxs("div", { className: "flex flex-wrap gap-2 lg:justify-end", children: [_jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                            isOpen: true,
                                                                                                            ticketId: ticket.id,
                                                                                                            approverType: 'ankit',
                                                                                                            approved: true,
                                                                                                            comment: ''
                                                                                                        });
                                                                                                    }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${ticket.procurementApprovals.ankit
                                                                                                        ? 'bg-green-600 hover:bg-green-700'
                                                                                                        : 'bg-green-600 hover:bg-green-700'}`, children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
setCommentDialog({
                                                                                                            isOpen: true,
                                                                                                            ticketId: ticket.id,
                                                                                                            approverType: 'ankit',
                                                                                                            approved: false,
                                                                                                            comment: ''
                                                                                                        });
                                                                                                    }, className: `px-3 py-1.5 text-white text-sm rounded-lg transition-colors font-medium shadow-sm flex items-center gap-1 ${!ticket.procurementApprovals.ankit
                                                                                                        ? 'bg-red-600 hover:bg-red-700'
                                                                                                        : 'bg-red-600 hover:bg-red-700'}`, children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] }), _jsx(CommentDisplay, { approvals: ticket.procurementApprovals })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex flex-col gap-2 rounded-lg border border-purple-200 bg-purple-50 p-2 text-xs mb-1 sm:flex-row sm:items-center sm:justify-between lg:flex-row lg:items-center", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("div", { className: "w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center border border-purple-300", children: _jsx(User, { className: "w-3 h-3 text-purple-600" }) }), _jsx("span", { className: "text-purple-700 font-medium", children: "Saloni Ma'am:" })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("span", { className: "font-medium px-2 py-1 rounded-full text-xs text-gray-500 bg-gray-50 border border-gray-200", children: "Pending" }), viewMode === 'admin' && canSeeApprovalButtons && (_jsxs("div", { className: "flex flex-wrap gap-1 lg:justify-end", children: [_jsxs("button", { onClick: () => {
handleProcurementApproval(ticket.id, 'saloni', true);
                                                                                                    }, className: "px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 transition-colors flex items-center justify-center gap-1 sm:text-sm min-w-[88px]", children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
handleProcurementApproval(ticket.id, 'saloni', false);
                                                                                                    }, className: "px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors flex items-center justify-center gap-1 sm:text-sm min-w-[88px]", children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] }), _jsxs("div", { className: "flex flex-col gap-2 rounded-lg border border-purple-200 bg-purple-50 p-2 text-xs sm:flex-row sm:items-center sm:justify-between lg:flex-row lg:items-center", children: [_jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("div", { className: "w-6 h-6 bg-purple-100 rounded-full flex items-center justify-center border border-purple-300", children: _jsx(User, { className: "w-3 h-3 text-purple-600" }) }), _jsx("span", { className: "text-purple-700 font-medium", children: "Ankit Sir:" })] }), _jsxs("div", { className: "flex items-center gap-2 lg:shrink-0", children: [_jsx("span", { className: "font-medium px-2 py-1 rounded-full text-xs text-gray-500 bg-gray-50 border border-gray-200", children: "Pending" }), viewMode === 'admin' && canSeeApprovalButtons && (_jsxs("div", { className: "flex flex-wrap gap-1 lg:justify-end", children: [_jsxs("button", { onClick: () => {
handleProcurementApproval(ticket.id, 'ankit', true);
                                                                                                    }, className: "px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 transition-colors flex items-center justify-center gap-1 sm:text-sm min-w-[88px]", children: [_jsx(CheckCircle2, { className: "w-3 h-3" }), "Approve"] }), _jsxs("button", { onClick: () => {
handleProcurementApproval(ticket.id, 'ankit', false);
                                                                                                    }, className: "px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors flex items-center justify-center gap-1 sm:text-sm min-w-[88px]", children: [_jsx(XCircle, { className: "w-3 h-3" }), "Reject"] })] }))] })] })] })) }))] }))] })), ticket.procurementRequest && ticket.procurementRequest !== 'No' && viewMode === 'engineer' && (_jsxs("div", { className: "bg-purple-50 border border-purple-200 rounded-lg p-3 mb-4", children: [_jsxs("div", { className: "flex items-center gap-2 mb-2", children: [_jsx(Package, { className: "w-4 h-4 text-purple-600" }), _jsxs("p", { className: "text-sm font-medium text-purple-800", children: ["Procurement Request: ", ticket.procurementRequest] })] }), _jsx(ProcurementBadge, { status: ticket.procurementStatus, approvals: ticket.procurementApprovals })] })), _jsx(FileAttachments, { attachments: ticket.attachments }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4 mb-4", children: [_jsxs("div", { className: "space-y-2", children: [_jsxs("div", { className: "flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-lg", children: [_jsx(User, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsxs("span", { className: "text-sm text-gray-600", children: ["Created by: ", ticket.createdBy] })] }), _jsxs("div", { className: "flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-lg", children: [_jsx(Tag, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-sm text-gray-600", children: ticket.category })] }), _jsxs("div", { className: "flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-lg", children: [_jsx(Clock, { className: "w-4 h-4 text-gray-400 dark:text-slate-300" }), _jsx("span", { className: "text-sm text-gray-600", children: ticket.createdAt })] })] }), _jsx("div", { className: "space-y-2", children: _jsxs("div", { className: "bg-indigo-50 border border-indigo-200 rounded-lg p-3", children: [_jsx("p", { className: "text-xs font-medium text-indigo-600 mb-2", children: "Assigned To" }), _jsx(AssignedTo, { assignee: ticket.assignee, assigneeName: ticket.assigneeName, assigneeEmail: ticket.assigneeEmail, assignees: ticket.assignees })] }) })] }), ticket.resolution && (_jsxs("div", { className: "bg-green-50 border border-green-200 rounded-lg p-3 mb-4", children: [_jsx("p", { className: "text-sm font-medium text-green-800 mb-1", children: "Resolution:" }), _jsx("p", { className: "text-sm text-green-700 dark:text-green-200", children: ticket.resolution })] }))] }), _jsxs("div", { className: "flex flex-wrap items-start gap-2 lg:ml-auto lg:justify-end lg:self-start lg:pt-1", children: [viewMode === 'admin' && (_jsxs(_Fragment, { children: [_jsxs("select", { multiple: true, value: getTicketAssigneeEmails(ticket), onChange: (e) => handleQuickAssign(ticket.id, Array.from(e.target.selectedOptions).map((option) => option.value).filter(Boolean)), className: "hidden", children: [_jsx("option", { value: "", children: "Unassigned" }), getActiveEngineers().map(engineer => (_jsx("option", { value: engineer.email, children: engineer.name }, engineer.id)))] }), _jsxs("select", { value: ticket.status, onChange: (e) => handleQuickStatusChange(ticket.id, e.target.value), className: "px-3 py-1 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500", children: [_jsx("option", { value: "open", children: "Open" }), _jsx("option", { value: "in-progress", children: "In Progress" }), _jsx("option", { value: "resolved", children: "Resolved" })] }), ticket.status === 'resolved' && (_jsx("button", { onClick: () => handleViewTicket(ticket), className: "px-3 py-1 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors", title: "View and add resolution comments", children: "Comment" })), canDeleteTickets && (_jsx("button", { onClick: () => handleDeleteTicket(ticket.id), className: "p-2 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors", title: "Delete ticket permanently", children: _jsx(Trash2, { className: "w-4 h-4" }) })), _jsx("button", { onClick: () => handleEditTicket(ticket), className: "p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors", title: "Edit ticket", children: _jsx(Edit, { className: "w-4 h-4" }) })] })), viewMode === 'engineer' && (_jsxs(_Fragment, { children: [_jsxs("select", { value: ticket.status, onChange: (e) => handleQuickStatusChange(ticket.id, e.target.value), className: "px-3 py-1 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500", children: [_jsx("option", { value: "open", children: "Open" }), _jsx("option", { value: "in-progress", children: "In Progress" }), _jsx("option", { value: "resolved", children: "Resolved" })] }), ticket.status === 'resolved' && (_jsx("button", { onClick: () => handleViewTicket(ticket), className: "px-3 py-1 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors", title: "View and add resolution comments", children: "Comment" })), _jsx("button", { onClick: () => handleEditTicket(ticket), className: "p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors", title: "Edit ticket", children: _jsx(Edit, { className: "w-4 h-4" }) })] }))] })] }) }, ticket.id))) }), filteredTickets.length === 0 && (_jsxs("div", { className: "text-center py-12", children: [_jsx(TicketIcon, { className: "w-12 h-12 text-gray-400 mx-auto mb-4" }), _jsx("h3", { className: "text-lg font-medium text-gray-900 mb-2", children: "No tickets found" }), _jsx("p", { className: "text-gray-500", children: "Try adjusting your filters or search criteria" })] }))] }), commentDialog.isOpen && (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4", children: _jsxs("div", { className: "bg-white rounded-xl p-4 w-full max-w-[92vw] mx-4 sm:p-6 sm:max-w-md", children: [_jsxs("h3", { className: "text-lg font-semibold text-gray-900 mb-4", children: [commentDialog.approved ? 'Approve' : 'Reject', " Procurement Request"] }), _jsxs("div", { className: "mb-4", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Comment (Optional)" }), _jsx("textarea", { value: commentDialog.comment, onChange: (e) => setCommentDialog((prev) => ({ ...prev, comment: e.target.value })), className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent h-24 resize-none", placeholder: commentDialog.approved
                                        ? "Enter a reason for approval (optional)..."
                                        : "Enter a reason for rejection (optional)..." }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "Comments are optional. You can proceed without adding a comment." })] }), _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row", children: [_jsx("button", { onClick: async () => {
                                        await handleProcurementApproval(commentDialog.ticketId, commentDialog.approverType, commentDialog.approved, commentDialog.comment);
                                        setCommentDialog({ isOpen: false, ticketId: '', approverType: 'saloni', approved: false, comment: '' });
                                    }, className: `flex-1 px-4 py-2 text-white rounded-lg font-medium flex items-center justify-center gap-2 ${commentDialog.approved
                                        ? 'bg-green-600 hover:bg-green-700'
                                        : 'bg-red-600 hover:bg-red-700'}`, children: commentDialog.approved ? (_jsxs(_Fragment, { children: [_jsx(CheckCircle2, { className: "w-4 h-4" }), " Approve"] })) : (_jsxs(_Fragment, { children: [_jsx(XCircle, { className: "w-4 h-4" }), " Reject"] })) }), _jsx("button", { onClick: () => setCommentDialog({ isOpen: false, ticketId: '', approverType: 'saloni', approved: false, comment: '' }), className: "inline-flex w-full flex-1 items-center justify-center rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-700 hover:bg-gray-300 sm:w-auto", children: "Cancel" })] })] }) })), _jsx(TicketEditModal, { ticket: editingTicket, isOpen: isEditModalOpen, onClose: () => setIsEditModalOpen(false), onSave: handleSaveTicket }, editingTicket?.id || 'new-ticket-edit'), _jsx(TicketDetailModal, { ticket: selectedTicket, isOpen: isDetailModalOpen, viewMode: viewMode, onProcurementApproval: handleProcurementApproval, canDeleteTicket: canDeleteTickets, onDeleteTicket: handleDeleteTicket, onClose: () => {
                    setIsDetailModalOpen(false);
                    setSelectedTicket(null);
                } }), _jsx(ProfileSettings, { isOpen: isProfileModalOpen, onClose: () => setIsProfileModalOpen(false), currentAdminId: currentAdminId }), _jsx(EngineerManagement, { isOpen: isEngineerModalOpen, onClose: () => setIsEngineerModalOpen(false) })] }));
}
