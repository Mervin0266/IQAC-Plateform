'use strict';

/**
 * NIRF Report Generation Engine Authorization Middleware & Capability Helpers
 *
 * Strictly restricts access at the backend API level to:
 *   - Admin (`admin`, `system_admin`, or `req.user.isSystemAdmin === true`)
 *   - IQAC Administrators (`iqac_admin`)
 *   - Higher Authorities (`authority`)
 *
 * All other roles (`hod`, `coordinator`, `faculty`, custom roles) are denied with 403.
 * Final approval/finalisation permissions are evaluated dynamically against the
 * independently configurable NIRF cycle `eligibilityRules.approvalPermissions`.
 */

const NIRF_OPERATIONAL_ROLES = new Set(['admin', 'system_admin', 'iqac_admin', 'authority']);
const NIRF_ADMIN_ROLES = new Set(['admin', 'system_admin', 'iqac_admin']);

function normalizeNirfRole(user) {
  if (!user) return '';
  if (user.isSystemAdmin === true) return 'admin';
  const r = String(user.role || '').trim().toLowerCase();
  if (r === 'system_admin') return 'admin';
  return r;
}

function hasNirfOperationalAccess(user) {
  if (!user) return false;
  if (user.isSystemAdmin === true) return true;
  const rawRole = String(user.role || '').trim().toLowerCase();
  return NIRF_OPERATIONAL_ROLES.has(rawRole);
}

function hasNirfConfigAdminAccess(user) {
  if (!user) return false;
  if (user.isSystemAdmin === true) return true;
  const rawRole = String(user.role || '').trim().toLowerCase();
  return NIRF_ADMIN_ROLES.has(rawRole);
}

function resolveNirfCapabilities(user, cycleConfig = null) {
  const canAccess = hasNirfOperationalAccess(user);
  const canConfigure = hasNirfConfigAdminAccess(user);
  if (!canAccess) {
    return {
      canAccess: false,
      canGenerate: false,
      canDownload: false,
      canOverride: false,
      canSubmitForReview: false,
      canRequestChanges: false,
      canApprove: false,
      canFinalise: false,
      canArchive: false,
      canConfigure: false,
      canConfigureApprovalPermissions: false
    };
  }

  const approvalPerms = cycleConfig?.eligibilityRules?.approvalPermissions || {};
  const rawApprovers = Array.isArray(approvalPerms.approverRoles)
    ? approvalPerms.approverRoles.map((r) => String(r).trim().toLowerCase())
    : ['admin', 'iqac_admin'];
  const rawFinalisers = Array.isArray(approvalPerms.finaliserRoles)
    ? approvalPerms.finaliserRoles.map((r) => String(r).trim().toLowerCase())
    : ['admin', 'iqac_admin'];

  if (approvalPerms.allowHigherAuthorityApproval === true && !rawApprovers.includes('authority')) {
    rawApprovers.push('authority');
  }
  if (approvalPerms.allowHigherAuthorityApproval === true && !rawFinalisers.includes('authority')) {
    rawFinalisers.push('authority');
  }

  const normRole = normalizeNirfRole(user);
  const canApprove = Boolean(user.isSystemAdmin) || rawApprovers.includes(normRole);
  const canFinalise = Boolean(user.isSystemAdmin) || rawFinalisers.includes(normRole);

  return {
    canAccess: true,
    canGenerate: true,
    canDownload: true,
    canOverride: true,
    canSubmitForReview: true,
    canRequestChanges: canApprove || normRole === 'authority',
    canApprove,
    canFinalise,
    canArchive: canConfigure || canFinalise,
    canConfigure,
    canConfigureApprovalPermissions: canConfigure
  };
}

const requireNirfAccess = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required to access NIRF Report Engine.'
    });
  }
  if (!hasNirfOperationalAccess(req.user)) {
    return res.status(403).json({
      success: false,
      code: 'NIRF_ACCESS_DENIED',
      message: 'Access denied. Only Admin, IQAC Administrators, and Higher Authorities can access the NIRF Report Engine.'
    });
  }
  next();
};

const requireNirfConfigAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.'
    });
  }
  if (!hasNirfConfigAdminAccess(req.user)) {
    return res.status(403).json({
      success: false,
      code: 'NIRF_CONFIG_ADMIN_REQUIRED',
      message: 'Access denied. Only Admin or IQAC Administrators can modify NIRF configuration or approval permissions.'
    });
  }
  next();
};

module.exports = {
  NIRF_OPERATIONAL_ROLES,
  NIRF_ADMIN_ROLES,
  normalizeNirfRole,
  hasNirfOperationalAccess,
  hasNirfConfigAdminAccess,
  resolveNirfCapabilities,
  requireNirfAccess,
  requireNirfConfigAdmin
};
