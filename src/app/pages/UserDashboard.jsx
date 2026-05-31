import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useState, useEffect } from 'react';
import { Plus, Send, LogOut, User, CheckCircle, Upload, File, X, AlertCircle, Search, Clock, Activity, ChevronDown } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { logout } from '../../utils/auth';
import { ThemeToggle } from '../../components/ThemeToggle';
const PROCUREMENT_ITEMS = ['Laptop', 'Printer', 'Accessories', 'Monitor', 'Keyboard', 'Mouse', 'Networking Device', 'UPS', 'CCTV', 'Other'];
const DEPARTMENT_OPTIONS = ['Accounts', 'Audit', 'Civil', 'Finance', 'HR', 'IT', 'MIS', 'Purchase', 'Other'];
export function UserDashboard({ onLogout, profile }) {
    const resolveUserProfile = (profileUser) => {
        const displayName = String(profileUser?.display_name || '');
        const [designationFromDisplay, phoneFromDisplay] = displayName.split('|');
        return {
            name: profileUser?.name || '',
            email: profileUser?.email || '',
            contact_number: profileUser?.contact_number || phoneFromDisplay?.trim() || '',
            designation: profileUser?.designation || designationFromDisplay?.trim() || '',
            department: profileUser?.department || '',
        };
    };
    const [formData, setFormData] = useState({
        userName: '',
        email: '',
        phone: '',
        department: '',
        designation: '',
        title: '',
        description: '',
        category: 'General',
        procurementRequest: 'No',
        procurementItem: '',
        preferredEngineer: [],
        attachments: []
    });
    const [availableEngineers, setAvailableEngineers] = useState([]);
    const [userProfile, setUserProfile] = useState(null);
    useEffect(() => {
        if (profile) {
            setUserProfile(profile);
            setFormData((prev) => ({
                ...prev,
                userName: profile.name || prev.userName,
                email: profile.email || prev.email,
                phone: profile.contact_number || prev.phone,
                designation: profile.designation || prev.designation,
                department: profile.department || prev.department,
            }));
        }
    }, [profile]);
    const [submittedTickets, setSubmittedTickets] = useState([]);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [submittedTicketId, setSubmittedTicketId] = useState('');
    const [showSuccessNotification, setShowSuccessNotification] = useState(false);
    const [ticketNumber, setTicketNumber] = useState('');
    const [searchResult, setSearchResult] = useState(null);
    const [isSearching, setIsSearching] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [uploadedFiles, setUploadedFiles] = useState([]);
    const [uploadError, setUploadError] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const loadRecentTickets = async () => {
        const email = String(userProfile?.email || profile?.email || '').trim().toLowerCase();
        if (!email) {
            setSubmittedTickets([]);
            return;
        }
        const response = await apiClient.getTickets({ user_email: email, limit: '5' });
        const recentTickets = Array.isArray(response.data) ? response.data : [];
        setSubmittedTickets(recentTickets.map((ticket) => ({
            id: ticket.id,
            user_name: ticket.user_name || ticket.created_by || userProfile?.name || profile?.name || email,
        })));
    };
    // Load engineers from API on component mount
    useEffect(() => {
        const initialize = async () => {
            try {
                if (!apiClient.isAuthenticated()) {
                    setError('Please login to submit a ticket.');
                    return;
                }
                const response = await apiClient.getEngineers();
                const engineers = (response.data || []).map((engineer) => ({
                    ...engineer,
                    email: String(engineer.email || '').trim(),
                    name: String(engineer.name || '').trim(),
                    isActive: engineer.isActive ?? Boolean(engineer.is_active),
                }));
                setAvailableEngineers(engineers.filter((engineer) => engineer.isActive));
                if (profile) {
                    const resolvedUser = resolveUserProfile(profile);
setUserProfile(resolvedUser);
                    setFormData((prev) => ({
                        ...prev,
                        userName: resolvedUser.name,
                        email: resolvedUser.email,
                        phone: resolvedUser.contact_number || prev.phone,
                        designation: resolvedUser.designation || prev.designation,
                        department: resolvedUser.department || prev.department,
                    }));
                    return;
                }
                const profileResponse = await apiClient.getMe();
                const profileUser = profileResponse.data?.user;
const resolvedUser = resolveUserProfile(profileUser);
setUserProfile(resolvedUser);
                setFormData((prev) => ({
                    ...prev,
                    userName: resolvedUser.name,
                    email: resolvedUser.email,
                    phone: resolvedUser.contact_number || prev.phone,
                    designation: resolvedUser.designation || prev.designation,
                    department: resolvedUser.department || prev.department,
                }));
            }
            catch (error) {
                console.error('Failed to initialize user dashboard:', error);
                setError('Unable to connect to the helpdesk service. Please refresh and try again.');
            }
            finally {
                setIsAuthReady(true);
            }
        };
        initialize();
    }, []);
    useEffect(() => {
        if (isAuthReady && (userProfile?.email || profile?.email)) {
            void loadRecentTickets();
        }
    }, [isAuthReady, userProfile?.email, profile?.email]);
    const handleSubmit = async (ticket) => {
        try {

setIsLoading(true);
            setError('');
            // Create ticket via API (requires user auth token already in apiClient)
            // Comprehensive payload validation
            const selectedEngineers = Array.isArray(ticket.preferredEngineer)
                ? ticket.preferredEngineer.map((email) => String(email || '').trim()).filter(Boolean)
                : [];
            const validatedPayload = {
                title: ticket.title?.trim() || '',
                description: ticket.description?.trim() || '',
                status: 'open', // Database requires NOT NULL
                category: ticket.category?.trim() || '',
                assigneeEmails: selectedEngineers,
                preferred_engineer: selectedEngineers[0] || null,
                user_email: ticket.email?.trim() || '',
                user_name: ticket.userName?.trim() || '',
                phone: ticket.phone?.trim() || null,
                department: ticket.department?.trim() || null,
                designation: ticket.designation?.trim() || null,
                procurement_request: ticket.procurementRequest || 'No', // Default to 'No'
                procurement_item: ticket.procurementItem?.trim() || null,
                created_by: ticket.email?.trim() || '' // Database requires NOT NULL
            };
            // Validate required fields (type-safe)
            const missingFields = [];
            if (!validatedPayload.title)
                missingFields.push('title');
            if (!validatedPayload.description)
                missingFields.push('description');
            if (!validatedPayload.user_email)
                missingFields.push('user_email');
            if (!validatedPayload.user_name)
                missingFields.push('user_name');
            if (!validatedPayload.created_by)
                missingFields.push('created_by');
            if (missingFields.length > 0) {
                console.error('❌ Missing required fields:', missingFields);
                setError(`Missing required fields: ${missingFields.join(', ')}`);
                return;
            }



const response = await apiClient.createTicket(validatedPayload, ticket.attachments.map((attachment) => attachment.file));


if (response.error) {
                setError(response.error);
            }
            else if (response.data) {
                // Generate ticket ID for confirmation
                const ticketId = response.data.id;
                setIsSubmitted(true);
                setSubmittedTicketId(ticketId);
                setShowSuccessNotification(true);
                void loadRecentTickets().catch((refreshError) => {
                    console.warn('Failed to refresh recent tickets:', refreshError);
                });
                // Hide old success message after 3 seconds
                setTimeout(() => setIsSubmitted(false), 3000);
                // Auto-hide notification after 5 seconds
                setTimeout(() => setShowSuccessNotification(false), 5000);
            }
        }
        catch (error) {
            setError('Failed to submit ticket. Please try again.');
            console.error('Ticket submission error:', error);
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleSearch = async () => {
        if (!ticketNumber.trim()) {
            setError('Please enter a ticket number');
            return;
        }
        setIsSearching(true);
        setError('');
        setSearchResult(null);
        try {
            // Search for ticket via API (requires user auth token already in apiClient)
            const response = await apiClient.getTickets({ search: ticketNumber.trim() });
            if (response.data && response.data.length > 0) {
                setSearchResult(response.data[0]);
            }
            else {
                setError('Ticket not found');
            }
        }
        catch (error) {
            setError('Search failed. Please try again.');
        }
        finally {
            setIsSearching(false);
        }
    };
    const handleLogout = async () => {
        try {
            await logout();
            onLogout();
        }
        catch (error) {
            console.error('Logout error:', error);
        }
    };
    const handleFileChange = (e) => {
        const files = Array.from(e.target.files ?? []);
        const validFiles = files.filter(file => {
            const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'];
            const maxSize = 5 * 1024 * 1024; // 5MB
            return validTypes.includes(file.type) && file.size <= maxSize;
        });
        if (validFiles.length > 0) {
            setUploadedFiles(validFiles.map(file => ({
                id: URL.createObjectURL(file),
                name: file.name,
                size: file.size,
                type: file.type,
                url: URL.createObjectURL(file),
                file
            })));
            setUploadError('');
        }
        else {
            setUploadError('Invalid file type or size. Max 5MB per file.');
        }
    };
    const removeFile = (index) => {
        setUploadedFiles(prev => prev.filter((_, i) => i !== index));
    };
    const getStatusDisplay = (status) => {
        const statusConfig = {
            'open': { label: 'Open', color: 'blue', icon: Clock, description: 'Your ticket has been received and is being reviewed' },
            'in-progress': { label: 'In Progress', color: 'amber', icon: Activity, description: 'An engineer is actively working on your ticket' },
            'resolved': { label: 'Resolved', color: 'green', icon: CheckCircle, description: 'Your ticket has been resolved' },
            'closed': { label: 'Resolved', color: 'green', icon: CheckCircle, description: 'Your ticket has been resolved' }
        };
        return statusConfig[status] || { label: 'Unknown', color: 'gray', icon: AlertCircle, description: 'Unknown status' };
    };
    // CreateTicketForm component (from backup)
    function CreateTicketForm({ onSubmit }) {
        const [formData, setFormData] = useState({
            userName: '',
            email: '',
            phone: '',
            department: '',
            designation: '',
            title: '',
            description: '',
            category: 'General',
            procurementRequest: 'No',
            procurementItem: '',
            preferredEngineer: [],
        });
        const [uploadedFiles, setUploadedFiles] = useState([]);
        const [uploadError, setUploadError] = useState('');
        const [isUploading, setIsUploading] = useState(false);
        const [selectedDepartment, setSelectedDepartment] = useState('');
        const [departmentSearch, setDepartmentSearch] = useState('');
        const [isDepartmentDropdownOpen, setIsDepartmentDropdownOpen] = useState(false);
        const [customDepartment, setCustomDepartment] = useState('');
        const [isProcurementModalOpen, setIsProcurementModalOpen] = useState(false);
        const [selectedProcurementItems, setSelectedProcurementItems] = useState([]);
        const [customProcurementItems, setCustomProcurementItems] = useState({
            Accessories: '',
            Other: '',
        });
        useEffect(() => {
            if (!userProfile) {
                return;
            }
const profileDepartment = (userProfile.department || '').trim() || '';
            const isKnownDepartment = DEPARTMENT_OPTIONS.includes(profileDepartment);
            setSelectedDepartment(isKnownDepartment ? profileDepartment : profileDepartment ? 'Other' : '');
            setDepartmentSearch(isKnownDepartment ? profileDepartment : profileDepartment ? 'Other' : '');
            setCustomDepartment(isKnownDepartment ? '' : profileDepartment);
            setFormData((prev) => ({
                ...prev,
                userName: userProfile.name || prev.userName,
                email: userProfile.email || prev.email,
                phone: userProfile.contact_number || prev.phone,
                designation: userProfile.designation || prev.designation,
                department: profileDepartment,
            }));
        }, [userProfile]);
        // File validation constants
        const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
        const ALLOWED_TYPES = {
            'image/jpeg': ['.jpg', '.jpeg'],
            'image/png': ['.png'],
            'application/pdf': ['.pdf']
        };
        const validateFile = (file) => {
            // Check file size
            if (file.size > MAX_FILE_SIZE) {
                return 'File size must be less than 5MB';
            }
            // Check file type
            const allowedExtensions = Object.values(ALLOWED_TYPES).flat();
            const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
            if (!allowedExtensions.includes(fileExtension)) {
                return 'Only JPG, PNG, and PDF files are allowed';
            }
            return null;
        };
        const handleFileUpload = (event) => {
            const files = event.target.files;
            if (!files)
                return;
            const validFiles = [];
            const errors = [];
            Array.from(files).forEach(file => {
                const error = validateFile(file);
                if (error) {
                    errors.push(`${file.name}: ${error}`);
                }
                else {
                    validFiles.push({
                        id: URL.createObjectURL(file),
                        name: file.name,
                        size: file.size,
                        type: file.type,
                        url: URL.createObjectURL(file),
                        file
                    });
                }
            });
            if (errors.length > 0) {
                setUploadError(errors.join(', '));
            }
            else {
                setUploadError('');
            }
            setUploadedFiles(validFiles);
            setIsUploading(false);
        };
        const handleSubmit = (e) => {
            e.preventDefault();
            // Basic validation
            if (!formData.userName.trim()) {
                setUploadError('Name is required');
                return;
            }
            if (!formData.email.trim()) {
                setUploadError('Email is required');
                return;
            }
            if (!formData.title.trim()) {
                setUploadError('Title is required');
                return;
            }
            if (!formData.description.trim()) {
                setUploadError('Description is required');
                return;
            }
            const isValidPredefinedDepartment = DEPARTMENT_OPTIONS.includes(selectedDepartment);
            const finalDepartment = selectedDepartment === 'Other'
                ? customDepartment.trim()
                : selectedDepartment.trim();
            if (!selectedDepartment || !isValidPredefinedDepartment) {
                setUploadError('Please select a department');
                return;
            }
            if (selectedDepartment === 'Other' && !finalDepartment) {
                setUploadError('Please enter department name');
                return;
            }
            if (formData.procurementRequest === 'Yes' && !formData.procurementItem.trim()) {
                setUploadError('Please select a procurement item');
                setIsProcurementModalOpen(true);
                return;
            }
            // Email validation
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(formData.email)) {
                setUploadError('Please enter a valid email address');
                return;
            }
            onSubmit({
                ...formData,
                department: finalDepartment,
                attachments: uploadedFiles,
            });
            // Reset form
            setFormData((prev) => ({
                userName: prev.userName,
                email: prev.email,
                phone: prev.phone,
                department: finalDepartment,
                designation: prev.designation,
                title: '',
                description: '',
                category: 'General',
                procurementRequest: 'No',
                procurementItem: '',
                preferredEngineer: [],
            }));
            setSelectedProcurementItems([]);
            setCustomProcurementItems({ Accessories: '', Other: '' });
            setIsProcurementModalOpen(false);
            // Clean up file URLs
            uploadedFiles.forEach(file => URL.revokeObjectURL(file.url));
            setUploadedFiles([]);
            setUploadError('');
        };
        const handleDepartmentChange = (value) => {
            setSelectedDepartment(value);
            setDepartmentSearch(value);
            if (value !== 'Other') {
                setCustomDepartment('');
                setFormData((prev) => ({ ...prev, department: value }));
            }
            else {
                setFormData((prev) => ({ ...prev, department: customDepartment.trim() }));
            }
            setUploadError('');
        };
        const handleDepartmentSearchChange = (value) => {
            setDepartmentSearch(value);
            setIsDepartmentDropdownOpen(true);
            const matchedDepartment = DEPARTMENT_OPTIONS.find((department) => department.toLowerCase() === value.trim().toLowerCase());
            if (matchedDepartment) {
                handleDepartmentChange(matchedDepartment);
            }
            else {
                setSelectedDepartment('');
                setFormData((prev) => ({ ...prev, department: '' }));
            }
        };
        const filteredDepartments = DEPARTMENT_OPTIONS.filter((department) => department.toLowerCase().includes(departmentSearch.trim().toLowerCase()));
        const handleProcurementChange = (value) => {
            if (value === 'Yes') {
                setFormData((prev) => ({ ...prev, procurementRequest: 'Yes' }));
                setIsProcurementModalOpen(true);
                return;
            }
            setFormData((prev) => ({ ...prev, procurementRequest: 'No', procurementItem: '' }));
            setSelectedProcurementItems([]);
            setCustomProcurementItems({ Accessories: '', Other: '' });
            setIsProcurementModalOpen(false);
        };
        const buildProcurementItemValue = () => {
            return selectedProcurementItems
                .map((item) => {
                if (item === 'Accessories' || item === 'Other') {
                    const customValue = customProcurementItems[item].trim();
                    return customValue ? `${item}: ${customValue}` : item;
                }
                return item;
            })
                .join(', ');
        };
        const toggleProcurementItem = (item) => {
            setSelectedProcurementItems((prev) => (prev.includes(item)
                ? prev.filter((selected) => selected !== item)
                : [...prev, item]));
        };
        const handleSaveProcurementItem = () => {
            const missingCustom = selectedProcurementItems.find((item) => ((item === 'Accessories' || item === 'Other') && !customProcurementItems[item].trim()));
            const finalItem = buildProcurementItemValue();
            if (selectedProcurementItems.length === 0 || !finalItem) {
                setUploadError('Please select at least one procurement item');
                return;
            }
            if (missingCustom) {
                setUploadError(`Please enter ${missingCustom === 'Accessories' ? 'an accessory name' : 'an item name'}`);
                return;
            }
            setFormData((prev) => ({ ...prev, procurementRequest: 'Yes', procurementItem: finalItem }));
            setUploadError('');
            setIsProcurementModalOpen(false);
        };
        return (_jsxs("form", { onSubmit: handleSubmit, className: "space-y-6", children: [_jsxs("div", { className: "space-y-4", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 pb-2 border-b border-gray-200", children: "User Information" }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Full Name *" }), _jsx("input", { type: "text", required: true, value: formData.userName, readOnly: true, className: "w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 text-base", placeholder: "Auto-filled from profile" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Email Address *" }), _jsx("input", { type: "email", required: true, value: formData.email, readOnly: true, className: "w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 text-base", placeholder: "Auto-filled from login" })] })] }), _jsxs("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Phone Number *" }), _jsx("input", { type: "tel", required: true, value: formData.phone, readOnly: true, className: "w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 text-base", placeholder: "Not available" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Department *" }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: "text", value: departmentSearch, onChange: (e) => handleDepartmentSearchChange(e.target.value), onFocus: () => setIsDepartmentDropdownOpen(true), onBlur: () => {
                                                        window.setTimeout(() => setIsDepartmentDropdownOpen(false), 150);
                                                    }, className: "w-full px-4 py-3 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base bg-white", placeholder: "Select Department", autoComplete: "off" }), _jsx("button", { type: "button", onMouseDown: (e) => e.preventDefault(), onClick: () => setIsDepartmentDropdownOpen((open) => !open), className: "absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700", "aria-label": "Toggle department dropdown", children: _jsx(ChevronDown, { className: `h-5 w-5 transition-transform ${isDepartmentDropdownOpen ? 'rotate-180' : ''}` }) }), isDepartmentDropdownOpen && (_jsx("div", { className: "absolute z-30 mt-2 w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg", children: _jsx("div", { className: "max-h-60 overflow-y-auto py-1", children: filteredDepartments.length > 0 ? (filteredDepartments.map((department) => (_jsx("button", { type: "button", onMouseDown: (e) => e.preventDefault(), onClick: () => {
                                                                handleDepartmentChange(department);
                                                                setIsDepartmentDropdownOpen(false);
                                                            }, className: `w-full px-4 py-2.5 text-left text-sm transition-colors ${selectedDepartment === department
                                                                ? 'bg-blue-50 text-blue-700 font-medium'
                                                                : 'text-gray-700 hover:bg-gray-50'}`, children: department }, department)))) : (_jsx("div", { className: "px-4 py-3 text-sm text-gray-500", children: "No departments found" })) }) }))] }), selectedDepartment === 'Other' && (_jsx("input", { type: "text", value: customDepartment, onChange: (e) => {
                                                setCustomDepartment(e.target.value);
                                                setFormData((prev) => ({ ...prev, department: e.target.value }));
                                                setUploadError('');
                                            }, className: "mt-3 w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "Enter Department Name", required: true }))] })] }), _jsx("div", { className: "grid grid-cols-1 gap-4", children: _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Designation" }), _jsx("input", { type: "text", value: formData.designation, readOnly: true, className: "w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-700 text-base", placeholder: "Not available" })] }) })] }), _jsxs("div", { className: "space-y-4", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 pb-2 border-b border-gray-200", children: "Issue Details" }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Issue Type *" }), _jsxs("select", { required: true, value: formData.category, onChange: (e) => setFormData({ ...formData, category: e.target.value }), className: "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", children: [_jsx("option", { value: "", children: "Select Issue Type" }), _jsx("option", { value: "Hardware", children: "Hardware Issue" }), _jsx("option", { value: "Software", children: "Software Issue" }), _jsx("option", { value: "Network", children: "Network Issue" }), _jsx("option", { value: "Account", children: "Account Access" }), _jsx("option", { value: "Email", children: "Email Issue" }), _jsx("option", { value: "Printer", children: "Printer Issue" }), _jsx("option", { value: "Security", children: "Security Concern" }), _jsx("option", { value: "Training", children: "Training Request" }), _jsx("option", { value: "Other", children: "Other" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Title *" }), _jsx("input", { type: "text", required: true, value: formData.title, onChange: (e) => setFormData({ ...formData, title: e.target.value }), className: "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "Brief description of your issue" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Description *" }), _jsx("textarea", { required: true, value: formData.description, onChange: (e) => setFormData({ ...formData, description: e.target.value }), rows: 6, className: "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "Please provide detailed information about your issue, including any error messages, steps to reproduce, and what you've tried already." })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Procurement Request" }), _jsxs("div", { className: "flex items-center gap-4", children: [_jsxs("label", { className: "flex items-center", children: [_jsx("input", { type: "radio", value: "No", checked: formData.procurementRequest === 'No', onChange: (e) => handleProcurementChange(e.target.value), className: "mr-2" }), _jsx("span", { className: "text-sm", children: "No" })] }), _jsxs("label", { className: "flex items-center", children: [_jsx("input", { type: "radio", value: "Yes", checked: formData.procurementRequest === 'Yes', onChange: (e) => handleProcurementChange(e.target.value), className: "mr-2" }), _jsx("span", { className: "text-sm", children: "Yes - This requires hardware/software purchase" })] })] }), formData.procurementRequest === 'Yes' && (_jsxs("div", { className: "mt-3 flex flex-col sm:flex-row sm:items-center gap-2", children: [_jsxs("div", { className: "text-sm text-purple-700 bg-purple-50 border border-purple-200 rounded-lg px-3 py-2", children: ["Item: ", formData.procurementItem || 'Not selected'] }), _jsx("button", { type: "button", onClick: () => {
                                                setIsProcurementModalOpen(true);
            }, className: "px-3 py-2 text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors", children: "Select Item" })] }))] })] }), _jsxs("div", { className: "space-y-4", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 pb-2 border-b border-gray-200", children: "Assignment" }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Preferred IT Engineers (Optional)" }), _jsx("div", { className: "grid grid-cols-1 gap-3 sm:grid-cols-2", children: availableEngineers.length > 0 ? availableEngineers.map((engineer) => {
                const engineerEmail = String(engineer.email || "").trim();
                const isSelected = formData.preferredEngineer.includes(engineerEmail);
                const displayName = engineer.display_name || engineer.name || engineerEmail;
                return (_jsxs("label", { className: "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors " + (isSelected ? "border-blue-500 bg-blue-50" : "border-gray-200 bg-white hover:bg-gray-50"), children: [_jsx("input", { type: "checkbox", checked: isSelected, onChange: () => setFormData((prev) => ({
                                ...prev,
                                preferredEngineer: isSelected
                                    ? prev.preferredEngineer.filter((email) => email !== engineerEmail)
                                    : [...prev.preferredEngineer, engineerEmail],
                            })), className: "mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" }), _jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "text-sm font-medium text-gray-900", children: displayName }), _jsxs("p", { className: "text-xs text-gray-500", children: [engineer.email, " ? ", engineer.role] })] })] }, engineer.id));
            }) : _jsx("p", { className: "rounded-lg border border-dashed border-gray-300 px-4 py-3 text-sm text-gray-500", children: "No active engineers available right now." }) }), formData.preferredEngineer.length > 0 && (_jsxs("p", { className: "text-xs text-blue-600 mt-2", children: ["Selected: ", formData.preferredEngineer.map((email) => {
                        const engineer = availableEngineers.find((item) => item.email === email);
                        return engineer ? engineer.display_name || engineer.name || engineer.email : email;
                    }).join(', ')] }))] })] }), _jsxs("div", { className: "space-y-4", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 pb-2 border-b border-gray-200", children: "Attachments" }), _jsxs("div", { className: "border-2 border-dashed border-gray-300 rounded-lg p-6", children: [_jsxs("div", { className: "text-center", children: [_jsx(Upload, { className: "w-12 h-12 text-gray-400 mx-auto mb-3" }), _jsxs("label", { htmlFor: "file-upload", className: "cursor-pointer", children: [_jsx("span", { className: "text-sm text-gray-600", children: "Click to upload files or drag and drop" }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: "JPG, PNG, PDF files up to 5MB each" }), _jsx("input", { id: "file-upload", type: "file", multiple: true, onChange: handleFileUpload, accept: ".jpg,.jpeg,.png,.pdf", className: "hidden" })] })] }), uploadedFiles.length > 0 && (_jsxs("div", { className: "mt-4", children: [_jsx("h4", { className: "text-sm font-medium text-gray-700 mb-2", children: "Selected Files:" }), _jsx("div", { className: "space-y-2", children: uploadedFiles.map((file, index) => (_jsxs("div", { className: "flex items-center justify-between p-3 bg-gray-50 rounded-lg", children: [_jsxs("div", { className: "flex items-center gap-3 flex-1 min-w-0", children: [_jsx(File, { className: "w-5 h-5 text-blue-600 flex-shrink-0" }), _jsxs("div", { className: "flex-1 min-w-0", children: [_jsx("p", { className: "text-sm font-medium text-gray-900 truncate", children: file.name }), _jsxs("p", { className: "text-xs text-gray-500", children: [(file.size / 1024 / 1024).toFixed(2), " MB"] })] })] }), _jsx("button", { type: "button", onClick: () => removeFile(index), className: "text-red-500 hover:text-red-700 transition-colors p-1", children: _jsx(X, { className: "w-4 h-4" }) })] }, file.id))) })] })), uploadError && (_jsx("div", { className: "mt-3 p-3 bg-red-50 border border-red-200 rounded-lg", children: _jsx("p", { className: "text-sm text-red-600", children: uploadError }) }))] })] }), error && (_jsxs("div", { className: "flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg", children: [_jsx(AlertCircle, { className: "w-4 h-4 text-red-600 flex-shrink-0" }), _jsx("span", { className: "text-sm text-red-700", children: error })] })), isProcurementModalOpen && (_jsx("div", { className: "fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4", children: _jsxs("div", { className: "luxury-surface bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 dark:bg-slate-900", children: [_jsxs("div", { className: "flex items-center justify-between mb-5", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900", children: "Select Procurement Item" }), _jsx("button", { type: "button", onClick: () => {
                                            if (!formData.procurementItem) {
                                                setFormData((prev) => ({ ...prev, procurementRequest: 'No' }));
                                            }
                                            setIsProcurementModalOpen(false);
                                        }, className: "text-gray-400 hover:text-gray-600 transition-colors", children: _jsx(X, { className: "w-5 h-5" }) })] }), _jsx("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3", children: PROCUREMENT_ITEMS.map((item) => (_jsxs("label", { className: `flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${selectedProcurementItems.includes(item)
                                        ? 'border-purple-500 bg-purple-50 text-purple-800'
                                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`, children: [_jsx("input", { type: "checkbox", checked: selectedProcurementItems.includes(item), onChange: () => toggleProcurementItem(item), className: "h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500" }), item] }, item))) }), (selectedProcurementItems.includes('Accessories') || selectedProcurementItems.includes('Other')) && (_jsxs("div", { className: "mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3", children: [selectedProcurementItems.includes('Accessories') && (_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Accessory Name" }), _jsx("input", { type: "text", value: customProcurementItems.Accessories, onChange: (e) => setCustomProcurementItems((prev) => ({ ...prev, Accessories: e.target.value })), className: "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-base", placeholder: "Enter accessory name" })] })), selectedProcurementItems.includes('Other') && (_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Item Name" }), _jsx("input", { type: "text", value: customProcurementItems.Other, onChange: (e) => setCustomProcurementItems((prev) => ({ ...prev, Other: e.target.value })), className: "w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-base", placeholder: "Enter item name" })] }))] })), _jsxs("div", { className: "flex flex-col sm:flex-row gap-3 mt-6", children: [_jsx("button", { type: "button", onClick: handleSaveProcurementItem, className: "flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium transition-colors", children: "Save Item" }), _jsx("button", { type: "button", onClick: () => {
                                            if (!formData.procurementItem) {
                                                setFormData((prev) => ({ ...prev, procurementRequest: 'No' }));
                                            }
                                            setIsProcurementModalOpen(false);
                                        }, className: "flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium transition-colors", children: "Cancel" })] })] }) })), _jsxs("div", { className: "pt-4", children: [_jsx("button", { type: "submit", disabled: isLoading || isUploading || !isAuthReady, className: "w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 font-medium flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed", children: isLoading ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" }), _jsx("span", { children: "Processing..." })] })) : !isAuthReady ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" }), _jsx("span", { children: "Connecting..." })] })) : (_jsxs(_Fragment, { children: [_jsx(Send, { className: "w-5 h-5" }), "Submit Ticket"] })) }), _jsxs("div", { className: "text-sm text-gray-500 text-center mt-4", children: [_jsx("p", { children: "* All fields marked with asterisk are required" }), _jsx("p", { className: "mt-1", children: "Procurement requests require approval from IT Head and HOD" }), _jsx("p", { className: "mt-1", children: "File attachments: JPG, PNG, PDF (Max 5MB per file)" })] })] })] }));
    }
    // Ticket Tracking Component (from backup with API integration)
    const TicketTracking = () => {
        const [ticketNumber, setTicketNumber] = useState('');
        const [searchResult, setSearchResult] = useState(null);
        const [isSearching, setIsSearching] = useState(false);
        const [error, setError] = useState('');
        const handleSearch = async () => {
            if (!ticketNumber.trim()) {
                setError('Please enter a ticket number');
                return;
            }
            setIsSearching(true);
            setError('');
            setSearchResult(null);
            try {
                // Search for ticket via API (requires user auth token in apiClient)
                const response = await apiClient.getTickets({ search: ticketNumber.trim() });
                if (response.data && response.data.length > 0) {
                    setSearchResult(response.data[0]);
                }
                else {
                    setError('Ticket not found');
                }
            }
            catch (error) {
                setError('Search failed. Please try again.');
            }
            finally {
                setIsSearching(false);
            }
        };
        const getStatusDisplay = (status) => {
            const statusConfig = {
                open: {
                    label: 'Open',
                    bg: 'bg-blue-50',
                    border: 'border-blue-200',
                    text: 'text-blue-700',
                },
                'in-progress': {
                    label: 'In Progress',
                    bg: 'bg-amber-50',
                    border: 'border-amber-200',
                    text: 'text-amber-700',
                },
                resolved: {
                    label: 'Resolved',
                    bg: 'bg-green-50',
                    border: 'border-green-200',
                    text: 'text-green-700',
                },
                closed: {
                    label: 'Resolved',
                    bg: 'bg-green-50',
                    border: 'border-green-200',
                    text: 'text-green-700',
                },
            };
            return (statusConfig[status] || {
                label: 'Unknown',
                bg: 'bg-gray-50',
                border: 'border-gray-200',
                text: 'text-gray-700',
            });
        };
        return (_jsxs("div", { className: "luxury-surface h-full bg-white rounded-xl p-6 border border-gray-200 dark:bg-slate-900 dark:border-slate-800", children: [_jsx("h3", { className: "text-lg font-semibold text-gray-900 mb-4", children: "Track Your Ticket" }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-2", children: "Enter Ticket Number" }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row sm:items-center", children: [_jsx("input", { type: "text", value: ticketNumber, onChange: (e) => setTicketNumber(e.target.value), className: "w-full min-w-0 flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base", placeholder: "e.g., TKT-2024-001" }), _jsx("button", { onClick: handleSearch, disabled: isSearching, className: "inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto", children: isSearching ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" }), _jsx("span", { children: "Searching..." })] })) : (_jsxs(_Fragment, { children: [_jsx(Search, { className: "w-4 h-4" }), "Search"] })) })] })] }), searchResult && (_jsxs("div", { className: "mt-4 p-4 bg-green-50 border border-green-200 rounded-lg", children: [_jsx("h4", { className: "text-lg font-medium text-green-800 mb-2", children: "Ticket Found!" }), _jsxs("div", { className: "space-y-2", children: [_jsxs("p", { children: [_jsx("strong", { children: "Ticket ID:" }), " ", searchResult.id] }), _jsxs("p", { children: [_jsx("strong", { children: "Title:" }), " ", searchResult.title] }), _jsxs("p", { children: [_jsx("strong", { children: "Status:" }), _jsx("span", { className: `ml-2 px-3 py-1 border rounded-full text-xs font-medium ${getStatusDisplay(searchResult.status || 'open').bg} ${getStatusDisplay(searchResult.status || 'open').border} ${getStatusDisplay(searchResult.status || 'open').text}`, children: getStatusDisplay(searchResult.status || 'open').label })] }), _jsxs("p", { children: [_jsx("strong", { children: "Description:" }), " ", searchResult.description] }), _jsxs("p", { children: [_jsx("strong", { children: "Submitted:" }), " ", new Date(searchResult.created_at || '').toLocaleString()] }), Array.isArray(searchResult.assignees) && searchResult.assignees.length > 0 ? (_jsxs(_Fragment, { children: [_jsxs("p", { children: [_jsx("strong", { children: "Assigned Engineers:" }), " ", searchResult.assignees.map((assignee) => assignee?.name || assignee?.email || '').filter(Boolean).join(', ')] }), _jsxs("p", { children: [_jsx("strong", { children: "Assigned Emails:" }), " ", searchResult.assignees.map((assignee) => assignee?.email || '').filter(Boolean).join(', ')] })] })) : (_jsxs(_Fragment, { children: [_jsxs("p", { children: [_jsx("strong", { children: "Assignee Name:" }), " ", searchResult.assignee_name || '—'] }), _jsxs("p", { children: [_jsx("strong", { children: "Assignee Email:" }), " ", searchResult.assignee_email || '—'] })] })), _jsxs("p", { children: [_jsx("strong", { children: "Preferred Engineer (fallback):" }), " ", searchResult.preferred_engineer || '—'] })] })] })), error && (_jsx("div", { className: "mt-4 p-4 bg-red-50 border border-red-200 rounded-lg", children: _jsxs("div", { className: "flex items-center gap-2", children: [_jsx(AlertCircle, { className: "w-4 h-4 text-red-600 flex-shrink-0" }), _jsx("span", { className: "text-sm text-red-700", children: error })] }) }))] })] }));
    };
    // Success Notification Component (from backup)
    const SuccessNotification = () => {
        if (!isSubmitted)
            return null;
        return (_jsx("div", { className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50", children: _jsx("div", { className: "bg-white rounded-lg shadow-xl p-8 max-w-md mx-4", children: _jsxs("div", { className: "text-center", children: [_jsx("div", { className: "w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4", children: _jsx(CheckCircle, { className: "w-8 h-8 text-green-600" }) }), _jsx("h3", { className: "text-xl font-bold text-gray-900 mb-2", children: "Ticket Submitted Successfully!" }), _jsx("p", { className: "text-gray-600 mb-1", children: "Your support request has been received by the IT team." }), _jsxs("p", { className: "text-lg font-semibold text-gray-900 mb-4", children: ["Ticket ID: ", submittedTicketId] }), _jsx("p", { className: "text-sm text-gray-600 mb-6", children: "Please save this ticket ID for your records. You can track the status of your ticket using the \"Track Your Ticket\" section." }), _jsx("button", { onClick: () => setIsSubmitted(false), className: "w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium", children: "Got it!" })] }) }) }));
    };
    return (_jsxs("div", { className: "relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-50 via-white to-indigo-50 transition-colors duration-300 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950", children: [_jsxs("div", { className: "pointer-events-none absolute inset-0 overflow-hidden", children: [_jsx("div", { className: "absolute -top-20 left-8 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl animate-pulse-slower" }), _jsx("div", { className: "absolute bottom-10 right-0 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl animate-pulse-slower" })] }), _jsx("header", { className: "luxury-header sticky top-0 z-20 border-b border-white/40 bg-white/75 shadow-sm backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/70", children: _jsx("div", { className: "px-4 py-3 sm:px-8 sm:py-4", children: _jsxs("div", { className: "flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx("div", { className: "h-14 w-14 rounded-xl bg-white/95 p-2 shadow-lg ring-1 ring-slate-200/80 transition-all duration-300 sm:h-20 sm:w-20 dark:bg-slate-800/95 dark:ring-white/10", children: _jsx("img", { src: "/logo.png", alt: "SK Khetan IT HELP DESK Logo", className: "h-full w-full object-contain dark:brightness-125 dark:contrast-125 dark:drop-shadow-[0_0_12px_rgba(255,255,255,0.22)]", onError: (e) => {
                                                // Fallback to original icon if image fails to load
                                                const target = e.target;
                                                target.style.display = 'none';
                                                target.parentElement.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-6 h-6 text-blue-600"><path d="M3 12h18m-9-9v18"></path><path d="M8 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z"></path></svg>';
                                            } }) }), _jsxs("div", { children: [_jsx("h1", { className: "text-lg font-semibold text-gray-900 sm:text-xl", children: "SK Khetan Support Portal" }), _jsx("p", { className: "text-xs text-gray-500", children: "Submit your IT support request" })] })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2 sm:gap-4", children: [_jsx(ThemeToggle, {}), _jsxs("button", { onClick: handleLogout, className: "flex items-center gap-2 rounded-lg px-3 py-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 sm:px-4", children: [_jsx(LogOut, { className: "w-4 h-4" }), _jsx("span", { children: "Logout" })] })] })] }) }) }), _jsx("main", { className: "p-4 sm:p-6 lg:p-8", children: _jsxs("div", { className: "mx-auto max-w-4xl animate-fade-in-up-delayed", children: [isSubmitted && (_jsx("div", { className: "mb-6 rounded-lg border border-green-200 bg-green-50 p-4", children: _jsxs("div", { className: "flex items-center gap-3", children: [_jsx(CheckCircle, { className: "w-5 h-5 text-green-600" }), _jsxs("div", { children: [_jsx("p", { className: "font-medium text-green-800", children: "Ticket submitted successfully!" }), _jsx("p", { className: "text-sm text-green-700", children: "Your support request has been received by the IT team." })] })] }) })), _jsxs("div", { className: "luxury-surface h-full overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg animate-fade-in-up-delayed-2 dark:bg-slate-900 dark:border-slate-800", children: [_jsxs("div", { className: "bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-5 sm:px-8 sm:py-6", children: [_jsxs("div", { className: "flex flex-wrap items-center gap-3", children: [_jsx(Plus, { className: "w-6 h-6 text-white" }), _jsx("h2", { className: "text-xl font-bold text-white sm:text-2xl", children: "Create Support Ticket" })] }), _jsx("p", { className: "mt-2 text-sm text-blue-100 sm:text-base", children: "Fill out the form below to submit your IT support request. Our team will review and address your issue promptly." })] }), _jsx("div", { className: "p-4 sm:p-6 lg:p-8", children: _jsx(CreateTicketForm, { onSubmit: handleSubmit }) })] }), submittedTickets.length > 0 && (_jsxs("div", { className: "luxury-surface h-full mt-8 rounded-xl border border-gray-200 bg-white p-4 animate-fade-in-up-delayed-3 sm:p-6 dark:bg-slate-900 dark:border-slate-800", children: [_jsx("h3", { className: "mb-4 text-lg font-semibold text-gray-900", children: "Recent Submissions" }), _jsx("div", { className: "space-y-2", children: submittedTickets.slice(0, 5).map((ticket) => (_jsx("div", { className: "flex flex-col gap-2 rounded-lg bg-gray-50 p-3 sm:flex-row sm:items-center sm:justify-between", children: _jsxs("div", { className: "flex items-center gap-4", children: [_jsx("span", { className: "text-sm font-medium text-gray-700", children: ticket.id }), _jsxs("div", { className: "flex items-center gap-2 text-sm text-gray-600", children: [_jsx(User, { className: "w-4 h-4" }), _jsx("span", { children: ticket.user_name })] })] }) }, ticket.id))) }), submittedTickets.length > 5 && (_jsxs("p", { className: "mt-3 text-sm text-gray-500", children: ["And ", submittedTickets.length - 5, " more..."] }))] })), _jsx("div", { className: "mt-8 animate-fade-in-up-delayed-3", children: _jsx(TicketTracking, {}) })] }) }), _jsx(SuccessNotification, {})] }));
}
