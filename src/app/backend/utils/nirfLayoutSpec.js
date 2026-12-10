'use strict';

/**
 * Canonical Shared Layout Specification for NIRF Report Outputs (PDF, Excel, Word)
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Ensures single-source-of-truth parity across interactive UI preview, PDF, XLSX, and DOCX
 * from the exact same immutable snapshot (`resolvedSections`).
 */

const CHRIST_COLORS = {
  blueHex: '2957A4',
  goldHex: 'D2AE6D',
  charcoalHex: '201E1E',
  slateMutedHex: '475569',
  surfaceHex: 'F8FAFC',
  tintBlueHex: 'EEF3FB',
  tintGoldHex: 'FFF9EB',
  borderHex: 'CBD5E1',
  whiteHex: 'FFFFFF',
  // PDF [0..1] RGB arrays
  bluePdf: [41 / 255, 87 / 255, 164 / 255],
  goldPdf: [210 / 255, 174 / 255, 109 / 255],
  charcoalPdf: [32 / 255, 30 / 255, 30 / 255],
  mutedPdf: [71 / 255, 85 / 255, 105 / 255],
  surfacePdf: [248 / 255, 250 / 255, 252 / 255],
  tintBluePdf: [238 / 255, 243 / 255, 251 / 255],
  tintGoldPdf: [255 / 255, 249 / 255, 235 / 255],
  borderPdf: [203 / 255, 213 / 255, 225 / 255],
  whitePdf: [1, 1, 1],
  greenPdf: [6 / 255, 118 / 255, 71 / 255],
  amberPdf: [138 / 255, 92 / 255, 0 / 255],
  redPdf: [180 / 255, 35 / 255, 24 / 255]
};

function fmtCountOrDash(val) {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return String(Math.round(num));
}

function fmtInrOrDash(val, formatIndianCommas = true) {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  const rounded = Math.round(num);
  return formatIndianCommas ? rounded.toLocaleString('en-IN') : String(rounded);
}

function fmtWordsOrDash(val) {
  if (val === null || val === undefined || val === '' || val === '-') return '-';
  return String(val);
}

function buildCanonicalNirfDocumentModel(snapshot) {
  const s = snapshot.resolvedSections || {};
  const pm = snapshot.periodMapping || {};
  const reportingYear = snapshot.reportingYear;
  const overridesCount = Object.keys(s._appliedOverrides || {}).length;

  // Section 1: Sanctioned (Approved) Intake
  const intakeYears = s.sanctionedIntake?.years || pm.intakeYears || [];
  const sec1 = {
    sectionNumber: 1,
    key: 'sanctionedIntake',
    title: '1. Sanctioned (Approved) Intake',
    headers: ['Academic Year', ...intakeYears],
    colRatios: [22, ...intakeYears.map(() => 78 / Math.max(intakeYears.length, 1))],
    alignments: ['left', ...intakeYears.map(() => 'center')],
    rows: (s.sanctionedIntake?.rows || []).map((r) => [
      r.programLabel,
      ...intakeYears.map((yr) => r.valuesByYear?.[yr] ?? null)
    ]),
    displayRows: (s.sanctionedIntake?.rows || []).map((r) => [
      r.programLabel,
      ...intakeYears.map((yr) => fmtCountOrDash(r.valuesByYear?.[yr]))
    ])
  };

  // Section 2: Total Actual Student Strength (13 columns matching reference PDF)
  const sec2Headers = [
    '(All programs of all years)',
    'No. of Male Students',
    'No. of Female Students',
    'Total Students',
    'Within State (Incl. M&F)',
    'Outside State (Incl. M&F)',
    'Outside Country (Incl. M&F)',
    'Economically Backward (Incl. M&F)',
    'Socially Challenged (SC+ST+OBC)',
    'Full Tuition Fee Reimb. (State/Central Govt)',
    'Full Tuition Fee Reimb. (Institution Funds)',
    'Full Tuition Fee Reimb. (Private Bodies)',
    'Not Receiving Full Tuition Fee Reimb.'
  ];
  const sec2 = {
    sectionNumber: 2,
    key: 'studentStrength',
    title: `2. Total Actual Student Strength (Program(s) Offered by your Institution) — AY ${s.studentStrength?.academicYear || pm.baseAcademicYear}`,
    headers: sec2Headers,
    colRatios: [13, 6.5, 6.5, 6.5, 7, 7, 7, 7.5, 8.5, 9, 9, 9, 9],
    alignments: ['left', ...Array(12).fill('center')],
    rows: (s.studentStrength?.rows || []).map((r) => [
      r.programLabel,
      r.maleStudents,
      r.femaleStudents,
      r.totalStudents,
      r.withinState,
      r.outsideState,
      r.outsideCountry,
      r.economicallyBackward,
      r.sociallyChallenged,
      r.reimbursementStateCentral,
      r.reimbursementInstitution,
      r.reimbursementPrivate,
      r.reimbursementNone
    ]),
    displayRows: (s.studentStrength?.rows || []).map((r) => [
      r.programLabel,
      fmtCountOrDash(r.maleStudents),
      fmtCountOrDash(r.femaleStudents),
      fmtCountOrDash(r.totalStudents),
      fmtCountOrDash(r.withinState),
      fmtCountOrDash(r.outsideState),
      fmtCountOrDash(r.outsideCountry),
      fmtCountOrDash(r.economicallyBackward),
      fmtCountOrDash(r.sociallyChallenged),
      fmtCountOrDash(r.reimbursementStateCentral),
      fmtCountOrDash(r.reimbursementInstitution),
      fmtCountOrDash(r.reimbursementPrivate),
      fmtCountOrDash(r.reimbursementNone)
    ])
  };

  // Section 3: Placement & Higher Studies (Parent heading only!)
  const sec3 = {
    sectionNumber: 3,
    key: 'placementHeading',
    title: '3. Placement & Higher Studies',
    isParentHeadingOnly: true,
    note: s.placementHeading?.note || 'Cohort placement and higher-studies tables for UG [4 Years] and PG [2 Years] programs follow.'
  };

  // Section 4: UG [4 Years Program(s)] (10 columns)
  const sec4 = {
    sectionNumber: 4,
    key: 'ugPlacement',
    title: '4. UG [4 Years Program(s)]: Placement & higher studies for previous 3 years',
    headers: [
      'Academic Year',
      'No. of first year students intake in the year',
      'No. of first year students admitted in the year',
      'Academic Year (Lateral Entry)',
      'No. of students admitted through Lateral entry',
      'Academic Year (Graduation)',
      'No. of students graduating in min. stipulated time',
      'No. of students placed',
      'Median salary of placed graduates per annum (Amount in Rs.)',
      'No. of students selected for Higher Studies'
    ],
    colRatios: [8, 8.5, 8.5, 8, 9, 8, 10, 8, 22, 10],
    alignments: ['center', 'center', 'center', 'center', 'center', 'center', 'center', 'center', 'left', 'center'],
    rows: (s.ugPlacement?.rows || []).map((r) => [
      r.firstYearAcademicYear,
      r.firstYearIntake,
      r.firstYearAdmitted,
      r.lateralEntryAcademicYear,
      r.lateralEntryAdmitted,
      r.graduationAcademicYear,
      r.graduatedMinTime,
      r.studentsPlaced,
      r.medianSalaryInr,
      r.higherStudiesSelected
    ]),
    displayRows: (s.ugPlacement?.rows || []).map((r) => [
      r.firstYearAcademicYear,
      fmtCountOrDash(r.firstYearIntake),
      fmtCountOrDash(r.firstYearAdmitted),
      r.lateralEntryAcademicYear,
      fmtCountOrDash(r.lateralEntryAdmitted),
      r.graduationAcademicYear,
      fmtCountOrDash(r.graduatedMinTime),
      fmtCountOrDash(r.studentsPlaced),
      r.medianSalaryDisplay || '-',
      fmtCountOrDash(r.higherStudiesSelected)
    ])
  };

  // Section 5: PG [2 Years Program(s)] (8 columns)
  const sec5 = {
    sectionNumber: 5,
    key: 'pgPlacement',
    title: '5. PG [2 Years Program(s)]: Placement & higher studies for previous 3 years',
    headers: [
      'Academic Year',
      'No. of first year students intake in the year',
      'No. of first year students admitted in the year',
      'Academic Year (Graduation)',
      'No. of students graduating in min. stipulated time',
      'No. of students placed',
      'Median salary of placed graduates per annum (Amount in Rs.)',
      'No. of students selected for Higher Studies'
    ],
    colRatios: [9.5, 11, 11, 10, 12.5, 9.5, 25.5, 11],
    alignments: ['center', 'center', 'center', 'center', 'center', 'center', 'left', 'center'],
    rows: (s.pgPlacement?.rows || []).map((r) => [
      r.firstYearAcademicYear,
      r.firstYearIntake,
      r.firstYearAdmitted,
      r.graduationAcademicYear,
      r.graduatedMinTime,
      r.studentsPlaced,
      r.medianSalaryInr,
      r.higherStudiesSelected
    ]),
    displayRows: (s.pgPlacement?.rows || []).map((r) => [
      r.firstYearAcademicYear,
      fmtCountOrDash(r.firstYearIntake),
      fmtCountOrDash(r.firstYearAdmitted),
      r.graduationAcademicYear,
      fmtCountOrDash(r.graduatedMinTime),
      fmtCountOrDash(r.studentsPlaced),
      r.medianSalaryDisplay || '-',
      fmtCountOrDash(r.higherStudiesSelected)
    ])
  };

  // Section 6: Ph.D Student Details (Part A Pursuing + Part B Graduated)
  const phdYears = s.phdDetails?.graduatedYears || pm.phdGraduatedYears || [];
  const pur = s.phdDetails?.pursuing || {};
  const sec6A = {
    title: `6A. Ph.D (Student pursuing doctoral program till ${s.phdDetails?.pursuingTillYear || pm.baseAcademicYear})`,
    headers: ['Category', 'Total Students'],
    colRatios: [50, 50],
    alignments: ['left', 'center'],
    rows: [
      ['Full Time', pur.fullTime ?? null],
      ['Part Time', pur.partTime ?? null],
      ['Total Students', pur.totalStudents ?? null]
    ],
    displayRows: [
      ['Full Time', fmtCountOrDash(pur.fullTime)],
      ['Part Time', fmtCountOrDash(pur.partTime)],
      ['Total Students', fmtCountOrDash(pur.totalStudents)]
    ]
  };
  const sec6B = {
    title: '6B. No. of Ph.D students graduated (including Integrated Ph.D)',
    headers: ['Category', ...phdYears],
    colRatios: [34, ...phdYears.map(() => 66 / Math.max(phdYears.length, 1))],
    alignments: ['left', ...phdYears.map(() => 'center')],
    rows: (s.phdDetails?.graduatedRows || []).map((r) => [
      r.modeLabel,
      ...phdYears.map((yr) => r.valuesByYear?.[yr] ?? null)
    ]),
    displayRows: (s.phdDetails?.graduatedRows || []).map((r) => [
      r.modeLabel,
      ...phdYears.map((yr) => fmtCountOrDash(r.valuesByYear?.[yr]))
    ])
  };

  // Section 7: Sponsored Research Details (3 FYs)
  const fyLabels = s.sponsoredResearch?.financialYears || (pm.financialYears || []).map((f) => f.label);
  const spMap = s.sponsoredResearch?.byFinancialYear || {};
  const sec7 = {
    sectionNumber: 7,
    key: 'sponsoredResearch',
    title: '7. Sponsored Research Details',
    headers: ['Financial Year', ...fyLabels],
    colRatios: [28, ...fyLabels.map(() => 72 / Math.max(fyLabels.length, 1))],
    alignments: ['left', ...fyLabels.map(() => 'left')],
    rows: [
      ['Total no. of Sponsored Projects', ...fyLabels.map((fy) => spMap[fy]?.totalProjects ?? null)],
      ['Total no. of Funding Agencies', ...fyLabels.map((fy) => spMap[fy]?.totalFundingAgencies ?? null)],
      ['Total Amount Received (Amount in Rupees)', ...fyLabels.map((fy) => spMap[fy]?.totalAmountReceivedInr ?? null)],
      ['Amount Received in Words', ...fyLabels.map((fy) => spMap[fy]?.amountReceivedInWords ?? '-')]
    ],
    displayRows: [
      ['Total no. of Sponsored Projects', ...fyLabels.map((fy) => fmtCountOrDash(spMap[fy]?.totalProjects))],
      ['Total no. of Funding Agencies', ...fyLabels.map((fy) => fmtCountOrDash(spMap[fy]?.totalFundingAgencies))],
      ['Total Amount Received (Amount in Rupees)', ...fyLabels.map((fy) => fmtInrOrDash(spMap[fy]?.totalAmountReceivedInr, true))],
      ['Amount Received in Words', ...fyLabels.map((fy) => fmtWordsOrDash(spMap[fy]?.amountReceivedInWords))]
    ]
  };

  // Section 8: Consultancy Project Details (3 FYs)
  const consMap = s.consultancyProjects?.byFinancialYear || {};
  const sec8 = {
    sectionNumber: 8,
    key: 'consultancyProjects',
    title: '8. Consultancy Project Details',
    headers: ['Financial Year', ...fyLabels],
    colRatios: [28, ...fyLabels.map(() => 72 / Math.max(fyLabels.length, 1))],
    alignments: ['left', ...fyLabels.map(() => 'left')],
    rows: [
      ['Total no. of Consultancy Projects', ...fyLabels.map((fy) => consMap[fy]?.totalProjects ?? null)],
      ['Total no. of Client Organizations', ...fyLabels.map((fy) => consMap[fy]?.totalClientOrganizations ?? null)],
      ['Total Amount Received (Amount in Rupees)', ...fyLabels.map((fy) => consMap[fy]?.totalAmountReceivedInr ?? null)],
      ['Amount Received in Words', ...fyLabels.map((fy) => consMap[fy]?.amountReceivedInWords ?? '-')]
    ],
    displayRows: [
      ['Total no. of Consultancy Projects', ...fyLabels.map((fy) => fmtCountOrDash(consMap[fy]?.totalProjects))],
      ['Total no. of Client Organizations', ...fyLabels.map((fy) => fmtCountOrDash(consMap[fy]?.totalClientOrganizations))],
      ['Total Amount Received (Amount in Rupees)', ...fyLabels.map((fy) => fmtInrOrDash(consMap[fy]?.totalAmountReceivedInr, true))],
      ['Amount Received in Words', ...fyLabels.map((fy) => fmtWordsOrDash(consMap[fy]?.amountReceivedInWords))]
    ]
  };

  // Section 9: Faculty Details
  const facCount = s.facultyDetails?.numberOfFacultyEntered ?? null;
  const sec9 = {
    sectionNumber: 9,
    key: 'facultyDetails',
    title: '9. Faculty Details',
    headers: ['Faculty Metric', `Assessment Year ${s.facultyDetails?.assessmentYear || pm.baseAcademicYear}`],
    colRatios: [55, 45],
    alignments: ['left', 'center'],
    rows: [['Number of faculty members entered', facCount]],
    displayRows: [['Number of faculty members entered', fmtCountOrDash(facCount)]]
  };

  return {
    meta: {
      instituteName: 'CHRIST (Deemed to be University)',
      instituteCode: 'IR-E-U-0217',
      frameworkTitle: 'National Institutional Ranking Framework',
      ministryLine: 'Ministry of Education, Government of India',
      cycleTitle: `Data Submitted by Institution for India Rankings '${reportingYear}'`,
      snapshotCode: snapshot.snapshotCode,
      versionNumber: snapshot.versionNumber,
      status: snapshot.status,
      ruleVersion: snapshot.ruleVersion,
      checksum: snapshot.checksum,
      baseAcademicYear: pm.baseAcademicYear,
      generatedAtIst: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      overridesCount,
      validationSummary: snapshot.validationSummary
    },
    sec1,
    sec2,
    sec3,
    sec4,
    sec5,
    sec6: { sectionNumber: 6, key: 'phdDetails', title: '6. Ph.D Student Details', partA: sec6A, partB: sec6B },
    sec7,
    sec8,
    sec9
  };
}

module.exports = {
  CHRIST_COLORS,
  fmtCountOrDash,
  fmtInrOrDash,
  fmtWordsOrDash,
  buildCanonicalNirfDocumentModel
};
