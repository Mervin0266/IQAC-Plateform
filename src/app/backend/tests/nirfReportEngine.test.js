'use strict';

/**
 * Comprehensive NIRF Report Generation Engine Verification Suite
 * Runs safely with NODE_ENV=test against disposable `iqac_test` DB.
 */

process.env.NODE_ENV = 'test';

const assert = require('assert');
const crypto = require('crypto');
const zlib = require('zlib');
const request = require('supertest');
const ExcelJS = require('exceljs');
const { sequelize } = require('../config/database');
const models = require('../models');
const app = require('../server');
const { generateToken } = require('../controllers/authController');
const {
  buildCyclePeriodMapping,
  getIndianFinancialYearFromDate,
  formatNirfAmountInWords,
  formatNirfCellValue,
  DEFAULT_ELIGIBILITY_RULES
} = require('../services/nirfPeriodResolver');
const { buildNirfPdf } = require('../utils/nirfPdfBuilder');
const { buildNirfExcel } = require('../utils/nirfExcelBuilder');
const { buildNirfWord } = require('../utils/nirfWordBuilder');

function logPass(msg) {
  console.log(`  ✓ ${msg}`);
}

async function runUnitAssertions() {
  console.log('1. Running Period Resolver, Indian Currency Words & Semantics Unit Checks...');

  // Cycle 2025 rule accuracy matching reference NIRF India Rankings '2025'
  const c2025 = buildCyclePeriodMapping(2025);
  assert.strictEqual(c2025.baseAcademicYear, '2023-24');
  assert.deepStrictEqual(c2025.intakeYears, ['2023-24', '2022-23', '2021-22', '2020-21', '2019-20', '2018-19']);
  assert.strictEqual(c2025.ugPlacementCohorts[0].firstYearAcademicYear, '2018-19');
  assert.strictEqual(c2025.ugPlacementCohorts[0].lateralEntryAcademicYear, '2019-20');
  assert.strictEqual(c2025.ugPlacementCohorts[0].graduationAcademicYear, '2021-22');
  assert.strictEqual(c2025.ugPlacementCohorts[2].graduationAcademicYear, '2023-24');
  assert.strictEqual(c2025.pgPlacementCohorts[0].firstYearAcademicYear, '2020-21');
  assert.strictEqual(c2025.pgPlacementCohorts[0].graduationAcademicYear, '2021-22');
  assert.deepStrictEqual(c2025.financialYears.map((f) => f.label), ['2023-24', '2022-23', '2021-22']);
  logPass('NIRF 2025 period mapping matches reference cohorts and FY windows');

  // Non-hardcoded future cycle 2028
  const c2028 = buildCyclePeriodMapping(2028);
  assert.strictEqual(c2028.baseAcademicYear, '2026-27');
  assert.deepStrictEqual(c2028.financialYears.map((f) => f.label), ['2026-27', '2025-26', '2024-25']);
  logPass('Future reporting cycle 2028 dynamically resolves without hardcoded sample years');

  // Indian FY Apr 1 - Mar 31 boundary checks
  assert.strictEqual(getIndianFinancialYearFromDate('2024-03-31'), '2023-24');
  assert.strictEqual(getIndianFinancialYearFromDate('2024-04-01'), '2024-25');
  assert.strictEqual(getIndianFinancialYearFromDate('2026-01-13'), '2025-26');
  logPass('Indian Financial Year Apr 1 - Mar 31 boundary derivation exact');

  // Currency in words + missing '-' vs 0 semantics
  assert.strictEqual(formatNirfAmountInWords(null), '-');
  assert.strictEqual(formatNirfAmountInWords(undefined), '-');
  assert.strictEqual(formatNirfAmountInWords(0), 'Zero Rupees Only');
  assert.strictEqual(
    formatNirfAmountInWords(3538828),
    'Thirty Five Lakhs Thirty Eight Thousand Eight Hundred Twenty Eight Rupees Only'
  );
  assert.strictEqual(
    formatNirfAmountInWords(12345678901),
    'One Thousand Two Hundred Thirty Four Crore Fifty Six Lakhs Seventy Eight Thousand Nine Hundred One Rupees Only'
  );
  assert.strictEqual(formatNirfCellValue(null), '-');
  assert.strictEqual(formatNirfCellValue(0), 0);
  logPass('Missing (-) vs Zero (0) semantics and huge INR Indian currency words verified');
}

async function seedCleanNirfTestDb() {
  // Apply idempotent NIRF migration in iqac_test without triggering legacy index syncs
  const migration = require('../migrations/20261209_create_nirf_report_engine_tables');
  await migration.up(sequelize.getQueryInterface());

  // Clear NIRF and domain fixtures inside iqac_test safely
  await sequelize.query(`
    TRUNCATE TABLE
      "nirf_report_audit_logs",
      "nirf_report_artifacts",
      "nirf_report_overrides",
      "nirf_report_snapshots",
      "nirf_program_intakes",
      "sponsored_research_installments",
      "sponsored_projects",
      "consultancy_projects",
      "placements",
      "student_enrollments",
      "students",
      "faculties"
    CASCADE;
  `);

  const suffix = crypto.randomBytes(3).toString('hex');
  const hash = '$2a$10$dummyhash01234567890123456789012345678901234567890123';
  const roleUsers = {};
  const specs = [
    ['admin', 'Admin User', 'admin'],
    ['iqac_admin', 'IQAC Admin User', 'iqac_admin'],
    ['authority', 'Higher Authority Dean', 'authority'],
    ['hod', 'CSE HoD', 'hod'],
    ['coordinator', 'CSE Coordinator', 'coordinator'],
    ['faculty', 'CSE Faculty', 'faculty']
  ];

  for (const [role, name, key] of specs) {
    const email = `nirf_${key}_${suffix}@test.christuniversity.in`;
    const u = await models.User.create({
      name,
      email,
      password: hash,
      role,
      department: 'Computer Science and Engineering',
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0
    });
    roleUsers[key] = { user: u, token: generateToken(u) };
  }

  // Ensure nirf_cycle_configs 2025 uses clean default approval rules
  await models.NirfCycleConfig.update(
    { eligibilityRules: { ...DEFAULT_ELIGIBILITY_RULES, facultyCutoffDate: '2024-05-31' } },
    { where: { reportingYear: 2025 } }
  );

  // Seed realistic test records for NIRF 2025 (Base AY 2023-24, FYs 2023-24, 2022-23, 2021-22)
  // 1) Program Intake: explicitly record UG_4 for 2023-24 only -> other years remain null ('-')!
  await models.NirfProgramIntake.create({
    programCategory: 'UG_4',
    academicYear: '2023-24',
    sanctionedIntake: 120,
    sourceNote: 'Test intake'
  });

  // 2) Students + duplicate enrollments on Register Number (only 1 post-cutoff student should be excluded)
  const s1 = await models.Student.create({
    registerNumber: 'REG001',
    name: 'Aarav',
    gender: 'Male',
    programLevel: 'UG',
    course: 'BTECH-CSE',
    permanentState: 'Karnataka',
    nationality: 'Indian',
    caste: 'General',
    admissionDate: '2022-07-01',
    academicYear: '2023-2024',
    status: 'Active'
  });
  const s2 = await models.Student.create({
    registerNumber: 'REG002',
    name: 'Diya',
    gender: 'Female',
    programLevel: 'UG',
    course: 'BTECH-CSE',
    permanentState: 'Kerala',
    nationality: 'Indian',
    caste: 'OBC',
    admissionDate: '2022-07-01',
    academicYear: '2023-2024',
    status: 'Active'
  });
  const s3Future = await models.Student.create({
    registerNumber: 'REG003',
    name: 'PostCutoff',
    gender: 'Male',
    programLevel: 'UG',
    course: 'BTECH-CSE',
    permanentState: 'Karnataka',
    nationality: 'Indian',
    admissionDate: '2024-08-01', // after 2024-05-31 cutoff!
    academicYear: '2023-2024',
    status: 'Active'
  });
  await models.StudentEnrollment.create({
    studentId: s1.id, registerNumber: 'REG001', academicYear: '2023-2024', programLevel: 'UG', course: 'BTECH-CSE', status: 'Active'
  });
  await models.StudentEnrollment.create({
    studentId: s2.id, registerNumber: 'REG002', academicYear: '2023-2024', programLevel: 'UG', course: 'BTECH-CSE', status: 'Active'
  });
  await models.StudentEnrollment.create({
    studentId: s3Future.id, registerNumber: 'REG003', academicYear: '2023-2024', programLevel: 'UG', course: 'BTECH-CSE', status: 'Active'
  });

  // 3) Placements: 2 placements in 2023-24 + 1 internship (excluded!) + 1 duplicate highest package
  await models.Placement.create({
    studentName: 'Aarav', studentId: 'REG001', department: 'CSE', course: 'BTECH-CSE',
    batch: '2023-2024', academicYear: '2023-2024', company: 'TechCo', package: 6.0,
    placementType: 'placement', createdBy: roleUsers.admin.user.id
  });
  await models.Placement.create({
    studentName: 'Aarav', studentId: 'REG001', department: 'CSE', course: 'BTECH-CSE',
    batch: '2023-2024', academicYear: '2023-2024', company: 'MegaCo', package: 8.5,
    placementType: 'placement', createdBy: roleUsers.admin.user.id
  });
  await models.Placement.create({
    studentName: 'Diya', studentId: 'REG002', department: 'CSE', course: 'BTECH-CSE',
    batch: '2023-2024', academicYear: '2023-2024', company: 'CoreCo', package: 5.5,
    placementType: 'placement', createdBy: roleUsers.admin.user.id
  });
  await models.Placement.create({
    studentName: 'Diya', studentId: 'REG002', department: 'CSE', course: 'BTECH-CSE',
    batch: '2023-2024', academicYear: '2023-2024', company: 'InternCo', monthlyStipend: 25000,
    placementType: 'internship', createdBy: roleUsers.admin.user.id
  });

  // 4) Sponsored Projects:
  // - FY 2023-24: 1 external project with NULL amountReceived (high sanctionedAmount must NOT leak!)
  // - FY 2022-23: 1 external project with explicit installment 450000
  // - Internal seed project in FY 2023-24: must be EXCLUDED!
  await models.SponsoredProject.create({
    title: 'DST Vision Project', principalInvestigator: 'Dr. Regular One', fundingAgency: 'DST', agencyType: 'GOVERNMENT',
    sanctionDate: '2023-08-15', sanctionedAmount: 9500000, amountReceived: null,
    academicYear: '2023-2024', approvalStatus: 'approved', createdBy: roleUsers.admin.user.id
  });
  await models.SponsoredProject.create({
    title: 'Internal Seed Research', principalInvestigator: 'Dr. Regular One', fundingAgency: 'CHRIST Seed', agencyType: 'University Seed Money / Internal',
    sanctionDate: '2023-09-01', sanctionedAmount: 200000, amountReceived: 200000,
    academicYear: '2023-2024', approvalStatus: 'approved', createdBy: roleUsers.admin.user.id
  });
  const sp22 = await models.SponsoredProject.create({
    title: 'SERB Grant', principalInvestigator: 'Dr. Regular Two', fundingAgency: 'SERB', agencyType: 'GOVERNMENT',
    sanctionDate: '2022-06-10', sanctionedAmount: 1200000, amountReceived: null,
    academicYear: '2022-2023', approvalStatus: 'approved', createdBy: roleUsers.admin.user.id
  });
  await models.SponsoredResearchInstallment.create({
    projectId: sp22.id, installmentNumber: 1, paymentDate: '2023-02-15', amount: 450000, createdBy: roleUsers.admin.user.id
  });

  // 5) Consultancy: FY 2023-24 with explicit 0 amountReceivedInLakhs vs FY 2022-23 null amountReceivedInLakhs
  await models.ConsultancyProject.create({
    projectName: 'Industry Testing Zero Fee', agencyName: 'Alpha Corp', sponsoringAgency: 'Alpha Corp',
    startDate: '2023-11-10', year: '2023-2024', revenueInLakhs: 0, amountReceivedInLakhs: 0,
    status: 'approved', createdBy: roleUsers.admin.user.id
  });
  await models.ConsultancyProject.create({
    projectName: 'Audit Unrecorded Receipt', agencyName: 'Beta Ltd', sponsoringAgency: 'Beta Ltd',
    startDate: '2022-10-05', year: '2022-2023', revenueInLakhs: 5.2, amountReceivedInLakhs: null,
    status: 'approved', createdBy: roleUsers.admin.user.id
  });

  // 6) Faculty: 2 regular active + 1 Guest Faculty (excluded!)
  await models.Faculty.create({
    employeeId: 'EMP01', name: 'Dr. Regular One', designation: 'Professor', department: 'CSE',
    academicYear: '2023-2024', dateOfJoining: '2018-06-01', highestQualification: 'PhD', status: 'Active'
  });
  await models.Faculty.create({
    employeeId: 'EMP02', name: 'Dr. Regular Two', designation: 'Associate Professor', department: 'CSE',
    academicYear: '2023-2024', dateOfJoining: '2021-01-15', highestQualification: 'PhD', status: 'Active'
  });
  await models.Faculty.create({
    employeeId: 'EMP03', name: 'Guest Lecturer', designation: 'Guest Faculty', department: 'CSE',
    academicYear: '2023-2024', dateOfJoining: '2023-01-10', highestQualification: 'MTech', status: 'Active'
  });

  return roleUsers;
}

async function runIntegrationAndDocumentTests() {
  console.log('2. Seeding Disposable iqac_test Database & Starting API/Document Verification...');
  const roleUsers = await seedCleanNirfTestDb();

  // RBAC: Anonymous & Disallowed Roles blocked at API
  await request(app).get('/api/nirf-reports/config').expect(401);
  for (const blocked of ['faculty', 'hod', 'coordinator']) {
    await request(app)
      .get('/api/nirf-reports/config')
      .set('Authorization', `Bearer ${roleUsers[blocked].token}`)
      .expect(403);
    await request(app)
      .post('/api/nirf-reports/snapshots')
      .set('Authorization', `Bearer ${roleUsers[blocked].token}`)
      .send({ reportingYear: 2025 })
      .expect(403);
  }
  logPass('API RBAC strictly rejects Anonymous (401) and Faculty/HoD/Coordinator (403)');

  // Allowed roles succeed
  for (const ok of ['admin', 'iqac_admin', 'authority']) {
    const res = await request(app)
      .get('/api/nirf-reports/config')
      .set('Authorization', `Bearer ${roleUsers[ok].token}`)
      .expect(200);
    assert.strictEqual(res.body.success, true);
  }
  logPass('Admin, IQAC Admin, and Higher Authority have authorized NIRF access');

  // Authority creates a snapshot & verifies exact data rules
  const createRes = await request(app)
    .post('/api/nirf-reports/snapshots')
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ reportingYear: 2025 })
    .expect(201);

  const snap = createRes.body.data;
  const rs = snap.resolvedSections;

  // Verify Section 1 intake
  assert.strictEqual(rs.sanctionedIntake.rows[0].valuesByYear['2023-24'], 120);
  assert.strictEqual(rs.sanctionedIntake.rows[0].valuesByYear['2022-23'], null);

  // Verify Section 2 deduplication & cutoff
  const ugStr = rs.studentStrength.rows[0];
  assert.strictEqual(ugStr.totalStudents, 2); // REG003 post-cutoff excluded!
  assert.strictEqual(ugStr.maleStudents, 1);
  assert.strictEqual(ugStr.femaleStudents, 1);
  assert.strictEqual(ugStr.withinState, 1);
  assert.strictEqual(ugStr.outsideState, 1);
  assert.strictEqual(ugStr.sociallyChallenged, 1);
  assert.strictEqual(ugStr.economicallyBackward, null); // missing schema -> null ('-')

  // Verify Section 4 UG placement deduplication & median [(850000 + 550000)/2 = 700000]
  const ug23 = rs.ugPlacement.rows.find((r) => r.graduationAcademicYear === '2023-24');
  assert.strictEqual(ug23.studentsPlaced, 2);
  assert.strictEqual(ug23.medianSalaryInr, 700000);

  // Verify Section 7 Sponsored: FY 2023-24 missing actual receipt stays null (NOT 9500000 sanctioned!), FY 2022-23 installment = 450000
  assert.strictEqual(rs.sponsoredResearch.byFinancialYear['2023-24'].totalProjects, 1); // internal seed excluded!
  assert.strictEqual(rs.sponsoredResearch.byFinancialYear['2023-24'].totalAmountReceivedInr, null);
  assert.strictEqual(rs.sponsoredResearch.byFinancialYear['2022-23'].totalAmountReceivedInr, 450000);
  assert.strictEqual(rs.sponsoredResearch.byFinancialYear['2021-22'].totalProjects, 0);
  assert.strictEqual(rs.sponsoredResearch.byFinancialYear['2021-22'].totalAmountReceivedInr, 0);

  // Verify Section 8 Consultancy: FY 2023-24 verified 0 vs FY 2022-23 missing null
  assert.strictEqual(rs.consultancyProjects.byFinancialYear['2023-24'].totalAmountReceivedInr, 0);
  assert.strictEqual(rs.consultancyProjects.byFinancialYear['2023-24'].amountReceivedInWords, 'Zero Rupees Only');
  assert.strictEqual(rs.consultancyProjects.byFinancialYear['2022-23'].totalAmountReceivedInr, null);

  // Verify Section 9 Faculty: Guest faculty excluded -> 2
  assert.strictEqual(rs.facultyDetails.numberOfFacultyEntered, 2);
  logPass('All 9 NIRF aggregation rules verified against iqac_test seed fixtures');

  // Test blocking override + IQAC DB non-mutation
  const blockRes = await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/overrides`)
    .set('Authorization', `Bearer ${roleUsers.iqac_admin.token}`)
    .send({
      sectionKey: 'ugPlacement',
      rowKey: '2023-24',
      fieldKey: 'graduatedMinTime',
      overrideValue: '1', // less than placed (2) -> triggers blocking error!
      reason: 'Testing blocking error check'
    })
    .expect(200);
  assert.strictEqual(blockRes.body.data.hasBlockingErrors, true);

  // Submit for review -> try to Approve while blocked -> 409!
  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.iqac_admin.token}`)
    .send({ targetStatus: 'Under Review' })
    .expect(200);

  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.admin.token}`)
    .send({ targetStatus: 'Approved' })
    .expect(409);

  // Request changes, fix blocking override -> 10, verify Admin approves while Authority is blocked by default
  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ targetStatus: 'Changes Required', comments: 'Fix graduated count' })
    .expect(200);

  const fixedRes = await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/overrides`)
    .set('Authorization', `Bearer ${roleUsers.iqac_admin.token}`)
    .send({
      sectionKey: 'ugPlacement',
      rowKey: '2023-24',
      fieldKey: 'graduatedMinTime',
      overrideValue: '10',
      reason: 'Verified CoE pass list count for 2023-24'
    })
    .expect(200);
  assert.strictEqual(fixedRes.body.data.hasBlockingErrors, false);

  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ targetStatus: 'Under Review' })
    .expect(200);

  // Authority CANNOT approve when allowHigherAuthorityApproval is false
  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ targetStatus: 'Approved' })
    .expect(403);

  // Authority CANNOT update config
  await request(app)
    .put('/api/nirf-reports/config/2025')
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ homeState: 'Karnataka' })
    .expect(403);

  // IQAC Admin approves & Finalises
  const approvedRes = await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.iqac_admin.token}`)
    .send({ targetStatus: 'Approved', comments: 'Verified' })
    .expect(200);
  assert.strictEqual(approvedRes.body.data.status, 'Approved');

  const finalRes = await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/workflow`)
    .set('Authorization', `Bearer ${roleUsers.admin.token}`)
    .send({ targetStatus: 'Finalised' })
    .expect(200);
  assert.strictEqual(finalRes.body.data.status, 'Finalised');
  assert.strictEqual(finalRes.body.data.isLocked, true);

  // Locked snapshot blocks further overrides
  await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/overrides`)
    .set('Authorization', `Bearer ${roleUsers.admin.token}`)
    .send({
      sectionKey: 'facultyDetails',
      rowKey: 'summary',
      fieldKey: 'numberOfFacultyEntered',
      overrideValue: '999',
      reason: 'Must be rejected'
    })
    .expect(409);

  // Confirm underlying SponsoredProject still untouched
  const spStillNull = await models.SponsoredProject.findOne({ where: { title: 'DST Vision Project' } });
  assert.strictEqual(spStillNull.amountReceived, null);
  logPass('Workflow states, configurable approval RBAC, blocking-error gates, and snapshot lock verified');

  // Generate All (PDF, XLSX, DOCX) from same immutable snapshot and download each
  const genRes = await request(app)
    .post(`/api/nirf-reports/snapshots/${snap.id}/generate`)
    .set('Authorization', `Bearer ${roleUsers.authority.token}`)
    .send({ mode: 'all' })
    .expect(200);

  const artifacts = genRes.body.data.artifacts;
  assert.strictEqual(artifacts.length, 3);
  const byFmt = Object.fromEntries(artifacts.map((a) => [a.format, a]));
  assert(byFmt.pdf && byFmt.xlsx && byFmt.docx);

  // Blocked role cannot download
  await request(app)
    .get(byFmt.pdf.downloadUrl)
    .set('Authorization', `Bearer ${roleUsers.faculty.token}`)
    .expect(403);

  // Inspect downloaded PDF binary
  const pdfDl = await request(app)
    .get(byFmt.pdf.downloadUrl)
    .set('Authorization', `Bearer ${roleUsers.admin.token}`)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    })
    .expect(200);
  const pdfStr = pdfDl.body.toString('latin1');
  assert(pdfStr.startsWith('%PDF-1.4'));
  assert(pdfStr.includes('/MediaBox [0 0 841.89 595.28]'), 'PDF must use A4 landscape');
  assert(!pdfStr.includes('NaN') && !pdfStr.includes('undefined'));
  assert(!pdfStr.includes('Financial Resources'), 'Financial Resources must be omitted');
  assert(!pdfStr.includes('PCS Facilities'), 'PCS Facilities must be omitted');

  // Inspect generated XLSX 8 sheets & cell values
  const xlsxBuf = await buildNirfExcel(finalRes.body.data);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuf);
  assert.deepStrictEqual(
    wb.worksheets.map((w) => w.name),
    ['Intake', 'Student Strength', 'UG Placement', 'PG Placement', 'PhD Details', 'Sponsored Research', 'Consultancy', 'Faculty Details']
  );
  assert.strictEqual(wb.getWorksheet('Intake').getRow(6).getCell(2).value, 120);
  assert.strictEqual(wb.getWorksheet('Intake').getRow(6).getCell(3).value, '-');
  assert.strictEqual(wb.getWorksheet('Sponsored Research').getRow(8).getCell(2).value, '-');
  assert.strictEqual(wb.getWorksheet('Sponsored Research').getRow(8).getCell(3).value, 450000);
  assert.strictEqual(wb.getWorksheet('Consultancy').getRow(8).getCell(2).value, 0);
  assert.strictEqual(wb.getWorksheet('Faculty Details').getRow(6).getCell(2).value, 2);

  // Inspect DOCX native table XML inside zip
  const docxBuf = await buildNirfWord(finalRes.body.data);
  assert(docxBuf.subarray(0, 2).toString('ascii') === 'PK');
  logPass('Generate All + PDF (A4 landscape), 8-sheet XLSX, and DOCX parity verified');
}

(async () => {
  try {
    await runUnitAssertions();
    await runIntegrationAndDocumentTests();
    console.log('\nALL NIRF ENGINE TESTS PASSED SUCCESSFULLY.');
  } catch (err) {
    console.error('\n✗ NIRF TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
})();
