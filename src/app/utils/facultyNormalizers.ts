/**
 * Faculty & Academic Normalizer Utilities
 * CHRIST University IQAC Platform
 *
 * Pure normalization helpers for department names, designations, and academic years.
 */

/** Normalizes raw department strings into canonical CHRIST University department names. */
export function normalizeDepartmentName(dept?: string): string {
  if (!dept) return 'Unassigned';
  const clean = dept.trim().replace(/\s+/g, ' ');
  const upper = clean.toUpperCase();

  if (upper.includes('ARCHITECTURE') || upper.includes('SOA') || upper.includes('B.ARCH') || upper.includes('M.ARCH') || upper.includes('ARCH')) return 'School of Architecture';
  if (upper.includes('CIVIL')) return 'Civil Engineering';
  if (upper.includes('COMPUTER SCIENCE') || upper.includes('CSE')) return 'Computer Science and Engineering';
  if (upper.includes('AI AND DATA') || upper.includes('ARTIFICIAL INTELLIGENCE') || upper.includes('DATA SCIENCE') || upper.includes('ADSE')) return 'AI and Data Science Engineering';
  if (upper.includes('ELECTRICAL') || upper.includes('EEE')) return 'Electrical and Electronics Engineering';
  if (upper.includes('ELECTRONICS') || upper.includes('COMMUNICATION') || upper.includes('ECE')) return 'Electronics and Communication Engineering';
  if (upper.includes('MECHANICAL') || upper.includes('AUTOMOBILE') || upper.includes('MECH')) return 'Mechanical and Automobile Engineering';
  if (upper.includes('SCIENCE') && upper.includes('HUMANITIES')) return 'Sciences and Humanities (Engineering)';

  return clean
    .toLowerCase()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Normalizes raw faculty designation strings into canonical designation labels. */
export function normalizeDesignationName(desig?: string): string {
  if (!desig) return 'Assistant Professor';
  const clean = desig.trim().replace(/\s+/g, ' ');
  const upper = clean.toUpperCase();

  if (upper.includes('HEAD OF DEPARTMENT') || upper.includes('HOD') || upper.includes('HEAD')) return 'Head of Department';
  if (upper.includes('ASSOCIATE PROFESSOR') || upper.includes('ASSOC')) return 'Associate Professor';
  if (upper.includes('ASSISTANT PROFESSOR') || upper.includes('ASST')) return 'Assistant Professor';
  if (upper.includes('PROFESSOR OF PRACTICE')) return 'Professor of Practice';
  if (upper.includes('ADJUNCT')) return 'Adjunct Faculty';
  if (upper.includes('GUEST')) return 'Guest Faculty';
  if (upper.includes('PROFESSOR') || upper.includes('PROF')) return 'Professor';
  if (upper.includes('DEAN')) return 'Dean';

  return clean
    .toLowerCase()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Normalizes academic year strings (e.g., "AY 2024-25", "2024/2025", "2027") into "YYYY-YYYY". */
export function normalizeAcademicYear(year?: string): string {
  if (!year) return '';
  const clean = year
    .trim()
    .replace(/^ay[\s:.-]*/i, '')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, '');
  // Match range e.g. 2024-2025 or 2024-25 or 2024/2025
  const matchRange = clean.match(/^(\d{4})[-/](\d{2,4})$/);
  if (matchRange) {
    const start = matchRange[1];
    let end = matchRange[2];
    if (end.length === 2) {
      end = start.slice(0, 2) + end;
    }
    return `${start}-${end}`;
  }
  // If single 4-digit year like 2027
  const matchSingle = clean.match(/^(\d{4})$/);
  if (matchSingle) {
    const y = parseInt(matchSingle[1], 10);
    return `${y - 1}-${y}`;
  }
  return clean;
}
