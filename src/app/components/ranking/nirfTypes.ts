export interface NirfCapabilities {
  canAccess: boolean;
  canGenerate: boolean;
  canDownload: boolean;
  canOverride: boolean;
  canSubmitForReview: boolean;
  canRequestChanges: boolean;
  canApprove: boolean;
  canFinalise: boolean;
  canArchive: boolean;
  canConfigure: boolean;
  canConfigureApprovalPermissions: boolean;
}

export interface NirfPeriodMapping {
  ruleVersion: string;
  reportingYear: number;
  baseAcademicYear: string;
  baseAcademicYearLong: string;
  reportingCutoffDate: string;
  intakeYears: string[];
  studentStrengthYear: string;
  ugPlacementCohorts: Array<{
    firstYearAcademicYear: string;
    lateralEntryAcademicYear: string;
    graduationAcademicYear: string;
  }>;
  pgPlacementCohorts: Array<{
    firstYearAcademicYear: string;
    graduationAcademicYear: string;
  }>;
  phdPursuingTillYear: string;
  phdGraduatedYears: string[];
  financialYears: Array<{
    label: string;
    longLabel: string;
    startDate: string;
    endDate: string;
  }>;
  facultyAssessmentYear: string;
  facultyCutoffDate: string;
}

export interface NirfEligibilityRules {
  homeState?: string;
  facultyCutoffDate?: string | null;
  facultyRequiredStatus?: string[];
  facultyExcludeDesignations?: string[];
  facultyMinServiceMonths?: number;
  requireRegularAssociationType?: boolean;
  studentDeduplicateByRegisterNumber?: boolean;
  excludeInternalSeedMoneyFromSponsored?: boolean;
  approvalPermissions?: {
    approverRoles?: string[];
    finaliserRoles?: string[];
    reviewerRoles?: string[];
    allowHigherAuthorityApproval?: boolean;
  };
}

export interface NirfCycleConfig {
  id: string;
  reportingYear: number;
  ruleVersion: string;
  frameworkCategory: string;
  instituteCode: string;
  instituteName: string;
  baseAcademicYear: string;
  reportingCutoffDate: string | null;
  homeState: string;
  periodMapping: NirfPeriodMapping;
  eligibilityRules: NirfEligibilityRules;
  isActive: boolean;
  notes?: string;
  capabilities: NirfCapabilities;
  latestSnapshot?: NirfSnapshotSummary | null;
}

export type NirfWorkflowStatus =
  | 'Draft'
  | 'Under Review'
  | 'Changes Required'
  | 'Approved'
  | 'Finalised'
  | 'Archived';

export interface NirfValidationSectionResult {
  sectionNumber: number;
  key: string;
  title: string;
  status: 'complete' | 'warning' | 'blocking';
  warnings: string[];
  blockingErrors: string[];
  diagnostics: string[];
}

export interface NirfValidationSummary {
  isValidForApproval: boolean;
  hasBlockingErrors: boolean;
  canGenerateDraft: boolean;
  summary: {
    totalSections: number;
    completeSections: number;
    warningSections: number;
    blockingSections: number;
    warningCount: number;
    blockingErrorCount: number;
  };
  sections: NirfValidationSectionResult[];
}

export interface NirfOverrideRecord {
  id: string;
  snapshotId: string;
  sectionKey: string;
  rowKey: string;
  fieldKey: string;
  cellLabel?: string;
  originalValue: string | null;
  overrideValue: string | null;
  reason: string;
  editedByName?: string;
  editedByRole?: string;
  editedAt: string;
  isActive: boolean;
}

export interface NirfArtifactRecord {
  id: string;
  format: 'pdf' | 'xlsx' | 'docx';
  fileName: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  generatedByName?: string;
  generatedByRole?: string;
  generatedAt: string;
  batchId?: string | null;
  downloadUrl?: string;
}

export interface NirfAuditLogRecord {
  id: string;
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  actorName?: string;
  actorRole?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface NirfSnapshotSummary {
  id: string;
  snapshotCode: string;
  reportingYear: number;
  versionNumber: number;
  ruleVersion: string;
  title: string;
  status: NirfWorkflowStatus;
  checksum: string;
  hasBlockingErrors: boolean;
  warningCount: number;
  isLocked: boolean;
  createdByName?: string;
  createdByRole?: string;
  createdAt: string;
  artifacts?: NirfArtifactRecord[];
}

export interface NirfResolvedSections {
  _appliedOverrides?: Record<
    string,
    {
      id: string;
      originalValue: string | null;
      overrideValue: string | null;
      reason: string;
      editedByName?: string;
      editedAt: string;
    }
  >;
  sanctionedIntake: {
    sectionNumber: number;
    key: 'sanctionedIntake';
    title: string;
    years: string[];
    rows: Array<{
      rowKey: string;
      programLabel: string;
      valuesByYear: Record<string, number | null>;
    }>;
  };
  studentStrength: {
    sectionNumber: number;
    key: 'studentStrength';
    title: string;
    academicYear: string;
    rows: Array<{
      rowKey: string;
      programLabel: string;
      maleStudents: number | null;
      femaleStudents: number | null;
      totalStudents: number | null;
      withinState: number | null;
      outsideState: number | null;
      outsideCountry: number | null;
      economicallyBackward: number | null;
      sociallyChallenged: number | null;
      reimbursementStateCentral: number | null;
      reimbursementInstitution: number | null;
      reimbursementPrivate: number | null;
      reimbursementNone: number | null;
    }>;
  };
  placementHeading: {
    sectionNumber: number;
    key: 'placementHeading';
    title: string;
    isParentHeadingOnly: boolean;
    note?: string;
  };
  ugPlacement: {
    sectionNumber: number;
    key: 'ugPlacement';
    title: string;
    rows: Array<{
      rowKey: string;
      firstYearAcademicYear: string;
      firstYearIntake: number | null;
      firstYearAdmitted: number | null;
      lateralEntryAcademicYear: string;
      lateralEntryAdmitted: number | null;
      graduationAcademicYear: string;
      graduatedMinTime: number | null;
      studentsPlaced: number | null;
      medianSalaryInr: number | null;
      medianSalaryWords: string;
      medianSalaryDisplay: string;
      higherStudiesSelected: number | null;
    }>;
  };
  pgPlacement: {
    sectionNumber: number;
    key: 'pgPlacement';
    title: string;
    rows: Array<{
      rowKey: string;
      firstYearAcademicYear: string;
      firstYearIntake: number | null;
      firstYearAdmitted: number | null;
      graduationAcademicYear: string;
      graduatedMinTime: number | null;
      studentsPlaced: number | null;
      medianSalaryInr: number | null;
      medianSalaryWords: string;
      medianSalaryDisplay: string;
      higherStudiesSelected: number | null;
    }>;
  };
  phdDetails: {
    sectionNumber: number;
    key: 'phdDetails';
    title: string;
    pursuingTillYear: string;
    pursuing: {
      fullTime: number | null;
      partTime: number | null;
      totalStudents: number | null;
    };
    graduatedYears: string[];
    graduatedRows: Array<{
      rowKey: 'FULL_TIME' | 'PART_TIME';
      modeLabel: string;
      valuesByYear: Record<string, number | null>;
    }>;
  };
  sponsoredResearch: {
    sectionNumber: number;
    key: 'sponsoredResearch';
    title: string;
    financialYears: string[];
    byFinancialYear: Record<
      string,
      {
        financialYear: string;
        totalProjects: number | null;
        totalFundingAgencies: number | null;
        totalAmountReceivedInr: number | null;
        amountReceivedInWords: string;
      }
    >;
  };
  consultancyProjects: {
    sectionNumber: number;
    key: 'consultancyProjects';
    title: string;
    financialYears: string[];
    byFinancialYear: Record<
      string,
      {
        financialYear: string;
        totalProjects: number | null;
        totalClientOrganizations: number | null;
        totalAmountReceivedInr: number | null;
        amountReceivedInWords: string;
      }
    >;
  };
  facultyDetails: {
    sectionNumber: number;
    key: 'facultyDetails';
    title: string;
    assessmentYear: string;
    numberOfFacultyEntered: number | null;
    _meta?: Record<string, unknown>;
  };
}

export interface NirfSnapshotDetail extends NirfSnapshotSummary {
  periodMapping: NirfPeriodMapping;
  eligibilityRules: NirfEligibilityRules;
  rawSections: NirfResolvedSections;
  resolvedSections: NirfResolvedSections;
  validationSummary: NirfValidationSummary;
  dataProvenance: Record<string, unknown>;
  reviewComments?: string | null;
  submittedAt?: string | null;
  submittedByName?: string | null;
  approvedAt?: string | null;
  approvedByName?: string | null;
  finalisedAt?: string | null;
  finalisedByName?: string | null;
  overrides: NirfOverrideRecord[];
  artifacts: NirfArtifactRecord[];
  auditLogs: NirfAuditLogRecord[];
  capabilities: NirfCapabilities;
}

const ALLOWED_NIRF_ROLES = new Set(['admin', 'system_admin', 'iqac_admin', 'authority']);

export function hasNirfUiAccess(
  user: { role?: string; isSystemAdmin?: boolean } | null | undefined
): boolean {
  if (!user) return false;
  if (user.isSystemAdmin === true) return true;
  const role = String(user.role || '').trim().toLowerCase();
  return ALLOWED_NIRF_ROLES.has(role);
}
