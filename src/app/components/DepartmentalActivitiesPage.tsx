import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Search,
  Plus,
  RefreshCw,
  Upload,
  Calendar,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  Edit,
  Trash2,
  Filter,
  Layers,
  ChevronRight,
  BookOpen,
  Award,
  Users,
  GraduationCap,
  Sparkles,
  X,
  FileUp,
  Download,
  FolderOpen,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BulkUploadDialog } from './BulkUploadDialog';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { normalizeAcademicYear, normalizeDepartmentName } from '../utils/facultyNormalizers';
import { AppShell, PageHeader, StatCard, StatusBadge, MetricBreakdownData } from './design-system';

export interface DepartmentalActivity {
  id: string;
  academicYear: string;
  campus: string;
  school: string;
  department: string;
  activityCategory: string;
  title: string;
  reportDetails?: string;
  reportYear?: string;
  eventDate?: string;
  resourcePersons?: string;
  participantsCount?: number;
  documentUrl?: string;
  status: 'Completed' | 'Pending' | 'In Progress';
  pendingNotes?: string;
}

const DEPARTMENTS = [
  'Civil Engineering',
  'Computer Science and Engineering',
  'Electronics and Communication Engineering',
  'Electrical and Electronics Engineering',
  'Mechanical and Automobile Engineering',
  'Sciences and Humanities (Engineering)',
  'AI and Data Science Engineering',
  'School of Architecture'
];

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
  'SDG Related Events'
];

const CAMPUSES = [
  'Bangalore Kengeri Campus',
  'Bangalore Central Campus',
  'Bangalore Bannerghatta Campus',
  'Delhi NCR Campus',
  'Pune Lavasa Campus'
];

function normalizeCampusName(campus?: string): string {
  if (!campus) return '';
  return campus
    .trim()
    .toLowerCase()
    .replace(/^(bangalore|bengaluru)\s+/i, '')
    .replace(/\s+/g, ' ');
}

function deriveAyFromDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const month = d.getMonth() + 1;
  const year = d.getFullYear();
  const startYr = month >= 6 ? year : year - 1;
  return `${startYr}-${startYr + 1}`;
}

function extractYearsFromReportText(text?: string): string[] {
  if (!text) return [];
  const aySet = new Set<string>();
  let remaining = String(text);

  // 1. Handle explicit "YYYY(-YY) to YYYY(-YY)" ranges
  const rangeRegex = /(?:reports?\s*)?(20\d{2})(?:\s*[-–/]\s*(20\d{2}|\d{2}))?\s+to\s+(?:reports?\s*)?(20\d{2})(?:\s*[-–/]\s*(20\d{2}|\d{2}))?/gi;
  remaining = remaining.replace(rangeRegex, (_, y1Str, y1End, y2Str, y2End) => {
    const startYear = parseInt(y1Str, 10);
    const endYear = parseInt(y2Str, 10);
    if (startYear <= endYear && endYear - startYear <= 20) {
      if (y1End && y2End) {
        for (let y = startYear; y <= endYear; y++) {
          aySet.add(`${y}-${y + 1}`);
        }
      } else {
        for (let y = startYear; y <= endYear; y++) {
          aySet.add(`${y - 1}-${y}`);
        }
      }
    }
    return ' ';
  });

  // 2. Handle explicit AY pairs like "2024-25", "2025- 2026", "2025- 26", or spans like "2022- 2025"
  const pairRegex = /(20\d{2})\s*[-–/]\s*(20\d{2}|\d{2})\b/g;
  remaining = remaining.replace(pairRegex, (_, y1Str, y2Raw) => {
    const y1 = parseInt(y1Str, 10);
    const y2 = y2Raw.length === 2 ? parseInt(y1Str.slice(0, 2) + y2Raw, 10) : parseInt(y2Raw, 10);
    if (y2 === y1 + 1) {
      aySet.add(`${y1}-${y2}`);
    } else if (y2 > y1 + 1 && y2 - y1 <= 20) {
      for (let y = y1; y <= y2; y++) {
        aySet.add(`${y - 1}-${y}`);
      }
    }
    return ' ';
  });

  // 3. Handle remaining standalone 4-digit report years like "Reports 2025", "2026"
  const singleRegex = /\b(20\d{2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = singleRegex.exec(remaining)) !== null) {
    const y = parseInt(m[1], 10);
    aySet.add(`${y - 1}-${y}`);
  }

  return Array.from(aySet);
}

function resolvePrimaryActivityAy(act: DepartmentalActivity): string {
  const fromField = normalizeAcademicYear(act.academicYear);
  if (fromField && /^\d{4}-\d{4}$/.test(fromField)) return fromField;
  const fromDate = deriveAyFromDate(act.eventDate);
  if (fromDate) return fromDate;
  const fromReportYear = normalizeAcademicYear(act.reportYear);
  if (fromReportYear && /^\d{4}-\d{4}$/.test(fromReportYear)) return fromReportYear;
  const fromText = extractYearsFromReportText(act.reportDetails || act.pendingNotes);
  return fromText[0] || '';
}

const SCHOOLS = [
  'School of Engineering and Technology',
  'School of Architecture',
  'School of Sciences',
  'School of Business and Management',
  'School of Law',
  'School of Arts and Humanities'
];

interface DepartmentalActivitiesPageProps {
  onNavigate?: (page: string) => void;
  currentPage?: string;
  hideSidebar?: boolean;
}

export function DepartmentalActivitiesPage({ onNavigate, currentPage = 'departmental-activities', hideSidebar = false }: DepartmentalActivitiesPageProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'matrix' | 'directory' | 'pending'>('matrix');
  const [tableDensity, setTableDensity] = useState<'comfortable' | 'compact'>('comfortable');

  // Data states
  const [activities, setActivities] = useState<DepartmentalActivity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  // Filters
  const [academicYearFilter, setAcademicYearFilter] = useState<string>('All');
  const [campusFilter, setCampusFilter] = useState<string>('All');
  const [schoolFilter, setSchoolFilter] = useState<string>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingActivity, setEditingActivity] = useState<DepartmentalActivity | null>(null);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState<boolean>(false);
  const [selectedCellData, setSelectedCellData] = useState<{ dept: string; cat: string; items: DepartmentalActivity[] } | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<DepartmentalActivity>>({
    academicYear: '2024-2025',
    campus: 'Bangalore Kengeri Campus',
    school: 'School of Engineering and Technology',
    department: 'AI and Data Science Engineering',
    activityCategory: 'Faculty Development Activities',
    title: '',
    reportDetails: 'Reports 2025',
    eventDate: '',
    resourcePersons: '',
    participantsCount: 0,
    status: 'Completed',
    pendingNotes: ''
  });

  const fetchActivities = async () => {
    setLoading(true);
    setError('');
    try {
      if (user?.token) {
        const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/departmental-activities?all=true`, {
          headers: { 'Authorization': `Bearer ${user.token}` }
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setActivities(data.data);
        } else {
          setActivities([]);
        }
      } else {
        setActivities([]);
      }
    } catch (err) {
      console.error('Fetch departmental activities error:', err);
      setActivities([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivities();
  }, [user]);

  const getMockActivities = (): DepartmentalActivity[] => [];

  // Dynamically compute available Academic Years from departmental activities records
  const availableAcademicYears = useMemo(() => {
    const yearsSet = new Set<string>(['2026-2027', '2025-2026', '2024-2025', '2023-2024', '2022-2023', '2021-2022']);
    activities.forEach(act => {
      const primaryAy = resolvePrimaryActivityAy(act);
      if (primaryAy && /^\d{4}-\d{4}$/.test(primaryAy)) {
        yearsSet.add(primaryAy);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b.localeCompare(a));
  }, [activities]);

  // Track which AYs have dedicated uploaded/created records in the database
  const primaryAySet = useMemo(() => {
    const set = new Set<string>();
    activities.forEach(act => {
      const ay = resolvePrimaryActivityAy(act);
      if (ay) set.add(ay);
    });
    return set;
  }, [activities]);

  // Dynamic Filtered Activities List
  const filteredActivities = useMemo(() => {
    const normalizedTargetAy = academicYearFilter === 'All' ? '' : normalizeAcademicYear(academicYearFilter);
    const hasDedicatedBatch = normalizedTargetAy ? primaryAySet.has(normalizedTargetAy) : true;
    const seenFallbackKeys = new Set<string>();

    return activities.filter(act => {
      const matchesSearch = !searchTerm ||
        act.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        act.department.toLowerCase().includes(searchTerm.toLowerCase()) ||
        act.activityCategory.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (act.reportDetails && act.reportDetails.toLowerCase().includes(searchTerm.toLowerCase()));

      let matchesYear = true;
      if (academicYearFilter !== 'All') {
        if (hasDedicatedBatch) {
          matchesYear = resolvePrimaryActivityAy(act) === normalizedTargetAy;
        } else {
          const textYears = extractYearsFromReportText(act.reportDetails || act.reportYear || act.pendingNotes);
          matchesYear = textYears.includes(normalizedTargetAy);
          if (matchesYear) {
            const dedupKey = `${normalizeDepartmentName(act.department)}|${act.activityCategory}|${act.reportDetails || act.title}`;
            if (seenFallbackKeys.has(dedupKey)) {
              matchesYear = false;
            } else {
              seenFallbackKeys.add(dedupKey);
            }
          }
        }
      }

      const matchesCampus = campusFilter === 'All' || normalizeCampusName(act.campus) === normalizeCampusName(campusFilter);
      const matchesSchool = schoolFilter === 'All' || (act.school || '').trim().toLowerCase() === schoolFilter.trim().toLowerCase();
      const matchesDept = departmentFilter === 'All' || normalizeDepartmentName(act.department) === normalizeDepartmentName(departmentFilter);
      const matchesCat = categoryFilter === 'All' || act.activityCategory === categoryFilter;
      const matchesStatus = statusFilter === 'All' || act.status === statusFilter;

      return matchesSearch && matchesYear && matchesCampus && matchesSchool && matchesDept && matchesCat && matchesStatus;
    });
  }, [activities, primaryAySet, searchTerm, academicYearFilter, campusFilter, schoolFilter, departmentFilter, categoryFilter, statusFilter]);

  // Dynamic KPI Stats derived from filteredActivities
  const activeDepartmentsCount = useMemo(() => {
    if (departmentFilter !== 'All') return 1;
    const depts = new Set(filteredActivities.map(a => normalizeDepartmentName(a.department)));
    return depts.size;
  }, [filteredActivities, departmentFilter]);

  const completedReportsCount = useMemo(() => {
    return filteredActivities.filter(a => a.status === 'Completed').length;
  }, [filteredActivities]);

  const pendingActivities = useMemo(() => {
    return filteredActivities.filter(a => a.status === 'Pending');
  }, [filteredActivities]);

  const totalParticipants = useMemo(() => {
    return filteredActivities.reduce((acc, a) => acc + (a.participantsCount || 0), 0);
  }, [filteredActivities]);

  const activityCardBreakdowns = useMemo(() => {
    const total = filteredActivities.length || 1;

    // Aggregations
    const catMap: Record<string, number> = {};
    const deptMap: Record<string, number> = {};
    const statusMap: Record<string, number> = { Completed: 0, Pending: 0 };
    const yearMap: Record<string, number> = {};
    const completedByDept: Record<string, number> = {};
    const completedByCat: Record<string, number> = {};
    const pendingByDept: Record<string, number> = {};
    const pendingByCat: Record<string, number> = {};
    const participantsByDept: Record<string, number> = {};
    const participantsByCat: Record<string, number> = {};

    filteredActivities.forEach(a => {
      const cat = a.activityCategory || 'Other';
      const dept = a.department || 'Other';
      const stat = a.status || 'Pending';
      const yr = a.academicYear || 'Current';
      const parts = a.participantsCount || 0;

      catMap[cat] = (catMap[cat] || 0) + 1;
      deptMap[dept] = (deptMap[dept] || 0) + 1;
      statusMap[stat] = (statusMap[stat] || 0) + 1;
      yearMap[yr] = (yearMap[yr] || 0) + 1;

      participantsByDept[dept] = (participantsByDept[dept] || 0) + parts;
      participantsByCat[cat] = (participantsByCat[cat] || 0) + parts;

      if (stat === 'Completed') {
        completedByDept[dept] = (completedByDept[dept] || 0) + 1;
        completedByCat[cat] = (completedByCat[cat] || 0) + 1;
      } else {
        pendingByDept[dept] = (pendingByDept[dept] || 0) + 1;
        pendingByCat[cat] = (pendingByCat[cat] || 0) + 1;
      }
    });

    // 1. Total Activities Breakdown
    const totalActivitiesBreakdown: MetricBreakdownData = {
      title: 'Total Departmental Activities',
      subtitle: 'Recorded Events & Institutional Programs',
      badge: `${filteredActivities.length} Events`,
      sections: [
        {
          title: 'Activity Categories',
          items: Object.entries(catMap)
            .sort((a, b) => b[1] - a[1])
            .map(([cat, count]) => ({
              label: cat,
              value: `${count} events`,
              subtext: `${((count / total) * 100).toFixed(1)}% of total`,
              percent: Math.round((count / total) * 100)
            }))
        },
        {
          title: 'Status Distribution',
          items: [
            {
              label: 'Completed Documentation',
              value: `${statusMap.Completed || 0} Events`,
              badge: 'Completed',
              percent: Math.round(((statusMap.Completed || 0) / total) * 100),
              subtext: `${(((statusMap.Completed || 0) / total) * 100).toFixed(1)}% archived`
            },
            {
              label: 'Pending Documentation',
              value: `${statusMap.Pending || 0} Events`,
              badge: (statusMap.Pending || 0) > 0 ? 'Action Needed' : undefined,
              percent: Math.round(((statusMap.Pending || 0) / total) * 100),
              subtext: `${(((statusMap.Pending || 0) / total) * 100).toFixed(1)}% awaiting submission`
            }
          ]
        },
        {
          title: 'Top Reporting Departments',
          items: Object.entries(deptMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([dept, count]) => ({
              label: dept,
              value: `${count} events`,
              percent: Math.round((count / total) * 100)
            }))
        }
      ],
      footer: 'Active filter scope applied • Distinct parent activity records'
    };

    // 2. Active Departments Breakdown
    const activeDepartmentsBreakdown: MetricBreakdownData = {
      title: 'Reporting Academic Units',
      subtitle: 'Departmental Activity Tracking',
      badge: `${activeDepartmentsCount} Active`,
      sections: [
        {
          title: 'Activity Volumes by Department',
          items: Object.entries(deptMap)
            .sort((a, b) => b[1] - a[1])
            .map(([dept, count]) => ({
              label: dept,
              value: `${count} events`,
              subtext: `${((count / total) * 100).toFixed(1)}% of all events`,
              percent: Math.round((count / total) * 100)
            }))
        }
      ],
      footer: 'Distinct academic departments reporting events'
    };

    // 3. Completed Reports Breakdown
    const compRate = total > 0 ? Math.round((completedReportsCount / total) * 100) : 100;
    const completedReportsBreakdown: MetricBreakdownData = {
      title: 'Completed Event Documentation',
      subtitle: 'Verified & Archived Reports',
      badge: `${completedReportsCount} Completed`,
      sections: [
        {
          title: 'Documentation Rate',
          items: [
            {
              label: 'Archived Event Reports',
              value: `${completedReportsCount} Reports`,
              badge: 'Archived',
              subtext: `${compRate}% completion rate across active scope`,
              percent: compRate
            },
            {
              label: 'Awaiting Full Report Submission',
              value: `${pendingActivities.length} Pending`,
              subtext: `${100 - compRate}% remaining`,
              percent: 100 - compRate
            }
          ]
        },
        {
          title: 'Completed Reports by Department',
          items: Object.entries(completedByDept)
            .sort((a, b) => b[1] - a[1])
            .map(([dept, count]) => ({
              label: dept,
              value: `${count} reports`,
              subtext: `${count}/${deptMap[dept] || count} events completed`,
              percent: (deptMap[dept] || count) > 0 ? Math.round((count / (deptMap[dept] || count)) * 100) : 100
            }))
        }
      ],
      footer: 'Reports uploaded with verified outcomes and documentation'
    };

    // 4. Pending Documentation Breakdown
    const pendingDocumentationBreakdown: MetricBreakdownData = {
      title: 'Pending Activity Documentation',
      subtitle: 'Unsubmitted & Actionable Reports',
      badge: pendingActivities.length > 0 ? `${pendingActivities.length} Required` : 'All Clear',
      sections: [
        {
          title: 'Documentation Compliance Status',
          items: [
            {
              label: 'Pending Document Submissions',
              value: `${pendingActivities.length} Events`,
              badge: pendingActivities.length > 0 ? 'Pending' : 'Clear',
              subtext: pendingActivities.length === 0 ? 'All activities documented' : 'Documentation pending upload',
              percent: Math.round((pendingActivities.length / total) * 100)
            },
            {
              label: 'Fully Completed Events',
              value: `${completedReportsCount} Events`,
              subtext: 'Verified by department coordinators',
              percent: compRate
            }
          ]
        },
        ...(pendingActivities.length > 0 ? [{
          title: 'Pending Events by Department',
          items: Object.entries(pendingByDept)
            .sort((a, b) => b[1] - a[1])
            .map(([dept, count]) => ({
              label: dept,
              value: `${count} pending`,
              badge: 'Action'
            }))
        }] : [])
      ],
      footer: 'Pending activities flagged for coordinator report upload'
    };

    // 5. Total Participants Breakdown
    const avgParts = filteredActivities.length > 0 ? Math.round(totalParticipants / filteredActivities.length) : 0;
    const totalParticipantsBreakdown: MetricBreakdownData = {
      title: 'Participant Reach & Audience',
      subtitle: 'Faculty, Student & Community Participation',
      badge: `${totalParticipants.toLocaleString()} Total Reach`,
      sections: [
        {
          title: 'Reach Summary',
          items: [
            {
              label: 'Cumulative Attendees',
              value: totalParticipants.toLocaleString(),
              subtext: 'Total recorded participants across events'
            },
            {
              label: 'Average per Activity',
              value: `${avgParts} Attendees`,
              subtext: 'Mean attendance per organized event'
            }
          ]
        },
        {
          title: 'Participants by Activity Category',
          items: Object.entries(participantsByCat)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([cat, parts]) => ({
              label: cat,
              value: parts.toLocaleString(),
              subtext: `${totalParticipants > 0 ? ((parts / totalParticipants) * 100).toFixed(1) : 0}% of audience`,
              percent: totalParticipants > 0 ? Math.round((parts / totalParticipants) * 100) : 0
            }))
        },
        {
          title: 'Participants by Department',
          items: Object.entries(participantsByDept)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([dept, parts]) => ({
              label: dept,
              value: parts.toLocaleString(),
              percent: totalParticipants > 0 ? Math.round((parts / totalParticipants) * 100) : 0
            }))
        }
      ],
      footer: 'Audited attendance numbers from submitted event documentation'
    };

    return {
      totalActivitiesBreakdown,
      activeDepartmentsBreakdown,
      completedReportsBreakdown,
      pendingDocumentationBreakdown,
      totalParticipantsBreakdown
    };
  }, [filteredActivities, activeDepartmentsCount, completedReportsCount, pendingActivities, totalParticipants]);

  // Matrix calculation responding to filteredActivities & selected filters
  const matrixData = useMemo(() => {
    const matrix: Record<string, Record<string, { reportDetails: string; items: DepartmentalActivity[] }>> = {};
    const eventStatus: Record<string, 'Updated' | 'No Events found'> = {};
    const pendingNotesMap: Record<string, string[]> = {};

    const visibleDepts = departmentFilter === 'All' ? DEPARTMENTS : DEPARTMENTS.filter(d => d === departmentFilter);
    const visibleCats = categoryFilter === 'All' ? ACTIVITY_CATEGORIES : ACTIVITY_CATEGORIES.filter(c => c === categoryFilter);

    const detailsMap: Record<string, Record<string, string[]>> = {};

    visibleDepts.forEach(dept => {
      matrix[dept] = {};
      detailsMap[dept] = {};
      eventStatus[dept] = 'No Events found';
      pendingNotesMap[dept] = [];

      visibleCats.forEach(cat => {
        matrix[dept][cat] = { reportDetails: '-', items: [] };
        detailsMap[dept][cat] = [];
      });
    });

    filteredActivities.forEach(act => {
      const dept = normalizeDepartmentName(act.department);
      const cat = act.activityCategory;

      if (matrix[dept] && matrix[dept][cat]) {
        matrix[dept][cat].items.push(act);
        eventStatus[dept] = 'Updated';

        if (act.reportDetails && act.reportDetails !== '-') {
          if (!detailsMap[dept][cat].includes(act.reportDetails)) {
            detailsMap[dept][cat].push(act.reportDetails);
          }
          const uniqueDetails = detailsMap[dept][cat];
          matrix[dept][cat].reportDetails = uniqueDetails.length <= 2
            ? uniqueDetails.join(' | ')
            : `${uniqueDetails[0]} (+${uniqueDetails.length - 1} more)`;
        }
      }

      if (act.status === 'Pending' && act.pendingNotes) {
        if (pendingNotesMap[dept] && !pendingNotesMap[dept].includes(act.pendingNotes)) {
          pendingNotesMap[dept].push(act.pendingNotes);
        }
      }
    });

    return { matrix, eventStatus, pendingNotesMap, visibleDepts, visibleCats };
  }, [filteredActivities, departmentFilter, categoryFilter]);

  // Handle Add/Edit Form submission
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingActivity) {
        // Update
        if (user?.token) {
          await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/departmental-activities/${editingActivity.id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${user.token}`
            },
            body: JSON.stringify(formData)
          });
        }
        setActivities(activities.map(a => a.id === editingActivity.id ? { ...editingActivity, ...formData } as DepartmentalActivity : a));
      } else {
        // Create
        if (user?.token) {
          const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/departmental-activities`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${user.token}`
            },
            body: JSON.stringify(formData)
          });
          const data = await res.json();
          if (data.success && data.data) {
            setActivities([data.data, ...activities]);
          } else {
            setActivities([{ ...formData, id: `ACT00${Date.now()}` } as DepartmentalActivity, ...activities]);
          }
        } else {
          setActivities([{ ...formData, id: `ACT00${Date.now()}` } as DepartmentalActivity, ...activities]);
        }
      }
    } catch (err) {
      console.error(err);
    }
    setIsAddModalOpen(false);
    setEditingActivity(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this activity record?')) return;
    try {
      if (user?.token) {
        await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/departmental-activities/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${user.token}` }
        });
      }
      setActivities(activities.filter(a => a.id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear ALL departmental activity records? This action cannot be undone.')) return;
    try {
      if (user?.token) {
        await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/departmental-activities/clear-all?confirmAll=true&confirmation=CONFIRM_UNIVERSITY_CLEAR`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${user.token}` }
        });
      }
      setActivities([]);
    } catch (err) {
      console.error(err);
      setActivities([]);
    }
  };

  const pageContent = (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Departmental Administration' },
          { label: 'Activities & Events Matrix', active: true }
        ]}
        title="Departmental Activities Matrix"
        description="Event tracker, spreadsheet activity matrices, and pending documentation status across departments"
        badge="EVENT TRACKER"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchActivities}
              className="text-xs font-medium border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
            {user?.role === 'admin' && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearAll}
                className="text-xs font-medium border-rose-200 text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5 text-rose-500" /> Clear All Data
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsBulkUploadOpen(true)}
              className="text-xs font-semibold border-[#2957A4]/30 text-[#2957A4] bg-[#EEF3FB]/50 hover:bg-[#EEF3FB]"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" /> Upload CSV / Excel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingActivity(null);
                setFormData({
                  academicYear: academicYearFilter !== 'All' ? normalizeAcademicYear(academicYearFilter) : '2025-2026',
                  campus: 'Kengeri Campus',
                  school: 'School of Engineering and Technology',
                  department: 'AI and Data Science Engineering',
                  activityCategory: 'Faculty Development Activities',
                  title: '',
                  reportDetails: '',
                  status: 'Completed'
                });
                setIsAddModalOpen(true);
              }}
              className="bg-[#2957A4] hover:bg-[#1E407A] text-white font-semibold text-xs shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" /> Add Activity Record
            </Button>
          </div>
        }
      />

      {/* 5 Standard StatCards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard
          title="Total Activities"
          value={filteredActivities.length.toLocaleString()}
          icon={Layers}
          subtitle="Logged institutional events"
          breakdown={activityCardBreakdowns.totalActivitiesBreakdown}
        />
        <StatCard
          title="Active Departments"
          value={activeDepartmentsCount.toLocaleString()}
          icon={Building2}
          subtitle="Departments reporting"
          breakdown={activityCardBreakdowns.activeDepartmentsBreakdown}
        />
        <StatCard
          title="Completed Reports"
          value={completedReportsCount.toLocaleString()}
          icon={CheckCircle2}
          badge="Archived"
          breakdown={activityCardBreakdowns.completedReportsBreakdown}
        />
        <StatCard
          title="Pending Documentation"
          value={pendingActivities.length.toLocaleString()}
          icon={Clock}
          badge={pendingActivities.length > 0 ? "Action Required" : undefined}
          breakdown={activityCardBreakdowns.pendingDocumentationBreakdown}
        />
        <StatCard
          title="Total Participants"
          value={totalParticipants.toLocaleString()}
          icon={Users}
          subtitle="Faculty & student reach"
          breakdown={activityCardBreakdowns.totalParticipantsBreakdown}
        />
      </div>

      {/* Dynamic Filter Options Panel */}
      <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
          <div className="flex items-center space-x-2 text-[#201E1E] font-semibold text-xs tracking-wider uppercase">
            <Filter className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            <span>Filter Criteria</span>
            {(academicYearFilter !== 'All' || campusFilter !== 'All' || schoolFilter !== 'All' || departmentFilter !== 'All' || categoryFilter !== 'All' || statusFilter !== 'All' || searchTerm !== '') && (
              <span className="ml-2 px-2 py-0.5 bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/25 text-[10px] font-bold rounded-full">
                Filters Active
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setAcademicYearFilter('All');
                setCampusFilter('All');
                setSchoolFilter('All');
                setDepartmentFilter('All');
                setCategoryFilter('All');
                setStatusFilter('All');
                setSearchTerm('');
              }}
              className="h-7 text-xs text-[#475569] hover:text-[#201E1E] border-[#E2E8F0]"
            >
              <RotateCcw className="w-3 h-3 mr-1" aria-hidden="true" /> Reset Filters
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* Academic Year Filter */}
          <div>
            <label htmlFor="dept-act-ay" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">Academic Year</label>
            <select
              id="dept-act-ay"
              value={academicYearFilter}
              onChange={e => setAcademicYearFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Academic Years</option>
              {availableAcademicYears.map(yr => (
                <option key={yr} value={yr}>
                  AY {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Campus Filter */}
          <div>
            <label htmlFor="dept-act-campus" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">Campus</label>
            <select
              id="dept-act-campus"
              value={campusFilter}
              onChange={e => setCampusFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Campuses</option>
              {CAMPUSES.map((c, i) => (
                <option key={i} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* School Filter */}
          <div>
            <label htmlFor="dept-act-school" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">School</label>
            <select
              id="dept-act-school"
              value={schoolFilter}
              onChange={e => setSchoolFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Schools</option>
              {SCHOOLS.map((s, i) => (
                <option key={i} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div>
            <label htmlFor="dept-act-dept" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">Department</label>
            <select
              id="dept-act-dept"
              value={departmentFilter}
              onChange={e => setDepartmentFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((d, i) => (
                <option key={i} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Activity Category Filter */}
          <div>
            <label htmlFor="dept-act-cat" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">Activity Category</label>
            <select
              id="dept-act-cat"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Categories</option>
              {ACTIVITY_CATEGORIES.map((cat, i) => (
                <option key={i} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label htmlFor="dept-act-status" className="block text-[10px] font-bold text-[#475569] uppercase mb-1">Status</label>
            <select
              id="dept-act-status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full border border-[#E2E8F0] rounded-md px-2 py-1.5 text-xs bg-white font-medium text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
            </select>
          </div>
        </div>
      </div>

      {/* View Tab Switcher & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-3">
          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]" role="group" aria-label="Activity view modes">
            <button
              type="button"
              aria-pressed={activeTab === 'matrix'}
              onClick={() => setActiveTab('matrix')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'matrix'
                  ? 'bg-[#2957A4] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#201E1E]'
              }`}
            >
              Spreadsheet Matrix View
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'directory'}
              onClick={() => setActiveTab('directory')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'directory'
                  ? 'bg-[#2957A4] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#201E1E]'
              }`}
            >
              Event Directory ({filteredActivities.length})
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'pending'}
              onClick={() => setActiveTab('pending')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                activeTab === 'pending'
                  ? 'bg-[#2957A4] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#201E1E]'
              }`}
            >
              <span>Pending Documentation</span>
              {pendingActivities.length > 0 && (
                <span className="px-1.5 py-0.5 bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70 font-bold text-[10px] rounded-full tabular-nums">
                  {pendingActivities.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeTab === 'directory' && (
              <div className="flex items-center bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]" role="group" aria-label="Directory row density">
                <button
                  type="button"
                  aria-pressed={tableDensity === 'comfortable'}
                  onClick={() => setTableDensity('comfortable')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    tableDensity === 'comfortable'
                      ? 'bg-white text-[#2957A4] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#201E1E]'
                  }`}
                >
                  Comfortable
                </button>
                <button
                  type="button"
                  aria-pressed={tableDensity === 'compact'}
                  onClick={() => setTableDensity('compact')}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    tableDensity === 'compact'
                      ? 'bg-white text-[#2957A4] shadow-2xs font-semibold'
                      : 'text-[#475569] hover:text-[#201E1E]'
                  }`}
                >
                  Compact
                </button>
              </div>
            )}
            <div className="text-xs text-[#475569] font-medium">
              Showing <strong className="text-[#201E1E]">{filteredActivities.length}</strong> of {activities.length} total records
            </div>
          </div>
        </div>

        {activeTab === 'directory' && (
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" aria-hidden="true" />
            <Input
              aria-label="Search departmental activities"
              placeholder="Search by event title, department, activity category, or report details..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 text-xs w-full border-[#E2E8F0]"
            />
          </div>
        )}
      </div>

          {/* TAB 1: SPREADSHEET MATRIX VIEW */}
          {activeTab === 'matrix' && (
            <Card className="bg-white border border-[#E2E8F0] shadow-xs rounded-xl overflow-hidden">
              <CardContent className="p-0">
                <div className="py-3 px-4 bg-[#F8FAFC] text-[#201E1E] font-semibold text-xs md:text-sm tracking-wide border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
                    <span>Departmental Activities Matrix &mdash; School of Engineering and Technology</span>
                  </div>
                  <span className="text-[11px] bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70 px-2.5 py-0.5 rounded-full font-mono font-semibold">
                    AY: {academicYearFilter === 'All' ? 'All Academic Years' : academicYearFilter} &bull; {matrixData.visibleDepts.length} Departments
                  </span>
                </div>

                <div className="overflow-x-auto max-w-full">
                  <table className="w-full text-xs text-left border-collapse border border-[#E2E8F0] min-w-[1500px]">
                    <thead className="bg-[#F8FAFC] text-[#201E1E] font-semibold text-xs border-b border-[#E2E8F0]">
                      <tr>
                        <th scope="col" className="sticky left-0 z-20 border border-[#E2E8F0] px-3 py-2.5 text-center min-w-[210px] max-w-[230px] bg-[#F8FAFC] text-[#201E1E] font-semibold shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                          No. of Departments
                        </th>
                        {matrixData.visibleCats.map((cat, idx) => (
                          <th scope="col" key={idx} className="border border-[#E2E8F0] px-2 py-2.5 text-center max-w-[110px] min-w-[95px] bg-[#F8FAFC] text-[#475569] font-semibold leading-snug">
                            {cat}
                          </th>
                        ))}
                        <th scope="col" className="border border-[#E2E8F0] px-2 py-2.5 text-center min-w-[110px] bg-[#F8FAFC] text-[#201E1E] font-semibold">
                          Departmental Events
                        </th>
                        <th scope="col" className="border border-[#E2E8F0] px-3 py-2.5 text-center min-w-[220px] bg-[#FFF4D8] text-[#5C4518] font-semibold">
                          Pending Reports
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrixData.visibleDepts.map((dept, dIdx) => {
                        const rowData = matrixData.matrix[dept];
                        const eventStatus = matrixData.eventStatus[dept];
                        const pendingNotes = matrixData.pendingNotesMap[dept];

                        return (
                          <tr key={dIdx} className="hover:bg-blue-50/50 transition-colors">
                            {/* Sticky Department Name Column */}
                            <td className="sticky left-0 z-10 border border-gray-300 px-3 py-3 font-bold text-gray-900 bg-white shadow-[2px_0_5px_-2px_rgba(0,0,0,0.12)] leading-snug min-w-[210px] max-w-[230px]">
                              {dept}
                            </td>

                            {/* Activity Category Cells */}
                            {matrixData.visibleCats.map((cat, cIdx) => {
                              const cell = rowData[cat];
                              const hasReport = cell && cell.reportDetails !== '-';

                              return (
                                <td
                                  key={cIdx}
                                  onClick={() => setSelectedCellData({ dept, cat, items: cell.items })}
                                  className={`border border-gray-300 px-2 py-2 text-center cursor-pointer transition-all hover:bg-blue-100 ${
                                    hasReport ? 'bg-blue-50/70 font-medium text-blue-900' : 'text-gray-400'
                                  }`}
                                  title="Click to view details"
                                >
                                  {hasReport ? (
                                    <span className="inline-block px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded font-semibold text-[10px] border border-blue-200 shadow-2xs">
                                      {cell.reportDetails}
                                    </span>
                                  ) : (
                                    <span className="text-gray-300">-</span>
                                  )}
                                </td>
                              );
                            })}

                            {/* Departmental Events Status */}
                            <td className="border border-gray-300 px-2 py-2 text-center">
                              <span className={`inline-block px-2.5 py-1 rounded text-[10px] font-bold ${
                                eventStatus === 'Updated'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-gray-100 text-gray-400 border border-gray-200 font-medium'
                              }`}>
                                {eventStatus}
                              </span>
                            </td>

                            {/* Pending Reports Column */}
                            <td className="border border-gray-300 px-3 py-2 text-left bg-amber-50/40 text-[10px]">
                              {pendingNotes && pendingNotes.length > 0 ? (
                                <div className="space-y-1">
                                  {pendingNotes.map((note, nIdx) => (
                                    <div key={nIdx} className="bg-red-50 border border-red-200 text-red-700 px-2 py-1 rounded font-semibold text-[10px] flex items-center gap-1.5">
                                      <AlertTriangle className="w-3 h-3 text-red-600 flex-shrink-0" />
                                      <span className="leading-snug">{note}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-gray-400 italic">No Pending Reports</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 2: EVENT DIRECTORY VIEW */}
          {activeTab === 'directory' && (
            <Card className="bg-white border border-[#E2E8F0] shadow-xs rounded-xl overflow-hidden">
              <CardContent className="p-0">
                <div className="overflow-x-auto max-h-[640px]">
                  <table className="w-full text-left text-xs text-[#201E1E] min-w-[780px]">
                    <thead className="sticky top-0 z-10 bg-[#F8FAFC] border-b border-[#E2E8F0] font-semibold text-[#475569] text-[11px] uppercase tracking-wider shadow-[0_1px_0_#E2E8F0]">
                      <tr>
                        <th scope="col" className="px-4 py-3">Academic Year</th>
                        <th scope="col" className="px-4 py-3">Department</th>
                        <th scope="col" className="px-4 py-3">Category</th>
                        <th scope="col" className="px-4 py-3">Event Title</th>
                        <th scope="col" className="px-4 py-3">Report Details</th>
                        <th scope="col" className="px-4 py-3 text-center">Status</th>
                        <th scope="col" className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs text-[#201E1E]">
                      {filteredActivities.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-[#475569] text-sm">
                            No departmental activity records found.
                          </td>
                        </tr>
                      ) : (
                        filteredActivities.map(act => {
                          const py = tableDensity === 'compact' ? 'px-3 py-2' : 'px-4 py-3';
                          return (
                          <tr key={act.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className={`${py} font-semibold text-[#2957A4]`}>
                              <span className="bg-[#EEF3FB] px-2 py-0.5 rounded-full text-[11px] border border-[#2957A4]/20 tabular-nums">
                                {normalizeAcademicYear(act.academicYear) || act.academicYear}
                              </span>
                            </td>
                            <td className={`${py} font-medium text-[#201E1E]`}>
                              {act.department}
                            </td>
                            <td className={`${py} text-[#475569]`}>
                              {act.activityCategory}
                            </td>
                            <td className={`${py} font-semibold text-[#201E1E] max-w-xs truncate`}>
                              {act.title}
                            </td>
                            <td className={py}>
                              <span className="bg-[#EEF3FB] text-[#2957A4] px-2 py-0.5 rounded text-[11px] font-semibold border border-[#2957A4]/20">
                                {act.reportDetails || 'Reports 2025'}
                              </span>
                            </td>
                            <td className={`${py} text-center`}>
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                act.status === 'Completed'
                                  ? 'bg-[#ECFDF3] text-[#067647] border border-[#067647]/25'
                                  : 'bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70'
                              }`}>
                                {act.status}
                              </span>
                            </td>
                            <td className={`${py} text-right space-x-1`}>
                              <button
                                type="button"
                                aria-label={`Edit ${act.title}`}
                                onClick={() => {
                                  setEditingActivity(act);
                                  setFormData({
                                    ...act,
                                    academicYear: normalizeAcademicYear(act.academicYear) || act.academicYear,
                                    department: normalizeDepartmentName(act.department)
                                  });
                                  setIsAddModalOpen(true);
                                }}
                                className="p-1.5 text-[#475569] hover:text-[#2957A4] hover:bg-[#EEF3FB] rounded-md transition-colors"
                                title="Edit Record"
                              >
                                <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${act.title}`}
                                onClick={() => handleDelete(act.id)}
                                className="p-1.5 text-[#475569] hover:text-[#B42318] hover:bg-[#FEF2F2] rounded-md transition-colors"
                                title="Delete Record"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* TAB 3: PENDING REPORTS TRACKER */}
          {activeTab === 'pending' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-500 text-white rounded-lg">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-amber-900 text-sm">Pending Activity Reports Action Center</h3>
                    <p className="text-xs text-amber-700">Track and upload missing activity reports across all 7 departments.</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingActivities.length === 0 ? (
                  <div className="col-span-2 bg-white p-8 rounded-xl text-center text-gray-400 border border-gray-200">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                    <p className="font-bold text-gray-700">All Departmental Activity Reports Up To Date!</p>
                    <p className="text-xs text-gray-400">No pending report submissions required at this time.</p>
                  </div>
                ) : (
                  pendingActivities.map(p => (
                    <Card key={p.id} className="bg-white border border-amber-200 shadow-sm hover:shadow-md transition-all">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-100">
                              {p.department}
                            </span>
                            <h4 className="font-bold text-gray-900 text-sm mt-1">{p.title}</h4>
                            <p className="text-xs text-gray-500 mt-0.5">{p.activityCategory}</p>
                          </div>
                          <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            Pending Report
                          </span>
                        </div>

                        {p.pendingNotes && (
                          <div className="bg-red-50 text-red-800 text-xs p-2 rounded border border-red-100 flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
                            <span>Required: {p.pendingNotes}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                          <span className="text-gray-500 font-medium">Academic Year: {normalizeAcademicYear(p.academicYear) || p.academicYear}</span>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingActivity(p);
                                setFormData({
                                  ...p,
                                  academicYear: normalizeAcademicYear(p.academicYear) || p.academicYear,
                                  department: normalizeDepartmentName(p.department),
                                  status: 'Completed'
                                });
                                setIsAddModalOpen(true);
                              }}
                              className="text-xs h-7 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            >
                              <CheckCircle2 className="w-3 h-3 mr-1" /> Mark Completed
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          )}

        {/* CELL DETAILS MODAL */}
      {selectedCellData && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 relative shadow-2xl">
            <button
              onClick={() => setSelectedCellData(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 p-1 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 uppercase">
                {selectedCellData.dept}
              </span>
              <h3 className="text-base font-bold text-gray-900 mt-1">{selectedCellData.cat}</h3>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {selectedCellData.items.length === 0 ? (
                <div className="text-center py-6 text-gray-400 text-xs italic">
                  No event records uploaded for this category yet.
                </div>
              ) : (
                selectedCellData.items.map(item => (
                  <div key={item.id} className="bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 font-bold text-gray-900">
                      <span>{item.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {item.academicYear && (
                          <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] px-1.5 py-0.5 rounded font-semibold">
                            AY {normalizeAcademicYear(item.academicYear) || item.academicYear}
                          </span>
                        )}
                        <span className="bg-blue-100 text-blue-800 text-[9px] px-1.5 py-0.5 rounded">
                          {item.reportDetails}
                        </span>
                      </div>
                    </div>
                    {item.eventDate && <p className="text-gray-500">Date: {item.eventDate}</p>}
                    {item.resourcePersons && <p className="text-gray-500">Guests: {item.resourcePersons}</p>}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                size="sm"
                onClick={() => setSelectedCellData(null)}
                className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT ACTIVITY MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="dept-act-modal-title">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 space-y-4 relative max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E2E8F0]">
            <button
              type="button"
              aria-label="Close activity dialog"
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 text-[#475569] hover:text-[#201E1E] p-1 rounded-full"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <h2 id="dept-act-modal-title" className="text-base font-semibold text-[#201E1E] flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#2957A4]" aria-hidden="true" />
              {editingActivity ? 'Edit Departmental Activity Record' : 'Add New Departmental Activity'}
            </h2>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Academic Year *</label>
                  <select
                    value={normalizeAcademicYear(formData.academicYear) || '2025-2026'}
                    onChange={e => setFormData({ ...formData, academicYear: e.target.value })}
                    className="w-full border border-gray-300 rounded p-2 bg-white"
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

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Department *</label>
                  <select
                    value={formData.department || DEPARTMENTS[0]}
                    onChange={e => setFormData({ ...formData, department: e.target.value })}
                    className="w-full border border-gray-300 rounded p-2 bg-white font-medium"
                  >
                    {DEPARTMENTS.map((d, i) => (
                      <option key={i} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Activity Category *</label>
                <select
                  value={formData.activityCategory || ACTIVITY_CATEGORIES[0]}
                  onChange={e => setFormData({ ...formData, activityCategory: e.target.value })}
                  className="w-full border border-gray-300 rounded p-2 bg-white"
                >
                  {ACTIVITY_CATEGORIES.map((c, i) => (
                    <option key={i} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Event Title / Description *</label>
                <Input
                  value={formData.title || ''}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                  required
                  placeholder="e.g. FDP on AI & Deep Learning Applications"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Report Details Badge text</label>
                  <Input
                    value={formData.reportDetails || ''}
                    onChange={e => setFormData({ ...formData, reportDetails: e.target.value })}
                    placeholder="e.g. Reports 2025, 2 MoUs 2025"
                    className="text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Status</label>
                  <select
                    value={formData.status || 'Completed'}
                    onChange={e => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full border border-gray-300 rounded p-2 bg-white font-semibold text-emerald-800"
                  >
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending Report</option>
                    <option value="In Progress">In Progress</option>
                  </select>
                </div>
              </div>

              {formData.status === 'Pending' && (
                <div>
                  <label className="block font-semibold text-red-700 mb-1">Pending Report Details / Action Notes</label>
                  <Input
                    value={formData.pendingNotes || ''}
                    onChange={e => setFormData({ ...formData, pendingNotes: e.target.value })}
                    placeholder="e.g. Extension Activity - Reports 2026"
                    className="text-xs border-red-300"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs font-semibold"
                >
                  {editingActivity ? 'Save Changes' : 'Create Activity'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BULK UPLOAD DIALOG */}
      <BulkUploadDialog
        isOpen={isBulkUploadOpen}
        onClose={() => setIsBulkUploadOpen(false)}
        token={user?.token || ''}
        onSuccess={() => {
          fetchActivities();
          setIsBulkUploadOpen(false);
        }}
        uploadType="departmental-activities"
      />
    </div>
  );

  if (hideSidebar) {
    return <div className="p-4 sm:p-6 lg:p-8 w-full max-w-7xl mx-auto space-y-6">{pageContent}</div>;
  }

  return (
    <AppShell currentPage={currentPage} onNavigate={onNavigate || (() => {})}>
      {pageContent}
    </AppShell>
  );
}

export default DepartmentalActivitiesPage;
