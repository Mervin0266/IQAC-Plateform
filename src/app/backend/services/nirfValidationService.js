'use strict';

/**
 * NIRF 9-Section Validation Engine
 *
 * Classifies every section cleanly into:
 *   - 'complete': All required fields present and consistent.
 *   - 'warning':  Missing or partial information rendered as '-' (Draft allowed).
 *   - 'blocking': Conflicting/impossible totals or invalid values (Draft allowed, Final Approval BLOCKED).
 */

function makeSectionResult(sectionNumber, key, title) {
  return {
    sectionNumber,
    key,
    title,
    status: 'complete', // 'complete' | 'warning' | 'blocking'
    warnings: [],
    blockingErrors: [],
    diagnostics: []
  };
}

function finalizeSection(sec) {
  if (sec.blockingErrors.length > 0) sec.status = 'blocking';
  else if (sec.warnings.length > 0) sec.status = 'warning';
  else sec.status = 'complete';
  return sec;
}

function isNum(v) {
  return typeof v === 'number' && !Number.isNaN(v) && Number.isFinite(v);
}

function validateNirfSections({ sections, periodMapping }) {
  const results = [];

  // 1. Sanctioned Intake
  const s1 = makeSectionResult(1, 'sanctionedIntake', sections.sanctionedIntake.title);
  const intakeYears = sections.sanctionedIntake.years || [];
  sections.sanctionedIntake.rows.forEach((row) => {
    let missingYears = [];
    intakeYears.forEach((yr) => {
      const val = row.valuesByYear?.[yr];
      if (val === null || val === undefined || val === '') {
        missingYears.push(yr);
      } else if (!isNum(Number(val)) || Number(val) < 0) {
        s1.blockingErrors.push(`${row.programLabel} intake for ${yr} cannot be negative or non-numeric.`);
      }
    });
    if (missingYears.length > 0) {
      s1.warnings.push(`${row.programLabel}: Sanctioned intake not recorded in IQAC database for ${missingYears.join(', ')} (rendered as '-').`);
    }
  });
  results.push(finalizeSection(s1));

  // 2. Total Actual Student Strength
  const s2 = makeSectionResult(2, 'studentStrength', sections.studentStrength.title);
  sections.studentStrength.rows.forEach((row) => {
    const label = row.programLabel;
    const tot = row.totalStudents;
    if (tot === null || tot === undefined) {
      s2.warnings.push(`${label}: Actual student strength unrecorded for AY ${sections.studentStrength.academicYear} (rendered as '-').`);
      return;
    }
    if (tot < 0) {
      s2.blockingErrors.push(`${label}: Total students cannot be negative.`);
    }
    const male = row.maleStudents;
    const female = row.femaleStudents;
    if ((isNum(male) && male < 0) || (isNum(female) && female < 0)) {
      s2.blockingErrors.push(`${label}: Male/Female student counts cannot be negative.`);
    }
    if (isNum(male) && isNum(female) && male + female > tot) {
      s2.blockingErrors.push(`${label}: Male (${male}) + Female (${female}) exceeds Total Students (${tot}).`);
    } else if (isNum(male) && isNum(female) && male + female < tot && tot > 0) {
      s2.warnings.push(`${label}: ${tot - (male + female)} student(s) have unspecified/Other gender.`);
    }

    const ws = row.withinState;
    const os = row.outsideState;
    const oc = row.outsideCountry;
    if (isNum(ws) && isNum(os) && isNum(oc)) {
      if (ws < 0 || os < 0 || oc < 0) {
        s2.blockingErrors.push(`${label}: Domicile counts cannot be negative.`);
      } else if (ws + os + oc > tot) {
        s2.blockingErrors.push(`${label}: Domicile breakdown (${ws} + ${os} + ${oc} = ${ws + os + oc}) exceeds Total Students (${tot}).`);
      } else if (ws + os + oc < tot && tot > 0) {
        s2.warnings.push(`${label}: ${tot - (ws + os + oc)} student(s) lack permanentState/country domicile data.`);
      }
    } else if (tot > 0) {
      s2.warnings.push(`${label}: Domicile breakdown unavailable for AY ${sections.studentStrength.academicYear} (rendered as '-').`);
    }

    if (tot > 0 && row.economicallyBackward === null) {
      s2.warnings.push(`${label}: Economically Backward status is not captured in IQAC Student schema (rendered as '-').`);
    }
    if (isNum(row.sociallyChallenged) && row.sociallyChallenged > tot) {
      s2.blockingErrors.push(`${label}: Socially Challenged (${row.sociallyChallenged}) exceeds Total Students (${tot}).`);
    } else if (tot > 0 && row.sociallyChallenged === null) {
      s2.warnings.push(`${label}: Socially Challenged (SC/ST/OBC) data unrecorded (rendered as '-').`);
    }

    const reimbVals = [
      row.reimbursementStateCentral,
      row.reimbursementInstitution,
      row.reimbursementPrivate,
      row.reimbursementNone
    ];
    if (tot > 0 && reimbVals.every((v) => v === null)) {
      s2.warnings.push(`${label}: Tuition fee reimbursement categories are not captured in IQAC Student schema (rendered as '-').`);
    } else if (reimbVals.every(isNum)) {
      const sumR = reimbVals.reduce((a, b) => a + b, 0);
      if (reimbVals.some((v) => v < 0)) {
        s2.blockingErrors.push(`${label}: Reimbursement counts cannot be negative.`);
      } else if (sumR > tot) {
        s2.blockingErrors.push(`${label}: Tuition fee reimbursement breakdown (${sumR}) exceeds Total Students (${tot}).`);
      }
    }

    if (tot === 0 && (row._meta?.activeCourseCount || 0) > 0) {
      s2.warnings.push(`${label}: 0 active enrollments found for AY ${sections.studentStrength.academicYear} while ${row._meta.activeCourseCount} active course(s) exist.`);
    }
  });
  results.push(finalizeSection(s2));

  // 3. Placement & Higher Studies (Parent Section Heading)
  const s3 = makeSectionResult(3, 'placementHeading', sections.placementHeading.title);
  s3.diagnostics.push('Parent heading container for Sections 4 (UG 4-Year) and 5 (PG 2-Year); no separate table required.');
  results.push(finalizeSection(s3));

  // 4 & 5 Helper
  function validatePlacementCohortSection(secNum, key, secObj, isUg) {
    const sr = makeSectionResult(secNum, key, secObj.title);
    secObj.rows.forEach((row) => {
      const gradAy = row.graduationAcademicYear;
      if (row.firstYearIntake === null) sr.warnings.push(`Cohort ${gradAy}: 1st-year sanctioned intake (${row.firstYearAcademicYear}) not recorded ('-').`);
      if (row.firstYearAdmitted === null) sr.warnings.push(`Cohort ${gradAy}: 1st-year admitted count (${row.firstYearAcademicYear}) not recorded ('-').`);
      if (isUg && row.lateralEntryAdmitted === null) {
        sr.warnings.push(`Cohort ${gradAy}: Lateral entry count (${row.lateralEntryAcademicYear}) not explicitly tracked ('-').`);
      }
      if (row.graduatedMinTime === null) {
        sr.warnings.push(`Cohort ${gradAy}: Students graduating in minimum stipulated time not explicitly tracked ('-').`);
      }
      if (row.studentsPlaced === null) {
        sr.warnings.push(`Cohort ${gradAy}: Placement count unrecorded ('-').`);
      } else if (row.studentsPlaced < 0) {
        sr.blockingErrors.push(`Cohort ${gradAy}: Placed students count cannot be negative.`);
      }
      if (isNum(row.graduatedMinTime) && isNum(row.studentsPlaced) && row.studentsPlaced > row.graduatedMinTime) {
        sr.blockingErrors.push(`Cohort ${gradAy}: Placed (${row.studentsPlaced}) exceeds Graduated in minimum stipulated time (${row.graduatedMinTime}).`);
      }
      if (isNum(row.graduatedMinTime) && isNum(row.higherStudiesSelected) && row.higherStudiesSelected > row.graduatedMinTime) {
        sr.blockingErrors.push(`Cohort ${gradAy}: Higher Studies (${row.higherStudiesSelected}) exceeds Graduated in minimum stipulated time (${row.graduatedMinTime}).`);
      }
      if (isNum(row.graduatedMinTime) && isNum(row.studentsPlaced) && isNum(row.higherStudiesSelected) && (row.studentsPlaced + row.higherStudiesSelected > row.graduatedMinTime)) {
        sr.blockingErrors.push(`Cohort ${gradAy}: Placed (${row.studentsPlaced}) + Higher Studies (${row.higherStudiesSelected}) exceeds Graduated (${row.graduatedMinTime}).`);
      }
      if (row.higherStudiesSelected === null) {
        sr.warnings.push(`Cohort ${gradAy}: Higher studies progression count is not captured in IQAC schema ('-').`);
      }
      if (isNum(row.studentsPlaced) && row.studentsPlaced > 0 && row.medianSalaryInr === null) {
        sr.warnings.push(`Cohort ${gradAy}: ${row.studentsPlaced} placement(s) recorded but salary package data unavailable for median calculation.`);
      }
    });
    return finalizeSection(sr);
  }

  results.push(validatePlacementCohortSection(4, 'ugPlacement', sections.ugPlacement, true));
  results.push(validatePlacementCohortSection(5, 'pgPlacement', sections.pgPlacement, false));

  // 6. Ph.D Student Details
  const s6 = makeSectionResult(6, 'phdDetails', sections.phdDetails.title);
  const pur = sections.phdDetails.pursuing;
  if (pur.fullTime === null || pur.partTime === null) {
    s6.warnings.push(`Ph.D pursuing till ${sections.phdDetails.pursuingTillYear}: Full-Time/Part-Time doctoral enrollment records are unavailable in current IQAC schema (rendered as '-').`);
  } else {
    if (pur.fullTime < 0 || pur.partTime < 0) {
      s6.blockingErrors.push('Ph.D pursuing Full-Time / Part-Time counts cannot be negative.');
    }
    if (isNum(pur.totalStudents) && pur.fullTime + pur.partTime !== pur.totalStudents) {
      s6.blockingErrors.push(`Ph.D pursuing Full-Time (${pur.fullTime}) + Part-Time (${pur.partTime}) does not equal Total (${pur.totalStudents}).`);
    }
  }
  const hasMissingPhdGrad = sections.phdDetails.graduatedRows.some((r) =>
    Object.values(r.valuesByYear || {}).some((v) => v === null)
  );
  if (hasMissingPhdGrad) {
    s6.warnings.push('Ph.D graduated (Full Time / Part Time) counts by graduation year are not captured in current IQAC Student schema (rendered as \'-\').');
  }
  sections.phdDetails.graduatedRows.forEach((r) => {
    Object.entries(r.valuesByYear || {}).forEach(([yr, val]) => {
      if (isNum(val) && val < 0) s6.blockingErrors.push(`Ph.D graduated (${r.modeLabel}, ${yr}) cannot be negative.`);
    });
  });
  results.push(finalizeSection(s6));

  // 7. Sponsored Research Details
  const s7 = makeSectionResult(7, 'sponsoredResearch', sections.sponsoredResearch.title);
  (sections.sponsoredResearch.financialYears || []).forEach((fy) => {
    const col = sections.sponsoredResearch.byFinancialYear[fy];
    if (!col) return;
    if (col.totalProjects < 0 || col.totalFundingAgencies < 0) {
      s7.blockingErrors.push(`FY ${fy}: Sponsored project or agency counts cannot be negative.`);
    }
    if (isNum(col.totalAmountReceivedInr) && col.totalAmountReceivedInr < 0) {
      s7.blockingErrors.push(`FY ${fy}: Sponsored research amount received cannot be negative.`);
    }
    if (col.totalProjects > 0 && col.totalAmountReceivedInr === null) {
      s7.warnings.push(
        `FY ${fy}: ${col.totalProjects} external sponsored project(s) recorded, but actual amount received / installment receipts are unrecorded (rendered as '-', NOT sanctioned total Rs. ${(col._meta?.sanctionedReferenceInr || 0).toLocaleString('en-IN')}).`
      );
    } else if ((col._meta?.missingReceivedCount || 0) > 0) {
      s7.warnings.push(
        `FY ${fy}: ${col._meta.missingReceivedCount} of ${col.totalProjects} sponsored project(s) are missing actual receipt entries.`
      );
    }
    if ((col._meta?.ayFallbackCount || 0) > 0) {
      s7.warnings.push(`FY ${fy}: ${col._meta.ayFallbackCount} project(s) lacked sanction/start date and fell back to academicYear label.`);
    }
  });
  results.push(finalizeSection(s7));

  // 8. Consultancy Project Details
  const s8 = makeSectionResult(8, 'consultancyProjects', sections.consultancyProjects.title);
  (sections.consultancyProjects.financialYears || []).forEach((fy) => {
    const col = sections.consultancyProjects.byFinancialYear[fy];
    if (!col) return;
    if (col.totalProjects < 0 || col.totalClientOrganizations < 0) {
      s8.blockingErrors.push(`FY ${fy}: Consultancy project or client counts cannot be negative.`);
    }
    if (isNum(col.totalAmountReceivedInr) && col.totalAmountReceivedInr < 0) {
      s8.blockingErrors.push(`FY ${fy}: Consultancy amount received cannot be negative.`);
    }
    if (col.totalProjects > 0 && col.totalAmountReceivedInr === null) {
      const refRev = col._meta?.recognizedRevenueReferenceInr || 0;
      s8.warnings.push(
        `FY ${fy}: ${col.totalProjects} consultancy project(s) recorded, but explicit 'amountReceivedInLakhs' is unrecorded (rendered as '-'${refRev > 0 ? `; recognized revenue in module: Rs. ${refRev.toLocaleString('en-IN')}` : ''}).`
      );
    } else if ((col._meta?.missingReceivedCount || 0) > 0) {
      s8.warnings.push(`FY ${fy}: ${col._meta.missingReceivedCount} of ${col.totalProjects} consultancy project(s) lack explicit 'amountReceivedInLakhs'.`);
    }
  });
  results.push(finalizeSection(s8));

  // 9. Faculty Details
  const s9 = makeSectionResult(9, 'facultyDetails', sections.facultyDetails.title);
  const facCount = sections.facultyDetails.numberOfFacultyEntered;
  if (facCount === null) {
    s9.warnings.push(`No eligible faculty records found for AY ${sections.facultyDetails.assessmentYear} (rendered as '-').`);
  } else if (facCount < 0) {
    s9.blockingErrors.push('Number of faculty members entered cannot be negative.');
  } else {
    if (sections.facultyDetails._meta?.resolutionMode === 'dateOfJoiningCutoffHistory') {
      s9.warnings.push(
        `No dedicated faculty roster snapshot found for AY ${sections.facultyDetails.assessmentYear}; computed ${facCount} eligible active faculty via Date of Joining <= ${periodMapping.facultyCutoffDate} excluding Guest/Visiting/Adjunct designations.`
      );
    }
    if (facCount === 0) {
      s9.warnings.push('0 faculty members met the configured NIRF eligibility criteria.');
    }
  }
  results.push(finalizeSection(s9));

  const completeCount = results.filter((r) => r.status === 'complete').length;
  const warningCount = results.reduce((acc, r) => acc + r.warnings.length, 0);
  const blockingErrorCount = results.reduce((acc, r) => acc + r.blockingErrors.length, 0);

  return {
    isValidForApproval: blockingErrorCount === 0,
    hasBlockingErrors: blockingErrorCount > 0,
    canGenerateDraft: true,
    summary: {
      totalSections: results.length,
      completeSections: completeCount,
      warningSections: results.filter((r) => r.status === 'warning').length,
      blockingSections: results.filter((r) => r.status === 'blocking').length,
      warningCount,
      blockingErrorCount
    },
    sections: results
  };
}

module.exports = {
  validateNirfSections
};
