export const normalizeRole = (role) => {
    const normalized = String(role || '')
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
    if (normalized === 'superadmin' || normalized === 'super_admin')
        return 'super_admin';
    if (normalized === 'master')
        return 'master';
    if (normalized === 'admin')
        return 'admin';
    if (normalized === 'user')
        return 'user';
    return normalized;
};
export const isAdminPortalRole = (role) => {
    const normalized = normalizeRole(role);
    return normalized === 'admin' || normalized === 'super_admin' || normalized === 'master';
};
export const isUserPortalRole = (role) => {
    const normalized = normalizeRole(role);
    return normalized === 'user' || normalized === 'master';
};
export const canApproveProcurement = (role) => {
    const normalized = normalizeRole(role);
    return normalized === 'super_admin' || normalized === 'master';
};
export const getManageableUserRoles = (role) => {
    const normalized = normalizeRole(role);
    if (normalized === 'master')
        return ['user', 'admin', 'super_admin', 'master'];
    if (normalized === 'super_admin')
        return ['user', 'admin'];
    if (normalized === 'admin')
        return ['user'];
    return [];
};
export const canManageUserRole = (actorRole, targetRole) => {
    return getManageableUserRoles(actorRole).includes(normalizeRole(targetRole));
};
