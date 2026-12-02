import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useTableVirtualization } from '../hooks/useTableVirtualization';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Badge } from './ui/badge';
import { FileSpreadsheet, AlertTriangle, CheckCircle, UploadCloud, Info, Download, RefreshCw, Edit2, X, AlertCircle, ExternalLink, FolderOpen, FolderPlus, FolderUp, FilePlus, Eye, Award, FileText } from 'lucide-react';
import { useAcademicHierarchy } from '../hooks/useAcademicHierarchy';
import { normalizeAcademicYear, normalizeDepartmentName, normalizeDesignationName } from './FacultyDetailsPage';
import { CitationsBulkUploadFlow } from './CitationsBulkUploadFlow';
import { validateBulkFilename } from '../utils/publicationFilenameValidator';

const formatDateToISO = (dateStr: string): string | null => {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed || trimmed.toLowerCase() === 'nil' || trimmed.toLowerCase() === 'n/a') return null;

  // If it's already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const parts = trimmed.split(/[\/\-\.]/);
  if (parts.length === 3) {
    let day = parts[0];
    let month = parts[1];
    let year = parts[2];

    // If day is 4 digits (e.g. YYYY/MM/DD)
    if (day.length === 4) {
      const temp = day;
      day = year;
      year = temp;
    }

    // Pad day and month
    if (day.length === 1) day = '0' + day;
    if (month.length === 1) month = '0' + month;
    if (year.length === 2) {
      year = '20' + year; // Assume 20xx
    }

    if (day.length === 2 && month.length === 2 && year.length === 4) {
      const m = parseInt(month);
      const d = parseInt(day);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        return `${year}-${month}-${day}`;
      }
    }
  }

  return trimmed;
};

/**
 * Extracts Employee ID from the beginning of a filename (e.g. 2043_Adarsh_S_V.xlsx -> '2043')
 * Preserves leading zeros and string format.
 */
const extractEmployeeIdFromFilename = (filename: string): string | null => {
  if (!filename) return null;
  const base = filename.replace(/\.[^/.]+$/, '').trim();
  // Standard format: EmpID_Faculty_Name
  // 1. Prefixed format e.g. CU-991_Dr_Smith, F_5432_Paper
  const matchPrefixed = base.match(/^([A-Za-z]{1,4}[-_]\d+)(?:[_\-\s]|$)/);
  if (matchPrefixed) {
    return matchPrefixed[1];
  }
  // 2. Alphanumeric or numeric e.g. EMP001_Rajesh, 2043_Adarsh, 00123_Name, 2043-Adarsh
  const matchAlphaNum = base.match(/^([A-Za-z]*\d+)(?:[_\-\s]|$)/);
  if (matchAlphaNum) {
    const token = matchAlphaNum[1].trim();
    if (!['publications', 'publication', 'scopus', 'wos', 'template', 'data', 'export', 'file', 'iqac'].includes(token.toLowerCase())) {
      return token;
    }
  }
  // 3. Fallback: first token delimited by _ or space or -
  const matchFirst = base.match(/^([A-Za-z0-9]+)(?:[_\-\s]|$)/);
  if (matchFirst) {
    const token = matchFirst[1].trim();
    if (!['publications', 'publication', 'scopus', 'wos', 'template', 'data', 'export', 'file', 'iqac'].includes(token.toLowerCase())) {
      return token;
    }
  }
  return null;
};

const normalizeGender = (val: string): 'Male' | 'Female' | 'Other' | null => {
  if (!val) return null;
  const cleaned = val.trim().toLowerCase();
  if (cleaned === 'male' || cleaned === 'm') return 'Male';
  if (cleaned === 'female' || cleaned === 'f') return 'Female';
  if (cleaned === 'other' || cleaned === 'o') return 'Other';
  return null;
};

// RFC 4180-compliant CSV Tokenizer
const tokenizeCsv = (input: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        field += ch;
        i++;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
        i++;
      } else if (ch === '\r' && input[i + 1] === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i += 2;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else {
        field += ch;
        i++;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
};

export interface PublicationFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  employeeId: string | null;
  facultyName: string | null;
  department: string | null;
  indexing: string;
  status: 'ready' | 'needs_review' | 'error';
  errorMessage?: string;
  records: any[];
}

export interface FacultyDirectoryMember {
  id: string;
  employeeId: string;
  name: string;
  department: string;
  designation?: string;
  academicYear?: string;
  hasConflict?: boolean;
}

export interface BulkUploadDialogProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  onSuccess: () => void;
  uploadType?: 'achievements' | 'placements' | 'faculty' | 'students' | 'departments' | 'consultancy' | 'departmental-activities' | 'publications' | 'citations' | 'patents' | 'sponsored-projects' | 'sponsored-research' | 'awards' | 'e-contents' | 'professional-developments' | 'invited-talks' | 'periodicals';
  initialMode?: 'publications' | 'citations';
  defaultPlacementType?: 'placement' | 'internship';
}

const AWARDS_HEADERS = [
  'EmpId',
  'Name of Recognition',
  'Description',
  'Date of Recognition',
  'Recognised Agency Type',
  'Recognising Agency Name',
  'Proof URL'
];

const AWARDS_REQUIRED = [
  'EmpId',
  'Name of Recognition',
  'Date of Recognition',
  'Recognised Agency Type'
];

const ECON_HEADERS = [
  'EmpId',
  'Title',
  'E-Content Platform',
  'Publication Date',
  'URL',
  'Content Type',
  'Proof URL'
];

const ECON_REQUIRED = [
  'EmpId',
  'Title',
  'E-Content Platform',
  'Publication Date',
  'Content Type'
];

export interface ModuleUploadColumn {
  header: string;
  mandatory?: boolean;
}

export interface ModuleUploadConfig {
  key: string;
  label: string;
  columns: ModuleUploadColumn[];
  sampleRow1: any[];
  sampleRow2?: any[];
  csvFileName: string;
  excelFileName: string;
}

export const MODULE_UPLOAD_CONFIGS: Record<string, ModuleUploadConfig> = {
  'professional-developments': {
    key: 'professional-developments',
    label: 'Professional Developments',
    columns: [
      { header: 'Name', mandatory: false },
      { header: 'EmpID', mandatory: false },
      { header: 'Name of the Programme', mandatory: true },
      { header: 'Start Date', mandatory: true },
      { header: 'End Date', mandatory: false },
      { header: 'Duration (In Days)', mandatory: false },
      { header: 'Organized By', mandatory: false },
      { header: 'Organisation Name', mandatory: false },
      { header: 'Programme Type', mandatory: false },
      { header: 'Role', mandatory: false },
      { header: 'Proof URL', mandatory: false }
    ],
    sampleRow1: ['Dr. Rajesh Kumar', '1028', 'Advanced Faculty Development Programme in AI & Machine Learning', '2024-06-10', '2024-06-21', 12, 'Center for Research', 'IIT Madras', 'Faculty Development Programme (FDP)', 'Participant', 'https://example.com/proof/fdp1.pdf'],
    sampleRow2: ['Dr. Guest Scholar', '', 'Workshop on Cloud Native Architecture', '2024-08-15', '', 1, 'Department of CSE', 'CHRIST (Deemed to be University)', 'Workshop', 'Resource Person', ''],
    csvFileName: 'professional_developments_bulk_template.csv',
    excelFileName: 'professional_developments_bulk_template.xlsx'
  },
  'invited-talks': {
    key: 'invited-talks',
    label: 'Invited Talks',
    columns: [
      { header: 'Name', mandatory: false },
      { header: 'EmpID', mandatory: false },
      { header: 'Title', mandatory: true },
      { header: 'Type of Program', mandatory: false },
      { header: 'Organization', mandatory: false },
      { header: 'Media', mandatory: false },
      { header: 'Proof URL', mandatory: false }
    ],
    sampleRow1: ['Dr. Rajesh Kumar', '1028', 'Keynote on Future of Edge Computing in Smart Cities', 'Keynote Address', 'IEEE International Conference on Edge AI', 'In-Person / Offline', 'https://example.com/proof/keynote1.pdf'],
    sampleRow2: ['Prof. Elena Smith', '', 'Guest Lecture on Ethical AI in Higher Education', 'Guest Lecture', 'Oxford Academic Forum', 'Virtual / Online', ''],
    csvFileName: 'invited_talks_bulk_template.csv',
    excelFileName: 'invited_talks_bulk_template.xlsx'
  },
  'periodicals': {
    key: 'periodicals',
    label: 'Periodicals',
    columns: [
      { header: 'Name', mandatory: false },
      { header: 'EmpID', mandatory: false },
      { header: 'Periodical Name', mandatory: true },
      { header: 'Publication Date', mandatory: true },
      { header: 'Publication Type', mandatory: false },
      { header: 'Type of Periodical', mandatory: false },
      { header: 'URL', mandatory: false },
      { header: 'Proof URL', mandatory: false }
    ],
    sampleRow1: ['Dr. Rajesh Kumar', '1028', 'The Hindu - National Daily', '2024-07-14', 'Newspaper Article / Op-Ed', 'National', 'https://www.thehindu.com/opinion/op-ed/ai-in-education', 'https://example.com/proof/thehindu_article.pdf'],
    sampleRow2: ['Dr. Guest Writer', '', 'Times Higher Education Campus Insight', '2024-10-02', 'Magazine Feature', 'International', 'https://technologymagazine.com/green-data', ''],
    csvFileName: 'periodicals_bulk_template.csv',
    excelFileName: 'periodicals_bulk_template.xlsx'
  }
};

const PROF_DEV_HEADERS = MODULE_UPLOAD_CONFIGS['professional-developments'].columns.map(c => c.header);
const PROF_DEV_REQUIRED = MODULE_UPLOAD_CONFIGS['professional-developments'].columns.filter(c => c.mandatory).map(c => c.header);

const INVITED_TALKS_HEADERS = MODULE_UPLOAD_CONFIGS['invited-talks'].columns.map(c => c.header);
const INVITED_TALKS_REQUIRED = MODULE_UPLOAD_CONFIGS['invited-talks'].columns.filter(c => c.mandatory).map(c => c.header);

const PERIODICALS_HEADERS = MODULE_UPLOAD_CONFIGS['periodicals'].columns.map(c => c.header);
const PERIODICALS_REQUIRED = MODULE_UPLOAD_CONFIGS['periodicals'].columns.filter(c => c.mandatory).map(c => c.header);

const SPONSORED_RESEARCH_HEADERS = [
  'Project Title',
  'Principal Investigator',
  'Co-Investigators',
  'Funding Agency',
  'Scheme / Program',
  'Agency Type',
  'Sanction Order No',
  'Sanction Date',
  'Sanction Year',
  'Start Date',
  'End Date',
  'Project Duration',
  'Sanctioned Amount (INR)',
  'Amount Received (INR)',
  'Status',
  'Progress (%)',
  'Department',
  'Sanction Letter',
  'Fund Receipt / Utilization Certificate (UC)',
  'Project URL',
  'Description'
];

const SPONSORED_RESEARCH_REQUIRED = [
  'Project Title',
  'Principal Investigator',
  'Funding Agency'
];

const PATENTS_HEADERS = [
  'Title',
  'Inventors',
  'Application No',
  'Patent No',
  'Status',
  'Patent Type',
  'Department',
  'Filing Date',
  'Publication Date',
  'Grant Date',
  'License Date',
  'Commercial Partner',
  'Revenue Generated (INR)',
  'Patent URL',
  'Proof',
  'Abstract'
];

const PATENTS_REQUIRED = [
  'Title',
  'Inventors'
];

const PUBLICATIONS_HEADERS = [
  'Authors',
  'Author full names',
  'Title',
  'Year',
  'Source title',
  'Cited by',
  'DOI',
  'Link',
  'Publisher',
  'ISSN',
  'ISBN',
  'CODEN'
];

const PUBLICATIONS_REQUIRED = [
  'Title',
  'Authors',
  'Source title'
];

const CONSULTANCY_HEADERS = [
  'EmpId',
  'Name of Consultancy Project',
  'Agency Name',
  'Agency Contact Email',
  'Agency Contact Number',
  'Start Date',
  'Expected End Date',
  'Project Type',
  'Actual Completion Date',
  'Project Status',
  'Contract Value (INR in Lakhs)',
  'Revenue Generated (INR in Lakhs)',
  'Amount Received (INR in Lakhs)',
  'Scope of Work / Deliverables Summary',
  'Agreement / Work Order',
  'Invoice',
  'Payment Receipt'
];

const CONSULTANCY_REQUIRED = [
  'EmpId',
  'Name of Consultancy Project',
  'Agency Name',
  'Start Date',
  'Project Type',
  'Project Status'
];

const DEPARTMENT_HEADERS = [
  'Code',
  'Name',
  'HOD Name',
  'HOD Email',
  'Established Year',
  'Phone',
  'Description'
];

const DEPARTMENT_REQUIRED = [
  'Code',
  'Name'
];

const STUDENT_HEADERS = [
  'Register No',
  'Student Name',
  'Class Name',
  'Application No',
  'Gender',
  'Date Of Birth',
  'Mobile No',
  'Nationality',
  'Caste',
  'Current City',
  'Current State',
  'Permanent City',
  'Permanent State',
  'Permanent Country',
  'Parent Mobile No',
  'Handicapped',
  'Handicapped Description',
  'Campus',
  'Disability: (YES/NO)',
  'Department',
  'Program Level'
];

const STUDENT_REQUIRED = [
  'Register No',
  'Student Name'
];

const DEPARTMENTAL_ACTIVITY_HEADERS = [
  'Academic Year',
  'Campus',
  'School',
  'Department',
  'Activity Category',
  'Title',
  'Report Details',
  'Event Date',
  'Status',
  'Pending Notes'
];

const DEPARTMENTAL_ACTIVITY_REQUIRED = [
  'Department',
  'Activity Category',
  'Title'
];

const DEPARTMENTAL_ACTIVITY_MATRIX_HEADERS = [
  'No. of Departments',
  'Faculty Development Activities',
  'Seminar / Talks/ Training Programs',
  'Club Association',
  'Seminar/ Conference/ Guest Talks',
  'Awards and Recognitions',
  'Workshops and Skill Development',
  'Student Development Programme',
  'Industrial Visit',
  'Social Outreach Program',
  'Guest Lectures',
  'Memorandum of Understanding',
  'Extension Activity',
  'Student Publications',
  'Best Practices',
  'SDG Related Events',
  'Departmental Events',
  'Pending'
];

const normalizeDeptName = (raw: string): string => {
  const str = raw.trim().toLowerCase();
  if (str.includes('architecture') || str.includes('soa') || str.includes('arch')) return 'School of Architecture';
  if (str.includes('ai') || str.includes('data science')) return 'AI and Data Science Engineering';
  if (str.includes('civil')) return 'Civil Engineering';
  if (str.includes('computer science') || str.includes('cse')) return 'Computer Science and Engineering';
  if (str.includes('electrical')) return 'Electrical and Electronics Engineering';
  if (str.includes('electronics') || str.includes('ece')) return 'Electronics and Communication Engineering';
  if (str.includes('mechanical') || str.includes('auto')) return 'Mechanical and Automobile Engineering';
  if (str.includes('science') || str.includes('humanities')) return 'Science and Humanities (Engineering)';
  return raw.trim();
};

const normalizeCategoryHeader = (header: string): string => {
  const h = header.toLowerCase().trim();
  if (h.includes('faculty dev')) return 'Faculty Development Activities';
  if (h.includes('seminar') && h.includes('talks')) return 'Seminar / Talks / Training Program';
  if (h.includes('club') || h.includes('cash association')) return 'Club Association';
  if (h.includes('seminar') || h.includes('conference')) return 'Seminar / Conference / Guest Talks';
  if (h.includes('award') || h.includes('recognition')) return 'Awards and Recognitions';
  if (h.includes('workshop') || h.includes('skill')) return 'Workshops and Skill Development';
  if (h.includes('student dev')) return 'Student Development Program';
  if (h.includes('industrial visit') || h.includes('inndustrial')) return 'Industrial Visit';
  if (h.includes('social outreach')) return 'Social Outreach Program';
  if (h.includes('guest lecture')) return 'Guest Lectures';
  if (h.includes('memorandum') || h.includes('mou') || h.includes('understanding')) return 'Memorandum of Understanding';
  if (h.includes('extension')) return 'Extension Activity';
  if (h.includes('publication')) return 'Student Publications';
  if (h.includes('best practice')) return 'Best Practices';
  if (h.includes('sdg')) return 'SDG Related Events';
  return header.trim();
};

// ---- Faculty CSV column definitions ----
const FACULTY_HEADERS = [
  'EmpId',
  'Name',
  'Official Email ID',
  'Designation',
  'Department',
  'Gender',
  'Nationality',
  'Date of birth',
  'PanCard No',
  'Date Of Joining',
  'Previous Teaching Experince Years',
  'Previous Teaching Experince Months',
  'Previous Industry Experince Years',
  'Previous Industry Experince Months',
  'Qualification Level',
  'Highest Qualification',
  'Experience in CU - Years',
  'Experience in CU - Months',
  'Total Current Experience - Years',
  'Total Current Experience - Months',
  'Permanent City',
  'Permanent State',
  'Permanent Country',
];

const FACULTY_REQUIRED = ['EmpId', 'Name', 'Designation', 'Department'];

export type UploadStage = 'upload' | 'validation' | 'preview' | 'confirm' | 'summary';

const UPLOAD_STAGES: { id: UploadStage; label: string; number: number }[] = [
  { id: 'upload', label: '1. Upload', number: 1 },
  { id: 'validation', label: '2. Validation', number: 2 },
  { id: 'preview', label: '3. Preview', number: 3 },
  { id: 'confirm', label: '4. Confirmation', number: 4 },
  { id: 'summary', label: '5. Summary', number: 5 },
];

export function BulkUploadDialog({ isOpen, onClose, token: propToken, onSuccess, uploadType = 'achievements', initialMode, defaultPlacementType }: BulkUploadDialogProps) {
  const rawToken = propToken || localStorage.getItem('token') || (() => {
    try {
      const u = localStorage.getItem('iqac_user');
      return u ? JSON.parse(u)?.token : null;
    } catch {
      return null;
    }
  })() || '';
  const token = rawToken && rawToken !== 'undefined' && rawToken !== 'null' ? rawToken : '';
  const [file, setFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [parseError, setParseError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadErrorsList, setUploadErrorsList] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [currentStage, setCurrentStage] = useState<UploadStage>('upload');
  const [importResult, setImportResult] = useState<{
    count?: number;
    createdCount?: number;
    linkedCount?: number;
    duplicatesCount?: number;
    errorsCount?: number;
    offerLettersCount?: number;
    message?: string;
    success?: boolean;
    data?: any[];
    duplicates?: any[];
    errors?: any[];
    summary?: any;
    rowResults?: any[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { campusList, schoolList, departmentList } = useAcademicHierarchy();
  const FIXED_DEPARTMENTS = React.useMemo(() => {
    const set = new Set<string>();
    departmentList.forEach(d => {
      if (d) set.add(normalizeDepartmentName(d));
    });
    if (set.size === 0) {
      return [
        'Civil Engineering',
        'Computer Science and Engineering',
        'Electronics and Communication Engineering',
        'Electrical and Electronics Engineering',
        'Mechanical and Automobile Engineering',
        'Sciences and Humanities (Engineering)',
        'AI and Data Science Engineering',
        'School of Architecture'
      ];
    }
    return Array.from(set).filter(Boolean).sort();
  }, [departmentList]);
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');

  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>('2024-2025');
  const [selectedCampus, setSelectedCampus] = useState<string>('Kengeri Campus');
  const [selectedSchool, setSelectedSchool] = useState<string>('School of Engineering and Technology');
  const [selectedPublicationIndexing, setSelectedPublicationIndexing] = useState<string>('Scopus');
  const [selectedPublicationYear, setSelectedPublicationYear] = useState<string>('2024');
  const [previewFilter, setPreviewFilter] = useState<'all' | 'ready' | 'needs_review' | 'duplicate' | 'invalid'>('all');

  const previewTableContainerRef = useRef<HTMLDivElement>(null);
  const filteredModernPreviewData = useMemo(() => {
    return previewData.filter(r => {
      if (previewFilter === 'ready') return r._rowStatus === 'ready';
      if (previewFilter === 'needs_review') return r._rowStatus === 'needs_review';
      if (previewFilter === 'duplicate') return r._rowStatus === 'duplicate';
      if (previewFilter === 'invalid') return r._rowStatus === 'invalid';
      return true;
    });
  }, [previewData, previewFilter]);

  const {
    isVirtual: isPreviewTableVirtual,
    paddingTop: previewTablePaddingTop,
    paddingBottom: previewTablePaddingBottom,
    renderedItems: renderedModernPreviewItems,
  } = useTableVirtualization<any>({
    rows: filteredModernPreviewData,
    parentRef: previewTableContainerRef,
    estimateRowHeight: 44,
    threshold: 20,
    mode: 'auto',
    getItemKey: (idx) => filteredModernPreviewData[idx]?._rowId || filteredModernPreviewData[idx]?.rowIndex || idx,
  });
  const [editingPublicationRow, setEditingPublicationRow] = useState<{ index: number; data: any } | null>(null);
  const [viewingPublicationRow, setViewingPublicationRow] = useState<{ index: number; data: any } | null>(null);
  const [publicationUploadMode, setPublicationUploadMode] = useState<'publications' | 'citations'>(
    initialMode || (uploadType === 'citations' ? 'citations' : 'publications')
  );

  useEffect(() => {
    if (isOpen) {
      if (initialMode) {
        setPublicationUploadMode(initialMode);
      } else if (uploadType === 'citations') {
        setPublicationUploadMode('citations');
      }
      if (defaultPlacementType) {
        setSelectedPlacementType(defaultPlacementType);
      }
    }
  }, [isOpen, initialMode, uploadType, defaultPlacementType]);

  // Placements & Internships V2.1 state
  const [selectedPlacementType, setSelectedPlacementType] = useState<'placement' | 'internship'>('placement');
  const [placementOfferLetterFiles, setPlacementOfferLetterFiles] = useState<Record<string, File>>({});
  const [activePlacementTempId, setActivePlacementTempId] = useState<string | null>(null);
  const [isVerifyingPlacements, setIsVerifyingPlacements] = useState<boolean>(false);
  const [placementVerificationSummary, setPlacementVerificationSummary] = useState<any>(null);
  const placementFileInputRef = useRef<HTMLInputElement>(null);

  // Publications Multi-File & Folder upload state
  const [publicationFiles, setPublicationFiles] = useState<PublicationFileItem[]>([]);
  const [facultyLookup, setFacultyLookup] = useState<Record<string, FacultyDirectoryMember>>({});
  const multiFileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const isPlacement = uploadType === 'placements';
  const isFaculty = uploadType === 'faculty';
  const isStudent = uploadType === 'students';
  const isDepartment = uploadType === 'departments';
  const isConsultancy = uploadType === 'consultancy';
  const isDepartmentalActivity = uploadType === 'departmental-activities';
  const isPublication = uploadType === 'publications' || uploadType === 'citations';
  const isPatent = uploadType === 'patents';
  const isSponsored = uploadType === 'sponsored-projects' || uploadType === 'sponsored-research';
  const isAwards = uploadType === 'awards';
  const isEContent = uploadType === 'e-contents';
  const isProfessionalDevelopment = uploadType === 'professional-developments';
  const isInvitedTalk = uploadType === 'invited-talks';
  const isPeriodical = uploadType === 'periodicals';
  const isModernUpload = isPublication || isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical;

  // Load verified faculty lookup directory on open for publications upload
  useEffect(() => {
    if (isOpen && isPublication && token) {
      const fetchFacultyDirectory = async () => {
        try {
          const rawApi = import.meta.env.VITE_API_URL || 'http://localhost:5000';
          const baseUrl = rawApi.replace(/\/+$/, '');
          const res = await fetch(`${baseUrl}/api/publications/faculty-directory`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const data = await res.json();
          if (data.success && data.data) {
            setFacultyLookup(data.data);
          }
        } catch (err) {
          console.error('Failed to load faculty directory for publications upload:', err);
        }
      };
      fetchFacultyDirectory();
    }
  }, [isOpen, isPublication, token]);

  const resetState = () => {
    setFile(null);
    setPublicationFiles([]);
    setPublicationUploadMode(initialMode || (uploadType === 'citations' ? 'citations' : 'publications'));
    setPreviewData([]);
    setParseError('');
    setUploadError('');
    setUploadErrorsList([]);
    setSuccessMsg('');
    setCurrentStage('upload');
    setImportResult(null);
    setSelectedDepartment('');
    setSelectedAcademicYear('2024-2025');
    setSelectedCampus('Kengeri Campus');
    setSelectedSchool('School of Engineering and Technology');
    setSelectedPlacementType('placement');
    setPlacementOfferLetterFiles({});
    setActivePlacementTempId(null);
    setIsVerifyingPlacements(false);
    setPlacementVerificationSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (placementFileInputRef.current) {
      placementFileInputRef.current.value = '';
    }
    if (multiFileInputRef.current) {
      multiFileInputRef.current.value = '';
    }
    if (folderInputRef.current) {
      folderInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadTemplate = () => {
    let csvContent = '';
    let fileName = 'bulk_template.csv';

    if (isSponsored) {
      csvContent =
        SPONSORED_RESEARCH_HEADERS.join(',') + '\n' +
        `"Autonomous Aerial Edge Computing Swarm for Precision Agriculture","Dr. Rajesh Kumar","Dr. Priya Sharma, Dr. Deepa Singh","Department of Science and Technology (DST) - SERB","CRG (Core Research Grant)","Government (National)","DST/SERB/2024/CRG-0891","2024-03-15",2024,"2024-04-01","2027-03-31","3 Years (36 Months)",4850000,2425000,"Ongoing",45,"Computer Science and Engineering","https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptdds7/view","https://drive.google.com/file/d/1CyjNWt1YSB6oGNeLwCeCakhnVvrqueet8/view","https://serb.gov.in","Multi-UAV cooperative reinforcement learning framework."\n` +
        `"Low-Cost Nanostructured Photocatalytic Wastewater Remediation","Dr. Suresh Menon","Dr. Anita Rao","AICTE - Research Promotion Scheme (RPS)","RPS Grant-in-Aid","Government (National)","AICTE/RPS/8-45/2023-24","2023-11-20",2023,"2024-01-01","2026-12-31","3 Years (36 Months)",2200000,2200000,"Ongoing",60,"Civil Engineering","https://drive.google.com/file/d/1DzkOXu2ZTC7pHOfMxDfDbliowwsrvvfu9/view","","https://aicte-india.org","Visible light responsive titanium dioxide membrane filtration."`;
      fileName = 'sponsored_projects_bulk_template.csv';
    } else if (isPatent) {
      csvContent =
        PATENTS_HEADERS.join(',') + '\n' +
        `"AI-Driven Smart Grid Energy Optimization & Load Forecasting","Dr. Rajesh Kumar, Dr. Priya Sharma","202441012345","IN-PAT-456789","Granted","National (Indian)","Computer Science and Engineering","2023-08-15","2024-02-10","2024-11-20","2025-01-15","Schneider Electric India",1500000,"https://ipindiaonline.gov.in/patentsearch","https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptdds7/view","Novel AI algorithm minimizing line loss in microgrids."\n` +
        `"Biodegradable Chitosan-Silica Nanocomposite Membrane for Effluent Treatment","Dr. Suresh Menon, Dr. Anita Rao","PCT/IN2023/050123","","Published","International (PCT)","Civil Engineering","2023-11-05","2024-05-12","","","",0,"https://patentscope.wipo.int","","Eco-friendly membrane technology for industrial dye and heavy metal removal."`;
      fileName = 'patents_bulk_template.csv';
    } else if (isConsultancy) {
      csvContent =
        CONSULTANCY_HEADERS.join(',') + '\n' +
        `"3489, 2043","AI-Driven Quality Assurance Framework for Manufacturing","Apex Robotics Ltd","projects@apexrobotics.in","+91 9876543210","15/08/2024","14/08/2025","Collaborative","","On Going",15.50,12.00,8.00,"Design and deployment of machine vision quality inspection models.","https://drive.google.com/file/d/1SAMPLE_AGREEMENT_ID/view","https://drive.google.com/file/d/1SAMPLE_INVOICE_ID/view","https://drive.google.com/file/d/1SAMPLE_RECEIPT_ID/view"\n` +
        `"1028","Sustainable Energy Optimization & Grid Feasibility Study","CleanTech Energy Solutions","consulting@cleantech.org","+91 9123456789","10/02/2024","10/11/2024","Sole","05/11/2024","Completed",8.00,8.00,8.00,"Techno-economic viability report on rooftop microgrid installation.","https://drive.google.com/file/d/1SAMPLE_AGREEMENT_2/view","https://drive.google.com/file/d/1SAMPLE_INVOICE_2/view","https://drive.google.com/file/d/1SAMPLE_RECEIPT_2/view"`;
      fileName = 'consultancy_bulk_template.csv';
    } else if (isFaculty) {
      csvContent =
        FACULTY_HEADERS.join(',') + '\n' +
        `EMP001,"Dr. Rajesh Kumar",rajesh.kumar@christuniversity.in,Professor,"Computer Science and Engineering",Male,Indian,1980-05-15,ABCPK1234D,2010-07-01,5,6,3,0,PhD,"Ph.D. in Computer Science",13,6,22,0,Bengaluru,Karnataka,India\n` +
        `EMP002,"Ms. Priya Sharma",priya.sharma@christuniversity.in,"Assistant Professor","Electronics and Communication Engineering",Female,Indian,1990-03-22,XYZPS5678E,2018-08-01,2,0,0,0,PG,"M.Tech in VLSI",5,11,7,11,Bengaluru,Karnataka,India`;
      fileName = 'faculty_bulk_template.csv';
    } else if (isStudent) {
      csvContent =
        STUDENT_HEADERS.join(',') + '\n' +
        `"2460301","Aarav Sharma","3A B.Tech CSE","APP12345","Male","2002-04-12","9876543210","Indian","General","Bengaluru","Karnataka","Bengaluru","Karnataka","India","9876543211","NO","","Kengeri Campus","NO","Computer Science and Engineering","UG"\n` +
        `"2460302","Ananya Rao","3B B.Tech ADSE","APP12346","Female","2003-09-25","9876543212","Indian","General","Bengaluru","Karnataka","Mysuru","Karnataka","India","9876543213","NO","","Kengeri Campus","NO","AI and Data Science Engineering","UG"\n` +
        `"2560301","Diya Patel","Research Scholar","APP12347","Female","1998-11-15","9876543214","Indian","General","Bengaluru","Karnataka","Hubballi","Karnataka","India","9876543215","NO","","Kengeri Campus","NO","Civil Engineering","PhD"`;
      fileName = 'students_bulk_template.csv';
    } else if (isDepartment) {
      csvContent =
        DEPARTMENT_HEADERS.join(',') + '\n' +
        `CSE,"Computer Science and Engineering","Dr. Rajesh Kumar","hod.cse@christuniversity.in",2005,"080-1234567","Focus on Software Development, AI, and Cloud Computing."\n` +
        `ECE,"Electronics and Communication Engineering","Dr. Priya Sharma","hod.ece@christuniversity.in",2006,"080-1234568","Focus on Signal Processing, VLSI Design, and Embedded Systems."`;
      fileName = 'departments_bulk_template.csv';
    } else if (isPlacement) {
      const isIntern = selectedPlacementType === 'internship';
      csvContent = isIntern
        ? "Name,Register Number,Designation/Role,Company,Monthly Stipend (INR),Proof\n" +
          "\"Jane Smith\",\"2447002\",\"Frontend Developer Intern\",\"Microsoft India\",45000,\"https://drive.google.com/file/d/example1/view\"\n" +
          "\"Arun Kumar\",\"2447003\",\"Hardware Intern\",\"Texas Instruments\",0,\"\"\n" +
          "\"Priya Sharma\",\"2447004\",\"Data Analyst Intern\",\"Samsung R&D\",\"\",\"https://drive.google.com/file/d/example2/view\""
        : "Register Number,Academic Year,Name,Department,Program,Designation/Role,Company,Package\n" +
          "\"2447001\",\"2024-25\",\"John Doe\",\"Computer Science and Engineering\",\"B.Tech Computer Science and Engineering\",\"Software Development Engineer\",\"Google India\",14.50\n" +
          "\"2447004\",\"2024-25\",\"Priya Sharma\",\"AI and Data Science Engineering\",\"B.Tech (Artificial Intelligence and Machine Learning)\",\"Data Engineer\",\"Samsung R&D\",8.50";
      fileName = isIntern ? 'internships_bulk_template.csv' : 'placements_bulk_template.csv';
    } else if (isDepartmentalActivity) {
      csvContent =
        DEPARTMENTAL_ACTIVITY_MATRIX_HEADERS.map(h => `"${h}"`).join(',') + '\n' +
        `"AI and Data Science Engineering","Reports 2025","Reports 2025","-","-","-","-","Reports 2025","Reports 2025","-","-","2 MoUs 2025","Reports 2025-2026","Reports 2025-26","-","-","No Events found","Extension Activity - Reports 2026\nStudent Publications - 2026"\n` +
        `"Civil Engineering","-","-","-","Reports 2017 to Reports 2020","-","Reports 2015 to Reports 2024","-","Reports 2010, Reports 2019","-","-","-","-","-","-","-","No Events found","Workshops and Skill Development - Reports 2020\nIndustrial Visit - Reports 2017, Reports 2020"\n` +
        `"Computer Science and Engineering","Reports 2015 to Reports 2025","Reports 2015 to Reports 2025","-","-","Reports 2021-2022, Reports 2022-2023","-","Reports 2015 to Reports 2025","Reports 2015-18, Reports 2025","-","-","Compiled MoUs","Reports 2025-2026","Reports 2025-2026","-","-","No Events found","Student Development Programme - Reports 2017, Reports 2018"\n` +
        `"Electrical and Electronics Engineering","Reports 2017, Reports 2020","Reports 2016, Reports 2026","-","-","-","-","Reports 2010, Reports 2026","Reports 2018, Reports 2025","-","-","-","-","-","Reports 2025","Reports 2024, Reports 2025","Updated","Faculty Development Activities - Reports 2018\nSeminar/Talks/Training Programs - Reports 2017"\n` +
        `"Electronics and Communication Engineering","Reports 2015 to Reports 2025","Reports 2018 to Reports 2025","-","-","-","-","Reports 2016 to Reports 2025","2022-2025","-","-","-","-","-","-","-","No Events found","Faculty Development Activities - Reports 2022\nStudent Development Programme - Reports 2021"\n` +
        `"Mechanical and Automobile Engineering","Reports 2015 to Reports 2025","Reports 2018 to Reports 2025","-","-","-","-","Reports 2018 to Reports 2025","Reports 2023, Reports 2025","-","-","-","-","-","-","-","Updated","Faculty Development Activities - Reports 2026"\n` +
        `"Science and Humanities (Engineering)","Reports 2024 to Reports 2026","Reports 2023 to Reports 2026","Reports 2024-25","-","-","-","-","Reports 2024-25","Reports 2025-26","Reports 2025","-","-","-","-","-","No Events found",""`;
      fileName = 'departmental_activities_matrix_template.csv';
    } else if (isAwards) {
      csvContent =
        AWARDS_HEADERS.map(h => `"${h}"`).join(',') + '\n' +
        `"1028","Distinguished AI Researcher Award","Awarded for outstanding contribution to deep learning and computer vision","2025-03-15","National","Indian Science Congress Association","https://example.com/proof/award1.pdf"\n` +
        `"914","Young Scientist Fellowship","Fellowship recognition for innovative materials research","2024-11-20","International","International Materials Research Society",""`;
      fileName = 'awards_bulk_template.csv';
    } else if (isEContent) {
      csvContent =
        ECON_HEADERS.map(h => `"${h}"`).join(',') + '\n' +
        `"1028","Advanced Deep Learning and Neural Networks","SWAYAM / NPTEL","2024-09-15","https://swayam.gov.in/courses/deep-learning","ENTIRE_COURSE","https://example.com/proof/cert1.pdf"\n` +
        `"914","Structural Engineering Virtual Lab Simulations","Institutional LMS / Moodle","2025-01-10","https://lms.christuniversity.in/course/view.php?id=102","SINGLE_MODULE",""`;
      fileName = 'e_contents_bulk_template.csv';
    } else if (isProfessionalDevelopment || isInvitedTalk || isPeriodical) {
      const cfgKey = isProfessionalDevelopment
        ? 'professional-developments'
        : isInvitedTalk
          ? 'invited-talks'
          : 'periodicals';
      const cfg = MODULE_UPLOAD_CONFIGS[cfgKey];
      const headerLine = cfg.columns.map(c => `"${c.header}"`).join(',');
      const row1Line = cfg.sampleRow1.map(v => typeof v === 'number' ? v : `"${v}"`).join(',');
      const row2Line = cfg.sampleRow2 ? cfg.sampleRow2.map(v => typeof v === 'number' ? v : `"${v}"`).join(',') : '';
      csvContent = headerLine + '\n' + row1Line + (row2Line ? '\n' + row2Line : '');
      fileName = cfg.csvFileName;
    } else if (isPublication) {
      csvContent =
        PUBLICATIONS_HEADERS.map(h => `"${h}"`).join(',') + '\n' +
        `"Kumar R., Sharma P.","Rajesh Kumar, Priya Sharma","Deep Learning Framework for Edge IoT Healthcare Sensors","2024","IEEE Transactions on Industrial Informatics","18","10.1109/TII.2024.1234567","https://ieeexplore.ieee.org","IEEE","1551-3203","",""\n` +
        `"Singh D., Menon S.","Deepa Singh, Suresh Menon","Sustainable High-Volume Fly Ash Concrete Under High Temperatures","2024","Journal of Cleaner Production","12","10.1016/j.jclepro.2024.140890","https://sciencedirect.com","Elsevier","0959-6526","",""`;
      fileName = 'publications_bulk_template.csv';
    } else {
      csvContent =
        "title,category,date,year,description,subcategory,achieverType,rank,score,organization,location,participants,impact,status\n" +
        "\"Deep Learning CSE Journal Paper\",research,2024-05-15,2024-2025,\"Published paper in IEEE Access\",Journal,faculty,,,\"IEEE\",\"Online\",\"Dr. Rajesh Kumar, Dr. Priya Sharma\",\"International\",submitted\n" +
        "\"National Tech Fest 1st Place\",awards,2024-02-10,2023-2024,\"Won gold medal in smart hackathon\",Hackathon,student,1st,10.00,\"SRM University\",\"Chennai\",\"Rahul Kumar, Sneha Patel\",\"National\",approved";
      fileName = 'achievements_bulk_template.csv';
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadExcelTemplate = () => {
    let headers: string[] = [];
    let sampleRows: any[][] = [];
    let fileName = 'bulk_template.xlsx';

    if (isSponsored) {
      headers = SPONSORED_RESEARCH_HEADERS;
      sampleRows = [
        ['Autonomous Aerial Edge Computing Swarm for Precision Agriculture', 'Dr. Rajesh Kumar', 'Dr. Priya Sharma, Dr. Deepa Singh', 'Department of Science and Technology (DST) - SERB', 'CRG (Core Research Grant)', 'Government (National)', 'DST/SERB/2024/CRG-0891', '2024-03-15', 2024, '2024-04-01', '2027-03-31', '3 Years (36 Months)', 4850000, 2425000, 'Ongoing', 45, 'Computer Science and Engineering', 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptdds7/view', 'https://drive.google.com/file/d/1CyjNWt1YSB6oGNeLwCeCakhnVvrqueet8/view', 'https://serb.gov.in', 'Multi-UAV cooperative reinforcement learning framework.'],
        ['Low-Cost Nanostructured Photocatalytic Wastewater Remediation', 'Dr. Suresh Menon', 'Dr. Anita Rao', 'AICTE - Research Promotion Scheme (RPS)', 'RPS Grant-in-Aid', 'Government (National)', 'AICTE/RPS/8-45/2023-24', '2023-11-20', 2023, '2024-01-01', '2026-12-31', '3 Years (36 Months)', 2200000, 2200000, 'Ongoing', 60, 'Civil Engineering', 'https://drive.google.com/file/d/1DzkOXu2ZTC7pHOfMxDfDbliowwsrvvfu9/view', '', 'https://aicte-india.org', 'Visible light responsive titanium dioxide membrane filtration.']
      ];
      fileName = 'sponsored_projects_bulk_template.xlsx';
    } else if (isPatent) {
      headers = PATENTS_HEADERS;
      sampleRows = [
        ['AI-Driven Smart Grid Energy Optimization & Load Forecasting', 'Dr. Rajesh Kumar, Dr. Priya Sharma', '202441012345', 'IN-PAT-456789', 'Granted', 'National (Indian)', 'Computer Science and Engineering', '2023-08-15', '2024-02-10', '2024-11-20', '2025-01-15', 'Schneider Electric India', 1500000, 'https://ipindiaonline.gov.in/patentsearch', 'https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptdds7/view', 'Novel AI algorithm minimizing line loss in microgrids.'],
        ['Biodegradable Chitosan-Silica Nanocomposite Membrane for Effluent Treatment', 'Dr. Suresh Menon, Dr. Anita Rao', 'PCT/IN2023/050123', '', 'Published', 'International (PCT)', 'Civil Engineering', '2023-11-05', '2024-05-12', '', '', '', 0, 'https://patentscope.wipo.int', '', 'Eco-friendly membrane technology for industrial dye and heavy metal removal.']
      ];
      fileName = 'patents_bulk_template.xlsx';
    } else if (isConsultancy) {
      headers = CONSULTANCY_HEADERS;
      sampleRows = [
        ['3489, 2043', 'AI-Driven Quality Assurance Framework for Manufacturing', 'Apex Robotics Ltd', 'projects@apexrobotics.in', '+91 9876543210', '15/08/2024', '14/08/2025', 'Collaborative', '', 'On Going', 15.50, 12.00, 8.00, 'Design and deployment of machine vision quality inspection models.', 'https://drive.google.com/file/d/1SAMPLE_AGREEMENT_ID/view', 'https://drive.google.com/file/d/1SAMPLE_INVOICE_ID/view', 'https://drive.google.com/file/d/1SAMPLE_RECEIPT_ID/view'],
        ['1028', 'Sustainable Energy Optimization & Grid Feasibility Study', 'CleanTech Energy Solutions', 'consulting@cleantech.org', '+91 9123456789', '10/02/2024', '10/11/2024', 'Sole', '05/11/2024', 'Completed', 8.00, 8.00, 8.00, 'Techno-economic viability report on rooftop microgrid installation.', 'https://drive.google.com/file/d/1SAMPLE_AGREEMENT_2/view', 'https://drive.google.com/file/d/1SAMPLE_INVOICE_2/view', 'https://drive.google.com/file/d/1SAMPLE_RECEIPT_2/view']
      ];
      fileName = 'consultancy_bulk_template.xlsx';
    } else if (isFaculty) {
      headers = FACULTY_HEADERS;
      sampleRows = [
        ['EMP001', 'Dr. Rajesh Kumar', 'rajesh.kumar@christuniversity.in', 'Professor', 'Computer Science and Engineering', 'Male', 'Indian', '1980-05-15', 'ABCPK1234D', '2010-07-01', '5', '6', '3', '0', 'PhD', 'Ph.D. in Computer Science', '13', '6', '22', '0', 'Bengaluru', 'Karnataka', 'India'],
        ['EMP002', 'Ms. Priya Sharma', 'priya.sharma@christuniversity.in', 'Assistant Professor', 'Electronics and Communication Engineering', 'Female', 'Indian', '1990-03-22', 'XYZPS5678E', '2018-08-01', '2', '0', '0', '0', 'PG', 'M.Tech in VLSI', '5', '11', '7', '11', 'Bengaluru', 'Karnataka', 'India']
      ];
      fileName = 'faculty_bulk_template.xlsx';
    } else if (isStudent) {
      headers = STUDENT_HEADERS;
      sampleRows = [
        ['2460301', 'Aarav Sharma', '3A B.Tech CSE', 'APP12345', 'Male', '2002-04-12', '9876543210', 'Indian', 'General', 'Bengaluru', 'Karnataka', 'Bengaluru', 'Karnataka', 'India', '9876543211', 'NO', '', 'Kengeri Campus', 'NO', 'Computer Science and Engineering', 'UG'],
        ['2460302', 'Ananya Rao', '3B B.Tech ADSE', 'APP12346', 'Female', '2003-09-25', '9876543212', 'Indian', 'General', 'Bengaluru', 'Karnataka', 'Mysuru', 'Karnataka', 'India', '9876543213', 'NO', '', 'Kengeri Campus', 'NO', 'AI and Data Science Engineering', 'UG'],
        ['2560301', 'Diya Patel', 'Research Scholar', 'APP12347', 'Female', '1998-11-15', '9876543214', 'Indian', 'General', 'Bengaluru', 'Karnataka', 'Hubballi', 'Karnataka', 'India', '9876543215', 'NO', '', 'Kengeri Campus', 'NO', 'Civil Engineering', 'PhD']
      ];
      fileName = 'students_bulk_template.xlsx';
    } else if (isDepartment) {
      headers = DEPARTMENT_HEADERS;
      sampleRows = [
        ['CSE', 'Computer Science and Engineering', 'Dr. Rajesh Kumar', 'hod.cse@christuniversity.in', 2005, '080-1234567', 'Focus on Software Development, AI, and Cloud Computing.'],
        ['ECE', 'Electronics and Communication Engineering', 'Dr. Priya Sharma', 'hod.ece@christuniversity.in', 2006, '080-1234568', 'Focus on Signal Processing, VLSI Design, and Embedded Systems.']
      ];
      fileName = 'departments_bulk_template.xlsx';
    } else if (isPlacement) {
      const isIntern = selectedPlacementType === 'internship';
      if (isIntern) {
        headers = ['Name', 'Register Number', 'Designation/Role', 'Company', 'Monthly Stipend (INR)', 'Proof'];
        sampleRows = [
          ['Jane Smith', '2447002', 'Frontend Developer Intern', 'Microsoft India', 45000, 'https://drive.google.com/file/d/example1/view'],
          ['Arun Kumar', '2447003', 'Hardware Intern', 'Texas Instruments', 0, ''],
          ['Priya Sharma', '2447004', 'Data Analyst Intern', 'Samsung R&D', '', 'https://drive.google.com/file/d/example2/view']
        ];
      } else {
        headers = ['Register Number', 'Academic Year', 'Name', 'Department', 'Program', 'Designation/Role', 'Company', 'Package'];
        sampleRows = [
          ['2447001', '2024-25', 'John Doe', 'Computer Science and Engineering', 'B.Tech Computer Science and Engineering', 'Software Development Engineer', 'Google India', 14.50],
          ['2447004', '2024-25', 'Priya Sharma', 'AI and Data Science Engineering', 'B.Tech (Artificial Intelligence and Machine Learning)', 'Data Engineer', 'Samsung R&D', 8.50]
        ];
      }
      fileName = isIntern ? 'internships_bulk_template.xlsx' : 'placements_bulk_template.xlsx';
    } else if (isDepartmentalActivity) {
      headers = DEPARTMENTAL_ACTIVITY_MATRIX_HEADERS;
      sampleRows = [
        ['AI and Data Science Engineering', 'Reports 2025', 'Reports 2025', '-', '-', '-', '-', 'Reports 2025', 'Reports 2025', '-', '-', '2 MoUs 2025', 'Reports 2025-2026', 'Reports 2025-26', '-', '-', 'No Events found', 'Extension Activity - Reports 2026\nStudent Publications - 2026'],
        ['Civil Engineering', '-', '-', '-', 'Reports 2017 to Reports 2020', '-', 'Reports 2015 to Reports 2024', '-', 'Reports 2010, Reports 2019', '-', '-', '-', '-', '-', '-', '-', 'No Events found', 'Workshops and Skill Development - Reports 2020\nIndustrial Visit - Reports 2017, Reports 2020'],
        ['Computer Science and Engineering', 'Reports 2015 to Reports 2025', 'Reports 2015 to Reports 2025', '-', '-', 'Reports 2021-2022, Reports 2022-2023', '-', 'Reports 2015 to Reports 2025', 'Reports 2015-18, Reports 2025', '-', '-', 'Compiled MoUs', 'Reports 2025-2026', 'Reports 2025-2026', '-', '-', 'No Events found', 'Student Development Programme - Reports 2017, Reports 2018'],
        ['Electrical and Electronics Engineering', 'Reports 2017, Reports 2020', 'Reports 2016, Reports 2026', '-', '-', '-', '-', 'Reports 2010, Reports 2026', 'Reports 2018, Reports 2025', '-', '-', '-', '-', '-', 'Reports 2025', 'Reports 2024, Reports 2025', 'Updated', 'Faculty Development Activities - Reports 2018\nSeminar/Talks/Training Programs - Reports 2017'],
        ['Electronics and Communication Engineering', 'Reports 2015 to Reports 2025', 'Reports 2018 to Reports 2025', '-', '-', '-', '-', 'Reports 2016 to Reports 2025', '2022-2025', '-', '-', '-', '-', '-', '-', '-', 'No Events found', 'Faculty Development Activities - Reports 2022\nStudent Development Programme - Reports 2021'],
        ['Mechanical and Automobile Engineering', 'Reports 2015 to Reports 2025', 'Reports 2018 to Reports 2025', '-', '-', '-', '-', 'Reports 2018 to Reports 2025', 'Reports 2023, Reports 2025', '-', '-', '-', '-', '-', '-', '-', 'Updated', 'Faculty Development Activities - Reports 2026'],
        ['Science and Humanities (Engineering)', 'Reports 2024 to Reports 2026', 'Reports 2023 to Reports 2026', 'Reports 2024-25', '-', '-', '-', '-', 'Reports 2024-25', 'Reports 2025-26', 'Reports 2025', '-', '-', '-', '-', '-', 'No Events found', '']
      ];
      fileName = 'departmental_activities_matrix_template.xlsx';
    } else if (isAwards) {
      headers = AWARDS_HEADERS;
      sampleRows = [
        ['1028', 'Distinguished AI Researcher Award', 'Awarded for outstanding contribution to deep learning and computer vision', '2025-03-15', 'National', 'Indian Science Congress Association', 'https://example.com/proof/award1.pdf'],
        ['914', 'Young Scientist Fellowship', 'Fellowship recognition for innovative materials research', '2024-11-20', 'International', 'International Materials Research Society', '']
      ];
      fileName = 'awards_bulk_template.xlsx';
    } else if (isEContent) {
      headers = ECON_HEADERS;
      sampleRows = [
        ['1028', 'Advanced Deep Learning and Neural Networks', 'SWAYAM / NPTEL', '2024-09-15', 'https://swayam.gov.in/courses/deep-learning', 'ENTIRE_COURSE', 'https://example.com/proof/cert1.pdf'],
        ['914', 'Structural Engineering Virtual Lab Simulations', 'Institutional LMS / Moodle', '2025-01-10', 'https://lms.christuniversity.in/course/view.php?id=102', 'SINGLE_MODULE', '']
      ];
      fileName = 'e_contents_bulk_template.xlsx';
    } else if (isProfessionalDevelopment || isInvitedTalk || isPeriodical) {
      const cfgKey = isProfessionalDevelopment
        ? 'professional-developments'
        : isInvitedTalk
          ? 'invited-talks'
          : 'periodicals';
      const cfg = MODULE_UPLOAD_CONFIGS[cfgKey];
      headers = cfg.columns.map(c => c.header);
      sampleRows = [
        cfg.sampleRow1,
        ...(cfg.sampleRow2 ? [cfg.sampleRow2] : [])
      ];
      fileName = cfg.excelFileName;
    } else if (isPublication) {
      headers = PUBLICATIONS_HEADERS;
      sampleRows = [
        ['Kumar R., Sharma P.', 'Rajesh Kumar, Priya Sharma', 'Deep Learning Framework for Edge IoT Healthcare Sensors', 2024, 'IEEE Transactions on Industrial Informatics', 18, '10.1109/TII.2024.1234567', 'https://ieeexplore.ieee.org', 'IEEE', '1551-3203', '', ''],
        ['Singh D., Menon S.', 'Deepa Singh, Suresh Menon', 'Sustainable High-Volume Fly Ash Concrete Under High Temperatures', 2024, 'Journal of Cleaner Production', 12, '10.1016/j.jclepro.2024.140890', 'https://sciencedirect.com', 'Elsevier', '0959-6526', '', '']
      ];
      fileName = 'publications_bulk_template.xlsx';
    } else {
      headers = ['title', 'category', 'date', 'year', 'description', 'subcategory', 'achieverType', 'rank', 'score', 'organization', 'location', 'participants', 'impact', 'status'];
      sampleRows = [
        ['Deep Learning CSE Journal Paper', 'research', '2024-05-15', '2024-2025', 'Published paper in IEEE Access', 'Journal', 'faculty', '', '', 'IEEE', 'Online', 'Dr. Rajesh Kumar, Dr. Priya Sharma', 'International', 'submitted'],
        ['National Tech Fest 1st Place', 'awards', '2024-02-10', '2023-2024', 'Won gold medal in smart hackathon', 'Hackathon', 'student', '1st', 10.00, 'SRM University', 'Chennai', 'Rahul Kumar, Sneha Patel', 'National', 'approved']
      ];
      fileName = 'achievements_bulk_template.xlsx';
    }

    const wsData = [headers, ...sampleRows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, fileName);
  };

  const handleDownloadPreviewReport = () => {
    if (previewData.length === 0) return;
    let headers: string[] = [];
    let rows: any[][] = [];
    let fileName = `preview_validation_report_${new Date().toISOString().slice(0, 10)}.csv`;

    if (isAwards) {
      headers = ['Row Number', 'Status', 'Employee ID', 'Faculty Name', 'Department', 'Name of Recognition', 'Date of Recognition', 'Year', 'Recognised Agency Type', 'Recognising Agency Name', 'Proof URL', 'Issues / Duplicate Reason'];
      rows = previewData.map((r, idx) => [
        idx + 1,
        r._rowStatus || 'ready',
        r.employeeId || '',
        r.facultyName || '',
        r.department || '',
        r.nameOfRecognition || '',
        r.dateOfRecognition || '',
        r.calendarYear || r.derivedYear || r.year || '',
        r.recognisedAgencyType || '',
        r.recognisingAgencyName || '',
        r.proofUrl || '',
        (r._issues && r._issues.length > 0 ? r._issues.join('; ') : '') || (r._errors && r._errors.length > 0 ? r._errors.join('; ') : '') || r._duplicateReason || ''
      ]);
      fileName = `awards_preview_validation_report_${new Date().toISOString().slice(0, 10)}.csv`;
    } else if (isEContent) {
      headers = ['Row Number', 'Status', 'Employee ID', 'Faculty Name', 'Department', 'Title', 'E-Content Platform', 'Publication Date', 'Year', 'Content Type', 'URL', 'Proof URL', 'Issues / Duplicate Reason'];
      rows = previewData.map((r, idx) => [
        idx + 1,
        r._rowStatus || 'ready',
        r.employeeId || '',
        r.facultyName || '',
        r.department || '',
        r.title || '',
        r.eContentPlatform || '',
        r.publicationDate || '',
        r.calendarYear || r.derivedYear || r.year || '',
        r.contentType || '',
        r.url || '',
        r.proofUrl || '',
        (r._issues && r._issues.length > 0 ? r._issues.join('; ') : '') || (r._errors && r._errors.length > 0 ? r._errors.join('; ') : '') || r._duplicateReason || ''
      ]);
      fileName = `e_contents_preview_validation_report_${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      headers = ['Row Number', 'Source File', 'Faculty Name', 'Employee ID', 'Department', 'Status', 'Title', 'Authors', 'Journal Name', 'Year', 'DOI', 'Citations', 'Issues / Duplicate Reason'];
      rows = previewData.map((r, idx) => [
        idx + 1,
        r.sourceFile || '',
        r.facultyName || '',
        r.employeeId || '',
        r.department || '',
        r._rowStatus || 'ready',
        r.title || '',
        r.authorFullNames || r.authorName || '',
        r.journalName || '',
        r.publicationYear || r.year || '',
        r.doi || '',
        r.citationCount !== null && r.citationCount !== undefined ? r.citationCount : 'N/A',
        (r._issues ? r._issues.join('; ') : '') || r._duplicateReason || ''
      ]);
      fileName = `publications_preview_validation_report_${new Date().toISOString().slice(0, 10)}.csv`;
    }

    const csv = [headers.map(h => `"${h}"`).join(','), ...rows.map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  };

  const handleDownloadSummaryReport = () => {
    if (!importResult) return;
    const resAny = importResult as any;
    let headers: string[] = ['Row Number', 'Employee ID', 'Faculty Name', 'Title / Recognition', 'Status', 'Details / Reason'];
    let rows: any[] = [];
    let fileName = `bulk_import_summary_${new Date().toISOString().slice(0, 10)}.csv`;

    if (isPlacement) {
      const isIntern = selectedPlacementType === 'internship';
      headers = isIntern
        ? ['Row Number', 'Register Number', 'Name', 'Company', 'Role', 'Academic Year', 'Monthly Stipend', 'Status', 'Issues / Reasons']
        : ['Row Number', 'Register Number', 'Name', 'Company', 'Role', 'Academic Year', 'Department', 'Program', 'Package (LPA)', 'Status', 'Issues / Reasons'];

      previewData.forEach((r: any, idx: number) => {
        const isReady = r._rowStatus === 'ready';
        const statusLabel = isReady ? 'Imported' : r._rowStatus === 'duplicate' ? 'Skipped (Duplicate)' : 'Skipped (Invalid)';
        const issuesText = (r._issues && r._issues.length > 0) ? r._issues.join('; ') : (isReady ? 'Successfully verified and imported' : '-');
        if (isIntern) {
          rows.push([
            idx + 1,
            r.studentId || '-',
            r.studentName || '-',
            r.company || '-',
            r.role || '-',
            r.batch || selectedAcademicYear,
            r.packageFormatted || (r.package === 0 ? 'Unpaid' : r.package ? `₹${Number(r.package).toLocaleString('en-IN')}/month` : 'Not Provided'),
            statusLabel,
            issuesText
          ]);
        } else {
          rows.push([
            idx + 1,
            r.studentId || '-',
            r.studentName || '-',
            r.company || '-',
            r.role || '-',
            r.batch || selectedAcademicYear,
            r.department || '-',
            r.course || '-',
            r.packageFormatted || r.package || '-',
            statusLabel,
            issuesText
          ]);
        }
      });
      fileName = isIntern
        ? `internships_import_report_${selectedAcademicYear}_${new Date().toISOString().slice(0, 10)}.csv`
        : `placements_import_report_${selectedAcademicYear}_${new Date().toISOString().slice(0, 10)}.csv`;
    } else if (isAwards || isEContent) {
      if (resAny.summary?.skippedDetails && Array.isArray(resAny.summary.skippedDetails)) {
        resAny.summary.skippedDetails.forEach((d: any) => {
          rows.push([
            d.row || '-',
            d.employeeId || '-',
            d.facultyName || '-',
            d.title || d.nameOfRecognition || '-',
            'Skipped',
            d.reason || d.issues || 'Validation error'
          ]);
        });
      }
      if (resAny.data && Array.isArray(resAny.data)) {
        resAny.data.forEach((r: any, idx: number) => {
          rows.push([
            idx + 1,
            r.facultyEmpId || r.employeeId || '-',
            r.facultyName || '-',
            r.nameOfRecognition || r.title || '-',
            'Imported',
            'Successfully imported'
          ]);
        });
      }
      fileName = isAwards
        ? `awards_bulk_import_summary_${new Date().toISOString().slice(0, 10)}.csv`
        : `e_contents_bulk_import_summary_${new Date().toISOString().slice(0, 10)}.csv`;
    } else {
      headers = ['Row Number', 'Source File', 'Faculty Name', 'Employee ID', 'Title', 'Status', 'Message'];
      if (resAny.data && Array.isArray(resAny.data)) {
        resAny.data.forEach((r: any, idx: number) => {
          rows.push([
            idx + 1,
            r.sourceFile || '-',
            r.facultyName || '-',
            r.employeeId || '-',
            r.title || '-',
            'Created / Imported',
            'Successfully created in database'
          ]);
        });
      }
      if (resAny.duplicates && Array.isArray(resAny.duplicates)) {
        resAny.duplicates.forEach((d: any, idx: number) => {
          rows.push([
            d.row || idx + 1,
            d.sourceFile || '-',
            d.facultyName || '-',
            d.employeeId || '-',
            d.title || '-',
            'Duplicate Skipped',
            d.reason || 'Duplicate publication or association'
          ]);
        });
      }
      if (resAny.errors && Array.isArray(resAny.errors)) {
        resAny.errors.forEach((e: any, idx: number) => {
          rows.push([
            e.row || idx + 1,
            e.sourceFile || '-',
            e.facultyName || '-',
            e.employeeId || '-',
            e.title || '-',
            'Needs Review / Excluded',
            e.issues ? (Array.isArray(e.issues) ? e.issues.join('; ') : e.issues) : 'Incomplete mandatory fields'
          ]);
        });
      }
      fileName = `publications_bulk_import_summary_${new Date().toISOString().slice(0, 10)}.csv`;
    }

    const csv = [headers.map(h => `"${h}"`).join(','), ...rows.map(row => row.map((c: any) => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
  };

  const handleSaveRowCorrection = (updatedRow: any) => {
    if (!editingPublicationRow) return;
    const idx = editingPublicationRow.index;
    const updated = [...previewData];

    const auth = (updatedRow.authorName || updatedRow.authorFullNames || '').trim();
    const tit = (updatedRow.title || '').trim();
    const jrn = (updatedRow.journalName || '').trim();
    const yr = updatedRow.publicationYear || updatedRow.year || '';
    const matchYear = String(yr).match(/\b(19\d\d|20\d\d)\b/);
    const validYear = matchYear ? matchYear[1] : null;

    let targetEmpId = updatedRow.employeeId ? String(updatedRow.employeeId).trim() : null;
    let targetFacultyName = updatedRow.facultyName;
    let targetDept = updatedRow.department;

    if (targetEmpId && facultyLookup[targetEmpId]) {
      targetFacultyName = facultyLookup[targetEmpId].name;
      targetDept = facultyLookup[targetEmpId].department;
    }

    const issues: string[] = [];
    if (!auth) issues.push('Authors or Author full names required');
    if (!tit) issues.push('Publication Title required');
    if (!jrn) issues.push('Source title (Journal Name) required');
    if (!validYear) issues.push('Valid 4-digit Publication Year required');
    if (!targetEmpId) issues.push('Faculty Employee ID required');
    else if (!facultyLookup[targetEmpId]) issues.push(`Employee ID "${targetEmpId}" not found in Faculty Directory`);

    updated[idx] = {
      ...updated[idx],
      ...updatedRow,
      employeeId: targetEmpId,
      facultyName: targetFacultyName,
      department: targetDept,
      authorName: auth,
      title: tit,
      journalName: jrn,
      publicationYear: validYear || yr,
      year: validYear || yr,
      _issues: issues,
      _rowStatus: issues.length > 0 ? 'needs_review' : 'ready'
    };

    setPreviewData(updated);
    setEditingPublicationRow(null);
  };

  const parseSingleSpreadsheetForPublication = async (
    file: File,
    targetEmployeeId: string | null,
    targetFacultyName: string | null,
    targetDepartment: string | null,
    targetIndexing: string
  ): Promise<any[]> => {
    return new Promise((resolve) => {
      const fileName = file.name.toLowerCase();
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          let csvText = '';
          if (fileName.endsWith('.csv')) {
            csvText = e.target?.result as string;
          } else {
            const data = new Uint8Array(e.target?.result as ArrayBuffer);
            const workbook = XLSX.read(data, { type: 'array' });
            const sheetName = workbook.SheetNames[0];
            if (!sheetName) {
              resolve([]);
              return;
            }
            csvText = XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
          }

          if (!csvText || !csvText.trim()) {
            resolve([]);
            return;
          }

          const allRows = tokenizeCsv(csvText);
          if (allRows.length < 2) {
            resolve([]);
            return;
          }

          const headers = allRows[0].map(h => h.trim());
          const records: any[] = [];

          for (let i = 1; i < allRows.length; i++) {
            const rowValues = allRows[i];
            if (rowValues.every(v => v === '')) continue;

            const rowObj: Record<string, string> = {};
            headers.forEach((h, colIdx) => {
              if (rowValues[colIdx] !== undefined) {
                rowObj[h] = rowValues[colIdx].trim();
              }
            });

            // Scopus + WoS + IQAC Synonyms
            const rawAuthors = rowObj['Authors'] ?? rowObj['AU'] ?? rowObj['Author Name'] ?? rowObj['Author'] ?? rowObj['authorName'] ?? '';
            const rawFullNames = rowObj['Author full names'] ?? rowObj['AF'] ?? rowObj['Author Full Names'] ?? rowObj['authorFullNames'] ?? '';
            const rawTitle = rowObj['Title'] ?? rowObj['Article Title'] ?? rowObj['TI'] ?? rowObj['Publication Title'] ?? rowObj['Paper Title'] ?? rowObj['title'] ?? '';
            const rawYear = rowObj['Year'] ?? rowObj['Publication Year'] ?? rowObj['PY'] ?? rowObj['publicationYear'] ?? rowObj['academicYear'] ?? '';
            const rawJournal = rowObj['Source title'] ?? rowObj['Source Title'] ?? rowObj['SO'] ?? rowObj['Journal Name'] ?? rowObj['Journal'] ?? rowObj['journalName'] ?? '';
            const rawCitations = rowObj['Cited by'] ?? rowObj['Times Cited, WoS Core'] ?? rowObj['Times Cited, All Databases'] ?? rowObj['TC'] ?? rowObj['citationCount'] ?? rowObj['Citations'] ?? null;
            const rawDoi = rowObj['DOI'] ?? rowObj['DI'] ?? rowObj['doi'] ?? rowObj['DOI Number'] ?? '';
            const rawLink = rowObj['Link'] ?? rowObj['URL'] ?? rowObj['paperUrl'] ?? rowObj['Publication Link'] ?? '';
            const rawPublisher = rowObj['Publisher'] ?? rowObj['PU'] ?? rowObj['publisher'] ?? '';
            const rawIssn = rowObj['ISSN'] ?? rowObj['SN'] ?? rowObj['issn'] ?? '';
            const rawIsbn = rowObj['ISBN'] ?? rowObj['BN'] ?? rowObj['isbn'] ?? '';
            const rawCoden = rowObj['CODEN'] ?? rowObj['CA'] ?? rowObj['coden'] ?? '';

            const cleanAuthors = String(rawAuthors || '').trim();
            const cleanFullNames = rawFullNames ? String(rawFullNames).trim() : '';
            const cleanTitle = String(rawTitle || '').trim();
            const cleanJournal = String(rawJournal || '').trim();

            const yearMatch = String(rawYear || '').match(/\b(19\d\d|20\d\d)\b/);
            const cleanYear = yearMatch ? yearMatch[1] : null;

            let cleanCitations: number | null = null;
            if (rawCitations !== null && rawCitations !== undefined && String(rawCitations).trim() !== '') {
              const s = String(rawCitations).trim();
              if (!['n/a', 'na', 'nil', 'null', '-', '--', 'none', 'undefined'].includes(s.toLowerCase())) {
                const num = parseInt(s.replace(/[^0-9]/g, ''), 10);
                cleanCitations = isNaN(num) ? null : num;
              }
            }

            const issues: string[] = [];
            if (!cleanAuthors && !cleanFullNames) issues.push('Authors or Full Names required');
            if (!cleanTitle) issues.push('Publication Title required');
            if (!cleanJournal) issues.push('Source title (Journal Name) required');
            if (!cleanYear) issues.push('Valid 4-digit Publication Year required');
            if (!targetEmployeeId) issues.push('Employee ID missing from filename');

            const cleanDoi = rawDoi ? String(rawDoi).replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').trim() : '';

            records.push({
              sourceFile: file.name,
              employeeId: targetEmployeeId,
              facultyName: targetFacultyName,
              department: targetDepartment,
              indexing: targetIndexing,
              journalType: targetIndexing,
              authorName: cleanAuthors || cleanFullNames,
              authorFullNames: cleanFullNames,
              title: cleanTitle,
              journalName: cleanJournal,
              publicationYear: cleanYear || rawYear,
              year: cleanYear || rawYear,
              citationCount: cleanCitations,
              doi: cleanDoi,
              paperUrl: rawLink ? String(rawLink).trim() : '',
              publisher: rawPublisher ? String(rawPublisher).trim() : '',
              issn: rawIssn ? String(rawIssn).trim() : '',
              isbn: rawIsbn ? String(rawIsbn).trim() : '',
              coden: rawCoden ? String(rawCoden).trim() : '',
              _issues: issues,
              _rowStatus: issues.length > 0 ? 'needs_review' : 'ready'
            });
          }

          resolve(records);
        } catch (err) {
          console.error(`Error parsing publication spreadsheet ${file.name}:`, err);
          resolve([]);
        }
      };

      if (fileName.endsWith('.csv')) {
        reader.readAsText(file);
      } else {
        reader.readAsArrayBuffer(file);
      }
    });
  };

  const findFacultyMember = (empId: string | null): FacultyDirectoryMember | null => {
    if (!empId) return null;
    if (facultyLookup[empId]) return facultyLookup[empId];
    const lower = empId.trim().toLowerCase();
    for (const [k, v] of Object.entries(facultyLookup)) {
      if (k.trim().toLowerCase() === lower) return v;
    }
    return null;
  };

  const handleProcessPublicationFiles = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList);
    const candidateFiles = rawFiles.filter(f => {
      const base = (f.name.split(/[\\/]/).pop() || f.name).toLowerCase();
      return !base.startsWith('~$') && !base.startsWith('.');
    });

    if (candidateFiles.length === 0) {
      setParseError('No files found in the selection.');
      return;
    }

    setLoading(true);
    setParseError('');
    setUploadError('');

    const newPublicationFiles: PublicationFileItem[] = [];
    const newRecordsBatch: any[] = [];

    for (const file of candidateFiles) {
      const filenameCheck = validateBulkFilename(file.name, 'publications');
      const empId = filenameCheck.employeeId;
      let matchedFaculty = filenameCheck.valid ? findFacultyMember(empId) : null;
      let facultyName = matchedFaculty ? matchedFaculty.name : null;
      let department = matchedFaculty ? matchedFaculty.department : null;
      let status: 'ready' | 'needs_review' | 'error' = 'ready';
      let errorMessage: string | undefined = undefined;

      if (!filenameCheck.valid) {
        status = 'error';
        errorMessage = filenameCheck.error || 'Filename must follow EmpID_FacultyName_Publications.xlsx';
        newPublicationFiles.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          file,
          name: file.name,
          size: file.size,
          employeeId: empId,
          facultyName: null,
          department: null,
          indexing: 'Scopus',
          status,
          errorMessage,
          records: []
        });
        continue;
      }

      if (!matchedFaculty) {
        status = 'needs_review';
        errorMessage = `Employee ID "${empId}" not found in Faculty Directory`;
      } else if (matchedFaculty.hasConflict) {
        status = 'needs_review';
        errorMessage = `Employee ID "${empId}" has conflicting identities in Faculty Directory`;
      }

      const defaultIndexing = 'Scopus';
      const parsedRows = await parseSingleSpreadsheetForPublication(
        file,
        empId,
        facultyName,
        department,
        defaultIndexing
      );

      // Ensure rows from unverified or conflicting faculty cannot be marked ready
      const normalizedRows = parsedRows.map(row => {
        if (status !== 'ready') {
          const updatedIssues = Array.isArray(row._issues) ? [...row._issues] : [];
          if (errorMessage && !updatedIssues.includes(errorMessage)) {
            updatedIssues.unshift(errorMessage);
          }
          return {
            ...row,
            _issues: updatedIssues,
            _rowStatus: 'needs_review'
          };
        }
        return row;
      });

      newRecordsBatch.push(...normalizedRows);

      newPublicationFiles.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        file,
        name: file.name,
        size: file.size,
        employeeId: empId,
        facultyName,
        department,
        indexing: defaultIndexing,
        status,
        errorMessage,
        records: normalizedRows
      });
    }

    const firstValidSpreadsheet = newPublicationFiles.find(f => f.status !== 'error')?.file || null;
    setFile(firstValidSpreadsheet);

    setPublicationFiles(prev => {
      const map = new Map<string, PublicationFileItem>();
      prev.forEach(f => map.set(f.name, f));
      newPublicationFiles.forEach(f => map.set(f.name, f));
      return Array.from(map.values());
    });

    setPreviewData(prev => {
      const fileNamesToRemove = new Set(newPublicationFiles.map(f => f.name));
      const kept = prev.filter(r => !fileNamesToRemove.has(r.sourceFile));
      return [...kept, ...newRecordsBatch];
    });

    setLoading(false);
  };

  const handleFileIndexingChange = (fileName: string, newIndexing: string) => {
    setPublicationFiles(prev => prev.map(f => {
      if (f.name === fileName) {
        return { ...f, indexing: newIndexing };
      }
      return f;
    }));

    setPreviewData(prev => prev.map(r => {
      if (r.sourceFile === fileName) {
        return {
          ...r,
          indexing: newIndexing,
          journalType: newIndexing
        };
      }
      return r;
    }));
  };

  const handleRemovePublicationFile = (fileName: string) => {
    setPublicationFiles(prev => {
      const remaining = prev.filter(f => f.name !== fileName);
      if (remaining.length === 0) {
        setFile(null);
      } else {
        setFile(remaining[0].file);
      }
      return remaining;
    });

    setPreviewData(prev => prev.filter(r => r.sourceFile !== fileName));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    const fileName = selectedFile.name.toLowerCase();
    if (!fileName.endsWith('.csv') && !fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
      setParseError('Please upload a valid CSV or Excel file (.csv, .xls, .xlsx).');
      return;
    }

    setFile(selectedFile);
    setParseError('');
    setUploadError('');
    setUploadErrorsList([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (!result) {
        setParseError('Unable to read the selected file.');
        return;
      }

      if (fileName.endsWith('.csv')) {
        parseCSV(result as string);
      } else {
        parseExcel(result as ArrayBuffer);
      }
    };

    if (fileName.endsWith('.csv')) {
      reader.readAsText(selectedFile);
    } else {
      reader.readAsArrayBuffer(selectedFile);
    }
  };

  const parseExcel = (data: ArrayBuffer) => {
    try {
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError('Excel file contains no sheets.');
        return;
      }

      const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[firstSheetName]);
      if (!csv || csv.trim().length === 0) {
        setParseError('The selected Excel sheet is empty.');
        return;
      }

      parseCSV(csv);
    } catch (error) {
      console.error('Excel parse error:', error);
      setParseError('Unable to parse the Excel file. Please ensure it is a valid .xls or .xlsx spreadsheet.');
    }
  };

  const parseCSV = (text: string) => {
    // RFC 4180-compliant parser: handles quoted fields with embedded commas and newlines
    const tokenize = (input: string): string[][] => {
      const rows: string[][] = [];
      let row: string[] = [];
      let field = '';
      let inQuotes = false;
      let i = 0;

      while (i < input.length) {
        const ch = input[i];

        if (inQuotes) {
          if (ch === '"') {
            // Peek ahead for escaped quote ("")
            if (input[i + 1] === '"') {
              field += '"';
              i += 2;
            } else {
              inQuotes = false;
              i++;
            }
          } else {
            field += ch;
            i++;
          }
        } else {
          if (ch === '"') {
            inQuotes = true;
            i++;
          } else if (ch === ',') {
            row.push(field.trim());
            field = '';
            i++;
          } else if (ch === '\r' && input[i + 1] === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
            i += 2;
          } else if (ch === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
            i++;
          } else {
            field += ch;
            i++;
          }
        }
      }
      // Push last field/row if any
      if (field || row.length > 0) {
        row.push(field.trim());
        if (row.some(v => v !== '')) rows.push(row);
      }
      return rows;
    };

    const allRows = tokenize(text);
    if (allRows.length < 2) {
      setParseError('The CSV file is empty or lacks headers.');
      return;
    }

    const headers = allRows[0].map(h => h.replace(/^["']|["']$/g, '').trim());

    // Required fields check
    let missing: string[] = [];
    if (isConsultancy) {
      const lowerHeaders = headers.map(h => h.toLowerCase().trim());
      const hasEmp = lowerHeaders.some(lh => lh.includes('empid') || lh.includes('emp id') || lh.includes('employee id') || lh.includes('faculty id'));
      const hasProject = lowerHeaders.some(lh => lh.includes('consultancy project') || lh.includes('project name') || lh === 'title');
      const hasAgency = lowerHeaders.some(lh => lh.includes('agency') || lh.includes('sponsoring') || lh.includes('client'));
      const hasStartDate = lowerHeaders.some(lh => lh.includes('start date'));
      const hasType = lowerHeaders.some(lh => lh.includes('project type') || lh.includes('type'));
      const hasStatus = lowerHeaders.some(lh => lh.includes('project status') || lh.includes('status'));

      const missingFields = [];
      if (!hasEmp) missingFields.push('EmpId');
      if (!hasProject) missingFields.push('Name of Consultancy Project');
      if (!hasAgency) missingFields.push('Agency Name');
      if (!hasStartDate) missingFields.push('Start Date');
      if (!hasType) missingFields.push('Project Type');
      if (!hasStatus) missingFields.push('Project Status');
      missing = missingFields;
    } else if (isFaculty) {
      missing = FACULTY_REQUIRED.filter(field => !headers.includes(field));
    } else if (isStudent) {
      missing = STUDENT_REQUIRED.filter(field => !headers.includes(field));
    } else if (isDepartment) {
      missing = DEPARTMENT_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        if (field === 'Code') return cleanH === 'code' || cleanH === 'departmentcode' || cleanH === 'deptcode';
        if (field === 'Name') return cleanH === 'name' || cleanH === 'departmentname' || cleanH === 'department';
        return cleanH === field.toLowerCase().replace(/[^a-z0-9]/g, '');
      }));
    } else if (isPlacement) {
      if (selectedPlacementType === 'internship') {
        const lowerHeaders = headers.map(h => h.toLowerCase().trim());
        const hasReg = lowerHeaders.some(h => ['register number', 'reg no', 'register no', 'studentid', 'register_number'].includes(h));
        const hasCompany = lowerHeaders.some(h => ['company', 'recruiter', 'organization', 'host company'].includes(h));
        const missingIntern: string[] = [];
        if (!hasReg) missingIntern.push('Register Number');
        if (!hasCompany) missingIntern.push('Company');
        missing = missingIntern;
      } else {
        const hasAY = headers.some(h => ['academic year', 'ay (academic year)', 'ay( academic year)', 'ay', 'batch'].includes(h.toLowerCase().trim()));
        const reqOthers = ['Register Number', 'Name', 'Department', 'Company', 'Package'];
        const missingOthers = reqOthers.filter(field => !headers.some(h => h.toLowerCase().trim() === field.toLowerCase().trim()));
        if (!hasAY) missingOthers.push('Academic Year');
        missing = missingOthers;
      }
    } else if (isDepartmentalActivity) {
      const isMatrixFormat = headers.some(h => {
        const lh = h.toLowerCase().trim();
        return (
          lh.includes('department') ||
          lh.includes('faculty dev') ||
          lh.includes('seminar') ||
          lh.includes('workshop') ||
          lh.includes('industrial') ||
          lh.includes('pending')
        );
      }) && !headers.includes('Title') && !headers.includes('title');

      if (isMatrixFormat) {
        const records: any[] = [];

        for (let i = 1; i < allRows.length; i++) {
          const rowValues = allRows[i];
          if (rowValues.every(v => v === '')) continue;

          const rawDept = (rowValues[0] || '').trim();
          if (!rawDept) continue;
          const department = normalizeDeptName(rawDept);

          headers.forEach((header, colIdx) => {
            if (colIdx === 0) return;
            const cellVal = (rowValues[colIdx] || '').trim();
            if (!cellVal || cellVal === '-' || cellVal.toLowerCase() === 'nil') return;

            const lowerHeader = header.toLowerCase().trim();

            if (lowerHeader.includes('pending')) {
              const notes = cellVal.split(/\r?\n|;/).map(n => n.trim()).filter(n => n && n !== '-');
              notes.forEach(note => {
                let cat = 'Extension Activity';
                if (note.toLowerCase().includes('faculty')) cat = 'Faculty Development Activities';
                else if (note.toLowerCase().includes('seminar') || note.toLowerCase().includes('talks')) cat = 'Seminar / Talks / Training Program';
                else if (note.toLowerCase().includes('workshop')) cat = 'Workshops and Skill Development';
                else if (note.toLowerCase().includes('student dev')) cat = 'Student Development Program';
                else if (note.toLowerCase().includes('industrial') || note.toLowerCase().includes('visit')) cat = 'Industrial Visit';
                else if (note.toLowerCase().includes('publication')) cat = 'Student Publications';

                records.push({
                  academicYear: selectedAcademicYear,
                  campus: selectedCampus,
                  school: selectedSchool,
                  department,
                  activityCategory: cat,
                  title: note,
                  reportDetails: note,
                  status: 'Pending',
                  pendingNotes: note,
                  _hasExplicitAcademicYear: false,
                  _hasExplicitCampus: false,
                  _hasExplicitSchool: false
                });
              });
            } else if (lowerHeader.includes('departmental events')) {
              // Status column, ignore
            } else {
              const cat = normalizeCategoryHeader(header);
              records.push({
                academicYear: selectedAcademicYear,
                campus: selectedCampus,
                school: selectedSchool,
                department,
                activityCategory: cat,
                title: `${cat} - ${cellVal}`,
                reportDetails: cellVal,
                status: 'Completed',
                _hasExplicitAcademicYear: false,
                _hasExplicitCampus: false,
                _hasExplicitSchool: false
              });
            }
          });
        }

        if (records.length === 0) {
          setParseError('No activity records or pending reports detected in the uploaded matrix spreadsheet.');
          return;
        }

        setPreviewData(records);
        return;
      }

      missing = DEPARTMENTAL_ACTIVITY_REQUIRED.filter(field => !headers.includes(field));
    } else if (isSponsored) {
      missing = SPONSORED_RESEARCH_REQUIRED.filter(field => !headers.some(h => {
        const lh = h.toLowerCase().trim();
        const flh = field.toLowerCase().trim();
        return (
          lh === flh ||
          (field === 'Project Title' && (lh.includes('title') || lh.includes('project'))) ||
          (field === 'Principal Investigator' && (lh.includes('principal') || lh.includes('investigator') || lh.includes('pi') || lh.includes('author'))) ||
          (field === 'Funding Agency' && (lh.includes('agency') || lh.includes('funding') || lh.includes('sponsor')))
        );
      }));
    } else if (isPatent) {
      missing = PATENTS_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (field === 'Title') {
          return cleanH.includes('title') || cleanH.includes('invention') || cleanH.includes('patent') || cleanH.includes('project');
        }
        if (field === 'Inventors') {
          return cleanH.includes('inventor') || cleanH.includes('author') || cleanH.includes('faculty') || cleanH.includes('investigator') || cleanH.includes('applicant');
        }
        return cleanH === field.toLowerCase().replace(/[^a-z0-9]/g, '');
      }));
    } else if (isAwards) {
      missing = AWARDS_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanH === cleanF) return true;
        if (field === 'EmpId') {
          return cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id';
        }
        if (field === 'Name of Recognition') {
          return !cleanH.includes('date') && (cleanH.includes('recognition') || cleanH.includes('award') || cleanH === 'name' || cleanH === 'title');
        }
        if (field === 'Date of Recognition') {
          return cleanH.includes('date') || cleanH.includes('year');
        }
        if (field === 'Recognised Agency Type') {
          return cleanH.includes('agencytype') || cleanH.includes('type');
        }
        return false;
      }));
    } else if (isEContent) {
      missing = ECON_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanH === cleanF) return true;
        if (field === 'EmpId') {
          return cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id';
        }
        if (field === 'Publication Date') {
          return cleanH.includes('date') || cleanH.includes('launch') || cleanH === 'year' || cleanH.includes('published');
        }
        if (field === 'E-Content Platform') {
          return cleanH.includes('platform') || cleanH.includes('portal') || cleanH.includes('lms') || cleanH.includes('host');
        }
        if (field === 'Content Type') {
          return cleanH.includes('contenttype') || cleanH.includes('quadrant') || cleanH.includes('type');
        }
        if (field === 'URL') {
          return cleanH === 'url' || cleanH.includes('url') || cleanH.includes('link') || cleanH.includes('website');
        }
        if (field === 'Title') {
          return !cleanH.includes('date') && !cleanH.includes('platform') && !cleanH.includes('type') && (cleanH.includes('title') || cleanH.includes('module') || cleanH.includes('course') || cleanH === 'name');
        }
        return false;
      }));
    } else if (isProfessionalDevelopment) {
      missing = PROF_DEV_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanH === cleanF) return true;
        if (field === 'Name of Programme') {
          return cleanH.includes('programme') || cleanH.includes('program') || cleanH.includes('title') || cleanH.includes('name');
        }
        if (field === 'Start Date') {
          return cleanH.includes('start') || cleanH.includes('from') || cleanH.includes('date');
        }
        return false;
      }));
    } else if (isInvitedTalk) {
      missing = INVITED_TALKS_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanH === cleanF) return true;
        if (field === 'Title') {
          return cleanH.includes('title') || cleanH.includes('talk') || cleanH.includes('topic') || cleanH.includes('lecture');
        }
        return false;
      }));
    } else if (isPeriodical) {
      missing = PERIODICALS_REQUIRED.filter(field => !headers.some(h => {
        const cleanH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        const cleanF = field.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (cleanH === cleanF) return true;
        if (field === 'Periodical Name') {
          return cleanH.includes('periodical') || cleanH.includes('article') || cleanH.includes('title') || cleanH.includes('name');
        }
        if (field === 'Publication Date') {
          return cleanH.includes('date') || cleanH.includes('pub') || cleanH === 'year';
        }
        return false;
      }));
    } else if (isPublication) {
      const hasTitle = headers.some(h => {
        const lh = h.toLowerCase().trim();
        return lh === 'title' || lh === 'publication title' || lh === 'paper title' || lh === 'article title';
      });
      const hasAuthor = headers.some(h => {
        const lh = h.toLowerCase().trim();
        return lh === 'authors' || lh === 'author full names' || lh === 'author name' || lh === 'author' || lh.includes('author');
      });
      const hasJournal = headers.some(h => {
        const lh = h.toLowerCase().trim();
        return lh === 'source title' || lh === 'journal name' || lh === 'journal';
      });
      missing = [];
      if (!hasTitle) missing.push('Title');
      if (!hasAuthor) missing.push('Authors / Author full names');
      if (!hasJournal) missing.push('Source title (Journal Name)');
    } else if (isPlacement) {
      const lowerHeaders = headers.map(h => h.toLowerCase().trim());
      if (selectedPlacementType === 'internship') {
        const hasReg = lowerHeaders.some(h => ['register number', 'reg no', 'register no', 'studentid', 'register_number'].includes(h));
        const hasCompany = lowerHeaders.some(h => ['company', 'recruiter', 'organization', 'host company'].includes(h));
        missing = [];
        if (!hasReg) missing.push('Register Number');
        if (!hasCompany) missing.push('Company');
      } else {
        const hasReg = lowerHeaders.some(h => h === 'register number' || h === 'reg no' || h === 'register no' || h === 'studentid');
        const hasName = lowerHeaders.some(h => h === 'name' || h === 'student name' || h === 'studentname');
        const hasDept = lowerHeaders.some(h => h === 'department' || h === 'dept');
        const hasProgram = lowerHeaders.some(h => h === 'program' || h === 'course' || h === 'degree');
        const hasRole = lowerHeaders.some(h => h === 'designation/role' || h === 'designation' || h === 'role' || h === 'job title');
        const hasCompany = lowerHeaders.some(h => h === 'company' || h === 'recruiter' || h === 'organization');
        const hasPackage = lowerHeaders.some(h => h === 'package' || h === 'stipend' || h === 'ctc' || h === 'salary');

        missing = [];
        if (!hasReg) missing.push('Register Number');
        if (!hasName) missing.push('Name');
        if (!hasDept) missing.push('Department');
        if (!hasProgram) missing.push('Program');
        if (!hasRole) missing.push('Designation/Role');
        if (!hasCompany) missing.push('Company');
        if (!hasPackage) missing.push('Package');
      }
    } else {
      const required = ['title', 'category', 'date', 'year'];
      missing = required.filter(field => !headers.includes(field));
    }

    if (missing.length > 0) {
      setParseError(`CSV missing required column headers: ${missing.join(', ')}`);
      return;
    }

    const records: any[] = [];

    for (let i = 1; i < allRows.length; i++) {
      const rowValues = allRows[i];
      // Skip entirely empty rows
      if (rowValues.every(v => v === '')) continue;

      const record: any = {};
      headers.forEach((header, index) => {
        if (rowValues[index] !== undefined) {
          const val = rowValues[index];
          if (isConsultancy) {
            const lowerHeader = header.toLowerCase().trim();
            const rawVal = val !== undefined && val !== null ? String(val).trim() : '';
            const cleanVal = ['nil', 'n/a', 'na', 'null', '-', '--', 'none'].includes(rawVal.toLowerCase()) ? '' : rawVal;

            if (lowerHeader.includes('s. no') || lowerHeader.includes('s.no')) {
              // Ignore serial number column
            } else if (lowerHeader.includes('empid') || lowerHeader.includes('emp id') || lowerHeader.includes('employee id')) {
              record['empId'] = cleanVal;
              record['empIds'] = cleanVal;
            } else if (lowerHeader.includes('teacher consultant') || lowerHeader.includes('consultant')) {
              record['teacherConsultant'] = cleanVal;
            } else if (lowerHeader.includes('consultancy project') || lowerHeader.includes('project name') || lowerHeader === 'title') {
              record['projectName'] = cleanVal;
            } else if (lowerHeader === 'agency name' || lowerHeader.includes('client name')) {
              record['agencyName'] = cleanVal;
            } else if (lowerHeader.includes('agency contact email') || lowerHeader.includes('contact email') || lowerHeader.includes('client email')) {
              record['agencyContactEmail'] = cleanVal;
            } else if (lowerHeader.includes('agency contact number') || lowerHeader.includes('contact number') || lowerHeader.includes('phone') || lowerHeader.includes('mobile')) {
              record['agencyContactNumber'] = cleanVal;
            } else if (lowerHeader.includes('sponsoring agency') || lowerHeader.includes('consulting/sponsoring')) {
              record['sponsoringAgency'] = cleanVal;
            } else if (lowerHeader.includes('project type') || lowerHeader.includes('type')) {
              record['projectType'] = cleanVal;
            } else if (lowerHeader.includes('start date') || lowerHeader === 'startdate') {
              record['startDate'] = cleanVal;
              // Derive Consultancy Start Year automatically from Start Date
              if (cleanVal) {
                const s = cleanVal;
                const m = s.match(/(\d{4})/) || s.match(/\/(\d{2})$/);
                if (m) {
                  const y = m[1].length === 2 ? 2000 + parseInt(m[1], 10) : parseInt(m[1], 10);
                  if (y >= 1950 && y <= 2100) {
                    record['consultancyStartYear'] = y;
                    record['year'] = `${y - 1}-${y}`;
                  }
                }
              }
            } else if (lowerHeader.includes('expected end date') || lowerHeader.includes('expected end') || lowerHeader === 'end date') {
              record['expectedEndDate'] = cleanVal;
            } else if (lowerHeader.includes('actual completion date') || lowerHeader.includes('completion date') || lowerHeader.includes('actual completion')) {
              record['actualCompletionDate'] = cleanVal;
            } else if (lowerHeader.includes('project status') || lowerHeader === 'status') {
              record['projectStatus'] = cleanVal;
            } else if (lowerHeader.includes('contract value')) {
              record['contractValueInLakhs'] = cleanVal ? parseFloat(cleanVal.replace(/[^0-9.]/g, '')) || 0 : null;
            } else if (lowerHeader.includes('revenue')) {
              record['revenueInLakhs'] = parseFloat(cleanVal.replace(/[^0-9.]/g, '')) || 0;
            } else if (lowerHeader.includes('amount received')) {
              record['amountReceivedInLakhs'] = cleanVal ? parseFloat(cleanVal.replace(/[^0-9.]/g, '')) || 0 : null;
            } else if (lowerHeader === 'department') {
              record['department'] = cleanVal;
            } else if (lowerHeader.includes('scope') || lowerHeader.includes('deliverable') || lowerHeader.includes('description') || lowerHeader.includes('summary')) {
              record['description'] = cleanVal;
            } else if (lowerHeader.includes('agreement') || lowerHeader.includes('work order')) {
              record['agreementLinks'] = cleanVal;
            } else if (lowerHeader.includes('invoice')) {
              record['invoiceLinks'] = cleanVal;
            } else if (lowerHeader.includes('receipt')) {
              record['receiptLinks'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isFaculty) {
            // Map CSV headers to backend field names
            const rawVal = val !== undefined && val !== null ? String(val).trim() : '';
            const cleanVal = ['nil', 'n/a', 'na', 'null', '-', '--', 'none'].includes(rawVal.toLowerCase()) ? '' : rawVal;
            switch (header) {
              case 'EmpId':
              case 'Employee ID':
              case 'EmployeeId':       record['employeeId'] = cleanVal; break;
              case 'Name':             record['name'] = cleanVal; break;
              case 'Official Email ID':
              case 'Official Email':
              case 'Email':            record['officialEmailId'] = cleanVal; record['email'] = cleanVal; break;
              case 'Designation':      record['designation'] = normalizeDesignationName(cleanVal) || ''; break;
              case 'Department':       record['department'] = normalizeDepartmentName(cleanVal) || ''; break;
              case 'Gender':           record['gender'] = normalizeGender(cleanVal); break;
              case 'Nationality':      record['nationality'] = cleanVal; break;
              case 'Date of birth':
              case 'Date of Birth':    record['dateOfBirth'] = formatDateToISO(cleanVal); break;
              case 'PanCard No':
              case 'PAN Card No':      record['panCardNo'] = cleanVal; break;
              case 'Date Of Joining':
              case 'Date of Joining':  record['dateOfJoining'] = formatDateToISO(cleanVal); break;
              case 'Previous Teaching Experince Years':
              case 'Previous Teaching Experience Years':  record['prevTeachingExpYears'] = cleanVal || '0'; break;
              case 'Previous Teaching Experince Months':
              case 'Previous Teaching Experience Months': record['prevTeachingExpMonths'] = cleanVal || '0'; break;
              case 'Previous Industry Experince Years':
              case 'Previous Industry Experience Years':  record['prevIndustryExpYears'] = cleanVal || '0'; break;
              case 'Previous Industry Experince Months':
              case 'Previous Industry Experience Months': record['prevIndustryExpMonths'] = cleanVal || '0'; break;
              case 'Qualification Level':     record['qualificationLevel'] = cleanVal; break;
              case 'Highest Qualification':   record['highestQualification'] = cleanVal; break;
              case 'Experience in CU - Years':  record['cuExpYears'] = cleanVal || '0'; break;
              case 'Experience in CU - Months': record['cuExpMonths'] = cleanVal || '0'; break;
              case 'Total Current Experience - Years':
              case 'Total Current Exp - Years': record['totalCurrentExpYears'] = cleanVal || '0'; break;
              case 'Total Current Experience - Months':
              case 'Total Current Exp - Months': record['totalCurrentExpMonths'] = cleanVal || '0'; break;
              case 'Permanent City':           record['permanentCity'] = cleanVal; break;
              case 'Permanent State':          record['permanentState'] = cleanVal; break;
              case 'Permanent Country':        record['permanentCountry'] = cleanVal; break;
              case 'Academic Year':            record['academicYear'] = cleanVal || selectedAcademicYear || '2024-2025'; break;
              default: record[header] = cleanVal;
            }
            if (!record['academicYear']) {
              record['academicYear'] = selectedAcademicYear || '2024-2025';
            }
          } else if (isStudent) {
            // Map CSV headers to student backend field names
            const rawVal = val !== undefined && val !== null ? String(val).trim() : '';
            const cleanVal = ['nil', 'n/a', 'na', 'null', '-', '--', 'none'].includes(rawVal.toLowerCase()) ? '' : rawVal;
            switch (header) {
              case 'Register No':              record['registerNumber'] = cleanVal; break;
              case 'Student Name':             record['name'] = cleanVal; break;
              case 'Academic Year':            record['academicYear'] = cleanVal || '2024-2025'; break;
              case 'School':                   record['school'] = cleanVal || 'School of Engineering and Technology'; break;
              case 'Program Level':            record['programLevel'] = cleanVal || 'UG'; break;
              case 'Course':                   record['course'] = cleanVal; break;
              case 'Class Name':               record['className'] = cleanVal; break;
              case 'Application No':           record['applicationNo'] = cleanVal; break;
              case 'Gender':                   record['gender'] = normalizeGender(cleanVal) || 'Male'; break;
              case 'Date Of Birth':            record['dob'] = formatDateToISO(cleanVal); break;
              case 'Mobile No':                record['mobileNo'] = cleanVal; record['phone'] = cleanVal; break;
              case 'Nationality':              record['nationality'] = cleanVal; break;
              case 'Caste':                    record['caste'] = cleanVal; break;
              case 'Current City':             record['currentCity'] = cleanVal; break;
              case 'Current State':            record['currentState'] = cleanVal; break;
              case 'Permanent City':           record['permanentCity'] = cleanVal; break;
              case 'Permanent State':          record['permanentState'] = cleanVal; break;
              case 'Permanent Country':        record['permanentCountry'] = cleanVal; break;
              case 'Parent Mobile No':         record['parentMobileNo'] = cleanVal; record['guardianPhone'] = cleanVal; break;
              case 'Handicapped':              record['handicapped'] = cleanVal; break;
              case 'Handicapped Description':  record['handicappedDescription'] = cleanVal; break;
              case 'Campus':                   record['campus'] = cleanVal; break;
              case 'Disability: (YES/NO)':     record['disability'] = cleanVal; break;
              case 'Department':               record['department'] = cleanVal; break;
              case 'Batch':                    record['batch'] = cleanVal; break;
              case 'S. No.':
              case 'S.No':
              case 'S.No.':
                break; // Ignore serial number column
              default: record[header] = cleanVal;
            }
          } else if (isDepartment) {
            // Map CSV headers to department backend field names (case-insensitive & alias-aware)
            const rawVal = val !== undefined && val !== null ? String(val).trim() : '';
            const cleanVal = ['nil', 'n/a', 'na', 'null', '-', '--', 'none'].includes(rawVal.toLowerCase()) ? '' : rawVal;
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanH === 'code' || cleanH === 'departmentcode' || cleanH === 'deptcode') {
              record['code'] = cleanVal.toUpperCase();
            } else if (cleanH === 'name' || cleanH === 'departmentname' || cleanH === 'department') {
              record['name'] = cleanVal;
            } else if (cleanH === 'hodname' || cleanH === 'hod' || cleanH === 'headofdepartment' || cleanH === 'departmenthead') {
              record['hodName'] = cleanVal;
            } else if (cleanH === 'hodemail' || cleanH === 'hodmail' || cleanH === 'email') {
              record['hodEmail'] = cleanVal;
            } else if (cleanH === 'establishedyear' || cleanH === 'established') {
              record['establishedYear'] = parseInt(cleanVal, 10) || null;
            } else if (cleanH === 'phone' || cleanH === 'contactphone') {
              record['phone'] = cleanVal;
            } else if (cleanH === 'description' || cleanH === 'overview') {
              record['description'] = cleanVal;
            } else if (cleanH === 'status') {
              record['status'] = cleanVal || 'Active';
            } else {
              record[header] = cleanVal;
            }
          } else if (isPlacement) {
            const lh = header.toLowerCase().trim();
            if (lh === 'register number' || lh === 'reg no' || lh === 'register no' || lh === 'studentid' || lh === 'register_number') {
              record['studentId'] = val ? String(val).trim() : '';
            } else if (lh === 'name' || lh === 'student name' || lh === 'studentname') {
              record['studentName'] = val ? String(val).trim() : '';
            } else if (['academic year', 'ay (academic year)', 'ay( academic year)', 'ay', 'batch'].includes(lh)) {
              record['batch'] = val ? String(val).trim() : selectedAcademicYear;
              record['academicYear'] = val ? String(val).trim() : selectedAcademicYear;
            } else if (lh === 'department' || lh === 'dept') {
              record['department'] = val ? String(val).trim() : '';
            } else if (lh === 'program' || lh === 'course' || lh === 'degree') {
              record['course'] = val ? String(val).trim() : '';
            } else if (lh === 'designation/role' || lh === 'designation' || lh === 'role' || lh === 'job title' || lh === 'role/designation') {
              record['role'] = val ? String(val).trim() : '';
            } else if (lh === 'company' || lh === 'recruiter' || lh === 'organization' || lh === 'host company') {
              record['company'] = val ? String(val).trim() : '';
            } else if (lh.includes('stipend') || lh === 'monthly stipend (inr)' || lh === 'monthly stipend' || lh === 'package' || lh === 'ctc' || lh === 'salary') {
              record['rawPackage'] = val;
              record['rawStipend'] = val;
              const cleanStr = String(val !== undefined && val !== null ? val : '').trim();
              if (selectedPlacementType === 'placement') {
                const num = parseFloat(cleanStr.replace(/[^0-9.]/g, ''));
                record['package'] = isNaN(num) ? 0 : num;
              } else {
                if (!cleanStr || ['-', 'n/a', 'nil', 'none'].includes(cleanStr.toLowerCase())) {
                  record['package'] = null;
                  record['monthlyStipend'] = null;
                } else if (cleanStr === '0' || cleanStr === '0.0' || cleanStr.toLowerCase() === 'unpaid') {
                  record['package'] = 0;
                  record['monthlyStipend'] = 0;
                } else {
                  const cleaned = cleanStr.replace(/[₹$,/a-zA-Z\s]/g, '');
                  const num = parseFloat(cleaned);
                  record['package'] = isNaN(num) ? cleanStr : num;
                  record['monthlyStipend'] = isNaN(num) ? cleanStr : num;
                }
              }
            } else if (lh === 'proof' || lh === 'proof url' || lh === 'drive link' || lh === 'offer letter' || lh === 'offerletterurl') {
              record['proof'] = val ? String(val).trim() : '';
              record['offerLetterUrl'] = val ? String(val).trim() : null;
            } else {
              record[header] = val;
            }
          } else if (isDepartmentalActivity) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH === 'academicyear' || cleanH === 'ay' || cleanH === 'year') {
              if (cleanVal) {
                record['academicYear'] = normalizeAcademicYear(cleanVal);
                record['_hasExplicitAcademicYear'] = true;
              }
            } else if (cleanH === 'campus') {
              if (cleanVal) {
                record['campus'] = cleanVal;
                record['_hasExplicitCampus'] = true;
              }
            } else if (cleanH === 'school') {
              if (cleanVal) {
                record['school'] = cleanVal;
                record['_hasExplicitSchool'] = true;
              }
            } else if (cleanH === 'department' || cleanH === 'dept') {
              record['department'] = cleanVal ? normalizeDeptName(cleanVal) : cleanVal;
            } else if (cleanH === 'activitycategory' || cleanH === 'category') {
              record['activityCategory'] = cleanVal;
            } else if (cleanH === 'title' || cleanH === 'eventtitle') {
              record['title'] = cleanVal;
            } else if (cleanH === 'reportdetails' || cleanH === 'details') {
              record['reportDetails'] = cleanVal;
            } else if (cleanH === 'eventdate' || cleanH === 'date') {
              record['eventDate'] = cleanVal;
            } else if (cleanH === 'status') {
              record['status'] = cleanVal || 'Completed';
            } else if (cleanH === 'pendingnotes' || cleanH === 'notes') {
              record['pendingNotes'] = cleanVal;
            } else {
              record[header] = val;
            }
          } else if (isAwards) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id') {
              record['employeeId'] = cleanVal;
            } else if (cleanH.includes('date') || cleanH === 'year' || cleanH.includes('recognitiondate')) {
              record['dateOfRecognition'] = cleanVal;
            } else if (cleanH.includes('agencytype') || (cleanH.includes('type') && !cleanH.includes('agencyname') && !cleanH.includes('agency'))) {
              record['recognisedAgencyType'] = cleanVal;
            } else if (cleanH.includes('agency') || cleanH.includes('organization') || cleanH.includes('body')) {
              record['recognisingAgencyName'] = cleanVal;
            } else if (cleanH.includes('description') || cleanH.includes('detail')) {
              record['description'] = cleanVal;
            } else if (cleanH.includes('proof') || cleanH.includes('evidence') || cleanH.includes('document')) {
              record['proofUrl'] = cleanVal;
            } else if (!cleanH.includes('date') && (cleanH.includes('recognition') || cleanH.includes('award') || cleanH === 'name' || cleanH === 'title')) {
              record['nameOfRecognition'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isEContent) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id') {
              record['employeeId'] = cleanVal;
            } else if (cleanH.includes('date') || cleanH.includes('launch') || cleanH === 'year' || cleanH.includes('published')) {
              record['publicationDate'] = cleanVal;
            } else if (cleanH.includes('platform') || cleanH.includes('portal') || cleanH.includes('lms') || cleanH.includes('host')) {
              record['eContentPlatform'] = cleanVal;
            } else if (cleanH.includes('contenttype') || cleanH.includes('quadrant') || (cleanH.includes('type') && !cleanH.includes('content'))) {
              record['contentType'] = cleanVal;
            } else if (cleanH === 'url' || cleanH.includes('url') || cleanH.includes('link') || cleanH.includes('website')) {
              let urlVal = cleanVal;
              if (urlVal && urlVal.toLowerCase() !== 'nil' && !urlVal.startsWith('http://') && !urlVal.startsWith('https://')) {
                urlVal = 'https://' + urlVal;
              }
              record['url'] = urlVal;
            } else if (cleanH.includes('proof') || cleanH.includes('evidence') || cleanH.includes('document')) {
              record['proofUrl'] = cleanVal;
            } else if (!cleanH.includes('date') && !cleanH.includes('platform') && !cleanH.includes('type') && (cleanH.includes('title') || cleanH.includes('module') || cleanH.includes('course') || cleanH === 'name')) {
              record['title'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isProfessionalDevelopment) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id') {
              record['employeeId'] = cleanVal;
            } else if (cleanH.includes('programmetype') || cleanH.includes('programtype') || cleanH.includes('typeofprogram') || cleanH === 'type') {
              record['programType'] = cleanVal;
            } else if (cleanH.includes('facultyname') || cleanH.includes('teachername') || cleanH.includes('speaker') || (cleanH.includes('name') && !cleanH.includes('programme') && !cleanH.includes('program'))) {
              record['facultyName'] = cleanVal;
            } else if (cleanH.includes('programme') || cleanH.includes('program') || cleanH.includes('title')) {
              record['title'] = cleanVal;
            } else if (cleanH.includes('start') || (cleanH.includes('date') && !cleanH.includes('end'))) {
              record['startDate'] = cleanVal;
            } else if (cleanH.includes('end')) {
              record['endDate'] = cleanVal;
            } else if (cleanH.includes('duration') || cleanH.includes('days')) {
              record['durationDays'] = cleanVal;
            } else if (cleanH.includes('organizedby') || cleanH === 'organized') {
              record['organizedBy'] = cleanVal;
            } else if (cleanH.includes('organisation') || cleanH.includes('organization') || cleanH.includes('host') || cleanH.includes('institute')) {
              record['organizationName'] = cleanVal;
            } else if (cleanH.includes('role')) {
              record['role'] = cleanVal;
            } else if (cleanH.includes('proof') || cleanH.includes('evidence') || cleanH.includes('cert')) {
              record['proofUrl'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isInvitedTalk) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id') {
              record['employeeId'] = cleanVal;
            } else if (cleanH.includes('facultyname') || cleanH.includes('teachername') || cleanH.includes('speaker') || (cleanH.includes('name') && !cleanH.includes('talk') && !cleanH.includes('title'))) {
              record['facultyName'] = cleanVal;
            } else if (cleanH.includes('title') || cleanH.includes('talk') || cleanH.includes('lecture') || cleanH.includes('topic')) {
              record['title'] = cleanVal;
            } else if (cleanH.includes('programtype') || cleanH.includes('typeofprogram') || (cleanH.includes('type') && !cleanH.includes('media'))) {
              record['programType'] = cleanVal;
            } else if (cleanH.includes('org') || cleanH.includes('host') || cleanH.includes('institute') || cleanH.includes('university')) {
              record['organization'] = cleanVal;
            } else if (cleanH.includes('media') || cleanH.includes('mode')) {
              record['media'] = cleanVal;
            } else if (cleanH.includes('proof') || cleanH.includes('evidence') || cleanH.includes('link')) {
              record['proofUrl'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isPeriodical) {
            const cleanH = header.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';
            if (cleanH.includes('empid') || cleanH.includes('employeeid') || cleanH.includes('facultyid') || cleanH.includes('empno') || cleanH === 'id') {
              record['employeeId'] = cleanVal;
            } else if (cleanH.includes('facultyname') || cleanH.includes('teachername') || cleanH.includes('author') || (cleanH.includes('name') && !cleanH.includes('periodical') && !cleanH.includes('article'))) {
              record['facultyName'] = cleanVal;
            } else if (cleanH.includes('periodical') || cleanH.includes('article') || cleanH.includes('title')) {
              record['periodicalName'] = cleanVal;
            } else if (cleanH.includes('date') || cleanH.includes('pubdate')) {
              record['publicationDate'] = cleanVal;
            } else if (cleanH.includes('publicationtype') || cleanH === 'type') {
              record['publicationType'] = cleanVal;
            } else if (cleanH.includes('periodicaltype') || cleanH.includes('scope')) {
              record['periodicalType'] = cleanVal;
            } else if (cleanH === 'url' || cleanH.includes('articleurl') || cleanH.includes('link') || cleanH.includes('website')) {
              record['url'] = cleanVal;
            } else if (cleanH.includes('proof') || cleanH.includes('evidence')) {
              record['proofUrl'] = cleanVal;
            } else {
              record[header] = cleanVal;
            }
          } else if (isPublication) {
            const cleanH = header.trim();
            const lh = cleanH.toLowerCase();
            const cleanVal = val !== undefined && val !== null ? String(val).trim() : '';

            if (lh === 'authors' || lh === 'author name' || lh === 'author' || lh === 'authorname') {
              record['authorName'] = cleanVal;
            } else if (lh === 'author full names' || lh === 'author full name' || lh === 'author_full_names' || lh === 'full names') {
              record['authorFullNames'] = cleanVal;
            } else if (lh === 'title' || lh === 'publication title' || lh === 'paper title' || lh === 'article title') {
              record['title'] = cleanVal;
            } else if (lh === 'year' || lh === 'publication year' || lh === 'academic year' || lh === 'academicyear') {
              record['publicationYear'] = cleanVal;
              record['year'] = cleanVal;
              record['academicYear'] = cleanVal;
            } else if (lh === 'source title' || lh === 'journal name' || lh === 'journal' || lh === 'journalname') {
              record['journalName'] = cleanVal;
            } else if (lh === 'cited by' || lh === 'citations' || lh === 'citation count' || lh === 'citationcount') {
              if (['', 'n/a', 'na', 'nil', 'null', '-', '--', 'undefined'].includes(cleanVal.toLowerCase())) {
                record['citationCount'] = null;
              } else {
                const num = parseInt(cleanVal.replace(/[^0-9]/g, ''), 10);
                record['citationCount'] = isNaN(num) ? null : num;
              }
            } else if (lh === 'doi' || lh === 'doi number') {
              record['doi'] = cleanVal;
            } else if (lh === 'link' || lh === 'publication link' || lh === 'paper link' || lh === 'url' || lh === 'paperurl') {
              record['paperUrl'] = cleanVal;
            } else if (lh === 'publisher') {
              record['publisher'] = cleanVal;
            } else if (lh === 'issn') {
              record['issn'] = cleanVal;
            } else if (lh === 'isbn') {
              record['isbn'] = cleanVal;
            } else if (lh === 'coden') {
              record['coden'] = cleanVal;
            } else if (lh === 'journal type' || lh === 'indexing' || lh === 'type' || lh === 'journaltype') {
              record['journalType'] = cleanVal;
            } else if (lh === 'department') {
              record['department'] = cleanVal;
            } else if (lh === 'publication date' || lh === 'date' || lh === 'publicationdate') {
              record['publicationDate'] = formatDateToISO(cleanVal);
            } else if (lh === 'volume') {
              record['volume'] = cleanVal;
            } else if (lh === 'issue') {
              record['issue'] = cleanVal;
            } else if (lh === 'page number' || lh === 'pages' || lh === 'pagenumber') {
              record['pageNumber'] = cleanVal;
            } else if (lh === 'impact factor' || lh === 'impactfactor') {
              record['impactFactor'] = parseFloat(cleanVal) || null;
            } else if (lh === 'abstract') {
              record['abstract'] = cleanVal;
            }
            // Explicitly ignore any unapproved Scopus columns (Art No, EID, Affiliations, etc.)
          } else if (isPatent) {
            const lh = header.toLowerCase().trim();
            const clh = lh.replace(/[^a-z0-9]/g, '');
            if (clh.includes('title') || clh.includes('invention') || clh.includes('patentname')) {
              record['title'] = val;
            } else if (clh.includes('inventor') || clh.includes('author') || clh.includes('faculty') || clh.includes('investigator') || clh.includes('applicant')) {
              record['inventors'] = val;
            } else if (clh.includes('application') || clh.includes('appno') || clh.includes('applno') || clh.includes('filingno')) {
              record['applicationNo'] = val;
            } else if (clh.includes('patentno') || clh.includes('grantno') || clh.includes('awardno') || clh.includes('patentnumber')) {
              record['patentNo'] = val;
            } else if (clh.includes('status') || clh.includes('stage')) {
              const sl = (val || '').toLowerCase().trim();
              if (sl.includes('grant')) record['status'] = 'granted';
              else if (sl.includes('publish')) record['status'] = 'published';
              else if (sl.includes('commercial') || sl.includes('licens')) record['status'] = 'commercialized';
              else if (sl.includes('exam')) record['status'] = 'under_examination';
              else if (sl.includes('file') || sl.includes('submit')) record['status'] = 'filed';
              else record['status'] = val || 'published';
            } else if (clh.includes('type') || clh.includes('jurisdiction') || clh.includes('category')) {
              record['patentType'] = val || 'National (Indian)';
            } else if (clh.includes('dept') || clh.includes('department') || clh.includes('school')) {
              record['department'] = val;
            } else if (clh.includes('proof') || clh.includes('driveurl') || clh.includes('drivelink') || clh.includes('document')) {
              record['proof'] = val;
              record['proofUrls'] = val;
            } else if (clh.includes('year') || clh.includes('ay') || clh.includes('period') || clh.includes('session') || clh.includes('grantyear')) {
              record['year'] = val;
              record['grantYear'] = val;
              record['academicYear'] = val;
            } else if (clh.includes('filing') || clh.includes('filedate') || clh.includes('dateoffiling') || clh.includes('applicationdate')) {
              record['filedDate'] = formatDateToISO(val);
            } else if (clh.includes('publish') || clh.includes('publication') || clh.includes('dateofpub')) {
              record['publishedDate'] = formatDateToISO(val);
            } else if (clh.includes('grant') || clh.includes('dateofgrant') || clh.includes('awarddate')) {
              record['grantedDate'] = formatDateToISO(val);
            } else if (clh.includes('licens') || clh.includes('commercial')) {
              record['licenseDate'] = formatDateToISO(val);
            } else if (clh.includes('partner') || clh.includes('licensee') || clh.includes('industry') || clh.includes('collaborat')) {
              record['partner'] = val;
            } else if (clh.includes('revenue') || clh.includes('royalt') || clh.includes('amount') || clh.includes('earning')) {
              record['revenue'] = parseFloat(val.replace(/[^0-9.]/g, '')) || 0;
            } else if (clh.includes('url') || clh.includes('link') || clh.includes('gazette')) {
              record['patentUrl'] = val;
            } else if (clh.includes('abstract') || clh.includes('desc') || clh.includes('summary') || clh.includes('claim')) {
              record['description'] = val;
            } else {
              record[header] = val;
            }
          } else if (isSponsored) {
            const lh = header.toLowerCase().trim();
            if (lh.includes('title') || lh.includes('project name')) {
              record['title'] = val;
            } else if (lh.includes('principal') || lh.includes('investigator') || lh === 'pi' || lh === 'lead investigator') {
              record['principalInvestigator'] = val;
            } else if (lh.includes('co-investigator') || lh.includes('coinvestigator') || lh.includes('co pi') || lh.includes('co-pi')) {
              record['coInvestigators'] = val;
            } else if (lh.includes('agency') || lh.includes('sponsor') || lh.includes('funding source')) {
              record['fundingAgency'] = val;
            } else if (lh.includes('scheme') || lh.includes('program') || lh.includes('grant name')) {
              record['scheme'] = val;
            } else if (lh.includes('agency type') || lh.includes('funding type') || lh.includes('category')) {
              record['agencyType'] = val || 'Government (National)';
            } else if (lh.includes('sanction order') || lh.includes('order no') || lh.includes('sanction no') || lh.includes('grant no') || lh.includes('project id') || lh.includes('reference no')) {
              record['sanctionOrderNo'] = val;
            } else if (lh.includes('sanction date') || lh.includes('order date') || lh.includes('approval date')) {
              record['sanctionDate'] = formatDateToISO(val);
            } else if (lh.includes('start date') || lh.includes('commencement') || lh.includes('from date')) {
              record['startDate'] = formatDateToISO(val);
            } else if (lh.includes('end date') || lh.includes('completion date') || lh.includes('to date')) {
              record['endDate'] = formatDateToISO(val);
            } else if (lh.includes('sanctioned amount') || lh.includes('grant amount') || lh.includes('total amount') || lh.includes('budget') || lh.includes('outlay') || lh === 'amount') {
              record['sanctionedAmount'] = parseFloat(val.replace(/[^0-9.]/g, '')) || 0;
            } else if (lh.includes('received') || lh.includes('released') || lh.includes('disbursed') || lh.includes('funds received')) {
              record['amountReceived'] = parseFloat(val.replace(/[^0-9.]/g, '')) || 0;
            } else if (lh === 'status' || lh.includes('project status')) {
              const sl = (val || '').toLowerCase().trim();
              if (sl.includes('ongoing') || sl.includes('active') || sl.includes('progress')) record['status'] = 'Ongoing';
              else if (sl.includes('complete') || sl.includes('closed') || sl.includes('finished')) record['status'] = 'Completed';
              else if (sl.includes('sanction') || sl.includes('approved')) record['status'] = 'Sanctioned';
              else if (sl.includes('propos') || sl.includes('submit')) record['status'] = 'Proposal Submitted';
              else if (sl.includes('terminat') || sl.includes('cancel')) record['status'] = 'Terminated';
              else record['status'] = val || 'Ongoing';
            } else if (lh.includes('progress') || lh.includes('completion %') || lh.includes('percentage')) {
              record['progressPercentage'] = parseInt(val.replace(/[^0-9]/g, '')) || 0;
            } else if (lh.includes('department') || lh === 'dept') {
              record['department'] = val;
            } else if (lh.includes('sanction year') || lh.includes('academic year') || lh === 'year') {
              record['sanctionYear'] = val;
              record['academicYear'] = val;
            } else if (lh.includes('agreement') || lh.includes('sanction letter') || lh.includes('award letter')) {
              if (val && !record['agreementLetter']) {
                record['agreementLetter'] = val;
              } else if (val && record['agreementLetter'] && record['agreementLetter'] !== val) {
                record['agreementLetter'] = `${record['agreementLetter']}, ${val}`;
              }
            } else if (lh.includes('receipt') || lh.includes('payment') || lh.includes('fund receipt') || lh.includes('utilization certificate') || lh.includes('uc') || lh.includes('installment doc')) {
              if (val && !record['paymentReceipt']) {
                record['paymentReceipt'] = val;
              } else if (val && record['paymentReceipt'] && record['paymentReceipt'] !== val) {
                record['paymentReceipt'] = `${record['paymentReceipt']}, ${val}`;
              }
            } else if (lh.includes('duration')) {
              record['projectDuration'] = val;
            } else if (lh.includes('url') || lh.includes('link') || lh.includes('portal')) {
              record['projectUrl'] = val;
            } else if (lh.includes('description') || lh.includes('abstract') || lh.includes('summary') || lh.includes('objectives')) {
              record['description'] = val;
            } else {
              record[header] = val;
            }
          } else {
            record[header] = val;
          }
        }
      });

      if (isPlacement) {
        if (!record._tempId) record._tempId = crypto.randomUUID();
        record.batch = selectedAcademicYear;
        record.academicYear = selectedAcademicYear;
        record.placementType = selectedPlacementType;
        record.campus = selectedCampus;
        record.school = selectedSchool;
        if (!record.placementDate) record.placementDate = new Date().toISOString().split('T')[0];
        if (!record.role) record.role = '';
      }

      records.push(record);
    }

    if (isPublication) {
      const seenDoi = new Map<string, number>();
      const seenTitleYear = new Map<string, number>();

      records.forEach((rec, idx) => {
        const auth = (rec.authorName || rec.authorFullNames || '').trim();
        const tit = (rec.title || '').trim();
        const jrn = (rec.journalName || '').trim();
        const yr = rec.publicationYear || rec.year || rec.academicYear || selectedPublicationYear || '';
        const matchYear = String(yr).match(/\b(19\d\d|20\d\d)\b/);
        const validYear = matchYear ? matchYear[1] : null;

        const issues: string[] = [];
        if (!auth) issues.push('Authors or Author full names required');
        if (!tit) issues.push('Publication Title required');
        if (!jrn) issues.push('Source title (Journal Name) required');
        if (!validYear) issues.push('Valid 4-digit Year required');

        rec.publicationYear = validYear || yr;
        rec.year = validYear || yr;
        rec.authorName = rec.authorName || rec.authorFullNames || '';
        rec.journalType = rec.journalType || selectedPublicationIndexing || 'Scopus';
        rec.department = rec.department || selectedDepartment || '';

        const cleanDoi = rec.doi ? rec.doi.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').trim().toLowerCase() : '';
        const normTitle = tit.toLowerCase().replace(/[\r\n\t]+/g, ' ').replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
        const titleYearKey = validYear ? `${normTitle}::${validYear}` : '';

        let isDup = false;
        let dupReason = '';

        if (cleanDoi) {
          if (seenDoi.has(cleanDoi)) {
            isDup = true;
            dupReason = `Duplicate DOI: matches row #${seenDoi.get(cleanDoi)! + 1} in this file`;
          } else {
            seenDoi.set(cleanDoi, idx);
          }
        }

        if (!isDup && titleYearKey) {
          if (seenTitleYear.has(titleYearKey)) {
            isDup = true;
            dupReason = `Duplicate Title + Year: matches row #${seenTitleYear.get(titleYearKey)! + 1} in this file`;
          } else {
            seenTitleYear.set(titleYearKey, idx);
          }
        }

        rec._cleanDoi = cleanDoi;
        rec._normTitleYear = titleYearKey;

        if (isDup) {
          rec._rowStatus = 'duplicate';
          rec._duplicateReason = dupReason;
        } else if (issues.length > 0) {
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isInvitedTalk) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        const tit = String(rec.title || rec['Title'] || '').trim();
        const issues: string[] = [];
        if (!tit) {
          issues.push('Title of Invited Talk is required.');
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isProfessionalDevelopment) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        const prog = String(rec.nameOfTheProgramme || rec.programName || rec['Name of the Programme'] || '').trim();
        const start = String(rec.startDate || rec['Start Date'] || '').trim();
        const issues: string[] = [];
        if (!prog) issues.push('Name of the Programme is required.');
        if (!start) issues.push('Start Date is required.');
        if (issues.length > 0) {
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isPlacement) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        rec._tempId = `offer-${idx + 1}-${rec.studentId || 'unassigned'}-${Date.now()}`;
        const hasId = Boolean(rec.studentId);
        const hasName = Boolean(rec.studentName);
        const hasDept = Boolean(rec.department);
        const hasCompany = Boolean(rec.company);
        if (hasId && hasName && hasDept && hasCompany) {
          rec._rowStatus = 'ready';
        } else {
          rec._rowStatus = 'needs_review';
          const issues = [];
          if (!hasId) issues.push('Missing Register Number');
          if (!hasName) issues.push('Missing Name');
          if (!hasDept) issues.push('Missing Department');
          if (!hasCompany) issues.push('Missing Company');
          rec._issues = issues;
        }
      });
    } else if (isPeriodical) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        const pName = String(rec.periodicalName || rec['Periodical Name'] || '').trim();
        const pDate = String(rec.publicationDate || rec['Publication Date'] || '').trim();
        const issues: string[] = [];
        if (!pName) issues.push('Periodical Name is required.');
        if (!pDate) issues.push('Publication Date is required.');
        if (issues.length > 0) {
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isPlacement) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        rec._tempId = `offer-${idx + 1}-${rec.studentId || 'unassigned'}-${Date.now()}`;
        const hasId = Boolean(rec.studentId);
        const hasName = Boolean(rec.studentName);
        const hasDept = Boolean(rec.department);
        const hasCompany = Boolean(rec.company);
        if (hasId && hasName && hasDept && hasCompany) {
          rec._rowStatus = 'ready';
        } else {
          rec._rowStatus = 'needs_review';
          const issues = [];
          if (!hasId) issues.push('Missing Register Number');
          if (!hasName) issues.push('Missing Name');
          if (!hasDept) issues.push('Missing Department');
          if (!hasCompany) issues.push('Missing Company');
          rec._issues = issues;
        }
      });
    } else if (isAwards) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        const aName = String(rec.awardName || rec['Name of the Award'] || '').trim();
        const issues: string[] = [];
        if (!aName) issues.push('Name of the Award is required.');
        if (issues.length > 0) {
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isPlacement) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        rec._tempId = `offer-${idx + 1}-${rec.studentId || 'unassigned'}-${Date.now()}`;
        const hasId = Boolean(rec.studentId);
        const hasName = Boolean(rec.studentName);
        const hasDept = Boolean(rec.department);
        const hasCompany = Boolean(rec.company);
        if (hasId && hasName && hasDept && hasCompany) {
          rec._rowStatus = 'ready';
        } else {
          rec._rowStatus = 'needs_review';
          const issues = [];
          if (!hasId) issues.push('Missing Register Number');
          if (!hasName) issues.push('Missing Name');
          if (!hasDept) issues.push('Missing Department');
          if (!hasCompany) issues.push('Missing Company');
          rec._issues = issues;
        }
      });
    } else if (isEContent) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        const mName = String(rec.moduleName || rec['Name of the Module'] || '').trim();
        const issues: string[] = [];
        if (!mName) issues.push('Name of the Module is required.');
        if (issues.length > 0) {
          rec._rowStatus = 'needs_review';
          rec._issues = issues;
        } else {
          rec._rowStatus = 'ready';
        }
      });
    } else if (isPlacement) {
      records.forEach((rec, idx) => {
        rec._rowNumber = idx + 1;
        rec._tempId = `offer-${idx + 1}-${rec.studentId || 'unassigned'}-${Date.now()}`;
        const hasId = Boolean(rec.studentId);
        const hasName = Boolean(rec.studentName);
        const hasDept = Boolean(rec.department);
        const hasCompany = Boolean(rec.company);
        if (hasId && hasName && hasDept && hasCompany) {
          rec._rowStatus = 'ready';
        } else {
          rec._rowStatus = 'needs_review';
          const issues = [];
          if (!hasId) issues.push('Missing Register Number');
          if (!hasName) issues.push('Missing Name');
          if (!hasDept) issues.push('Missing Department');
          if (!hasCompany) issues.push('Missing Company');
          rec._issues = issues;
        }
      });
    }

    if (records.length === 0) {
      setParseError(
        isSponsored ? 'No sponsored research grant rows detected in the CSV file.'
        : isPatent ? 'No patent rows detected in the CSV file.'
        : isPublication ? 'No publication rows detected in the CSV file.'
        : isConsultancy ? 'No consultancy project rows detected in the CSV file.'
        : isFaculty ? 'No faculty rows detected in the CSV file.'
        : isStudent ? 'No student rows detected in the CSV file.'
        : isDepartment ? 'No department rows detected in the CSV file.'
        : isPlacement ? 'No placement rows detected in the CSV file.'
        : 'No achievement rows detected in the CSV file.'
      );
      return;
    }

    setPreviewData(records);
    if ((isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical) && token) {
      const typeKey = isAwards
        ? 'awards'
        : isEContent
          ? 'e-contents'
          : isProfessionalDevelopment
            ? 'professional-developments'
            : isInvitedTalk
              ? 'invited-talks'
              : 'periodicals';
      validateModernBatch(records, typeKey);
    } else if (isPlacement && token) {
      verifyPlacementsBatch(records, {
        ay: selectedAcademicYear,
        type: selectedPlacementType,
        campus: selectedCampus,
        school: selectedSchool
      });
    }
  };

  const validateModernBatch = async (rowsToValidate: any[], type: 'awards' | 'e-contents' | 'professional-developments' | 'invited-talks' | 'periodicals') => {
    if (!token || rowsToValidate.length === 0) return;
    setIsVerifyingPlacements(true);
    try {
      const rawApi = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const baseUrl = rawApi.replace(/\/+$/, '');
      const endpoint = type === 'awards'
        ? `${baseUrl}/api/awards/bulk/validate`
        : type === 'e-contents'
          ? `${baseUrl}/api/e-contents/bulk/validate`
          : type === 'professional-developments'
            ? `${baseUrl}/api/professional-developments/bulk/validate`
            : type === 'invited-talks'
              ? `${baseUrl}/api/invited-talks/bulk/validate`
              : `${baseUrl}/api/periodicals/bulk/validate`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ rows: rowsToValidate })
      });
      if (res.status === 401) {
        setUploadError('Your authentication session has expired or is invalid. Please log in again.');
        return;
      }
      const data = await res.json();
      if (data.success && data.rows) {
        setPreviewData(data.rows);
      }
    } catch (err) {
      console.error('Failed to validate modern batch:', err);
    } finally {
      setIsVerifyingPlacements(false);
    }
  };

  const verifyPlacementsBatch = async (
    itemsToVerify: any[],
    options?: { ay?: string; type?: 'placement' | 'internship'; campus?: string; school?: string }
  ) => {
    if (!token || itemsToVerify.length === 0) return;
    setIsVerifyingPlacements(true);
    try {
      const rawApi = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const baseUrl = rawApi.replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/api/placements/verify-bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          placements: itemsToVerify,
          academicYear: options?.ay || selectedAcademicYear,
          placementType: options?.type || selectedPlacementType,
          campus: options?.campus || selectedCampus,
          school: options?.school || selectedSchool,
          autoRegisterStudents: true
        })
      });
      const data = await res.json();
      if (data.success) {
        setPlacementVerificationSummary(data.summary);
        setPreviewData(prev => {
          const verifiedMap = new Map<string, any>((data.records || []).map((r: any) => [r._tempId || String(r.rowIndex), r]));
          return prev.map((row: any, idx: number) => {
            const key = row._tempId || String(idx + 1);
            const matched: any = verifiedMap.get(key);
            if (matched) {
              return {
                ...row,
                ...matched,
                _tempId: row._tempId || matched._tempId,
                _rowStatus: matched._rowStatus || matched.status,
                _issues: matched._issues || matched.issues
              };
            }
            return row;
          });
        });
      }
    } catch (vErr) {
      console.error('Failed to verify placements batch:', vErr);
    } finally {
      setIsVerifyingPlacements(false);
    }
  };

  const handleOfferLetterFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !activePlacementTempId) return;
    const file = files[0];

    const validExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    const lowerName = file.name.toLowerCase();
    const isValidExt = validExts.some(ext => lowerName.endsWith(ext));
    if (!isValidExt) {
      alert('Invalid offer letter file format. Accepted formats: PDF, JPG, JPEG, PNG.');
      if (placementFileInputRef.current) placementFileInputRef.current.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert('Offer letter file exceeds 10MB size limit.');
      if (placementFileInputRef.current) placementFileInputRef.current.value = '';
      return;
    }

    setPlacementOfferLetterFiles(prev => ({
      ...prev,
      [activePlacementTempId]: file
    }));
    setActivePlacementTempId(null);
    if (placementFileInputRef.current) placementFileInputRef.current.value = '';
  };

  const handleUploadSubmit = async () => {
    if (previewData.length === 0) return;

    setLoading(true);
    setUploadError('');
    setUploadErrorsList([]);

    const rawApi = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const baseUrl = rawApi.replace(/\/+$/, '');
    const endpoint = isAwards
      ? `${baseUrl}/api/awards/bulk/import`
      : isEContent
        ? `${baseUrl}/api/e-contents/bulk/import`
        : isProfessionalDevelopment
          ? `${baseUrl}/api/professional-developments/bulk/import`
          : isInvitedTalk
            ? `${baseUrl}/api/invited-talks/bulk/import`
            : isPeriodical
              ? `${baseUrl}/api/periodicals/bulk/import`
              : isDepartmentalActivity
                ? `${baseUrl}/api/departmental-activities/bulk`
                : isPublication
                  ? `${baseUrl}/api/publications/bulk`
                  : isPatent
                    ? `${baseUrl}/api/patents/bulk`
                    : isSponsored
                      ? `${baseUrl}/api/sponsored-projects/bulk`
                      : isConsultancy
                        ? `${baseUrl}/api/consultancy-projects/bulk`
                        : isFaculty
                          ? `${baseUrl}/api/faculty/bulk`
                          : isPlacement
                            ? `${baseUrl}/api/placements/bulk`
                            : isStudent
                              ? `${baseUrl}/api/students/bulk`
                              : isDepartment
                                ? `${baseUrl}/api/departments/bulk`
                                : `${baseUrl}/api/achievements/bulk`;

    // Enrich preview records with common batch metadata selected in the upload dialog
    const isCleanLayout = isConsultancy || isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical;

    const dataWithCommonFields = previewData.map(record => {
      const hasExplicitAy = record._hasExplicitAcademicYear !== false && Boolean(record.academicYear);
      const hasExplicitCampus = record._hasExplicitCampus !== false && Boolean(record.campus);
      const hasExplicitSchool = record._hasExplicitSchool !== false && Boolean(record.school);

      const item: Record<string, any> = {
        ...(isPatent || isCleanLayout ? {} : { academicYear: selectedAcademicYear }),
        ...(!isCleanLayout ? { campus: selectedCampus, school: selectedSchool } : {}),
        ...record,
        ...(isPatent || isCleanLayout ? {} : { academicYear: hasExplicitAy ? normalizeAcademicYear(record.academicYear) : selectedAcademicYear }),
        ...(isCleanLayout ? {} : { campus: hasExplicitCampus ? record.campus : selectedCampus }),
        ...(isCleanLayout ? {} : { school: hasExplicitSchool ? record.school : selectedSchool }),
        ...(isPublication || isPatent || isSponsored ? { department: record.department || selectedDepartment } : (record.department ? { department: record.department } : {}))
      };

      delete item._hasExplicitAcademicYear;
      delete item._hasExplicitCampus;
      delete item._hasExplicitSchool;

      if (isPatent) {
        delete item.academicYear;
        if (record.grantYear || record.year) {
          item.grantYear = record.grantYear || record.year;
        }
        if (record.proof || record.proofUrls) {
          item.proof = record.proof || record.proofUrls;
          item.proofUrls = record.proof || record.proofUrls;
        }
      }

      if (isCleanLayout) {
        delete item.academicYear;
        delete item.campus;
        delete item.school;
        if (record.derivedYear || record.year) {
          item.year = record.derivedYear || record.year;
        }
      }

      if (isConsultancy) {
        delete item.academicYear;
        delete item.campus;
        delete item.school;
        if (record.consultancyStartYear || record.year) {
          item.consultancyStartYear = record.consultancyStartYear || record.year;
        }
      }

      if (isDepartment) {
        delete item.academicYear;
        delete item.campus;
        delete item.school;
      }

      const dateKeys = ['dateOfBirth', 'dateOfJoining', 'dob', 'admissionDate', 'eventDate', 'placementDate', 'date', 'publicationDate', 'filedDate', 'publishedDate', 'grantedDate', 'licenseDate', 'sanctionDate', 'startDate', 'endDate', 'expectedEndDate', 'actualCompletionDate', 'dateOfRecognition'];
      Object.keys(item).forEach(k => {
        if (dateKeys.includes(k)) {
          if (!item[k] || String(item[k]).toLowerCase() === 'nil' || String(item[k]).toLowerCase() === 'n/a' || String(item[k]).toLowerCase() === 'invalid date' || String(item[k]).trim() === '') {
            item[k] = null;
          }
        }
      });

      return item;
    });

    const isModernBatch = isPublication || isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical;

    const readyRecords = isModernBatch
      ? dataWithCommonFields.filter(r => r._rowStatus === 'ready')
      : isPlacement
        ? dataWithCommonFields.filter(r => (r._rowStatus === 'ready' || r.status === 'ready'))
        : dataWithCommonFields;

    if ((isModernBatch || isPlacement) && readyRecords.length === 0) {
      setLoading(false);
      setUploadError(isPlacement
        ? 'No valid "Ready" placement records found to import. Unregistered students and duplicate records cannot be imported.'
        : 'No valid "Ready" records found to import. Please review and resolve flagged rows before importing.'
      );
      return;
    }

    const bodyPayload = (isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical)
      ? { rows: readyRecords.length > 0 ? readyRecords : dataWithCommonFields }
      : isDepartmentalActivity
        ? { activities: dataWithCommonFields }
        : isPublication
          ? {
              items: readyRecords,
              isFacultyWiseBatch: publicationFiles.length > 0,
              enforceStrictModuleFilename: true,
              defaultDepartment: selectedDepartment || undefined,
              defaultIndexing: selectedPublicationIndexing
            }
          : isPatent
            ? { items: dataWithCommonFields, defaultDepartment: selectedDepartment }
            : isSponsored
              ? { items: dataWithCommonFields, defaultDepartment: selectedDepartment, defaultYear: selectedAcademicYear }
              : isConsultancy
                ? { consultancyProjects: dataWithCommonFields }
                : isFaculty
                  ? { faculty: dataWithCommonFields }
                  : isPlacement
                    ? {
                        placements: readyRecords,
                        academicYear: selectedAcademicYear,
                        placementType: selectedPlacementType,
                        campus: selectedCampus,
                        school: selectedSchool,
                        autoRegisterStudents: true
                      }
                    : isStudent
                      ? { students: dataWithCommonFields }
                      : isDepartment
                        ? { departments: dataWithCommonFields }
                        : { achievements: dataWithCommonFields };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(bodyPayload)
      });

      const data = await response.json();

      if (data.success) {
        let offerLettersUploaded = 0;
        if (isPlacement && data.data && Array.isArray(data.data)) {
          for (const created of data.data) {
            const file = created._tempId ? placementOfferLetterFiles[created._tempId] : null;
            if (file && created.id) {
              try {
                const formData = new FormData();
                formData.append('offerLetter', file);
                const uploadRes = await fetch(`${baseUrl}/api/placements/${created.id}/offer-letter`, {
                  method: 'POST',
                  headers: { 'Authorization': `Bearer ${token}` },
                  body: formData
                });
                const uploadJson = await uploadRes.json();
                if (uploadJson.success) offerLettersUploaded++;
              } catch (flErr) {
                console.error('Failed to upload offer letter for', created.id, flErr);
              }
            }
          }
        }

        setImportResult({
          count: data.count,
          createdCount: data.createdCount,
          linkedCount: data.linkedCount,
          duplicatesCount: data.duplicatesCount,
          errorsCount: data.errorsCount,
          offerLettersCount: offerLettersUploaded,
          message: data.message || 'Bulk upload completed successfully.',
          success: true,
          data: data.data,
          duplicates: data.duplicates,
          errors: data.errors,
          summary: data.summary,
          rowResults: data.rowResults
        });
        if (data.errors && data.errors.length > 0) {
          setUploadError(`${data.count} record(s) loaded successfully, but ${data.errors.length} failed.`);
          setUploadErrorsList(data.errors.map((e: any) => typeof e === 'string' ? e : `${e.title || 'Row'}: ${Array.isArray(e.issues) ? e.issues.join(', ') : (e.issues || 'Review required')}`));
        } else {
          setSuccessMsg(data.message || 'Records imported successfully.');
        }
        onSuccess();
        setCurrentStage('summary');
      } else {
        const errorDetail = data.detail || data.error;
        const failureMessage = errorDetail && !data.message?.includes(errorDetail)
          ? `${data.message || 'Bulk upload failed.'} (${errorDetail})`
          : (data.message || 'Bulk upload failed.');
        setUploadError(failureMessage);
        setImportResult({
          message: failureMessage,
          success: false,
          errors: data.errors,
          summary: data.summary,
          rowResults: data.rowResults
        });
        if (data.errors) {
          setUploadErrorsList(data.errors.map((e: any) => typeof e === 'string' ? e : `${e.title || 'Row'}: ${Array.isArray(e.issues) ? e.issues.join(', ') : (e.issues || 'Error')}`));
        }
        setCurrentStage('summary');
      }
    } catch (err) {
      console.error(err);
      setUploadError('Connection to backend failed. Please check network connectivity and try again.');
      setImportResult({ message: 'Connection to backend failed. Please verify server status and try again.', success: false });
      setCurrentStage('summary');
    } finally {
      setLoading(false);
    }
  };

  const uploadTypeLabel = isSponsored
    ? 'Sponsored Research & Grants'
    : isPatent
      ? 'Patents & Intellectual Property'
      : isAwards
        ? 'Awards & Recognitions'
        : isEContent
          ? 'E-Contents Development'
          : isProfessionalDevelopment
            ? 'Professional Developments'
            : isInvitedTalk
              ? 'Invited Talks'
              : isPeriodical
                ? 'Periodicals'
                : isPublication
                  ? 'Publications (Scopus / WoS)'
                  : isConsultancy
                    ? 'Consultancy Projects (NIRF)'
                    : isFaculty
                      ? 'Faculty Details'
                      : isStudent
                        ? 'Student Details'
                        : isDepartment
                          ? 'Department Details'
                          : isPlacement
                            ? 'Placements & Internships'
                            : 'Achievements';

  const requiredHeaders = React.useMemo(() => {
    if (isSponsored) return SPONSORED_RESEARCH_REQUIRED;
    if (isPatent) return PATENTS_REQUIRED;
    if (isAwards) return AWARDS_REQUIRED;
    if (isEContent) return ECON_REQUIRED;
    if (isProfessionalDevelopment) return PROF_DEV_REQUIRED;
    if (isInvitedTalk) return INVITED_TALKS_REQUIRED;
    if (isPeriodical) return PERIODICALS_REQUIRED;
    if (isPublication) return PUBLICATIONS_REQUIRED;
    if (isConsultancy) return CONSULTANCY_REQUIRED;
    if (isFaculty) return FACULTY_REQUIRED;
    if (isStudent) return ['Register No', 'Student Name'];
    if (isDepartment) return ['Code', 'Name'];
    if (isPlacement) return ['Register Number', 'Academic Year', 'Name', 'Department', 'Program', 'Designation/Role', 'Company', 'Package'];
    if (isDepartmentalActivity) return ['Department'];
    return ['title', 'category', 'date', 'year'];
  }, [isSponsored, isPatent, isAwards, isEContent, isProfessionalDevelopment, isInvitedTalk, isPeriodical, isPublication, isConsultancy, isFaculty, isStudent, isDepartment, isPlacement, isDepartmentalActivity]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className={isModernUpload ? "w-full sm:max-w-[750px] md:max-w-[800px] lg:max-w-[850px] max-h-[88vh] h-[88vh] flex flex-col p-0 overflow-hidden bg-white rounded-2xl border border-slate-200 shadow-2xl" : "sm:max-w-[750px] max-h-[85vh] overflow-y-auto bg-white p-6 rounded-xl"}>
        {isPublication && publicationUploadMode === 'citations' ? (
          <div className="flex flex-col h-full min-h-0">
            <div className="px-6 pt-5 pb-0 shrink-0">
              <DialogHeader className="pr-10">
                <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#2855B9]" />
                  <span>Bulk Upload Citations (CSV / Excel)</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Import official Scopus citation overview reports (.csv / .xlsx) to link verified annual citation history to existing IQAC publications.
                </DialogDescription>
              </DialogHeader>

              {/* Mode Toggle Pills */}
              <div className="flex items-center gap-2 mt-3 pb-1 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setPublicationUploadMode('publications');
                    setCurrentStage('upload');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Publications</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPublicationUploadMode('citations');
                    setCurrentStage('upload');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 bg-[#2855B9] text-white shadow-xs"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Citations</span>
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              <CitationsBulkUploadFlow
                token={token}
                onSuccess={onSuccess}
                onClose={handleClose}
              />
            </div>
          </div>
        ) : (
          <>
        {/* Region 1: Fixed Header */}
        <div className={isModernUpload ? "px-6 pt-5 pb-0 shrink-0" : ""}>
          <DialogHeader className={isModernUpload ? "pr-10" : ""}>
            <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#2F4692]" />
              <span>Bulk Upload {uploadTypeLabel} (CSV / Excel)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Upload and batch-validate {uploadTypeLabel} records in bulk via standard spreadsheet templates.
            </DialogDescription>
          </DialogHeader>

          {isPublication && (
            <div className="flex items-center gap-2 mt-3 pb-1 border-b border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setPublicationUploadMode('publications');
                  setCurrentStage('upload');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 bg-[#2855B9] text-white shadow-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Publications</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPublicationUploadMode('citations');
                  setCurrentStage('upload');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Citations</span>
              </button>
            </div>
          )}

          {/* 5-Stage Stepper Progress Bar */}
          <div className={isModernUpload ? "bg-slate-50 border-y border-slate-200/80 -mx-6 px-6 py-2.5 mt-3 flex items-center justify-between gap-1 overflow-x-auto shrink-0" : "bg-slate-50 border-y border-slate-200/80 -mx-6 px-6 py-2.5 flex items-center justify-between gap-1 overflow-x-auto"}>
            {UPLOAD_STAGES.map((s, idx) => {
              const isCurrent = currentStage === s.id;
              const isPassed = UPLOAD_STAGES.findIndex(item => item.id === currentStage) > idx;
              return (
                <div key={s.id} className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${
                      isCurrent
                        ? 'bg-[#2F4692] text-white shadow-xs ring-2 ring-[#2F4692]/20'
                        : isPassed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {isPassed ? '✓' : s.number}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      isCurrent ? 'text-slate-900 font-bold' : isPassed ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {s.label.replace(/^\d+\.\s*/, '')}
                  </span>
                  {idx < UPLOAD_STAGES.length - 1 && (
                    <div className="w-4 sm:w-8 h-0.5 bg-slate-200 mx-1 hidden sm:block" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Region 2: Scrollable Content Body */}
        <div className={isModernUpload ? "flex-1 overflow-y-auto min-h-0 px-6 py-4 space-y-4 text-xs" : "space-y-4 py-3 text-xs"}>
          {/* STAGE 1: UPLOAD */}
          {currentStage === 'upload' && (
            <div className="space-y-4">
              {/* Instructions */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
            <Info className="w-5 h-5 text-[#2F4692] shrink-0 mt-0.5" />
            <div className="space-y-2 flex-1">
              <div>
                <p className="font-bold text-slate-900 text-xs">Spreadsheet Column Requirements</p>
                <p className="text-slate-500 text-[11px] mt-0.5">
                  Your uploaded file columns must map to the standardized headers below. Mandatory fields are marked with **:
                </p>
              </div>

              {isSponsored ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  Project Title**, Principal Investigator**, Co-Investigators, Funding Agency**, Scheme / Program, Agency Type, Sanction Order No, Sanction Date, Sanction Year, Start Date, End Date, Project Duration, Sanctioned Amount (INR), Amount Received (INR), Status, Progress (%), Department, Sanction Letter, Fund Receipt / Utilization Certificate (UC), Project URL, Description
                </p>
              ) : isPatent ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  Title**, Inventors**, Application No, Patent No, Status, Patent Type, Department, Filing Date, Publication Date (Publication Year auto-derived), Grant Date, License Date, Commercial Partner, Revenue Generated (INR), Patent URL, Proof, Abstract
                </p>
              ) : isAwards ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  EmpId**, Name of Recognition**, Description, Date of Recognition**, Recognised Agency Type**, Recognising Agency Name, Proof URL
                </p>
              ) : isEContent ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  EmpId**, Title**, E-Content Platform**, Publication Date**, Content Type** (Allowed: SINGLE_MODULE, ENTIRE_COURSE, MULTIPLE_MODULE), URL, Proof URL
                </p>
              ) : isProfessionalDevelopment ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  {MODULE_UPLOAD_CONFIGS['professional-developments'].columns.map(c => c.mandatory ? `${c.header}**` : c.header).join(', ')}
                </p>
              ) : isInvitedTalk ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  {MODULE_UPLOAD_CONFIGS['invited-talks'].columns.map(c => c.mandatory ? `${c.header}**` : c.header).join(', ')}
                </p>
              ) : isPeriodical ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  {MODULE_UPLOAD_CONFIGS['periodicals'].columns.map(c => c.mandatory ? `${c.header}**` : c.header).join(', ')}
                </p>
              ) : isPublication ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  Author Name**, Title**, Journal Name**, Journal Type, Department, Academic Year, Publication Date, DOI, ISSN, Volume, Issue, Page Number, Impact Factor, Citations, URL, Abstract
                </p>
              ) : isConsultancy ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  EmpId**, Name of Consultancy Project**, Agency Name**, Agency Contact Email, Agency Contact Number, Start Date** (Consultancy Start Year auto-derived), Expected End Date, Project Type**, Actual Completion Date, Project Status**, Contract Value (INR in Lakhs), Revenue Generated (INR in Lakhs), Amount Received (INR in Lakhs), Scope of Work / Deliverables Summary, Agreement / Work Order, Invoice, Payment Receipt
                </p>
              ) : isFaculty ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  EmpId**, Name**, Designation**, Department**, Gender, Date of birth, PanCard No, Date Of Joining, Previous Teaching Experince Years, Previous Teaching Experince Months, Previous Industry Experince Years, Previous Industry Experince Months, Qualification Level, Highest Qualification, Experience in CU - Years, Experience in CU - Months
                </p>
              ) : isStudent ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[10px] leading-relaxed">
                  Register No**, Student Name**, Class Name, Application No, Gender, Date Of Birth, Mobile No, Nationality, Caste, Current City, Current State, Permanent City, Permanent State, Parent Mobile No, Handicapped, Handicapped Description, Campus, Disability: (YES/NO), Department, Program Level
                </p>
              ) : isDepartment ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  Code**, Name**, HOD Name, HOD Email, Established Year, Phone, Description
                </p>
              ) : isPlacement ? (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  Register Number**, Name**, AY (Academic Year)**, Department**, Course, Company**, Package**
                </p>
              ) : (
                <p className="font-mono bg-white p-2 rounded-lg border border-slate-200 text-slate-700 select-all break-all text-[11px] leading-relaxed">
                  title**, category**, date**, year**, description, subcategory, achieverType, rank, score, organization, location, participants, impact, status
                </p>
              )}

              <div className="flex gap-4 pt-1 flex-wrap items-center">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="text-xs font-semibold text-[#2F4692] hover:underline flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample CSV Template</span>
                </button>
                <span className="text-slate-300 hidden sm:inline">•</span>
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="text-xs font-semibold text-[#2F4692] hover:underline flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>

          {/* STAGE 1: UPLOAD SETTINGS & DROPZONE */}
          {isPublication ? (
            <div className="space-y-4">
              {/* Publications Faculty-Wise Multi-File / Folder Upload Toolbar */}
              <div className="bg-gradient-to-r from-blue-50/70 to-indigo-50/40 border border-blue-200/80 p-4 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-xs text-[#2855B9] uppercase tracking-wider flex items-center gap-1.5">
                      <FolderUp className="w-4 h-4 text-[#2855B9]" />
                      Faculty-Wise Multi-File & Folder Bulk Upload
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Select multiple publication files or an entire folder. Required filename format:{' '}
                      <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-blue-200 text-blue-900 font-semibold">
                        EmpID_FacultyName_Publications.xlsx
                      </code>{' '}
                      (e.g., <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-blue-200 text-blue-900">2043_Adarsh_S_V_Publications.xlsx</code>).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="file"
                      ref={multiFileInputRef}
                      multiple
                      accept=".csv,.xls,.xlsx"
                      onChange={(e) => e.target.files && handleProcessPublicationFiles(e.target.files)}
                      className="hidden"
                    />
                    <input
                      type="file"
                      ref={folderInputRef}
                      multiple
                      accept=".csv,.xls,.xlsx"
                      {...({ webkitdirectory: '', directory: '' } as any)}
                      onChange={(e) => e.target.files && handleProcessPublicationFiles(e.target.files)}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => multiFileInputRef.current?.click()}
                      disabled={loading}
                      className="bg-white border-blue-300 text-[#2855B9] hover:bg-blue-50 text-xs font-semibold h-8 px-3 shadow-2xs"
                    >
                      <FilePlus className="w-3.5 h-3.5 mr-1.5" />
                      Select File
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => folderInputRef.current?.click()}
                      disabled={loading}
                      className="bg-[#2855B9] hover:bg-[#1C355B] text-white text-xs font-semibold h-8 px-3 shadow-2xs"
                    >
                      <FolderUp className="w-3.5 h-3.5 mr-1.5" />
                      Select Folder
                    </Button>
                  </div>
                </div>

                {/* Drag and Drop Zone for publications */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async (e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      await handleProcessPublicationFiles(e.dataTransfer.files);
                    }
                  }}
                  className="border-2 border-dashed border-blue-200 hover:border-[#2855B9] rounded-xl p-5 bg-white/70 hover:bg-blue-50/50 transition-all text-center cursor-pointer"
                  onClick={() => multiFileInputRef.current?.click()}
                >
                  <UploadCloud className="w-8 h-8 text-[#2855B9] mx-auto mb-2 opacity-80" />
                  <p className="text-xs font-semibold text-slate-800">
                    Drag and drop faculty publication files or folder here, or click to browse
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supports Scopus and Web of Science exports (.csv, .xlsx, .xls)
                  </p>
                </div>
              </div>

              {/* Selected Files Card List */}
              {publicationFiles.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 px-1">
                    <span>Selected Faculty Files ({publicationFiles.length} file{publicationFiles.length > 1 ? 's' : ''}, {previewData.length} records parsed)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPublicationFiles([]);
                        setPreviewData([]);
                        setFile(null);
                      }}
                      className="text-red-600 hover:text-red-800 text-[11px] font-medium"
                    >
                      Clear All Files
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {publicationFiles.map((item) => {
                      const isReady = item.status === 'ready';
                      const isError = item.status === 'error';
                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                            isReady
                              ? 'bg-white border-slate-200 hover:border-blue-300'
                              : isError
                                ? 'bg-red-50/70 border-red-200'
                                : 'bg-amber-50/60 border-amber-200'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <FileSpreadsheet className={`w-4 h-4 mt-0.5 shrink-0 ${isReady ? 'text-[#2855B9]' : isError ? 'text-red-600' : 'text-amber-600'}`} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-slate-900 truncate max-w-[200px]" title={item.name}>
                                  {item.name}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  ({(item.size / 1024).toFixed(1)} KB)
                                </span>
                                {!isError && item.records && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-[#2855B9] border border-blue-200">
                                    {item.records.length} records
                                  </span>
                                )}
                                {isError && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                                    Rejected Filename
                                  </span>
                                )}
                              </div>

                              {/* Faculty verification badge */}
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                {isReady && item.facultyName ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                                      {item.facultyName} <span className="text-emerald-600 font-mono text-[10px]">(Emp ID: {item.employeeId})</span>
                                    </span>
                                    {item.department && (
                                      <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                        {item.department}
                                      </span>
                                    )}
                                  </>
                                ) : isError ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-800 bg-red-100/80 px-2 py-0.5 rounded-md border border-red-200">
                                    <AlertCircle className="w-3 h-3 text-red-600 shrink-0" />
                                    {item.errorMessage || 'Invalid filename convention'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-md border border-amber-300">
                                    <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                    {item.errorMessage || 'Needs Review: Unknown Faculty'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {!isError && (
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">Indexing:</span>
                                <select
                                  value={item.indexing}
                                  onChange={(e) => handleFileIndexingChange(item.name, e.target.value)}
                                  className="h-7 px-2 border border-slate-300 rounded-md bg-white text-[11px] font-medium text-slate-800 focus:ring-1 focus:ring-blue-500"
                                >
                                  <option value="Scopus">Scopus</option>
                                  <option value="WoS (Web of Science)">WoS (Web of Science)</option>
                                  <option value="Scopus & WoS">Scopus & WoS</option>
                                  <option value="UGC-CARE">UGC-CARE</option>
                                  <option value="Peer-Reviewed / Other">Peer-Reviewed / Other</option>
                                </select>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleRemovePublicationFile(item.name)}
                              className="text-slate-400 hover:text-red-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
                              title="Remove file"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-600 text-xs space-y-2">
                  <div className="flex items-center gap-2 text-slate-800 font-semibold">
                    <Info className="w-4 h-4 text-[#2855B9]" />
                    <span>Faculty-Wise Publication File Naming Protocol</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-600">
                    <li>
                      Required filename format:{' '}
                      <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200 font-semibold text-blue-900">EmpID_FacultyName_Publications.xlsx</code>{' '}
                      (supports <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>, <span className="font-mono">.csv</span>; e.g.{' '}
                      <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">2043_Adarsh_S_V_Publications.xlsx</code> or{' '}
                      <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">00123_Faculty_Name_Publications.csv</code>).
                    </li>
                    <li>The Employee ID at the start of the filename is verified against Faculty Management, and the department is automatically assigned from their profile.</li>
                    <li>Files missing <code className="font-mono">_Publications</code> or uploaded with another module suffix (e.g., <code className="font-mono">_Citations</code>) are rejected at validation without blocking valid files.</li>
                    <li>If a paper is co-authored by multiple faculty across valid files, exactly one unique publication record is created and all co-authors are linked.</li>
                  </ul>
                </div>
              )}

              {parseError && (
                <div className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-lg flex gap-2 font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!isConsultancy && !isAwards && !isEContent && !isProfessionalDevelopment && !isInvitedTalk && !isPeriodical && (
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
                  <h4 className="font-semibold text-xs text-[#2f4692] uppercase tracking-wider flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-[#2f4692]" />
                    Common Upload Metadata (Applied to all records in this file)
                  </h4>

                  {isPlacement && (
                    <div className="pt-1 pb-2 border-b border-slate-200">
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Upload Record Type <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-800">
                          <input
                            type="radio"
                            name="placementType"
                            value="placement"
                            checked={selectedPlacementType === 'placement'}
                            onChange={() => {
                              setSelectedPlacementType('placement');
                              if (previewData.length > 0) {
                                verifyPlacementsBatch(previewData, { type: 'placement' });
                              }
                            }}
                            className="text-[#2F4692] focus:ring-[#2F4692]"
                          />
                          <span className="font-semibold text-slate-900">Placement</span>
                          <span className="text-slate-500 text-[11px]">(Full-time offer, Package = LPA)</span>
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-800">
                          <input
                            type="radio"
                            name="placementType"
                            value="internship"
                            checked={selectedPlacementType === 'internship'}
                            onChange={() => {
                              setSelectedPlacementType('internship');
                              if (previewData.length > 0) {
                                verifyPlacementsBatch(previewData, { type: 'internship' });
                              }
                            }}
                            className="text-[#2F4692] focus:ring-[#2F4692]"
                          />
                          <span className="font-semibold text-slate-900">Internship</span>
                          <span className="text-slate-500 text-[11px]">(Monthly stipend in INR, Optional)</span>
                        </label>
                      </div>
                    </div>
                  )}

                  <div className={`grid grid-cols-1 ${isPatent ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                    {!isPatent && (
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Academic Year <span className="text-red-500">*</span></label>
                        <select
                          value={selectedAcademicYear}
                          onChange={(e) => {
                            const newAy = e.target.value;
                            setSelectedAcademicYear(newAy);
                            if (isDepartmentalActivity && previewData.length > 0) {
                              setPreviewData(prev => prev.map(r => (
                                r._hasExplicitAcademicYear ? r : { ...r, academicYear: newAy }
                              )));
                            }
                            if (isPlacement && previewData.length > 0) {
                              verifyPlacementsBatch(previewData, { ay: newAy });
                            }
                          }}
                          className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-xs bg-white text-gray-800 font-medium focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="2020-2021">2020-2021</option>
                          <option value="2021-2022">2021-2022</option>
                          <option value="2022-2023">2022-2023</option>
                          <option value="2023-2024">2023-2024</option>
                          <option value="2024-2025">2024-2025</option>
                          <option value="2025-2026">2025-2026</option>
                          <option value="2026-2027">2026-2027</option>
                          <option value="2027-2028">2027-2028</option>
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">Campus <span className="text-red-500">*</span></label>
                      <select
                        value={selectedCampus}
                        onChange={(e) => {
                          const newC = e.target.value;
                          setSelectedCampus(newC);
                          if (isDepartmentalActivity && previewData.length > 0) {
                            setPreviewData(prev => prev.map(r => (
                              r._hasExplicitCampus ? r : { ...r, campus: newC }
                            )));
                          }
                          if (isPlacement && previewData.length > 0) {
                            verifyPlacementsBatch(previewData, { campus: newC });
                          }
                        }}
                        className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-xs bg-white text-gray-800 focus:ring-2 focus:ring-blue-500"
                      >
                        {campusList.map((c, i) => (
                          <option key={i} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">School <span className="text-red-500">*</span></label>
                      <select
                        value={selectedSchool}
                        onChange={(e) => {
                          const newS = e.target.value;
                          setSelectedSchool(newS);
                          if (isDepartmentalActivity && previewData.length > 0) {
                            setPreviewData(prev => prev.map(r => (
                              r._hasExplicitSchool ? r : { ...r, school: newS }
                            )));
                          }
                          if (isPlacement && previewData.length > 0) {
                            verifyPlacementsBatch(previewData, { school: newS });
                          }
                        }}
                        className="w-full border border-gray-300 rounded-md px-2.5 py-1.5 text-xs bg-white text-gray-800 focus:ring-2 focus:ring-blue-500"
                      >
                        {schoolList.map((s, i) => (
                          <option key={i} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 italic">
                    All records in this bulk file will automatically inherit these Academic Year, Campus, and School selections.
                  </p>
                </div>
              )}

              {/* Placement & Internship Specifications Guide */}
              {isPlacement && (
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-xs space-y-1 text-slate-700">
                  <div className="flex items-center gap-1.5 font-bold text-[#2855B9]">
                    <Info className="w-4 h-4 text-[#2855B9]" />
                    <span>{selectedPlacementType === 'internship' ? 'Internship Bulk Upload Guide' : 'Placement Bulk Upload Guide'}</span>
                  </div>
                  {selectedPlacementType === 'internship' ? (
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-slate-600">
                      <li>Requires strictly 6 columns: <code className="bg-white px-1 py-0.5 rounded border border-blue-200 font-mono text-blue-900">Name, Register Number, Designation/Role, Company, Monthly Stipend (INR), Proof</code>.</li>
                      <li><strong>Student Verification:</strong> Student Details & active enrollment in selected Academic Year (<code className="font-semibold text-blue-900">{selectedAcademicYear}</code>) are authoritative. Department, Program, Campus, and School are auto-derived.</li>
                      <li><strong>Monthly Stipend (INR):</strong> Full INR (e.g. 15000, 45000). Optional: leave blank for <em>"Not Provided"</em>, or enter 0 for <em>"Unpaid"</em>.</li>
                      <li><strong>Proof:</strong> Optional Google Drive link or web URL to offer letter or internship certificate.</li>
                    </ul>
                  ) : (
                    <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-slate-600">
                      <li>Requires standard columns: <code className="bg-white px-1 py-0.5 rounded border border-blue-200 font-mono text-blue-900">Register Number, Academic Year, Name, Department, Program, Designation/Role, Company, Package</code>.</li>
                      <li><strong>Student Verification:</strong> Every student Register Number is verified against <em>Student Details</em>.</li>
                      <li><strong>Compensation:</strong> Annual salary in LPA (mandatory, positive number).</li>
                      <li><strong>Offer Letters:</strong> Optional. You can attach offer letters per offer record in the preview stage.</li>
                    </ul>
                  )}
                </div>
              )}

              {/* Upload Drop Zone */}
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 hover:border-[#2F4692] hover:bg-slate-50/70 transition-all text-center relative cursor-pointer group">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".csv,.xls,.xlsx"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  disabled={loading}
                />
                <div className="w-12 h-12 rounded-full bg-slate-100 group-hover:bg-blue-50 text-slate-500 group-hover:text-[#2F4692] flex items-center justify-center mx-auto mb-3 transition-colors">
                  <UploadCloud className="w-6 h-6" />
                </div>
                {file ? (
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">{file.name}</p>
                    <p className="text-xs text-slate-500 mt-1">{(file.size / 1024).toFixed(1)} KB — Click to replace file</p>
                  </div>
                ) : (
                  <div>
                    <p className="font-medium text-slate-800 text-sm">Drag & drop your CSV or Excel file here, or <span className="text-[#2F4692] font-semibold underline underline-offset-2">browse files</span></p>
                    <p className="text-xs text-slate-500 mt-1">Supports standardized .csv, .xls, and .xlsx formats up to 10MB</p>
                  </div>
                )}
              </div>

              {isPlacement && (
                <input
                  type="file"
                  ref={placementFileInputRef}
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={handleOfferLetterFileSelected}
                />
              )}

              {file && (
                <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-900">{file.name}</span>
                    <span className="text-slate-500 text-[11px]">({previewData.length} records parsed)</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#2F4692] bg-white px-2.5 py-0.5 rounded-md border border-blue-200 shadow-2xs">
                    Ready for Validation
                  </span>
                </div>
              )}

              {parseError && (
                <div className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-lg flex gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STAGE 2: VALIDATION */}
      {currentStage === 'validation' && (
        <div className="space-y-4">
          {(isAwards || isEContent) ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>{uploadTypeLabel} Faculty Mapping & Schema Validation</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500">{file?.name}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Rows</span>
                  <span className="text-base font-bold text-slate-900 font-mono">{previewData.length}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Ready to Import</span>
                  <span className="text-base font-bold text-emerald-700 font-mono">
                    {previewData.filter(r => r._rowStatus === 'ready').length}
                  </span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Flagged / Invalid</span>
                  <span className="text-base font-bold text-amber-700 font-mono">
                    {previewData.filter(r => r._rowStatus === 'invalid' || r._rowStatus === 'needs_review').length}
                  </span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Duplicates</span>
                  <span className="text-base font-bold text-slate-600 font-mono">
                    {previewData.filter(r => r._rowStatus === 'duplicate').length}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-700 block mb-1.5">Required Headers Validated:</span>
                <div className="flex flex-wrap gap-1.5">
                  {requiredHeaders.map((hdr, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span>✓</span> {hdr}
                    </span>
                  ))}
                </div>
              </div>

              {previewData.some(r => r._rowStatus === 'invalid' || r._rowStatus === 'needs_review') && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
                  <span className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Rows with Missing/Unmatched Faculty EmpID or Incomplete Data:
                  </span>
                  <p className="text-[11px] text-amber-700">
                    Flagged rows will be skipped during import without stopping valid records. You can inspect row-by-row remarks in the Preview step.
                  </p>
                </div>
              )}
            </div>
          ) : isPublication ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Publications Multi-File & Faculty Mapping Summary</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500">
                  {publicationFiles.length} file{publicationFiles.length > 1 ? 's' : ''} loaded
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Files</span>
                  <span className="text-base font-bold text-slate-900 font-mono">{publicationFiles.length}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Matched Faculty</span>
                  <span className="text-base font-bold text-emerald-700 font-mono">
                    {publicationFiles.filter(f => f.status === 'ready').length}
                  </span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Records</span>
                  <span className="text-base font-bold text-[#2855B9] font-mono">{previewData.length}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Department Scope</span>
                  <span className="text-xs font-semibold text-slate-800 truncate block">Auto-Derived</span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-700 block mb-1.5">Approved Scopus / WoS Fields Extracted:</span>
                <div className="flex flex-wrap gap-1.5">
                  {['Authors', 'Author full names', 'Title', 'Year', 'Source title (Journal)', 'Cited by', 'DOI', 'Link', 'Publisher', 'ISSN', 'ISBN', 'CODEN'].map((hdr, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span>✓</span> {hdr}
                    </span>
                  ))}
                </div>
              </div>

              {publicationFiles.some(f => f.status !== 'ready') && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800 space-y-1">
                  <span className="font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    Files Requiring Attention:
                  </span>
                  <ul className="list-disc pl-5 text-[11px] space-y-0.5">
                    {publicationFiles.filter(f => f.status !== 'ready').map((f, i) => (
                      <li key={i}>
                        <strong>{f.name}:</strong> {f.errorMessage}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold text-xs">
                  Spreadsheet parsing completed. Proceed to preview to inspect records and co-authorship.
                </span>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Spreadsheet Schema & Column Structure Validation</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500">{file?.name}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Records</span>
                  <span className="text-base font-bold text-slate-900 font-mono">{previewData.length}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Academic Year</span>
                  <span className="text-xs font-bold text-[#2F4692]">{selectedAcademicYear}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Campus Scope</span>
                  <span className="text-xs font-semibold text-slate-800 truncate block">{selectedCampus}</span>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold block">Department Scope</span>
                  <span className="text-xs font-semibold text-slate-800 truncate block">{selectedDepartment || 'Row-Assigned'}</span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-700 block mb-1.5">Required Headers Validated:</span>
                <div className="flex flex-wrap gap-1.5">
                  {requiredHeaders.map((hdr, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span>✓</span> {hdr}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {parseError ? (
            <div className="bg-red-50 text-red-700 border border-red-200 p-3 rounded-lg flex gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          ) : !isPublication ? (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold text-xs">
                All mandatory columns matched successfully. No fatal syntax or structure anomalies found.
              </span>
            </div>
          ) : null}
        </div>
      )}

          {/* STAGE 3: PREVIEW */}
          {currentStage === 'preview' && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <p className="font-semibold text-gray-700 text-xs">
                  <span>Records Preview ({previewData.length} records detected)</span>
                </p>
                {isModernUpload && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setPreviewFilter('all')}
                        className={`px-2.5 py-1 rounded-md transition-all ${previewFilter === 'all' ? 'bg-white shadow-xs font-bold text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
                      >
                        All ({previewData.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFilter('ready')}
                        className={`px-2.5 py-1 rounded-md transition-all ${previewFilter === 'ready' ? 'bg-white shadow-xs font-bold text-emerald-700' : 'text-emerald-700 hover:bg-emerald-50/50'}`}
                      >
                        Ready ({previewData.filter(r => r._rowStatus === 'ready').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFilter('needs_review')}
                        className={`px-2.5 py-1 rounded-md transition-all ${previewFilter === 'needs_review' ? 'bg-white shadow-xs font-bold text-amber-700' : 'text-amber-700 hover:bg-amber-50/50'}`}
                      >
                        Needs Review ({previewData.filter(r => r._rowStatus === 'needs_review').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFilter('duplicate')}
                        className={`px-2.5 py-1 rounded-md transition-all ${previewFilter === 'duplicate' ? 'bg-white shadow-xs font-bold text-slate-700' : 'text-slate-600 hover:bg-slate-100'}`}
                      >
                        Duplicates ({previewData.filter(r => r._rowStatus === 'duplicate').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFilter('invalid')}
                        className={`px-2.5 py-1 rounded-md transition-all ${previewFilter === 'invalid' ? 'bg-white shadow-xs font-bold text-red-700' : 'text-red-700 hover:bg-red-50/50'}`}
                      >
                        Invalid ({previewData.filter(r => r._rowStatus === 'invalid').length})
                      </button>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleDownloadPreviewReport}
                      className="h-7 text-[11px] px-2.5 border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
                    >
                      <Download className="w-3 h-3 mr-1" /> Export Preview CSV
                    </Button>
                  </div>
                )}
              </div>
              <div
                ref={previewTableContainerRef}
                className="overflow-x-auto border border-gray-200 rounded max-h-[50vh] overflow-y-auto"
              >
                <table className="w-full text-left border-collapse text-[11px] text-gray-700">
                  {isFaculty ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap">Preview No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Emp ID</th>
                          <th className="py-2 px-3 whitespace-nowrap">Name</th>
                          <th className="py-2 px-3 whitespace-nowrap">Designation</th>
                          <th className="py-2 px-3 whitespace-nowrap">Department</th>
                          <th className="py-2 px-3 whitespace-nowrap">Gender</th>
                          <th className="py-2 px-3 whitespace-nowrap">Date of Birth</th>
                          <th className="py-2 px-3 whitespace-nowrap">PAN Card</th>
                          <th className="py-2 px-3 whitespace-nowrap">Date of Joining</th>
                          <th className="py-2 px-3 whitespace-nowrap">Prev. Teaching Exp</th>
                          <th className="py-2 px-3 whitespace-nowrap">Prev. Industry Exp</th>
                          <th className="py-2 px-3 whitespace-nowrap">Qualification Level</th>
                          <th className="py-2 px-3 whitespace-nowrap">Highest Qualification</th>
                          <th className="py-2 px-3 whitespace-nowrap">CU Experience</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono font-semibold">{row.employeeId}</td>
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[130px]" title={row.name}>{row.name}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.designation}</td>
                            <td className="py-2 px-3 truncate max-w-[120px]" title={row.department}>{row.department}</td>
                            <td className="py-2 px-3">{row.gender || '-'}</td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">{row.dateOfBirth || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.panCardNo || '-'}</td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">{row.dateOfJoining || '-'}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.prevTeachingExpYears}Y {row.prevTeachingExpMonths}M</td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.prevIndustryExpYears}Y {row.prevIndustryExpMonths}M</td>
                            <td className="py-2 px-3">{row.qualificationLevel || '-'}</td>
                            <td className="py-2 px-3 truncate max-w-[120px]" title={row.highestQualification}>{row.highestQualification || '-'}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.cuExpYears}Y {row.cuExpMonths}M</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isStudent ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap">Preview No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Reg No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Student Name</th>
                          <th className="py-2 px-3 whitespace-nowrap">Class Name</th>
                          <th className="py-2 px-3 whitespace-nowrap">Application No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Gender</th>
                          <th className="py-2 px-3 whitespace-nowrap">Date of Birth</th>
                          <th className="py-2 px-3 whitespace-nowrap">Mobile No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Disability</th>
                          <th className="py-2 px-3 whitespace-nowrap">Campus</th>
                          <th className="py-2 px-3 whitespace-nowrap">Department</th>
                          <th className="py-2 px-3 whitespace-nowrap">Batch</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono font-semibold">{row.registerNumber}</td>
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[130px]" title={row.name}>{row.name}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.className || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.applicationNo || '-'}</td>
                            <td className="py-2 px-3">{row.gender || '-'}</td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">{row.dob || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.mobileNo || '-'}</td>
                            <td className="py-2 px-3">{row.disability || '-'}</td>
                            <td className="py-2 px-3 truncate max-w-[120px]" title={row.campus}>{row.campus || '-'}</td>
                            <td className="py-2 px-3 truncate max-w-[120px]" title={row.department}>{row.department || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.batch || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isDepartment ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap text-left">Preview No</th>
                          <th className="py-2 px-3 whitespace-nowrap text-left">Code</th>
                          <th className="py-2 px-3 whitespace-nowrap text-left">Name</th>
                          <th className="py-2 px-3 whitespace-nowrap text-left">HOD Name</th>
                          <th className="py-2 px-3 whitespace-nowrap text-left">HOD Email</th>
                          <th className="py-2 px-3 whitespace-nowrap text-center">Established Year</th>
                          <th className="py-2 px-3 whitespace-nowrap text-center">Phone</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50 text-sm">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono font-semibold text-blue-600">{row.code}</td>
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[135px]" title={row.name}>{row.name}</td>
                            <td className="py-2 px-3">{row.hodName || '-'}</td>
                            <td className="py-2 px-3 text-gray-600 truncate max-w-[150px]" title={row.hodEmail}>{row.hodEmail || '-'}</td>
                            <td className="py-2 px-3 font-mono text-center">{row.establishedYear || '-'}</td>
                            <td className="py-2 px-3 font-mono text-center">{row.phone || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isConsultancy ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap">S. No.</th>
                          <th className="py-2 px-3 whitespace-nowrap">EmpId(s)</th>
                          <th className="py-2 px-3 whitespace-nowrap">Name of Consultancy Project</th>
                          <th className="py-2 px-3 whitespace-nowrap">Agency Name</th>
                          <th className="py-2 px-3 whitespace-nowrap">Project Type</th>
                          <th className="py-2 px-3 whitespace-nowrap">Start Date / Year</th>
                          <th className="py-2 px-3 whitespace-nowrap">Project Status</th>
                          <th className="py-2 px-3 whitespace-nowrap text-right">Revenue (₹ Lakhs)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-blue-700 font-mono truncate max-w-[150px]" title={row.empId || row.empIds || row.teacherConsultant}>{row.empId || row.empIds || row.teacherConsultant}</td>
                            <td className="py-2 px-3 truncate max-w-[150px]" title={row.projectName}>{row.projectName}</td>
                            <td className="py-2 px-3 truncate max-w-[150px]" title={row.agencyName || row.sponsoringAgency}>{row.agencyName || row.sponsoringAgency}</td>
                            <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-800">{row.projectType || '-'}</td>
                            <td className="py-2 px-3 font-mono whitespace-nowrap">{row.startDate ? `${row.startDate} (${row.consultancyStartYear || ''})` : (row.consultancyStartYear || row.year || '-')}</td>
                            <td className="py-2 px-3 font-mono">{row.projectStatus || 'On Going'}</td>
                            <td className="py-2 px-3 font-mono font-semibold text-green-700 text-right">{row.revenueInLakhs !== undefined && row.revenueInLakhs !== null ? `${row.revenueInLakhs} L` : '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isSponsored ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap">Preview No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Project Title</th>
                          <th className="py-2 px-3 whitespace-nowrap">Principal Investigator</th>
                          <th className="py-2 px-3 whitespace-nowrap">Funding Agency</th>
                          <th className="py-2 px-3 whitespace-nowrap">Category</th>
                          <th className="py-2 px-3 whitespace-nowrap">Sanction Order</th>
                          <th className="py-2 px-3 whitespace-nowrap text-right">Sanctioned (₹)</th>
                          <th className="py-2 px-3 whitespace-nowrap">Status</th>
                          <th className="py-2 px-3 whitespace-nowrap">Department</th>
                          <th className="py-2 px-3 whitespace-nowrap">Sanction Year</th>
                          <th className="py-2 px-3 whitespace-nowrap">Duration</th>
                          <th className="py-2 px-3 whitespace-nowrap" title="Sanction Letter">Sanction Letter</th>
                          <th className="py-2 px-3 whitespace-nowrap" title="Fund Receipt / Utilization Certificate (UC)">Fund Receipt / UC</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[160px]" title={row.title}>{row.title}</td>
                            <td className="py-2 px-3 truncate max-w-[130px]" title={row.principalInvestigator}>{row.principalInvestigator}</td>
                            <td className="py-2 px-3 truncate max-w-[140px]" title={row.fundingAgency}>{row.fundingAgency}</td>
                            <td className="py-2 px-3 whitespace-nowrap text-[10px] text-gray-600">{row.agencyType || 'Government'}</td>
                            <td className="py-2 px-3 font-mono text-[10px]">{row.sanctionOrderNo || '-'}</td>
                            <td className="py-2 px-3 font-mono font-semibold text-emerald-700 text-right">
                              ₹{Number(row.sanctionedAmount || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3">
                              <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium border border-emerald-200">
                                {row.status || 'Ongoing'}
                              </span>
                            </td>
                            <td className="py-2 px-3 truncate max-w-[110px]" title={row.department}>{row.department || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.sanctionYear || row.academicYear || '-'}</td>
                            <td className="py-2 px-3 whitespace-nowrap text-[11px] font-mono">{row.projectDuration || '-'}</td>
                            <td className="py-2 px-3">{row.agreementLetter ? <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium border border-blue-200">Drive Link</span> : <span className="text-gray-400 text-xs">-</span>}</td>
                            <td className="py-2 px-3">{row.paymentReceipt ? <span className="inline-block px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-medium border border-purple-200">Drive Link</span> : <span className="text-gray-400 text-xs">-</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isPatent ? (
                    <>
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3 whitespace-nowrap">Preview No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Title</th>
                          <th className="py-2 px-3 whitespace-nowrap">Inventors</th>
                          <th className="py-2 px-3 whitespace-nowrap">Application No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Patent No</th>
                          <th className="py-2 px-3 whitespace-nowrap">Status</th>
                          <th className="py-2 px-3 whitespace-nowrap">Type</th>
                          <th className="py-2 px-3 whitespace-nowrap">Department</th>
                          <th className="py-2 px-3 whitespace-nowrap">Publication Year</th>
                          <th className="py-2 px-3 whitespace-nowrap">Proof</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono">{idx + 1}</td>
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[160px]" title={row.title}>{row.title}</td>
                            <td className="py-2 px-3 truncate max-w-[130px]" title={row.inventors}>{row.inventors}</td>
                            <td className="py-2 px-3 font-mono">{row.applicationNo || '-'}</td>
                            <td className="py-2 px-3 font-mono">{row.patentNo || '-'}</td>
                            <td className="py-2 px-3 capitalize">
                              <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-medium border border-amber-200">
                                {row.status || 'published'}
                              </span>
                            </td>
                            <td className="py-2 px-3">{row.patentType || 'National (Indian)'}</td>
                            <td className="py-2 px-3 truncate max-w-[120px]" title={row.department}>{row.department || '-'}</td>
                            <td className="py-2 px-3 font-mono">
                              {row.publicationYear || (row.publishedDate ? String(row.publishedDate).slice(0, 4) : null) || (
                                <span className="text-[10px] text-amber-600 italic">Not available</span>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              {row.proof || row.proofUrls ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-medium border border-blue-200 truncate max-w-[100px]" title={row.proof || row.proofUrls}>
                                  Drive Link
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-400">Missing</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : isAwards ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[120px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Faculty / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[220px]">Name of Recognition</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[180px]">Recognising Agency</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-center min-w-[100px]">Date & Year</th>
                          <th className="py-2.5 px-3 min-w-[200px]">Remarks / Issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {isPreviewTableVirtual && previewTablePaddingTop > 0 && (
                          <tr style={{ height: `${previewTablePaddingTop}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingTop}px` }} />
                          </tr>
                        )}
                        {renderedModernPreviewItems.map(({ item: row, index: idx }) => {
                          const isReady = row._rowStatus === 'ready';
                          const isDup = row._rowStatus === 'duplicate';
                          const isInvalid = row._rowStatus === 'invalid';
                          const isReview = row._rowStatus === 'needs_review';
                          return (
                            <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isInvalid ? 'bg-red-50/30' : isDup ? 'bg-slate-50/50' : ''}`}>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.rowIndex || idx + 1}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isReady && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                    <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                  </span>
                                )}
                                {isReview && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                  </span>
                                )}
                                {isDup && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">
                                    <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                  </span>
                                )}
                                {isInvalid && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                    <AlertCircle className="w-3 h-3 text-red-600" /> Invalid
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{row.facultyName || <span className="text-amber-600">Unresolved Faculty</span>}</div>
                                <div className="text-[10px] text-slate-500 font-mono">EmpID: {row.employeeId || 'Missing'}</div>
                                {row.department && <div className="text-[10px] text-slate-400">{row.department}</div>}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[220px]">
                                <span className="line-clamp-2" title={row.nameOfRecognition}>{row.nameOfRecognition || '—'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 max-w-[180px]">
                                <div className="font-medium truncate" title={row.recognisingAgencyName}>{row.recognisingAgencyName || '—'}</div>
                                <div className="text-[10px] text-slate-400">{row.recognisedAgencyType || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="font-mono text-slate-800">{row.dateOfRecognition || '—'}</div>
                                <div className="text-[10px] font-bold text-[#2855B9]">Year: {row.calendarYear || row.derivedYear || row.year || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                                {row._duplicateReason ? (
                                  <span className="text-amber-700 text-[10px] block">{row._duplicateReason}</span>
                                ) : (row._issues && row._issues.length > 0) || (row._errors && row._errors.length > 0) ? (
                                  <span className="text-red-600 text-[10px] block">{(row._issues || row._errors).join('; ')}</span>
                                ) : (
                                  <span className="text-emerald-700 text-[10px]">Valid record</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {isPreviewTableVirtual && previewTablePaddingBottom > 0 && (
                          <tr style={{ height: `${previewTablePaddingBottom}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingBottom}px` }} />
                          </tr>
                        )}
                      </tbody>
                    </>
                  ) : isEContent ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[120px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Faculty / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[220px]">Title</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[180px]">Platform & Type</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-center min-w-[100px]">Date & Year</th>
                          <th className="py-2.5 px-3 min-w-[200px]">Remarks / Issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {isPreviewTableVirtual && previewTablePaddingTop > 0 && (
                          <tr style={{ height: `${previewTablePaddingTop}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingTop}px` }} />
                          </tr>
                        )}
                        {renderedModernPreviewItems.map(({ item: row, index: idx }) => {
                          const isReady = row._rowStatus === 'ready';
                          const isDup = row._rowStatus === 'duplicate';
                          const isInvalid = row._rowStatus === 'invalid';
                          const isReview = row._rowStatus === 'needs_review';
                          return (
                            <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isInvalid ? 'bg-red-50/30' : isDup ? 'bg-slate-50/50' : ''}`}>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.rowIndex || idx + 1}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isReady && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                    <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                  </span>
                                )}
                                {isReview && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                  </span>
                                )}
                                {isDup && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">
                                    <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                  </span>
                                )}
                                {isInvalid && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                    <AlertCircle className="w-3 h-3 text-red-600" /> Invalid
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{row.facultyName || <span className="text-amber-600">Unresolved Faculty</span>}</div>
                                <div className="text-[10px] text-slate-500 font-mono">EmpID: {row.employeeId || 'Missing'}</div>
                                {row.department && <div className="text-[10px] text-slate-400">{row.department}</div>}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[220px]">
                                <span className="line-clamp-2" title={row.title}>{row.title || '—'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 max-w-[180px]">
                                <div className="font-medium truncate" title={row.eContentPlatform}>{row.eContentPlatform || '—'}</div>
                                <div className="text-[10px] text-slate-400">{row.contentType || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="font-mono text-slate-800">{row.publicationDate || '—'}</div>
                                <div className="text-[10px] font-bold text-[#2855B9]">Year: {row.calendarYear || row.derivedYear || row.year || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                                {row._duplicateReason ? (
                                  <span className="text-amber-700 text-[10px] block">{row._duplicateReason}</span>
                                ) : (row._issues && row._issues.length > 0) || (row._errors && row._errors.length > 0) ? (
                                  <span className="text-red-600 text-[10px] block">{(row._issues || row._errors).join('; ')}</span>
                                ) : (
                                  <span className="text-emerald-700 text-[10px]">Valid record</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {isPreviewTableVirtual && previewTablePaddingBottom > 0 && (
                          <tr style={{ height: `${previewTablePaddingBottom}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingBottom}px` }} />
                          </tr>
                        )}
                      </tbody>
                    </>
                  ) : isProfessionalDevelopment ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[120px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Faculty / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[220px]">Programme Name</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[180px]">Type & Role</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-center min-w-[120px]">Dates & Duration</th>
                          <th className="py-2.5 px-3 min-w-[200px]">Remarks / Issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {isPreviewTableVirtual && previewTablePaddingTop > 0 && (
                          <tr style={{ height: `${previewTablePaddingTop}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingTop}px` }} />
                          </tr>
                        )}
                        {renderedModernPreviewItems.map(({ item: row, index: idx }) => {
                          const isReady = row._rowStatus === 'ready';
                          const isDup = row._rowStatus === 'duplicate';
                          const isInvalid = row._rowStatus === 'invalid';
                          const isReview = row._rowStatus === 'needs_review';
                          return (
                            <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isInvalid ? 'bg-red-50/30' : isDup ? 'bg-slate-50/50' : ''}`}>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.rowIndex || idx + 1}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isReady && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                    <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                  </span>
                                )}
                                {isReview && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                  </span>
                                )}
                                {isDup && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">
                                    <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                  </span>
                                )}
                                {isInvalid && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                    <AlertCircle className="w-3 h-3 text-red-600" /> Invalid
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{row.facultyName || row.name || (row.isGuestFaculty ? 'Guest Faculty' : 'Faculty')}</div>
                                <div className="text-[10px] font-mono text-slate-500">{row.employeeId || 'No EmpID'}</div>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[220px]">
                                <span className="line-clamp-2" title={row.title}>{row.title || '—'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 max-w-[180px]">
                                <div className="font-medium truncate">{row.programType || '—'}</div>
                                <div className="text-[10px] text-slate-400">Role: {row.role || 'Participant'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="font-mono text-slate-800">{row.startDate || '—'}</div>
                                <div className="text-[10px] font-bold text-[#2855B9]">{row.durationDays ? `${row.durationDays} Days` : 'Year: ' + (row.calendarYear || '—')}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                                {row._duplicateReason ? (
                                  <span className="text-amber-700 text-[10px] block">{row._duplicateReason}</span>
                                ) : (row._issues && row._issues.length > 0) || (row._errors && row._errors.length > 0) ? (
                                  <span className="text-red-600 text-[10px] block">{(row._issues || row._errors).join('; ')}</span>
                                ) : (
                                  <span className="text-emerald-700 text-[10px]">Valid record</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {isPreviewTableVirtual && previewTablePaddingBottom > 0 && (
                          <tr style={{ height: `${previewTablePaddingBottom}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingBottom}px` }} />
                          </tr>
                        )}
                      </tbody>
                    </>
                  ) : isInvitedTalk ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[120px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Speaker / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[240px]">Lecture / Talk Title</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[160px]">Program Type</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[180px]">Organization & Media</th>
                          <th className="py-2.5 px-3 min-w-[200px]">Remarks / Issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {isPreviewTableVirtual && previewTablePaddingTop > 0 && (
                          <tr style={{ height: `${previewTablePaddingTop}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingTop}px` }} />
                          </tr>
                        )}
                        {renderedModernPreviewItems.map(({ item: row, index: idx }) => {
                          const isReady = row._rowStatus === 'ready';
                          const isDup = row._rowStatus === 'duplicate';
                          const isInvalid = row._rowStatus === 'invalid';
                          const isReview = row._rowStatus === 'needs_review';
                          return (
                            <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isInvalid ? 'bg-red-50/30' : isDup ? 'bg-slate-50/50' : ''}`}>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.rowIndex || idx + 1}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {isReady && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                    <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                  </span>
                                )}
                                {isReview && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                  </span>
                                )}
                                {isDup && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">
                                    <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                  </span>
                                )}
                                {isInvalid && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                    <AlertCircle className="w-3 h-3 text-red-600" /> Invalid
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900">{row.facultyName || row.name || (row.isGuestFaculty ? 'Guest Faculty' : 'Speaker')}</div>
                                <div className="text-[10px] font-mono text-slate-500">{row.employeeId || 'No EmpID'}</div>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[240px]">
                                <span className="line-clamp-2" title={row.title}>{row.title || '—'}</span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                <div className="font-medium">{row.programType || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 max-w-[180px]">
                                <div className="font-medium truncate" title={row.organization}>{row.organization || '—'}</div>
                                <div className="text-[10px] text-slate-400">{row.media || '—'}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                                {row._duplicateReason ? (
                                  <span className="text-amber-700 text-[10px] block">{row._duplicateReason}</span>
                                ) : (row._issues && row._issues.length > 0) || (row._errors && row._errors.length > 0) ? (
                                  <span className="text-red-600 text-[10px] block">{(row._issues || row._errors).join('; ')}</span>
                                ) : (
                                  <span className="text-emerald-700 text-[10px]">Valid record</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {isPreviewTableVirtual && previewTablePaddingBottom > 0 && (
                          <tr style={{ height: `${previewTablePaddingBottom}px` }} aria-hidden="true" className="border-0 p-0 pointer-events-none">
                            <td colSpan={7} style={{ padding: 0, border: 0, height: `${previewTablePaddingBottom}px` }} />
                          </tr>
                        )}
                      </tbody>
                    </>
                  ) : isPeriodical ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[120px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Author / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[220px]">Periodical / Article</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[180px]">Scope & Type</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-center min-w-[100px]">Date & Year</th>
                          <th className="py-2.5 px-3 min-w-[200px]">Remarks / Issues</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {previewData
                          .filter(r => {
                            if (previewFilter === 'ready') return r._rowStatus === 'ready';
                            if (previewFilter === 'needs_review') return r._rowStatus === 'needs_review';
                            if (previewFilter === 'duplicate') return r._rowStatus === 'duplicate';
                            if (previewFilter === 'invalid') return r._rowStatus === 'invalid';
                            return true;
                          })
                          .slice(0, 100)
                          .map((row, idx) => {
                            const isReady = row._rowStatus === 'ready';
                            const isDup = row._rowStatus === 'duplicate';
                            const isInvalid = row._rowStatus === 'invalid';
                            const isReview = row._rowStatus === 'needs_review';
                            return (
                              <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isInvalid ? 'bg-red-50/30' : isDup ? 'bg-slate-50/50' : ''}`}>
                                <td className="py-2.5 px-3 text-center font-mono text-slate-500">{row.rowIndex || idx + 1}</td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {isReady && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                      <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                    </span>
                                  )}
                                  {isReview && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                    </span>
                                  )}
                                  {isDup && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300">
                                      <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                    </span>
                                  )}
                                  {isInvalid && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
                                      <AlertCircle className="w-3 h-3 text-red-600" /> Invalid
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-slate-900">{row.facultyName || row.name || (row.isGuestFaculty ? 'Guest Faculty' : 'Author')}</div>
                                  <div className="text-[10px] font-mono text-slate-500">{row.employeeId || 'No EmpID'}</div>
                                </td>
                                <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[220px]">
                                  <span className="line-clamp-2" title={row.periodicalName}>{row.periodicalName || '—'}</span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 max-w-[180px]">
                                  <div className="font-medium truncate">{row.periodicalType || '—'}</div>
                                  <div className="text-[10px] text-slate-400">{row.publicationType || '—'}</div>
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <div className="font-mono text-slate-800">{row.publicationDate || '—'}</div>
                                  <div className="text-[10px] font-bold text-[#2855B9]">Year: {row.calendarYear || '—'}</div>
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 max-w-[200px]">
                                  {row._duplicateReason ? (
                                    <span className="text-amber-700 text-[10px] block">{row._duplicateReason}</span>
                                  ) : (row._issues && row._issues.length > 0) || (row._errors && row._errors.length > 0) ? (
                                    <span className="text-red-600 text-[10px] block">{(row._issues || row._errors).join('; ')}</span>
                                  ) : (
                                    <span className="text-emerald-700 text-[10px]">Valid record</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </>
                  ) : isPublication ? (
                    <>
                      <thead>
                        <tr className="bg-slate-100/80 border-b border-slate-200 font-semibold text-slate-700 text-xs">
                          <th className="py-2.5 px-3 whitespace-nowrap text-center w-12">#</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[130px]">Validation Status</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[170px]">Faculty / Emp ID</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[130px]">Source File</th>
                          <th className="py-2.5 px-3 whitespace-nowrap min-w-[260px]">Publication Title / Year</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-center min-w-[90px]">Indexing</th>
                          <th className="py-2.5 px-3 whitespace-nowrap text-right pr-4 min-w-[140px]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {previewData
                          .filter(r => {
                            if (previewFilter === 'ready') return r._rowStatus === 'ready';
                            if (previewFilter === 'needs_review') return r._rowStatus === 'needs_review';
                            if (previewFilter === 'duplicate') return r._rowStatus === 'duplicate';
                            return true;
                          })
                          .slice(0, 100)
                          .map((row, idx) => {
                            const originalIdx = previewData.indexOf(row);
                            const isReady = row._rowStatus === 'ready';
                            const isReview = row._rowStatus === 'needs_review';
                            const isDup = row._rowStatus === 'duplicate';

                            return (
                              <tr key={idx} className={`hover:bg-slate-50/80 transition-colors ${isReview ? 'bg-amber-50/20' : isDup ? 'bg-slate-50/60' : ''}`}>
                                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400 text-center">{originalIdx + 1}</td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {isReady && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                                      <CheckCircle className="w-3 h-3 text-emerald-600" /> Ready
                                    </span>
                                  )}
                                  {isReview && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold border border-amber-200">
                                      <AlertTriangle className="w-3 h-3 text-amber-600" /> Needs Review
                                    </span>
                                  )}
                                  {isDup && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-300" title={row._duplicateReason || 'Existing publication'}>
                                      <AlertCircle className="w-3 h-3 text-slate-500" /> Duplicate
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-800">
                                  {row.facultyName ? (
                                    <div>
                                      <span className="font-semibold text-slate-900 block truncate max-w-[170px]" title={row.facultyName}>{row.facultyName}</span>
                                      <span className="text-[10px] text-slate-500 font-mono block">Emp ID: {row.employeeId || 'N/A'}</span>
                                    </div>
                                  ) : (
                                    <span className="text-amber-600 font-mono text-[10px] font-semibold">
                                      {row.employeeId ? `Emp ID: ${row.employeeId}` : 'Unassigned'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-[10px] text-slate-600">
                                  <span className="truncate max-w-[130px] block" title={row.sourceFile}>{row.sourceFile || '—'}</span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-900">
                                  <div className="font-semibold text-slate-900 line-clamp-2 max-w-[280px] leading-snug" title={row.title}>
                                    {row.title || <span className="text-red-500 italic">Missing Title</span>}
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500">
                                    <span>Year: <strong className="font-mono text-slate-700">{row.publicationYear || row.year || '—'}</strong></span>
                                    {row.journalName && (
                                      <span className="truncate max-w-[160px] text-slate-400" title={row.journalName}>• {row.journalName}</span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-medium">
                                    {row.indexing || row.journalType || 'Scopus'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right pr-4 whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setViewingPublicationRow({ index: originalIdx, data: row })}
                                      className="h-7 text-[10px] px-2 py-0 border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold"
                                      title="View full row bibliographic metadata"
                                    >
                                      <Eye className="w-3 h-3 mr-1 text-slate-500" /> Details
                                    </Button>
                                    {isReview && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setEditingPublicationRow({ index: originalIdx, data: { ...row } })}
                                        className="h-7 text-[10px] px-2 py-0 border-amber-300 text-amber-800 bg-amber-50/60 hover:bg-amber-100 font-semibold"
                                      >
                                        <Edit2 className="w-2.5 h-2.5 mr-1" /> Fix Row
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </>
                  ) : isPlacement ? (
                    <>
                      <thead>
                        <tr className="bg-gray-150 border-b border-gray-200 font-semibold text-left">
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Register Number</th>
                          <th className="py-2 px-3">Name</th>
                          {selectedPlacementType === 'internship' ? (
                            <>
                              <th className="py-2 px-3">Host Company</th>
                              <th className="py-2 px-3">Role</th>
                              <th className="py-2 px-3">Dept & Program (Resolved)</th>
                              <th className="py-2 px-3">Monthly Stipend</th>
                              <th className="py-2 px-3">Proof</th>
                            </>
                          ) : (
                            <>
                              <th className="py-2 px-3">AY (Academic Year)</th>
                              <th className="py-2 px-3">Department</th>
                              <th className="py-2 px-3">Course</th>
                              <th className="py-2 px-3">Company</th>
                              <th className="py-2 px-3">Package (LPA)</th>
                            </>
                          )}
                          <th className="py-2 px-3">Verification Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 100).map((row, idx) => {
                          const isReady = row._rowStatus === 'ready';
                          const isDup = row._rowStatus === 'duplicate';
                          return (
                            <tr key={idx} className={`hover:bg-gray-50 ${isReady ? '' : isDup ? 'bg-amber-50/50' : 'bg-red-50/40'}`}>
                              <td className="py-2 px-3">
                                {isReady ? (
                                  <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">Ready</Badge>
                                ) : isDup ? (
                                  <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">Duplicate</Badge>
                                ) : (
                                  <Badge className="bg-red-50 text-red-700 border-red-200 text-[10px]">Invalid</Badge>
                                )}
                              </td>
                              <td className="py-2 px-3 font-mono text-xs">{row.studentId || '-'}</td>
                              <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[150px]" title={row.studentName}>
                                {row.studentName || '-'}
                                {row.matchedStudent && row.matchedStudent.name && row.matchedStudent.name !== row.studentName && (
                                  <span className="block text-[10px] text-slate-400 font-normal">DB: {row.matchedStudent.name}</span>
                                )}
                              </td>
                              {selectedPlacementType === 'internship' ? (
                                <>
                                  <td className="py-2 px-3 font-medium text-slate-800">{row.company}</td>
                                  <td className="py-2 px-3 text-slate-600">{row.role || '-'}</td>
                                  <td className="py-2 px-3 text-[11px] text-slate-600">
                                    <div className="font-medium text-slate-800">{row.department || '-'}</div>
                                    <div className="text-[10px] text-slate-500">{row.course || '-'}</div>
                                  </td>
                                  <td className="py-2 px-3 font-mono font-bold text-blue-900">
                                    {row.packageFormatted || (row.package === 0 ? 'Unpaid' : row.package ? `₹${Number(row.package).toLocaleString('en-IN')}/month` : 'Not Provided')}
                                  </td>
                                  <td className="py-2 px-3">
                                    {row.offerLetterUrl ? (
                                      <a
                                        href={row.offerLetterUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-800 underline max-w-[100px] truncate"
                                      >
                                        <ExternalLink className="w-3 h-3 shrink-0" /> Link
                                      </a>
                                    ) : (
                                      <span className="text-slate-400 text-[11px]">—</span>
                                    )}
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td className="py-2 px-3">{row.batch}</td>
                                  <td className="py-2 px-3">{row.department}</td>
                                  <td className="py-2 px-3">{row.course || '-'}</td>
                                  <td className="py-2 px-3">{row.company}</td>
                                  <td className="py-2 px-3 font-mono">{row.package}</td>
                                </>
                              )}
                              <td className="py-2 px-3 text-[11px]">
                                {row._issues && row._issues.length > 0 ? (
                                  <span className="text-red-600 font-medium">{row._issues.join(', ')}</span>
                                ) : (
                                  <span className="text-emerald-600 font-medium">Valid</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </>
                  ) : isDepartmentalActivity ? (
                    <>
                      <thead>
                        <tr className="bg-gray-150 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3">Academic Year</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Category</th>
                          <th className="py-2 px-3">Report Details</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 15).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-mono font-semibold text-[#2F4692]">
                              {row._hasExplicitAcademicYear ? row.academicYear : selectedAcademicYear}
                            </td>
                            <td className="py-2 px-3 font-medium text-gray-900">{row.department || '-'}</td>
                            <td className="py-2 px-3 text-gray-700">{row.activityCategory || '-'}</td>
                            <td className="py-2 px-3 truncate max-w-[220px]" title={row.reportDetails || row.title}>
                              {row.reportDetails || row.title || '-'}
                            </td>
                            <td className="py-2 px-3">
                              <Badge className={row.status === 'Pending' ? 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]' : 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'}>
                                {row.status || 'Completed'}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  ) : (
                    <>
                      <thead>
                        <tr className="bg-gray-150 border-b border-gray-200 font-semibold">
                          <th className="py-2 px-3">Title</th>
                          <th className="py-2 px-3">Category</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Year</th>
                          <th className="py-2 px-3">Achiever</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {previewData.slice(0, 5).map((row, idx) => (
                          <tr key={idx} className="hover:bg-gray-50">
                            <td className="py-2 px-3 font-semibold text-gray-900 truncate max-w-[200px]" title={row.title}>{row.title}</td>
                            <td className="py-2 px-3">{row.category}</td>
                            <td className="py-2 px-3">{row.date}</td>
                            <td className="py-2 px-3 font-mono">{row.year}</td>
                            <td className="py-2 px-3 font-medium capitalize">{row.achieverType || 'faculty'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* STAGE 4: CONFIRMATION */}
          {currentStage === 'confirm' && (
            <div className="space-y-4">
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#2F4692] flex items-center justify-center shrink-0 shadow-2xs">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Review & Confirm Batch Upload</h3>
                    <p className="text-xs text-slate-500">Verify upload details before initiating backend database commit</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-white rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Target Entity</span>
                    <span className="font-bold text-slate-900 mt-0.5 block">{uploadTypeLabel}</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Source Spreadsheet</span>
                    <span className="font-mono text-slate-800 mt-0.5 block truncate">{file?.name}</span>
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Total Records to Commit</span>
                    {isPublication ? (
                      <div>
                        <span className="font-bold text-emerald-700 text-base font-mono mt-0.5 block">
                          {previewData.filter(r => r._rowStatus === 'ready').length} Ready Records
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          ({publicationFiles.length} file{publicationFiles.length > 1 ? 's' : ''}, {publicationFiles.filter(f => f.status === 'ready').length} faculty matched)
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          ({previewData.filter(r => r._rowStatus === 'needs_review').length} incomplete, {previewData.filter(r => r._rowStatus === 'duplicate').length} duplicates will be excluded)
                        </span>
                      </div>
                    ) : (isAwards || isEContent || isProfessionalDevelopment || isInvitedTalk || isPeriodical) ? (
                      <div>
                        <span className="font-bold text-emerald-700 text-base font-mono mt-0.5 block">
                          {previewData.filter(r => r._rowStatus === 'ready').length} Ready Records
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          ({previewData.filter(r => r._rowStatus !== 'ready').length} invalid / duplicate rows will be skipped)
                        </span>
                      </div>
                    ) : (
                      <span className="font-bold text-emerald-700 text-base font-mono mt-0.5 block">{previewData.length} records</span>
                    )}
                  </div>
                  <div className="p-3 bg-white rounded-xl border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">
                      {isPublication ? 'Department & Scope' : isInvitedTalk ? 'Institutional Scope' : (isAwards || isEContent || isProfessionalDevelopment || isPeriodical) ? 'Calendar Year & Scope' : isPatent ? 'Publication Year' : 'Academic Year'}
                    </span>
                    <span className="font-bold text-[#2F4692] mt-0.5 block">
                      {isPublication ? 'Derived from Verified Faculty Profiles' : isInvitedTalk ? 'Institutional / Department Level' : (isAwards || isEContent || isProfessionalDevelopment || isPeriodical) ? 'Derived from Event / Publication Date' : isPatent ? 'Auto-derived from Publication Date' : selectedAcademicYear}
                    </span>
                  </div>
                </div>

                {isPublication ? (
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-blue-900 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-[#2855B9] shrink-0" />
                      <span>Scholarly Deduplication & Additive Co-Author Associations</span>
                    </p>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      Cross-file deduplication is active: If multiple faculty files contain the same scholarly paper (matched by DOI or Title + Year), exactly 1 unique publication record is created, and all verified co-authoring faculty are linked. Repeated uploads skip existing associations without creating duplicate records.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-900 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Statutory Data & Department Isolation Rules</span>
                    </p>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      By clicking Confirm, these records will be committed to the CHRIST University IQAC database. Existing records with identical primary identifiers will be updated or deduplicated per schema rules.
                    </p>
                  </div>
                )}
                {/* Warning when 0 records are ready to import */}
                {((isModernUpload || isPlacement) && previewData.filter(r => r._rowStatus === 'ready').length === 0) && (() => {
                  const dupCount = previewData.filter(r => r._rowStatus === 'duplicate').length;
                  const reviewCount = previewData.filter(r => r._rowStatus === 'needs_review').length;
                  const invalidCount = previewData.filter(r => r._rowStatus === 'invalid').length;
                  const isAllDuplicates = dupCount === previewData.length;

                  return (
                    <div className={`p-4 rounded-xl text-xs space-y-1.5 ${
                      isAllDuplicates || dupCount > 0
                        ? 'bg-amber-50 border border-amber-200 text-amber-900'
                        : 'bg-rose-50 border border-rose-200 text-rose-800'
                    }`}>
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle className={`w-4 h-4 shrink-0 ${
                          isAllDuplicates || dupCount > 0 ? 'text-amber-600' : 'text-rose-600'
                        }`} />
                        <span>
                          {isAllDuplicates
                            ? `All ${previewData.length} Records Already Stored in Database`
                            : dupCount > 0
                              ? `Cannot Execute Import — 0 New Records (${dupCount} Duplicates)`
                              : 'Cannot Execute Import — 0 Ready Records'}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        {isAllDuplicates
                          ? `All ${previewData.length} records in this file have already been recorded in the CHRIST University IQAC database for ${selectedAcademicYear}. Duplicate detection prevented identical records from being re-inserted.`
                          : dupCount > 0
                            ? `${dupCount} of ${previewData.length} records are exact duplicates already stored in the database for ${selectedAcademicYear}${reviewCount > 0 ? `, and ${reviewCount} require review` : ''}${invalidCount > 0 ? `, and ${invalidCount} are invalid` : ''}. Please click "← Back to Preview" to inspect each row.`
                            : `All ${previewData.length} records in this file were flagged with validation errors or duplicates. Please click "← Back to Preview" to inspect each row's specific errors.`}
                      </p>
                    </div>
                  );
                })()}

                {uploadError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STAGE 5: SUMMARY */}
          {currentStage === 'summary' && (
            <div className="space-y-4">
              {importResult?.success ? (
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800">
                    <CheckCircle className="w-6 h-6 text-emerald-600 shrink-0" />
                    <h3 className="font-bold text-sm">Bulk Import Succeeded</h3>
                  </div>
                  <p className="text-xs text-emerald-700 leading-relaxed">
                    {importResult.message || `Successfully processed records into the IQAC platform.`}
                  </p>

                  {(isAwards || isEContent) && (importResult as any)?.summary && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-xs">
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Rows</span>
                        <span className="text-base font-bold text-slate-800 font-mono">
                          {(importResult as any).summary.totalRows ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Imported</span>
                        <span className="text-base font-bold text-emerald-700 font-mono">
                          {(importResult as any).summary.importedCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Missing EmpID (Skip)</span>
                        <span className="text-base font-bold text-slate-700 font-mono">
                          {(importResult as any).summary.skippedMissingEmpIdCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Invalid EmpID (Skip)</span>
                        <span className="text-base font-bold text-amber-700 font-mono">
                          {(importResult as any).summary.skippedInvalidEmpIdCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Duplicates (Skip)</span>
                        <span className="text-base font-bold text-indigo-700 font-mono">
                          {(importResult as any).summary.skippedDuplicatesCount ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {isConsultancy && (importResult as any)?.summary && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 text-xs">
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Rows</span>
                        <span className="text-base font-bold text-slate-800 font-mono">
                          {(importResult as any).summary.totalRows ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Imported</span>
                        <span className="text-base font-bold text-emerald-700 font-mono">
                          {(importResult as any).summary.importedCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Invalid EmpID (Skip)</span>
                        <span className="text-base font-bold text-amber-700 font-mono">
                          {(importResult as any).summary.skippedInvalidEmpIdCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Missing EmpID (Skip)</span>
                        <span className="text-base font-bold text-slate-700 font-mono">
                          {(importResult as any).summary.skippedMissingEmpIdCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Duplicates (Skip)</span>
                        <span className="text-base font-bold text-indigo-700 font-mono">
                          {(importResult as any).summary.skippedDuplicatesCount ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {isPublication && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">New Publications</span>
                        <span className="text-base font-bold text-emerald-700 font-mono">
                          {importResult.createdCount ?? importResult.count ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Faculty Linked</span>
                        <span className="text-base font-bold text-[#2855B9] font-mono">
                          {importResult.linkedCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Duplicates Skipped</span>
                        <span className="text-base font-bold text-slate-700 font-mono">
                          {importResult.duplicatesCount ?? 0}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                        <span className="text-[10px] text-slate-500 uppercase font-semibold block">Needs Review</span>
                        <span className="text-base font-bold text-amber-700 font-mono">
                          {importResult.errorsCount ?? 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {isPlacement && (importResult as any)?.summary && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                          <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Rows</span>
                          <span className="text-base font-bold text-slate-800 font-mono">
                            {(importResult as any).summary.total ?? previewData.length}
                          </span>
                        </div>
                        <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                          <span className="text-[10px] text-slate-500 uppercase font-semibold block">Imported</span>
                          <span className="text-base font-bold text-emerald-700 font-mono">
                            {(importResult as any).count ?? (importResult as any).summary.ready ?? 0}
                          </span>
                        </div>
                        <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                          <span className="text-[10px] text-slate-500 uppercase font-semibold block">Duplicates Skipped</span>
                          <span className="text-base font-bold text-indigo-700 font-mono">
                            {(importResult as any).summary.duplicates ?? (importResult as any).summary.skippedExactDuplicates ?? 0}
                          </span>
                        </div>
                        <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                          <span className="text-[10px] text-slate-500 uppercase font-semibold block">Invalid / Excluded</span>
                          <span className="text-base font-bold text-amber-700 font-mono">
                            {(importResult as any).summary.invalid ?? 0}
                          </span>
                        </div>
                      </div>

                      {selectedPlacementType === 'internship' && (importResult as any).summary && (
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                          <span className="text-[11px] font-bold text-slate-700 block">Internship Verification Breakdown:</span>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Unknown Register No:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.skippedUnknownRegister ?? 0}</strong>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Not Enrolled in {selectedAcademicYear}:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.skippedMissingEnrollment ?? 0}</strong>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Missing Mandatory Info:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.skippedMissingRequired ?? 0}</strong>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Invalid Monthly Stipend:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.rejectedInvalidStipend ?? 0}</strong>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Invalid Proof Link:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.rejectedInvalidProof ?? 0}</strong>
                            </div>
                            <div className="p-2 bg-white rounded-lg border border-slate-200">
                              <span className="text-slate-500 block">Exact Duplicates:</span>
                              <strong className="font-mono text-slate-800 font-bold">{(importResult as any).summary.skippedExactDuplicates ?? 0}</strong>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleDownloadSummaryReport}
                          className="bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold h-8"
                        >
                          <Download className="w-3.5 h-3.5 mr-1.5" />
                          Download Final Import Report (CSV)
                        </Button>
                      </div>
                    </div>
                  )}

                  {(isPublication || isAwards || isEContent) && (
                    <div className="pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleDownloadSummaryReport}
                        className="bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold h-8"
                      >
                        <Download className="w-3.5 h-3.5 mr-1.5" />
                        Download Final Import Report (CSV)
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-5 bg-red-50 border border-red-200 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-red-800">
                    <AlertTriangle className="w-6 h-6 text-red-600 shrink-0" />
                    <h3 className="font-bold text-sm">Import Failed</h3>
                  </div>
                  <p className="text-xs text-red-700">
                    {importResult?.message || uploadError || 'An error occurred while communicating with the backend.'}
                  </p>
                </div>
              )}

              {uploadErrorsList.length > 0 && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
                  <span className="font-bold text-amber-900 text-xs block">
                    Row-Level Warnings / Issues ({uploadErrorsList.length}):
                  </span>
                  <ul className="list-disc pl-5 text-[10px] space-y-1 font-mono max-h-[140px] overflow-y-auto bg-white p-2.5 rounded-lg border border-amber-200 text-red-600">
                    {uploadErrorsList.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Region 3: Fixed Footer */}
        <DialogFooter className={isModernUpload ? "px-6 py-3.5 border-t border-slate-200 bg-white shrink-0 flex justify-between items-center sm:justify-between m-0" : "pt-4 border-t border-slate-200 flex justify-between items-center sm:justify-between"}>
          {currentStage === 'upload' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-4 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => setCurrentStage('validation')}
                className="bg-[#2F4692] hover:bg-[#243A7A] text-white text-xs font-semibold h-9 px-4 rounded-xl shadow-xs transition-colors"
                disabled={isPublication ? (publicationFiles.length === 0 || previewData.length === 0) : (!file || previewData.length === 0 || !!parseError)}
              >
                Analyze & Validate File{isPublication && publicationFiles.length > 1 ? 's' : ''} →
              </Button>
            </>
          )}

          {currentStage === 'validation' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStage('upload')}
                className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-4 rounded-xl"
              >
                ← Back to Upload
              </Button>
              <Button
                type="button"
                onClick={() => setCurrentStage('preview')}
                className="bg-[#2F4692] hover:bg-[#243A7A] text-white text-xs font-semibold h-9 px-4 rounded-xl shadow-xs transition-colors"
                disabled={!!parseError}
              >
                Inspect Records Preview →
              </Button>
            </>
          )}

          {currentStage === 'preview' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStage('validation')}
                className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-4 rounded-xl"
              >
                ← Back to Validation
              </Button>
              <Button
                type="button"
                onClick={() => setCurrentStage('confirm')}
                className="bg-[#2F4692] hover:bg-[#243A7A] text-white text-xs font-semibold h-9 px-4 rounded-xl shadow-xs transition-colors"
              >
                Proceed to Confirmation →
              </Button>
            </>
          )}

          {currentStage === 'confirm' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStage('preview')}
                disabled={loading}
                className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-4 rounded-xl"
              >
                ← Back to Preview
              </Button>
              <Button
                type="button"
                onClick={handleUploadSubmit}
                disabled={loading || ((isModernUpload || isPlacement) && previewData.filter(r => r._rowStatus === 'ready').length === 0)}
                className={`text-white text-xs font-bold h-9 px-5 rounded-xl shadow-xs flex items-center gap-1.5 transition-colors ${
                  ((isModernUpload || isPlacement) && previewData.filter(r => r._rowStatus === 'ready').length === 0)
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
                title={
                  ((isModernUpload || isPlacement) && previewData.filter(r => r._rowStatus === 'ready').length === 0)
                    ? 'Cannot import: 0 ready records found.'
                    : 'Confirm and execute import'
                }
              >
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{loading ? 'Processing Upload...' : 'Confirm & Execute Import'}</span>
              </Button>
            </>
          )}

          {currentStage === 'summary' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={resetState}
                className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-4 rounded-xl"
              >
                Upload Another File
              </Button>
              <Button
                type="button"
                onClick={() => {
                  onSuccess();
                  handleClose();
                }}
                className="bg-[#2F4692] hover:bg-[#243A7A] text-white text-xs font-bold h-9 px-5 rounded-xl shadow-xs transition-colors"
              >
                Done
              </Button>
            </>
          )}
        </DialogFooter>

        {/* Publications Row Correction Sub-Modal */}
        {editingPublicationRow && (
          <Dialog open={!!editingPublicationRow} onOpenChange={(open) => !open && setEditingPublicationRow(null)}>
            <DialogContent className="max-w-md bg-white p-5 rounded-2xl">
              <DialogHeader className="border-b border-gray-100 pb-2">
                <DialogTitle className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-[#2855B9]" />
                  <span>Correct Row #{editingPublicationRow.index + 1} Metadata</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-gray-500">
                  Fill in missing mandatory fields to mark this row Ready for import.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2 text-xs">
                <div>
                  <Label className="font-semibold text-gray-700">Faculty Employee ID *</Label>
                  <input
                    type="text"
                    placeholder="e.g. 2043 or 00123"
                    value={editingPublicationRow.data.employeeId || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, employeeId: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1 font-mono"
                  />
                  {editingPublicationRow.data.employeeId && facultyLookup[editingPublicationRow.data.employeeId] ? (
                    <span className="text-[11px] text-emerald-700 mt-0.5 block font-medium">
                      ✓ Matched: {facultyLookup[editingPublicationRow.data.employeeId].name} ({facultyLookup[editingPublicationRow.data.employeeId].department})
                    </span>
                  ) : editingPublicationRow.data.employeeId ? (
                    <span className="text-[11px] text-amber-600 mt-0.5 block font-medium">
                      ⚠ Employee ID not found in Faculty Directory
                    </span>
                  ) : null}
                </div>

                <div>
                  <Label className="font-semibold text-gray-700">Publication Title *</Label>
                  <input
                    type="text"
                    value={editingPublicationRow.data.title || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, title: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1"
                  />
                </div>

                <div>
                  <Label className="font-semibold text-gray-700">Authors *</Label>
                  <input
                    type="text"
                    placeholder="e.g. Kumar R., Sharma P."
                    value={editingPublicationRow.data.authorName || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, authorName: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1"
                  />
                </div>

                <div>
                  <Label className="font-semibold text-gray-700">Author Full Names (Optional)</Label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Kumar, Priya Sharma"
                    value={editingPublicationRow.data.authorFullNames || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, authorFullNames: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1"
                  />
                </div>

                <div>
                  <Label className="font-semibold text-gray-700">Source Title (Journal Name) *</Label>
                  <input
                    type="text"
                    value={editingPublicationRow.data.journalName || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, journalName: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="font-semibold text-gray-700">Year (4-digit) *</Label>
                    <input
                      type="text"
                      value={editingPublicationRow.data.publicationYear || editingPublicationRow.data.year || ''}
                      onChange={(e) => setEditingPublicationRow({
                        ...editingPublicationRow,
                        data: { ...editingPublicationRow.data, publicationYear: e.target.value, year: e.target.value }
                      })}
                      className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1 font-mono"
                    />
                  </div>
                  <div>
                    <Label className="font-semibold text-gray-700">Citation Count</Label>
                    <input
                      type="number"
                      value={editingPublicationRow.data.citationCount ?? ''}
                      onChange={(e) => setEditingPublicationRow({
                        ...editingPublicationRow,
                        data: { ...editingPublicationRow.data, citationCount: e.target.value === '' ? null : parseInt(e.target.value) }
                      })}
                      className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <Label className="font-semibold text-gray-700">DOI</Label>
                  <input
                    type="text"
                    value={editingPublicationRow.data.doi || ''}
                    onChange={(e) => setEditingPublicationRow({
                      ...editingPublicationRow,
                      data: { ...editingPublicationRow.data, doi: e.target.value }
                    })}
                    className="w-full h-8 px-2.5 border border-gray-300 rounded-md text-xs mt-1 font-mono"
                  />
                </div>
              </div>

              <DialogFooter className="pt-2 border-t border-gray-100 flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditingPublicationRow(null)} className="text-xs">
                  Cancel
                </Button>
                <Button size="sm" onClick={() => handleSaveRowCorrection(editingPublicationRow.data)} className="bg-[#2855B9] text-white hover:bg-[#1C355B] text-xs font-semibold px-4">
                  Save & Revalidate
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}

        {/* Publications View Row Details Dialog */}
        {viewingPublicationRow && (
          <Dialog open={!!viewingPublicationRow} onOpenChange={(open) => !open && setViewingPublicationRow(null)}>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl">
              <DialogHeader className="pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <Badge className="bg-slate-100 text-slate-700 border border-slate-200 text-[10px]">
                    Row #{viewingPublicationRow.index + 1}
                  </Badge>
                  {viewingPublicationRow.data.sourceFile && (
                    <Badge variant="outline" className="text-[10px] font-mono text-slate-600">
                      {viewingPublicationRow.data.sourceFile}
                    </Badge>
                  )}
                  {viewingPublicationRow.data._rowStatus === 'ready' && (
                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">Ready</Badge>
                  )}
                  {viewingPublicationRow.data._rowStatus === 'needs_review' && (
                    <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[10px]">Needs Review</Badge>
                  )}
                  {viewingPublicationRow.data._rowStatus === 'duplicate' && (
                    <Badge className="bg-slate-100 text-slate-700 border-slate-300 text-[10px]">Duplicate</Badge>
                  )}
                </div>
                <DialogTitle className="text-base font-bold text-slate-900 leading-snug">
                  {viewingPublicationRow.data.title || 'Untitled Publication'}
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Full bibliographic metadata extracted from uploaded spreadsheet.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-3 text-xs text-slate-700">
                {/* Faculty & Department */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                  <span className="text-[10px] font-bold text-[#2855B9] uppercase tracking-wider block">Faculty Association</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Faculty Name:</span>
                      <strong className="text-slate-900">{viewingPublicationRow.data.facultyName || 'Unassigned / Needs Review'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Employee ID:</span>
                      <strong className="font-mono text-slate-900">{viewingPublicationRow.data.employeeId || '—'}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 text-[10px] block">Department:</span>
                      <span className="text-slate-800 font-medium">{viewingPublicationRow.data.department || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Authors */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[10px] font-bold text-[#2855B9] uppercase tracking-wider block">Authors</span>
                  <div>
                    <span className="text-slate-400 text-[10px] block">Author Full Names:</span>
                    <p className="text-xs font-semibold text-slate-900 mt-0.5 leading-relaxed">
                      {viewingPublicationRow.data.authorFullNames || viewingPublicationRow.data.authorName || '—'}
                    </p>
                  </div>
                  {viewingPublicationRow.data.authorFullNames && viewingPublicationRow.data.authorName && viewingPublicationRow.data.authorFullNames !== viewingPublicationRow.data.authorName && (
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-slate-400 text-[10px] block">Abbreviated Authors:</span>
                      <p className="text-xs text-slate-700 mt-0.5 font-mono">{viewingPublicationRow.data.authorName}</p>
                    </div>
                  )}
                </div>

                {/* Source & Publication Details */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[10px] font-bold text-slate-800 uppercase tracking-wider block">Publication Details</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Journal / Source Title:</span>
                      <strong className="text-slate-800">{viewingPublicationRow.data.journalName || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Publisher:</span>
                      <span className="text-slate-700">{viewingPublicationRow.data.publisher || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Year:</span>
                      <strong className="font-mono text-slate-800">{viewingPublicationRow.data.publicationYear || viewingPublicationRow.data.year || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Indexing:</span>
                      <span className="font-medium text-[#2855B9]">{viewingPublicationRow.data.indexing || viewingPublicationRow.data.journalType || 'Scopus'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Volume & Issue:</span>
                      <span className="text-slate-700">{viewingPublicationRow.data.volume ? `Vol. ${viewingPublicationRow.data.volume}` : '—'} {viewingPublicationRow.data.issue ? `(Issue ${viewingPublicationRow.data.issue})` : ''}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] block">Pages:</span>
                      <span className="text-slate-700">{viewingPublicationRow.data.pageNumber || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Identifiers & Citations */}
                <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[10px] font-bold text-slate-800 uppercase tracking-wider block">Bibliographic Identifiers</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2 bg-slate-50 rounded border border-slate-150">
                      <span className="text-slate-400 text-[10px] block">DOI:</span>
                      <span className="font-mono text-[11px] font-semibold text-[#2855B9] break-all">{viewingPublicationRow.data.doi || '—'}</span>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-150">
                      <span className="text-slate-400 text-[10px] block">ISSN:</span>
                      <span className="font-mono text-[11px] text-slate-700">{viewingPublicationRow.data.issn || '—'}</span>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-150">
                      <span className="text-slate-400 text-[10px] block">ISBN:</span>
                      <span className="font-mono text-[11px] text-slate-700">{viewingPublicationRow.data.isbn || '—'}</span>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-150">
                      <span className="text-slate-400 text-[10px] block">Citations:</span>
                      <strong className="text-emerald-700 font-bold">{viewingPublicationRow.data.citationCount !== null && viewingPublicationRow.data.citationCount !== undefined ? String(viewingPublicationRow.data.citationCount) : '—'}</strong>
                    </div>
                  </div>
                </div>

                {/* Validation Status & Issues */}
                {(viewingPublicationRow.data._issues?.length > 0 || viewingPublicationRow.data._duplicateReason) && (
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-1">
                    <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider block">Validation Issues / Remarks</span>
                    {viewingPublicationRow.data._duplicateReason && (
                      <p className="text-slate-700 font-medium">Duplicate note: {viewingPublicationRow.data._duplicateReason}</p>
                    )}
                    {viewingPublicationRow.data._issues?.map((iss: string, i: number) => (
                      <p key={i} className="text-amber-800 font-medium flex items-center gap-1">• {iss}</p>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter className="pt-3 border-t border-slate-100 flex justify-end">
                <Button size="sm" onClick={() => setViewingPublicationRow(null)} className="bg-[#2855B9] text-white hover:bg-[#1C355B] text-xs px-4">
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
