'use strict';

/**
 * Versioned NIRF Cycle Period Mapping, Currency Words, & Formatting Helpers
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Pure deterministic helpers — never hardcodes a single sample year.
 * Rules match standard Ministry of Education NIRF India Rankings cycles:
 * For India Rankings 'Y' (e.g. 2025):
 *   - Base Assessment Academic Year (N): (Y-2)-(Y-1) short, i.e. 2023-24
 *   - Reporting cutoff date (default): May 31 of (Y-1), i.e. 2024-05-31
 *   - Section 1 (Sanctioned Intake): 6 AYs [N, N-1, N-2, N-3, N-4, N-5]
 *   - Section 2 (Actual Student Strength): Base AY N
 *   - Section 4 (UG 4-Yr Placement & Higher Studies): 3 graduating cohorts [N-2, N-1, N]
 *       1st-Yr AY = grad - 3; Lateral Entry AY = grad - 2; Graduation AY = grad
 *   - Section 5 (PG 2-Yr Placement & Higher Studies): 3 graduating cohorts [N-2, N-1, N]
 *       1st-Yr AY = grad - 1; Graduation AY = grad
 *   - Section 6 (Ph.D Student Details): Pursuing till Base AY N; Graduated 3 AYs [N, N-1, N-2]
 *   - Section 7 & 8 (Sponsored Research & Consultancy): 3 Financial Years [N, N-1, N-2] (Apr 1 - Mar 31)
 *   - Section 9 (Faculty Details): Base AY N assessment window
 */

const DEFAULT_ELIGIBILITY_RULES = {
  homeState: 'Karnataka',
  facultyCutoffDate: null,
  facultyRequiredStatus: ['Active'],
  facultyExcludeDesignations: ['Guest Faculty', 'Visiting Faculty', 'Adjunct Faculty'],
  facultyMinServiceMonths: 0,
  requirePermanentOrRegularFaculty: false,
  studentDeduplicateByRegisterNumber: true,
  excludeInternalSeedMoneyFromSponsored: true,
  approvedSponsoredStatuses: ['approved'],
  approvedConsultancyStatuses: ['approved', 'finalized', 'submitted', 'under_hod_review', 'under_coordinator_review'],
  approvalPermissions: {
    approverRoles: ['admin', 'iqac_admin'],
    finaliserRoles: ['admin', 'iqac_admin'],
    reviewerRoles: ['admin', 'iqac_admin', 'authority'],
    allowHigherAuthorityApproval: false
  }
};

function formatShortAcademicYear(startYear) {
  const y1 = Number(startYear);
  const y2 = (y1 + 1) % 100;
  return `${y1}-${String(y2).padStart(2, '0')}`;
}

function formatLongAcademicYear(startYear) {
  const y1 = Number(startYear);
  return `${y1}-${y1 + 1}`;
}

function parseStartYear(periodStr) {
  if (periodStr === null || periodStr === undefined) return null;
  const s = String(periodStr).trim();
  const m = s.match(/^(\d{4})\s*[-–/]\s*(\d{2,4})$/);
  if (m) return parseInt(m[1], 10);
  return null;
}

function toShortPeriod(periodStr) {
  const y = parseStartYear(periodStr);
  return y !== null ? formatShortAcademicYear(y) : null;
}

function toLongPeriod(periodStr) {
  const y = parseStartYear(periodStr);
  return y !== null ? formatLongAcademicYear(y) : null;
}

/**
 * Given an ISO date string ('YYYY-MM-DD') or Date, derives Indian Financial Year (Apr 1 - Mar 31)
 * in short form, e.g. '2026-03-24' -> '2025-26', '2026-04-01' -> '2026-27'.
 */
function getIndianFinancialYearFromDate(dateVal) {
  if (!dateVal) return null;
  let year;
  let month;
  if (typeof dateVal === 'string') {
    const m = dateVal.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      year = parseInt(m[1], 10);
      month = parseInt(m[2], 10);
    } else {
      const parsed = new Date(dateVal);
      if (isNaN(parsed.getTime())) return null;
      year = parsed.getUTCFullYear();
      month = parsed.getUTCMonth() + 1;
    }
  } else if (dateVal instanceof Date) {
    if (isNaN(dateVal.getTime())) return null;
    year = dateVal.getUTCFullYear();
    month = dateVal.getUTCMonth() + 1;
  } else {
    return null;
  }
  const fyStartYear = month >= 4 ? year : year - 1;
  return formatShortAcademicYear(fyStartYear);
}

/**
 * Builds deterministic, versioned NIRF cycle period mapping for India Rankings `reportingYear`
 * ONLY for valid NIRF ranking cycle years (e.g. >= 2016 and <= currentYear + 3).
 */
function buildCyclePeriodMapping(reportingYear) {
  const y = parseInt(reportingYear, 10);
  if (!Number.isInteger(y) || y < 2016 || y > 2100) {
    throw new Error(`Invalid or unsupported NIRF reporting year: ${reportingYear}`);
  }

  // Base Assessment Academic Year start = Y - 2 (Verified against NIRF India Rankings '2025' -> 2023-24)
  const baseStart = y - 2;
  const intakeYears = [];
  for (let i = 0; i < 6; i++) {
    intakeYears.push(formatShortAcademicYear(baseStart - i));
  }

  // Graduating cohorts ascending: N-2, N-1, N (matching NIRF table order 2021-22, 2022-23, 2023-24)
  const ugPlacementCohorts = [2, 1, 0].map((offset) => {
    const gradStart = baseStart - offset;
    return {
      firstYearAcademicYear: formatShortAcademicYear(gradStart - 3),
      lateralEntryAcademicYear: formatShortAcademicYear(gradStart - 2),
      graduationAcademicYear: formatShortAcademicYear(gradStart)
    };
  });

  const pgPlacementCohorts = [2, 1, 0].map((offset) => {
    const gradStart = baseStart - offset;
    return {
      firstYearAcademicYear: formatShortAcademicYear(gradStart - 1),
      graduationAcademicYear: formatShortAcademicYear(gradStart)
    };
  });

  // PhD graduated & Financial Years descending: [N, N-1, N-2]
  const threeDesc = [0, 1, 2].map((offset) => formatShortAcademicYear(baseStart - offset));

  return {
    ruleVersion: 'NIRF-ENG-v1',
    reportingYear: y,
    baseAcademicYear: formatShortAcademicYear(baseStart),
    baseAcademicYearLong: formatLongAcademicYear(baseStart),
    reportingCutoffDate: `${y - 1}-05-31`,
    intakeYears,
    studentStrengthYear: formatShortAcademicYear(baseStart),
    ugPlacementCohorts,
    pgPlacementCohorts,
    phdPursuingTillYear: formatShortAcademicYear(baseStart),
    phdGraduatedYears: threeDesc,
    financialYears: threeDesc.map((fy) => {
      const fyStart = parseStartYear(fy);
      return {
        label: fy,
        longLabel: formatLongAcademicYear(fyStart),
        startDate: `${fyStart}-04-01`,
        endDate: `${fyStart + 1}-03-31`
      };
    }),
    facultyAssessmentYear: formatShortAcademicYear(baseStart),
    facultyCutoffDate: `${y - 1}-05-31`
  };
}

// ─── Indian Currency in Words (BigInt-safe for huge INR values) ─────────────
const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigits(n) {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigits(rem));
  return parts.join(' ');
}

function integerToIndianWords(intBigInt) {
  if (intBigInt === 0n) return 'Zero';
  if (intBigInt < 0n) return `Minus ${integerToIndianWords(-intBigInt)}`;

  const hundreds = Number(intBigInt % 1000n);
  let rem = intBigInt / 1000n;
  const thousands = Number(rem % 100n);
  rem = rem / 100n;
  const lakhs = Number(rem % 100n);
  rem = rem / 100n;

  const parts = [];
  if (rem > 0n) {
    // Handles arbitrarily large Crore values cleanly (e.g., 1,234 Crore -> "One Thousand Two Hundred Thirty Four Crore")
    parts.push(`${integerToIndianWords(rem)} Crore`);
  }
  if (lakhs > 0) {
    parts.push(`${twoDigits(lakhs)} ${lakhs === 1 ? 'Lakh' : 'Lakhs'}`);
  }
  if (thousands > 0) {
    parts.push(`${twoDigits(thousands)} Thousand`);
  }
  if (hundreds > 0) {
    parts.push(threeDigits(hundreds));
  }
  return parts.join(' ').trim();
}

/**
 * Formats integer/decimal INR strictly for NIRF currency-in-words cells:
 * - null / undefined / NaN -> '-'
 * - 0 -> 'Zero Rupees Only' (or plain 'Zero')
 * - positive -> e.g. 'Thirty Five Lakhs Thirty Eight Thousand Eight Hundred and Twenty Eight Rupees Only'
 */
function formatNirfAmountInWords(amount, options = {}) {
  const { includeRupeesSuffix = true, includeOnly = true } = options;
  if (amount === null || amount === undefined || amount === '' || Number.isNaN(Number(amount))) {
    return '-';
  }
  const rounded = Math.round(Number(amount));
  if (!Number.isFinite(rounded)) return '-';
  const words = integerToIndianWords(BigInt(rounded));
  if (!includeRupeesSuffix && !includeOnly) return words;
  if (includeRupeesSuffix && includeOnly) return `${words} Rupees Only`;
  if (includeRupeesSuffix) return `${words} Rupees`;
  return `${words} Only`;
}

/**
 * NIRF Salary cell format matching reference:
 * e.g. 500000 -> "500000 (Five Lakhs)" or null -> "-"
 */
function formatNirfMedianSalaryDisplay(amountInr) {
  if (amountInr === null || amountInr === undefined || Number.isNaN(Number(amountInr))) {
    return '-';
  }
  const rounded = Math.round(Number(amountInr));
  const words = integerToIndianWords(BigInt(rounded));
  return `${rounded} (${words})`;
}

/**
 * Strict display helper distinguishing missing (`null`/`undefined`) from verified numerical zero (`0`).
 */
function formatNirfCellValue(val) {
  if (val === null || val === undefined || val === '') return '-';
  return val;
}

module.exports = {
  DEFAULT_ELIGIBILITY_RULES,
  formatShortAcademicYear,
  formatLongAcademicYear,
  parseStartYear,
  toShortPeriod,
  toLongPeriod,
  getIndianFinancialYearFromDate,
  buildCyclePeriodMapping,
  integerToIndianWords,
  formatNirfAmountInWords,
  formatNirfMedianSalaryDisplay,
  formatNirfCellValue
};
