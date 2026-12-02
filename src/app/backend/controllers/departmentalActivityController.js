const { DepartmentalActivity } = require('../models');
const { sequelize } = require('../config/database');
const { Op } = require('sequelize');
const { resolveDepartmentScope } = require('../utils/scopeHelper');
const { logActionSafe } = require('../middleware/auditLogger');
const { parsePagination, formatPaginationResponse } = require('../utils/paginationHelper');

const DEPARTMENTS = [
  'AI and Data Science Engineering',
  'Civil Engineering',
  'Computer Science and Engineering',
  'Electrical and Electronics Engineering',
  'Electronics and Communication Engineering',
  'Mechanical and Automobile Engineering',
  'School of Architecture',
  'Science and Humanities (Engineering)',
];

function normalizeAcademicYear(year) {
  if (!year) return '';
  const clean = String(year)
    .trim()
    .replace(/^ay[\s:.-]*/i, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, '');
  const matchRange = clean.match(/^(\d{4})[-/](\d{2,4})$/);
  if (matchRange) {
    const start = matchRange[1];
    let end = matchRange[2];
    if (end.length === 2) {
      end = start.slice(0, 2) + end;
    }
    return `${start}-${end}`;
  }
  const matchSingle = clean.match(/^(\d{4})$/);
  if (matchSingle) {
    const y = parseInt(matchSingle[1], 10);
    return `${y - 1}-${y}`;
  }
  return clean;
}

function buildAcademicYearVariants(rawAy) {
  const norm = normalizeAcademicYear(rawAy);
  if (!norm) return [];
  const variants = new Set([String(rawAy).trim(), norm]);
  const m = norm.match(/^(\d{4})-(\d{4})$/);
  if (m) {
    const [, start, end] = m;
    const shortEnd = end.slice(-2);
    [
      `${start}-${end}`,
      `${start}-${shortEnd}`,
      `${start}–${end}`,
      `${start}–${shortEnd}`,
      `${start}/${end}`,
      `${start}/${shortEnd}`,
      `AY ${start}-${end}`,
      `AY ${start}-${shortEnd}`,
      `AY ${start}–${end}`,
      `AY ${start}–${shortEnd}`,
    ].forEach(v => variants.add(v));
  }
  return Array.from(variants);
}

function normalizeDepartmentKey(dept) {
  if (!dept) return '';
  const upper = String(dept).trim().replace(/\s+/g, ' ').toUpperCase();
  if (upper.includes('SCIENCE') && upper.includes('HUMANITIES')) {
    return 'Science and Humanities (Engineering)';
  }
  if (upper.includes('ARCHITECTURE') || upper.includes('SOA')) return 'School of Architecture';
  if (upper.includes('CIVIL')) return 'Civil Engineering';
  if (upper.includes('COMPUTER SCIENCE') || upper.includes('CSE')) return 'Computer Science and Engineering';
  if (upper.includes('AI AND DATA') || upper.includes('ARTIFICIAL INTELLIGENCE') || upper.includes('DATA SCIENCE') || upper.includes('ADSE')) return 'AI and Data Science Engineering';
  if (upper.includes('ELECTRICAL') || upper.includes('EEE')) return 'Electrical and Electronics Engineering';
  if (upper.includes('ELECTRONICS') || upper.includes('COMMUNICATION') || upper.includes('ECE')) return 'Electronics and Communication Engineering';
  if (upper.includes('MECHANICAL') || upper.includes('AUTOMOBILE') || upper.includes('MECH')) return 'Mechanical and Automobile Engineering';
  return String(dept).trim();
}

const ACTIVITY_CATEGORIES = [
  'Faculty Development Activities',
  'Seminar / Talks / Training Program',
  'Club Association',
  'Seminar / Conference / Guest Talks',
  'Awards and Recognitions',
  'Workshops and Skill Development',
  'Student Development Program',
  'Industrial Visit',
  'Social Outreach Program',
  'Guest Lectures',
  'Memorandum of Understanding',
  'Extension Activity',
  'Student Publications',
  'Best Practices',
  'SDG Related Events',
];

// @desc    Get all departmental activities (filterable)
// @route   GET /api/departmental-activities
// @access  Private
exports.getActivities = async (req, res) => {
  try {
    const { where: scopeWhere } = await resolveDepartmentScope(req, 'DepartmentalActivity', false);
    const where = { ...scopeWhere };

    if (req.query.academicYear && req.query.academicYear !== 'All') {
      const variants = buildAcademicYearVariants(req.query.academicYear);
      where.academicYear = variants.length > 0 ? { [Op.in]: variants } : req.query.academicYear;
    }
    if ((req.user.role === 'admin' || req.user.role === 'authority') &&
        req.query.department && req.query.department !== 'All') {
      const normDept = normalizeDepartmentKey(req.query.department);
      if (normDept === 'Science and Humanities (Engineering)') {
        where.department = { [Op.in]: ['Science and Humanities (Engineering)', 'Sciences and Humanities (Engineering)'] };
      } else {
        where.department = normDept || req.query.department;
      }
    }
    if (req.query.activityCategory && req.query.activityCategory !== 'All') {
      where.activityCategory = req.query.activityCategory;
    }
    if (req.query.status && req.query.status !== 'All') {
      where.status = req.query.status;
    }

    const { page, limit, offset, isExport } = parsePagination(req.query);

    const { count, rows: activities } = await DepartmentalActivity.findAndCountAll({
      where,
      order: [['createdAt', 'DESC'], ['id', 'ASC']],
      limit: isExport ? undefined : limit,
      offset: isExport ? undefined : offset
    });

    res.json(formatPaginationResponse({
      count,
      rows: activities,
      page,
      limit
    }));
  } catch (error) {
    console.error('Get departmental activities error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get aggregated matrix summary (8 Departments x 15 Categories)
// @route   GET /api/departmental-activities/matrix
// @access  Private
exports.getMatrixSummary = async (req, res) => {
  try {
    const { where: scopeWhere } = await resolveDepartmentScope(req, 'DepartmentalActivity', false);
    const where = { ...scopeWhere };

    if (req.query.academicYear && req.query.academicYear !== 'All') {
      const variants = buildAcademicYearVariants(req.query.academicYear);
      where.academicYear = variants.length > 0 ? { [Op.in]: variants } : req.query.academicYear;
    }
    if ((req.user.role === 'admin' || req.user.role === 'authority') &&
        req.query.department && req.query.department !== 'All') {
      const normDept = normalizeDepartmentKey(req.query.department);
      if (normDept === 'Science and Humanities (Engineering)') {
        where.department = { [Op.in]: ['Science and Humanities (Engineering)', 'Sciences and Humanities (Engineering)'] };
      } else {
        where.department = normDept || req.query.department;
      }
    }
    if (req.query.status && req.query.status !== 'All') {
      where.status = req.query.status;
    }

    const activities = await DepartmentalActivity.findAll({ where });

    // Map departments to their categories and pending reports
    const matrix = {};
    DEPARTMENTS.forEach(dept => {
      matrix[dept] = {
        categories: {},
        eventStatus: 'No Events found',
        pendingNotes: [],
      };
      ACTIVITY_CATEGORIES.forEach(cat => {
        matrix[dept].categories[cat] = {
          count: 0,
          reportDetails: '-',
          items: [],
        };
      });
    });

    activities.forEach(act => {
      const dept = normalizeDepartmentKey(act.department);
      const cat = act.activityCategory;

      if (matrix[dept] && matrix[dept].categories[cat]) {
        matrix[dept].categories[cat].count += 1;
        matrix[dept].categories[cat].items.push(act);
        matrix[dept].eventStatus = 'Updated';

        if (act.reportDetails && act.reportDetails !== '-') {
          matrix[dept].categories[cat].reportDetails = act.reportDetails;
        }
      }

      if (act.status === 'Pending' && act.pendingNotes) {
        if (matrix[dept] && !matrix[dept].pendingNotes.includes(act.pendingNotes)) {
          matrix[dept].pendingNotes.push(act.pendingNotes);
        }
      }
    });

    res.json({
      success: true,
      departments: DEPARTMENTS,
      categories: ACTIVITY_CATEGORIES,
      matrix,
    });
  } catch (error) {
    console.error('Get matrix summary error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const ALLOWED_ACTIVITY_FIELDS = [
  'academicYear', 'campus', 'school', 'activityCategory', 'title',
  'reportDetails', 'reportYear', 'pendingNotes', 'resourcePersons', 'participantsCount', 'documentUrl', 'status', 'eventDate'
];

// @desc    Create departmental activity
// @route   POST /api/departmental-activities
// @access  Private
exports.createActivity = async (req, res) => {
  try {
    const dept = req.user?.role === 'admin' ? (req.body.department || 'General') : (req.user?.department || 'General');
    const safeData = {};
    ALLOWED_ACTIVITY_FIELDS.forEach(f => {
      if (req.body[f] !== undefined) safeData[f] = req.body[f];
    });
    if (safeData.academicYear) {
      safeData.academicYear = normalizeAcademicYear(safeData.academicYear);
    }
    safeData.department = dept;
    if (req.user?.id) safeData.createdBy = req.user.id;

    const activity = await DepartmentalActivity.create(safeData);
    res.status(201).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    console.error('Create activity error:', error);
    res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
};

// @desc    Update departmental activity
// @route   PUT /api/departmental-activities/:id
// @access  Private
exports.updateActivity = async (req, res) => {
  try {
    const activity = await DepartmentalActivity.findByPk(req.params.id);
    if (!activity) {
      return res.status(404).json({ success: false, message: 'Activity record not found' });
    }

    // Role-based departmental check
    if (req.user && req.user.role !== 'admin' && req.user.role !== 'authority') {
      if (req.user.department && activity.department && normalizeDepartmentKey(activity.department) !== normalizeDepartmentKey(req.user.department)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Cannot update activities outside your department.'
        });
      }
    }

    const updates = {};
    ALLOWED_ACTIVITY_FIELDS.forEach(f => {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    });
    if (updates.academicYear) {
      updates.academicYear = normalizeAcademicYear(updates.academicYear);
    }

    if (req.user?.role === 'admin' && req.body.department !== undefined) {
      updates.department = req.body.department;
    }

    delete updates.id;
    delete updates.createdBy;

    await activity.update(updates);
    res.json({
      success: true,
      data: activity,
    });
  } catch (error) {
    console.error('Update activity error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Delete departmental activity
// @route   DELETE /api/departmental-activities/:id
// @access  Private
exports.deleteActivity = async (req, res) => {
  try {
    const activity = await DepartmentalActivity.findByPk(req.params.id);
    if (!activity) {
      return res.status(404).json({ success: false, message: 'Activity record not found' });
    }

    // Role-based departmental check
    if (req.user && req.user.role !== 'admin') {
      if (req.user.department && activity.department && activity.department !== req.user.department) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: Cannot delete activities outside your department.'
        });
      }
    }

    await activity.destroy();
    res.json({
      success: true,
      message: 'Activity record deleted',
    });
  } catch (error) {
    console.error('Delete activity error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Bulk upload departmental activities
// @route   POST /api/departmental-activities/bulk
// @access  Private
exports.bulkUploadActivities = async (req, res) => {
  try {
    const { activities: activityList } = req.body;
    if (!Array.isArray(activityList) || activityList.length === 0) {
      return res.status(400).json({ success: false, message: 'No activity records provided' });
    }

    const validRecords = [];
    const errors = [];

    for (let i = 0; i < activityList.length; i++) {
      try {
        const item = { ...activityList[i] };
        const optionalFields = ['reportDetails', 'pendingNotes', 'resourcePersons', 'documentUrl', 'eventDate'];
        optionalFields.forEach(field => {
          if (item[field] === undefined || item[field] === null || item[field] === '' || String(item[field]).trim() === '' || String(item[field]).toLowerCase() === 'nil') {
            item[field] = null;
          }
        });
        if (item.academicYear) {
          item.academicYear = normalizeAcademicYear(item.academicYear);
        }
        validRecords.push(item);
      } catch (err) {
        errors.push(`Row ${i + 1}: ${err.message}`);
      }
    }

    let created = [];
    if (validRecords.length > 0) {
      created = await DepartmentalActivity.bulkCreate(validRecords, { returning: true });
    }

    res.json({
      success: true,
      message: `${created.length} activity record(s) uploaded successfully.${errors.length ? ` ${errors.length} error(s).` : ''}`,
      count: created.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('Bulk upload error:', error);
    res.status(500).json({ success: false, message: error.message || 'Server error' });
  }
};

// @desc    Clear all departmental activities
// @route   DELETE /api/departmental-activities/clear-all
// @access  Private
exports.clearAllActivities = async (req, res) => {
  try {
    const { where, scopeDescription } = await resolveDepartmentScope(req, 'DepartmentalActivity', true);

    let deletedCount = 0;
    await sequelize.transaction(async (t) => {
      deletedCount = await DepartmentalActivity.destroy({ where, transaction: t });
    });

    await logActionSafe({
      user: req.user,
      action: 'CLEAR_ALL_DEPARTMENTAL_ACTIVITIES',
      title: `Cleared departmental activities: ${scopeDescription}`,
      remarks: `Deleted ${deletedCount} departmental activity records. Scope: ${scopeDescription}`,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: `Cleared ${deletedCount} departmental activity records for ${scopeDescription}.`,
      count: deletedCount,
    });
  } catch (error) {
    console.error('Clear departmental activities error:', error);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Server error' });
  }
};
