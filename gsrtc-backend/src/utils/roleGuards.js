export const isActiveUserWithRole = (user, role) => user?.status === 'ACTIVE' && user?.role === role;

export const hasConductorUserRole = (user) => user?.role === 'CONDUCTOR';

