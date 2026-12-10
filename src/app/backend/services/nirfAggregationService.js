'use strict';

/**
 * NIRF 9-Section Institutional Aggregation Engine
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Strictly extracts from existing IQAC PostgreSQL records institution-wide
 * (across all campuses, schools, departments, and programmes — never restricted by
 * dashboard filters).
 *
 * Core Principles:
 * - Unavailable / unrecorded fields MUST remain `null` (rendered as `-`).
 * - Actual verified zero counts remain `0` (rendered as `0`).
 * - Never copy sample figures or silently coerce `null` into `0`.
 * - Never use `sanctionedAmount` or `contractValueInLakhs` for NIRF actual amount received.
 */

const {
  Campus,
  School,
  Department,
  ProgramLevel,
  Course,
  Student,
  StudentEnrollment,
  Placement,
  SponsoredProject,
  SponsoredResearchInstallment,
  ConsultancyProject,
  Faculty,
  NirfProgramIntake
} = require('../models');
const {
  toShortPeriod,
  parseStartYear,
  getIndianFinancialYearFromDate,
  formatNirfAmountInWords,
  formatNirfMedianSalaryDisplay,
  integerToIndianWords
} = require('./nirfPeriodResolver');

function normalizeText(v) {
  return String(v || '').trim().replace(/\s+/g, ' ');
}

function normalizeUpper(v) {
  return normalizeText(v).toUpperCase();
}

function canonicalizeOrgName(raw) {
  const cleaned = normalizeText(raw)
    .replace(/\([^)]*email:[^)]*\)/ig, '')
    .replace(/[,.;]+$/, '')
    .trim();
  return cleaned.toLowerCase();
}

/**
 * Classifies a student/enrollment/placement into 'UG_4', 'PG_2', 'PHD', or 'OTHER'.
 */
function classifyProgramBucket({ programLevel, course, program, courseCatalogMap }) {
  const lvl = normalizeUpper(programLevel);
  const cStr = normalizeUpper(course || program);

  if (lvl === 'PHD' || lvl === 'DOCTORAL' || cStr.includes('PHD') || cStr.includes('PH.D')) {
    return 'PHD';
  }

  // Exact catalog match first
  if (cStr && courseCatalogMap && courseCatalogMap.has(cStr)) {
    const entry = courseCatalogMap.get(cStr);
    if (entry.bucket) return entry.bucket;
  }

  if (cStr.includes('BARCH') || cStr.includes('B.ARCH')) {
    return 'OTHER_UG_5YR';
  }
  if (cStr.includes('MTECH') || cStr.includes('M.TECH') || cStr.startsWith('MT') || cStr.includes('MARCH') || cStr.includes('M.ARCH') || lvl === 'PG' || lvl === 'POSTGRADUATE') {
    return 'PG_2';
  }
  if (/^\d*BT/.test(cStr) || cStr.includes('BTECH') || cStr.includes('B.TECH') || cStr.includes('B.E') || lvl === 'UG' || lvl === 'UNDERGRADUATE') {
    return 'UG_4';
  }
  return 'UNKNOWN';
}

function isLateralEntryRecord(student, enrollment) {
  const courses = [enrollment?.course, enrollment?.program, student?.course].filter(Boolean).map(normalizeUpper);
  if (courses.some((c) => c.endsWith('-LE') || c.includes('LATERAL'))) return true;
  const cf = { ...(student?.customFields || {}), ...(enrollment?.customFields || {}) };
  if (cf.isLateralEntry === true || String(cf.admissionType || '').toLowerCase().includes('lateral')) {
    return true;
  }
  return false;
}

function computeMedian(sortedNums) {
  if (!Array.isArray(sortedNums) || sortedNums.length === 0) return null;
  const n = sortedNums.length;
  const mid = Math.floor(n / 2);
  if (n % 2 !== 0) return sortedNums[mid];
  return (sortedNums[mid - 1] + sortedNums[mid]) / 2;
}

function normalizePackageToInr(rawPkg) {
  if (rawPkg === null || rawPkg === undefined || rawPkg === '') return null;
  const num = Number(rawPkg);
  if (Number.isNaN(num) || num <= 0) return null;
  // In IQAC DB, Placement.package is stored in LPA (e.g. 6.00 -> ₹6,00,000), unless > 50,000 (already INR)
  return num > 50000 ? Math.round(num) : Math.round(num * 100000);
}

function isFacultyEligible(facRow, rules, periodMapping) {
  const cutoff = rules.facultyCutoffDate || periodMapping.facultyCutoffDate || periodMapping.reportingCutoffDate;
  const reqStatuses = Array.isArray(rules.facultyRequiredStatus) && rules.facultyRequiredStatus.length > 0
    ? rules.facultyRequiredStatus.map((s) => String(s).trim().toLowerCase())
    : ['active'];
  const excludeDesignations = Array.isArray(rules.facultyExcludeDesignations)
    ? rules.facultyExcludeDesignations.map((d) => String(d).trim().toLowerCase())
    : [];
  const minMonths = Number(rules.facultyMinServiceMonths || 0);

  const st = String(facRow.status || 'Active').trim().toLowerCase();
  if (!reqStatuses.includes(st)) {
    return { eligible: false, reason: 'status' };
  }

  const desig = String(facRow.designation || '').trim().toLowerCase();
  if (excludeDesignations.includes(desig)) {
    return { eligible: false, reason: 'designation' };
  }

  if (cutoff && facRow.dateOfJoining) {
    const doj = String(facRow.dateOfJoining).slice(0, 10);
    if (doj > cutoff) {
      return { eligible: false, reason: 'afterCutoff' };
    }
    if (minMonths > 0) {
      const dojDate = new Date(`${doj}T00:00:00Z`);
      const cutDate = new Date(`${cutoff}T00:00:00Z`);
      const monthsServed = ((cutDate.getUTCFullYear() - dojDate.getUTCFullYear()) * 12) +
        (cutDate.getUTCMonth() - dojDate.getUTCMonth());
      if (monthsServed < minMonths) {
        return { eligible: false, reason: 'minService' };
      }
    }
  }

  if (rules.requireRegularAssociationType) {
    const assoc = String(facRow.customFields?.associationType || '').trim().toLowerCase();
    if (!assoc || assoc !== 'regular') {
      return { eligible: false, reason: 'associationType' };
    }
  }

  return { eligible: true };
}

/**
 * Generates full institution-wide raw NIRF 9-section aggregation + provenance.
 */
async function aggregateNirfSections({ cycleConfig }) {
  const periodMapping = cycleConfig.periodMapping;
  const rules = cycleConfig.eligibilityRules || {};
  const homeStateUpper = normalizeUpper(cycleConfig.homeState || rules.homeState || 'Karnataka');
  const reportingCutoffDate = cycleConfig.reportingCutoffDate || periodMapping.reportingCutoffDate || null;

  // Fetch institutional reference tables cleanly
  const [
    campuses,
    schools,
    departments,
    programLevels,
    courses,
    intakeRows,
    students,
    enrollments,
    placements,
    sponsoredProjects,
    installments,
    consultancyProjects,
    facultyRows
  ] = await Promise.all([
    Campus.findAll({ raw: true }),
    School.findAll({ raw: true }),
    Department.findAll({ raw: true }),
    ProgramLevel.findAll({ raw: true }),
    Course.findAll({ raw: true }),
    NirfProgramIntake.findAll({ raw: true }),
    Student.findAll({
      attributes: [
        'id', 'registerNumber', 'name', 'gender', 'course', 'department',
        'programLevel', 'academicYear', 'batch', 'admissionDate', 'status',
        'nationality', 'caste', 'permanentState', 'permanentCountry', 'customFields'
      ],
      raw: true
    }),
    StudentEnrollment.findAll({
      attributes: [
        'id', 'studentId', 'registerNumber', 'academicYear', 'department',
        'program', 'course', 'batch', 'programLevel', 'status', 'yearOfStudy', 'customFields'
      ],
      raw: true
    }),
    Placement.findAll({
      attributes: [
        'id', 'studentName', 'studentId', 'department', 'course',
        'batch', 'academicYear', 'package', 'monthlyStipend', 'placementType',
        'placementDate', 'customFields'
      ],
      raw: true
    }),
    SponsoredProject.findAll({
      attributes: [
        'id', 'title', 'fundingAgency', 'agencyType', 'sanctionDate',
        'startDate', 'sanctionedAmount', 'amountReceived', 'academicYear', 'approvalStatus'
      ],
      raw: true
    }),
    SponsoredResearchInstallment.findAll({
      attributes: ['id', 'projectId', 'paymentDate', 'amount'],
      raw: true
    }),
    ConsultancyProject.findAll({
      attributes: [
        'id', 'projectName', 'sponsoringAgency', 'agencyName', 'year',
        'consultancyStartYear', 'startDate', 'actualCompletionDate',
        'contractValueInLakhs', 'revenueInLakhs', 'amountReceivedInLakhs',
        'status', 'projectStatus'
      ],
      raw: true
    }),
    Faculty.findAll({
      attributes: [
        'id', 'employeeId', 'name', 'designation', 'department',
        'academicYear', 'gender', 'dateOfJoining', 'qualificationLevel',
        'highestQualification', 'cuExpYears', 'status', 'customFields', 'createdAt'
      ],
      raw: true
    })
  ]);

  // Lookup maps
  const levelById = new Map(programLevels.map((pl) => [pl.id, pl.code]));
  const courseCatalogMap = new Map();
  let activeUg4CourseCount = 0;
  let activePg2CourseCount = 0;
  courses.forEach((c) => {
    const lvlCode = levelById.get(c.programLevelId) || '';
    const durStr = normalizeText(c.duration).toLowerCase();
    const codeU = normalizeUpper(c.code);
    let bucket = 'UNKNOWN';
    if (lvlCode === 'PHD') bucket = 'PHD';
    else if (lvlCode === 'PG' || durStr.includes('2 year')) {
      bucket = 'PG_2';
      if (c.status === 'Active') activePg2CourseCount += 1;
    } else if (lvlCode === 'UG') {
      if (durStr.includes('5 year') || codeU === 'BARCH') bucket = 'OTHER_UG_5YR';
      else {
        bucket = 'UG_4';
        if (c.status === 'Active' && !codeU.endsWith('-LE')) activeUg4CourseCount += 1;
      }
    }
    courseCatalogMap.set(codeU, { ...c, lvlCode, bucket });
  });

  const studentByReg = new Map();
  const studentById = new Map();
  students.forEach((s) => {
    if (s.id) studentById.set(s.id, s);
    const reg = normalizeUpper(s.registerNumber);
    if (reg) studentByReg.set(reg, s);
  });

  // ── SECTION 1: SANCTIONED (APPROVED) INTAKE ───────────────────────────────
  const intakeMap = new Map();
  intakeRows.forEach((row) => {
    const sy = toShortPeriod(row.academicYear);
    if (!sy) return;
    const key = `${row.programCategory}|${sy}`;
    if (row.sanctionedIntake !== null && row.sanctionedIntake !== undefined) {
      intakeMap.set(key, (intakeMap.get(key) || 0) + Number(row.sanctionedIntake));
    }
  });

  const intakeYears = periodMapping.intakeYears;
  const sectionedIntakeRows = [
    {
      rowKey: 'UG_4',
      programLabel: 'UG [4 Years Program(s)]',
      valuesByYear: Object.fromEntries(
        intakeYears.map((yr) => [yr, intakeMap.has(`UG_4|${yr}`) ? intakeMap.get(`UG_4|${yr}`) : null])
      )
    },
    {
      rowKey: 'PG_2',
      programLabel: 'PG [2 Year Program(s)]',
      valuesByYear: Object.fromEntries(
        intakeYears.map((yr) => [yr, intakeMap.has(`PG_2|${yr}`) ? intakeMap.get(`PG_2|${yr}`) : null])
      )
    }
  ];

  // Build map of studentId/regNo -> placement course fallback if enrollment.course is null
  const placementCourseByReg = new Map();
  placements.forEach((p) => {
    const reg = normalizeUpper(p.studentId);
    const sy = toShortPeriod(p.academicYear || p.batch);
    if (reg && p.course) {
      placementCourseByReg.set(`${reg}|${sy || ''}`, p.course);
      if (!placementCourseByReg.has(reg)) placementCourseByReg.set(reg, p.course);
    }
  });

  // ── SECTION 2: TOTAL ACTUAL STUDENT STRENGTH ──────────────────────────────
  const baseAy = periodMapping.studentStrengthYear;
  const enrollmentsInBaseAy = enrollments.filter((e) => toShortPeriod(e.academicYear) === baseAy);

  // Deduplicate strictly by Register Number (apply cutoff date on admissionDate if recorded)
  const dedupStrengthByBucket = { UG_4: new Map(), PG_2: new Map() };
  let skippedByCutoff = 0;

  enrollmentsInBaseAy.forEach((enr) => {
    const stText = String(enr.status || 'Active').trim().toLowerCase();
    if (stText === 'dropped' || stText === 'cancelled' || stText === 'withdrawn') return;

    const stu = studentById.get(enr.studentId) || studentByReg.get(normalizeUpper(enr.registerNumber));
    const regNo = normalizeUpper(enr.registerNumber || stu?.registerNumber);
    if (!regNo) return;

    if (reportingCutoffDate && stu?.admissionDate) {
      const admDate = String(stu.admissionDate).slice(0, 10);
      if (admDate > reportingCutoffDate) {
        skippedByCutoff += 1;
        return;
      }
    }

    const fallbackCourse = placementCourseByReg.get(`${regNo}|${baseAy}`) || placementCourseByReg.get(regNo);
    const bucket = classifyProgramBucket({
      programLevel: enr.programLevel || stu?.programLevel,
      course: enr.course || stu?.course || fallbackCourse,
      program: enr.program,
      courseCatalogMap
    });

    if (bucket === 'UG_4' || bucket === 'PG_2') {
      if (!dedupStrengthByBucket[bucket].has(regNo)) {
        dedupStrengthByBucket[bucket].set(regNo, { enr, stu });
      }
    }
  });

  function computeStrengthRow(rowKey, programLabel, activeCourseCount) {
    const map = dedupStrengthByBucket[rowKey];
    const records = Array.from(map.values());
    const totalStudents = records.length;

    // If base AY has 0 rows AND 0 total enrollments in that AY for this level, check if historical enrollments weren't recorded vs verified 0
    if (totalStudents === 0) {
      const anyEnrollmentsForAy = enrollmentsInBaseAy.length > 0;
      return {
        rowKey,
        programLabel,
        maleStudents: anyEnrollmentsForAy ? 0 : null,
        femaleStudents: anyEnrollmentsForAy ? 0 : null,
        totalStudents: anyEnrollmentsForAy ? 0 : null,
        withinState: anyEnrollmentsForAy ? 0 : null,
        outsideState: anyEnrollmentsForAy ? 0 : null,
        outsideCountry: anyEnrollmentsForAy ? 0 : null,
        economicallyBackward: null,
        sociallyChallenged: anyEnrollmentsForAy ? 0 : null,
        reimbursementStateCentral: null,
        reimbursementInstitution: null,
        reimbursementPrivate: null,
        reimbursementNone: null,
        _meta: {
          activeCourseCount,
          recordedDomicileCount: 0,
          recordedCasteCount: 0,
          recordedReimbursementCount: 0,
          recordedEwsCount: 0,
          otherGenderCount: 0
        }
      };
    }

    let male = 0;
    let female = 0;
    let otherGender = 0;
    let withinState = 0;
    let outsideState = 0;
    let outsideCountry = 0;
    let recordedDomicileCount = 0;
    let economicallyBackward = 0;
    let recordedEwsCount = 0;
    let sociallyChallenged = 0;
    let recordedCasteCount = 0;
    let reimbStateCentral = 0;
    let reimbInstitution = 0;
    let reimbPrivate = 0;
    let reimbNone = 0;
    let recordedReimbursementCount = 0;

    records.forEach(({ stu, enr }) => {
      const g = normalizeUpper(stu?.gender);
      if (g === 'MALE' || g === 'M') male += 1;
      else if (g === 'FEMALE' || g === 'F') female += 1;
      else otherGender += 1;

      const country = normalizeUpper(stu?.permanentCountry);
      const nat = normalizeUpper(stu?.nationality);
      const st = normalizeUpper(stu?.permanentState);

      const isForeign = (country && country !== 'INDIA') || (!country && nat && nat !== 'INDIAN' && nat !== 'INDIA');
      if (isForeign) {
        outsideCountry += 1;
        recordedDomicileCount += 1;
      } else if (st) {
        recordedDomicileCount += 1;
        if (st === homeStateUpper || st.includes(homeStateUpper)) {
          withinState += 1;
        } else {
          outsideState += 1;
        }
      }

      const cf = { ...(stu?.customFields || {}), ...(enr?.customFields || {}) };
      if (cf.economicallyBackward !== undefined && cf.economicallyBackward !== null) {
        recordedEwsCount += 1;
        if (cf.economicallyBackward === true || String(cf.economicallyBackward).toLowerCase() === 'yes') {
          economicallyBackward += 1;
        }
      }

      const caste = normalizeUpper(stu?.caste);
      if (caste) {
        recordedCasteCount += 1;
        if (['SC', 'ST', 'OBC', 'SC/ST', 'OBC-NCL'].includes(caste)) {
          sociallyChallenged += 1;
        }
      }

      const reimb = String(cf.tuitionFeeReimbursement || '').trim().toLowerCase();
      if (reimb) {
        recordedReimbursementCount += 1;
        if (reimb.includes('state') || reimb.includes('central') || reimb.includes('govt') || reimb.includes('government')) {
          reimbStateCentral += 1;
        } else if (reimb.includes('institution') || reimb.includes('university')) {
          reimbInstitution += 1;
        } else if (reimb.includes('private')) {
          reimbPrivate += 1;
        } else if (reimb === 'none' || reimb === 'no') {
          reimbNone += 1;
        }
      }
    });

    return {
      rowKey,
      programLabel,
      maleStudents: (male + female + otherGender > 0) ? male : null,
      femaleStudents: (male + female + otherGender > 0) ? female : null,
      totalStudents,
      withinState: recordedDomicileCount > 0 ? withinState : null,
      outsideState: recordedDomicileCount > 0 ? outsideState : null,
      outsideCountry: recordedDomicileCount > 0 ? outsideCountry : null,
      economicallyBackward: recordedEwsCount > 0 ? economicallyBackward : null,
      sociallyChallenged: recordedCasteCount > 0 ? sociallyChallenged : null,
      reimbursementStateCentral: recordedReimbursementCount > 0 ? reimbStateCentral : null,
      reimbursementInstitution: recordedReimbursementCount > 0 ? reimbInstitution : null,
      reimbursementPrivate: recordedReimbursementCount > 0 ? reimbPrivate : null,
      reimbursementNone: recordedReimbursementCount > 0 ? reimbNone : null,
      _meta: {
        activeCourseCount,
        recordedDomicileCount,
        recordedCasteCount,
        recordedReimbursementCount,
        recordedEwsCount,
        otherGenderCount: otherGender
      }
    };
  }

  const strengthRows = [
    computeStrengthRow('UG_4', 'UG [4 Years Program(s)]', activeUg4CourseCount),
    computeStrengthRow('PG_2', 'PG [2 Year Program(s)]', activePg2CourseCount)
  ];

  // ── SECTION 4 & 5: UG & PG PLACEMENT AND HIGHER STUDIES ───────────────────
  function buildPlacementSectionRows(cohorts, targetBucket) {
    return cohorts.map((cohort) => {
      const gradAy = cohort.graduationAcademicYear;
      const intakeVal = intakeMap.has(`${targetBucket}|${cohort.firstYearAcademicYear}`)
        ? intakeMap.get(`${targetBucket}|${cohort.firstYearAcademicYear}`)
        : null;

      // Admitted cohort tracking (1st-year admission cohort if enrollments/students record batch starting in cohort.firstYearAcademicYear)
      const firstYrStart = parseStartYear(cohort.firstYearAcademicYear);
      const firstYrMatches = new Set();
      const leMatches = new Set();
      const gradMatches = new Set();

      enrollments.forEach((enr) => {
        const stu = studentById.get(enr.studentId) || studentByReg.get(normalizeUpper(enr.registerNumber));
        const reg = normalizeUpper(enr.registerNumber || stu?.registerNumber);
        if (!reg) return;
        const bucket = classifyProgramBucket({
          programLevel: enr.programLevel || stu?.programLevel,
          course: enr.course || stu?.course,
          program: enr.program,
          courseCatalogMap
        });
        if (bucket !== targetBucket) return;

        const enrAy = toShortPeriod(enr.academicYear);
        const batchStart = parseStartYear(enr.batch || stu?.batch);
        const admAy = stu?.admissionDate ? toShortPeriod(`${new Date(stu.admissionDate).getUTCFullYear()}-${new Date(stu.admissionDate).getUTCFullYear() + 1}`) : null;

        if (enrAy === cohort.firstYearAcademicYear && !isLateralEntryRecord(stu, enr) && (String(enr.yearOfStudy || '').includes('1') || batchStart === firstYrStart || enr.isFirstYearSH)) {
          firstYrMatches.add(reg);
        }
        if (targetBucket === 'UG_4' && enrAy === cohort.lateralEntryAcademicYear && isLateralEntryRecord(stu, enr)) {
          leMatches.add(reg);
        }
        if (enrAy === gradAy && String(enr.status || '').trim().toLowerCase() === 'graduated') {
          gradMatches.add(reg);
        }
      });

      // Verified Placements in gradAy (strictly placementType === 'placement', never internships)
      const placementMap = new Map();
      const higherStudiesSet = new Set();
      let higherStudiesRecorded = false;

      placements.forEach((p) => {
        if (String(p.placementType || 'placement').trim().toLowerCase() !== 'placement') return;
        const pAy = toShortPeriod(p.academicYear || p.batch);
        if (pAy !== gradAy) return;

        const stu = studentByReg.get(normalizeUpper(p.studentId));
        const bucket = classifyProgramBucket({
          programLevel: stu?.programLevel,
          course: p.course || stu?.course,
          program: null,
          courseCatalogMap
        });
        if (bucket !== targetBucket) return;

        const key = normalizeUpper(p.studentId || p.studentName);
        if (!key) return;
        const inrPkg = normalizePackageToInr(p.package);
        const prev = placementMap.get(key);
        if (!prev || (inrPkg !== null && (prev.packageInr === null || inrPkg > prev.packageInr))) {
          placementMap.set(key, { packageInr: inrPkg });
        }

        if (p.customFields?.higherStudies === true || p.customFields?.selectedForHigherStudies === true) {
          higherStudiesRecorded = true;
          higherStudiesSet.add(key);
        }
      });

      const placedCount = placementMap.size;
      const validSalaries = Array.from(placementMap.values())
        .map((x) => x.packageInr)
        .filter((x) => x !== null && x > 0)
        .sort((a, b) => a - b);
      const medianSalaryInr = validSalaries.length > 0 ? Math.round(computeMedian(validSalaries)) : null;

      return {
        rowKey: gradAy,
        firstYearAcademicYear: cohort.firstYearAcademicYear,
        firstYearIntake: intakeVal,
        firstYearAdmitted: firstYrMatches.size > 0 ? firstYrMatches.size : null,
        ...(targetBucket === 'UG_4'
          ? {
              lateralEntryAcademicYear: cohort.lateralEntryAcademicYear,
              lateralEntryAdmitted: leMatches.size > 0 ? leMatches.size : null
            }
          : {}),
        graduationAcademicYear: gradAy,
        graduatedMinTime: gradMatches.size > 0 ? gradMatches.size : null,
        studentsPlaced: placedCount > 0 ? placedCount : (enrollments.some((e) => toShortPeriod(e.academicYear) === gradAy) ? 0 : null),
        medianSalaryInr,
        medianSalaryWords: medianSalaryInr !== null ? integerToIndianWords(BigInt(medianSalaryInr)) : '-',
        medianSalaryDisplay: formatNirfMedianSalaryDisplay(medianSalaryInr),
        higherStudiesSelected: higherStudiesRecorded ? higherStudiesSet.size : null,
        _meta: {
          validSalarySampleSize: validSalaries.length
        }
      };
    });
  }

  const ugPlacementRows = buildPlacementSectionRows(periodMapping.ugPlacementCohorts, 'UG_4');
  const pgPlacementRows = buildPlacementSectionRows(periodMapping.pgPlacementCohorts, 'PG_2');

  // ── SECTION 6: PH.D STUDENT DETAILS ────────────────────────────────────────
  const phdStudents = students.filter((s) =>
    classifyProgramBucket({ programLevel: s.programLevel, course: s.course, program: null, courseCatalogMap }) === 'PHD'
  );
  const phdEnrollments = enrollments.filter((e) =>
    classifyProgramBucket({ programLevel: e.programLevel, course: e.course, program: e.program, courseCatalogMap }) === 'PHD'
  );

  const phdModeTracked = phdStudents.some((s) => s.customFields?.phdMode || s.customFields?.enrollmentMode) ||
    phdEnrollments.some((e) => e.customFields?.phdMode || e.customFields?.enrollmentMode);

  let phdPursuingFullTime = null;
  let phdPursuingPartTime = null;
  let phdPursuingTotal = null;
  if (phdModeTracked && (phdStudents.length > 0 || phdEnrollments.length > 0)) {
    const pursuingRegs = { FT: new Set(), PT: new Set(), ALL: new Set() };
    phdStudents.forEach((s) => {
      if (String(s.status || '').toLowerCase() === 'graduated') return;
      const reg = normalizeUpper(s.registerNumber);
      if (!reg) return;
      pursuingRegs.ALL.add(reg);
      const mode = String(s.customFields?.phdMode || s.customFields?.enrollmentMode || '').toLowerCase();
      if (mode.includes('full')) pursuingRegs.FT.add(reg);
      else if (mode.includes('part')) pursuingRegs.PT.add(reg);
    });
    phdPursuingFullTime = pursuingRegs.FT.size;
    phdPursuingPartTime = pursuingRegs.PT.size;
    phdPursuingTotal = pursuingRegs.FT.size + pursuingRegs.PT.size;
  }

  const phdGraduatedYears = periodMapping.phdGraduatedYears;
  const phdGraduatedRows = [
    {
      rowKey: 'FULL_TIME',
      modeLabel: 'Full Time',
      valuesByYear: Object.fromEntries(phdGraduatedYears.map((yr) => [yr, null]))
    },
    {
      rowKey: 'PART_TIME',
      modeLabel: 'Part Time',
      valuesByYear: Object.fromEntries(phdGraduatedYears.map((yr) => [yr, null]))
    }
  ];

  // If graduationYear + phdMode are tracked in customFields, populate counts; otherwise stays null -> '-'
  const phdGradTracked = phdStudents.some((s) =>
    String(s.status || '').toLowerCase() === 'graduated' && s.customFields?.graduationYear && (s.customFields?.phdMode || s.customFields?.enrollmentMode)
  );
  if (phdGradTracked) {
    const ftMap = Object.fromEntries(phdGraduatedYears.map((y) => [y, 0]));
    const ptMap = Object.fromEntries(phdGraduatedYears.map((y) => [y, 0]));
    phdStudents.forEach((s) => {
      if (String(s.status || '').toLowerCase() !== 'graduated') return;
      const gy = toShortPeriod(s.customFields?.graduationYear);
      if (!gy || ftMap[gy] === undefined) return;
      const mode = String(s.customFields?.phdMode || s.customFields?.enrollmentMode || '').toLowerCase();
      if (mode.includes('full')) ftMap[gy] += 1;
      else if (mode.includes('part')) ptMap[gy] += 1;
    });
    phdGraduatedRows[0].valuesByYear = ftMap;
    phdGraduatedRows[1].valuesByYear = ptMap;
  }

  // ── SECTION 7: SPONSORED RESEARCH DETAILS (3 Financial Years Apr 1 - Mar 31) ─
  const fyLabels = periodMapping.financialYears.map((f) => f.label);
  const fySet = new Set(fyLabels);

  const installmentsByProjectAndFy = new Map();
  const installmentsByFy = Object.fromEntries(fyLabels.map((fy) => [fy, []]));
  installments.forEach((inst) => {
    const fy = getIndianFinancialYearFromDate(inst.paymentDate);
    if (!fy || !fySet.has(fy)) return;
    const amt = Number(inst.amount);
    if (Number.isNaN(amt)) return;
    installmentsByFy[fy].push({ projectId: inst.projectId, amount: amt });
    const prev = installmentsByProjectAndFy.get(`${inst.projectId}|${fy}`) || 0;
    installmentsByProjectAndFy.set(`${inst.projectId}|${fy}`, prev + amt);
  });

  const spBuckets = Object.fromEntries(fyLabels.map((fy) => [fy, {
    projectIds: new Set(),
    agencies: new Set(),
    sanctionedReferenceInr: 0,
    explicitReceivedCount: 0,
    missingReceivedCount: 0,
    installmentProjectCount: 0,
    dateDerivedCount: 0,
    ayFallbackCount: 0,
    amountReceivedInrSum: 0
  }]));

  const allowedSpStatuses = Array.isArray(rules.approvedSponsoredStatuses)
    ? rules.approvedSponsoredStatuses.map((s) => String(s).toLowerCase())
    : ['approved'];

  sponsoredProjects.forEach((sp) => {
    const aType = String(sp.agencyType || '').toLowerCase();
    if (rules.excludeInternalSeedMoneyFromSponsored !== false && (aType.includes('seed') || aType.includes('internal') || aType.includes('university'))) {
      return;
    }
    const appStatus = String(sp.approvalStatus || 'approved').toLowerCase();
    if (!allowedSpStatuses.includes(appStatus)) return;

    let fy = getIndianFinancialYearFromDate(sp.sanctionDate || sp.startDate);
    let derivedBy = 'date';
    if (!fy) {
      fy = toShortPeriod(sp.academicYear);
      derivedBy = 'academicYearFallback';
    }
    if (!fy || !fySet.has(fy)) return;

    const bucket = spBuckets[fy];
    bucket.projectIds.add(sp.id);
    if (derivedBy === 'date') bucket.dateDerivedCount += 1;
    else bucket.ayFallbackCount += 1;

    const agencyNorm = canonicalizeOrgName(sp.fundingAgency);
    if (agencyNorm) bucket.agencies.add(agencyNorm);

    if (sp.sanctionedAmount !== null && sp.sanctionedAmount !== undefined && !Number.isNaN(Number(sp.sanctionedAmount))) {
      bucket.sanctionedReferenceInr += Number(sp.sanctionedAmount);
    }

    const instKey = `${sp.id}|${fy}`;
    if (installmentsByProjectAndFy.has(instKey)) {
      bucket.installmentProjectCount += 1;
      bucket.amountReceivedInrSum += installmentsByProjectAndFy.get(instKey);
    } else if (sp.amountReceived !== null && sp.amountReceived !== undefined && sp.amountReceived !== '') {
      const rec = Number(sp.amountReceived);
      if (!Number.isNaN(rec)) {
        bucket.explicitReceivedCount += 1;
        bucket.amountReceivedInrSum += rec;
      } else {
        bucket.missingReceivedCount += 1;
      }
    } else {
      bucket.missingReceivedCount += 1;
    }
  });

  // Also include installments belonging to older sanctioned projects that received payment in this FY
  fyLabels.forEach((fy) => {
    const bucket = spBuckets[fy];
    installmentsByFy[fy].forEach((inst) => {
      if (!bucket.projectIds.has(inst.projectId)) {
        bucket.projectIds.add(inst.projectId);
        bucket.amountReceivedInrSum += inst.amount;
        bucket.installmentProjectCount += 1;
      }
    });
  });

  const sponsoredResearchColumns = Object.fromEntries(fyLabels.map((fy) => {
    const b = spBuckets[fy];
    const totalProjects = b.projectIds.size;
    const totalAgencies = b.agencies.size;
    const hasRecordedReceipts = (b.installmentProjectCount + b.explicitReceivedCount) > 0;

    let totalAmountReceivedInr = null;
    if (totalProjects === 0) {
      totalAmountReceivedInr = 0;
    } else if (hasRecordedReceipts) {
      totalAmountReceivedInr = Math.round(b.amountReceivedInrSum);
    }

    return [fy, {
      financialYear: fy,
      totalProjects,
      totalFundingAgencies: totalProjects === 0 ? 0 : totalAgencies,
      totalAmountReceivedInr,
      amountReceivedInWords: formatNirfAmountInWords(totalAmountReceivedInr),
      _meta: {
        sanctionedReferenceInr: Math.round(b.sanctionedReferenceInr),
        recordedReceiptsCount: b.installmentProjectCount + b.explicitReceivedCount,
        missingReceivedCount: b.missingReceivedCount,
        ayFallbackCount: b.ayFallbackCount
      }
    }];
  }));

  // ── SECTION 8: CONSULTANCY PROJECT DETAILS (3 Financial Years Apr 1 - Mar 31) ─
  const consBuckets = Object.fromEntries(fyLabels.map((fy) => [fy, {
    projectIds: new Set(),
    clients: new Set(),
    recordedReceivedCount: 0,
    missingReceivedCount: 0,
    amountReceivedInrSum: 0,
    recognizedRevenueReferenceInr: 0,
    ayFallbackCount: 0
  }]));

  consultancyProjects.forEach((cp) => {
    const st = cp.status ? String(cp.status).toLowerCase() : null;
    if (st === 'draft' || st === 'rejected') return;

    let fy = getIndianFinancialYearFromDate(cp.actualCompletionDate || cp.startDate);
    let derivedBy = 'date';
    if (!fy) {
      fy = toShortPeriod(cp.year) || (cp.consultancyStartYear ? toShortPeriod(`${cp.consultancyStartYear - 1}-${cp.consultancyStartYear}`) : null);
      derivedBy = 'yearFallback';
    }
    if (!fy || !fySet.has(fy)) return;

    const bucket = consBuckets[fy];
    bucket.projectIds.add(cp.id);
    if (derivedBy === 'date') { /* ok */ } else bucket.ayFallbackCount += 1;

    const clientNorm = canonicalizeOrgName(cp.agencyName || cp.sponsoringAgency);
    if (clientNorm) bucket.clients.add(clientNorm);

    if (cp.revenueInLakhs !== null && cp.revenueInLakhs !== undefined && !Number.isNaN(Number(cp.revenueInLakhs))) {
      bucket.recognizedRevenueReferenceInr += Math.round(Number(cp.revenueInLakhs) * 100000);
    }

    if (cp.amountReceivedInLakhs !== null && cp.amountReceivedInLakhs !== undefined && cp.amountReceivedInLakhs !== '') {
      const recL = Number(cp.amountReceivedInLakhs);
      if (!Number.isNaN(recL)) {
        bucket.recordedReceivedCount += 1;
        bucket.amountReceivedInrSum += Math.round(recL * 100000);
      } else {
        bucket.missingReceivedCount += 1;
      }
    } else {
      bucket.missingReceivedCount += 1;
    }
  });

  const consultancyColumns = Object.fromEntries(fyLabels.map((fy) => {
    const b = consBuckets[fy];
    const totalProjects = b.projectIds.size;
    const totalClients = b.clients.size;

    let totalAmountReceivedInr = null;
    if (totalProjects === 0) {
      totalAmountReceivedInr = 0;
    } else if (b.recordedReceivedCount > 0) {
      totalAmountReceivedInr = Math.round(b.amountReceivedInrSum);
    }

    return [fy, {
      financialYear: fy,
      totalProjects,
      totalClientOrganizations: totalProjects === 0 ? 0 : totalClients,
      totalAmountReceivedInr,
      amountReceivedInWords: formatNirfAmountInWords(totalAmountReceivedInr),
      _meta: {
        recordedReceiptsCount: b.recordedReceivedCount,
        missingReceivedCount: b.missingReceivedCount,
        recognizedRevenueReferenceInr: Math.round(b.recognizedRevenueReferenceInr),
        ayFallbackCount: b.ayFallbackCount
      }
    }];
  }));

  // ── SECTION 9: FACULTY DETAILS ─────────────────────────────────────────────
  const facAssessmentAy = periodMapping.facultyAssessmentYear;
  const facRowsForAy = facultyRows.filter((f) => toShortPeriod(f.academicYear) === facAssessmentAy);

  let facultyResolutionMode = 'academicYearRoster';
  let candidateFacultyRows = facRowsForAy;

  // If no explicit academicYear snapshot exists for `facAssessmentAy` (e.g. NIRF 2025 AY 2023-24 when faculties table begins 2024-25),
  // deduplicate across active institutional faculty history & apply configurable dateOfJoining cutoff rule
  if (candidateFacultyRows.length === 0 && facultyRows.length > 0) {
    facultyResolutionMode = 'dateOfJoiningCutoffHistory';
    candidateFacultyRows = facultyRows;
  }

  // Deduplicate by normalized employeeId keeping earliest/latest clean record
  const uniqueFacByEmp = new Map();
  candidateFacultyRows.forEach((f) => {
    const empId = normalizeUpper(f.employeeId);
    if (!empId) return;
    if (!uniqueFacByEmp.has(empId)) {
      uniqueFacByEmp.set(empId, f);
    }
  });

  let eligibleFacultyCount = 0;
  let excludedByStatus = 0;
  let excludedByDesignation = 0;
  let excludedByCutoff = 0;
  let excludedByMinService = 0;
  let excludedByAssociation = 0;
  let phdQualifiedFaculty = 0;

  uniqueFacByEmp.forEach((fac) => {
    const check = isFacultyEligible(fac, rules, periodMapping);
    if (!check.eligible) {
      if (check.reason === 'status') excludedByStatus += 1;
      else if (check.reason === 'designation') excludedByDesignation += 1;
      else if (check.reason === 'afterCutoff') excludedByCutoff += 1;
      else if (check.reason === 'minService') excludedByMinService += 1;
      else if (check.reason === 'associationType') excludedByAssociation += 1;
      return;
    }
    eligibleFacultyCount += 1;
    const qual = `${fac.qualificationLevel || ''} ${fac.highestQualification || ''}`.toUpperCase();
    if (qual.includes('PHD') || qual.includes('PH.D') || qual.includes('DOCTOR')) {
      phdQualifiedFaculty += 1;
    }
  });

  const sections = {
    sanctionedIntake: {
      sectionNumber: 1,
      key: 'sanctionedIntake',
      title: 'Sanctioned (Approved) Intake',
      years: intakeYears,
      rows: sectionedIntakeRows
    },
    studentStrength: {
      sectionNumber: 2,
      key: 'studentStrength',
      title: 'Total Actual Student Strength (Program(s) Offered by your Institution)',
      academicYear: baseAy,
      rows: strengthRows
    },
    placementHeading: {
      sectionNumber: 3,
      key: 'placementHeading',
      title: 'Placement & Higher Studies',
      isParentHeadingOnly: true,
      note: 'Parent section encompassing UG [4 Years Program(s)] and PG [2 Years Program(s)] cohort outcomes below.'
    },
    ugPlacement: {
      sectionNumber: 4,
      key: 'ugPlacement',
      title: 'UG [4 Years Program(s)]: Placement & higher studies for previous 3 years',
      rows: ugPlacementRows
    },
    pgPlacement: {
      sectionNumber: 5,
      key: 'pgPlacement',
      title: 'PG [2 Years Program(s)]: Placement & higher studies for previous 3 years',
      rows: pgPlacementRows
    },
    phdDetails: {
      sectionNumber: 6,
      key: 'phdDetails',
      title: 'Ph.D Student Details',
      pursuingTillYear: periodMapping.phdPursuingTillYear,
      pursuing: {
        fullTime: phdPursuingFullTime,
        partTime: phdPursuingPartTime,
        totalStudents: phdPursuingTotal
      },
      graduatedYears: phdGraduatedYears,
      graduatedRows: phdGraduatedRows
    },
    sponsoredResearch: {
      sectionNumber: 7,
      key: 'sponsoredResearch',
      title: 'Sponsored Research Details',
      financialYears: fyLabels,
      byFinancialYear: sponsoredResearchColumns
    },
    consultancyProjects: {
      sectionNumber: 8,
      key: 'consultancyProjects',
      title: 'Consultancy Project Details',
      financialYears: fyLabels,
      byFinancialYear: consultancyColumns
    },
    facultyDetails: {
      sectionNumber: 9,
      key: 'facultyDetails',
      title: 'Faculty Details',
      assessmentYear: facAssessmentAy,
      numberOfFacultyEntered: uniqueFacByEmp.size > 0 ? eligibleFacultyCount : null,
      _meta: {
        resolutionMode: facultyResolutionMode,
        totalUniqueCandidates: uniqueFacByEmp.size,
        eligibleFacultyCount,
        phdQualifiedFaculty,
        excludedByStatus,
        excludedByDesignation,
        excludedByCutoff,
        excludedByMinService,
        excludedByAssociation
      }
    }
  };

  const dataProvenance = {
    extractedAt: new Date().toISOString(),
    scope: 'Institution-wide',
    campusCount: campuses.length,
    schoolCount: schools.length,
    departmentCount: departments.length,
    courseCount: courses.length,
    totalStudentRowsScanned: students.length,
    totalEnrollmentRowsScanned: enrollments.length,
    baseAyEnrollmentRows: enrollmentsInBaseAy.length,
    skippedByCutoff,
    totalPlacementRowsScanned: placements.length,
    totalSponsoredRowsScanned: sponsoredProjects.length,
    totalSponsoredInstallmentsScanned: installments.length,
    totalConsultancyRowsScanned: consultancyProjects.length,
    totalFacultyRowsScanned: facultyRows.length
  };

  return { sections, dataProvenance };
}

module.exports = {
  aggregateNirfSections,
  classifyProgramBucket,
  isLateralEntryRecord,
  isFacultyEligible,
  normalizePackageToInr
};
