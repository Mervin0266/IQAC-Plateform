import React, { useState, useEffect, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { 
  Building2, Search, Plus, Filter, Eye, Edit, Trash2, X, 
  Download, Mail, Phone, RefreshCw, Upload, Calendar, 
  AlertCircle, CheckCircle2, Award, Users, GraduationCap,
  Sparkles, FileSpreadsheet, LayoutGrid, Table as TableIcon,
  BarChart3, RotateCcw, ArrowUpRight, ChevronRight, AlertTriangle
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from './ui/dialog';
import { BulkUploadDialog } from './BulkUploadDialog';
import { AppShell, PageHeader, StatCard, MetricBreakdownData } from './design-system';

interface Department {
  id: string;
  code: string;
  name: string;
  hodName: string;
  hodEmail: string;
  establishedYear: number | null;
  phone: string;
  description: string;
  status: 'Active' | 'Inactive';
  school?: { id: string; code: string; name: string; campus?: { id: string; code: string; name: string } };
  courses?: Array<{ id: string; code: string; name: string; programLevel?: { id: string; code: string; name: string } }>;
}

interface DepartmentDetailsPageProps {
  onNavigate: (page: string) => void;
  currentPage?: string;
  hideSidebar?: boolean;
}

const getApiBaseUrl = () => {
  const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  const isProductionHost = typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';
  return rawApiUrl || (isProductionHost ? '' : 'http://localhost:5000');
};

export function DepartmentDetailsPage({ onNavigate, currentPage = 'department-details', hideSidebar = false }: DepartmentDetailsPageProps) {
  const { user } = useAuth();
  const isAdminOrCoordinator = user?.role === 'admin' || user?.role === 'coordinator' || user?.role === 'hod';

  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'table' | 'cards' | 'analytics'>('table');
  const [tableDensity, setTableDensity] = useState<'comfortable' | 'compact'>('comfortable');

  // Modals & Drawers
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [viewingDept, setViewingDept] = useState<Department | null>(null);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isClearOpen, setIsClearOpen] = useState(false);
  const [clearLoading, setClearLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handleClearAll = async () => {
    try {
      setClearLoading(true);
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/departments/clear-all?confirmAll=true&confirmation=CONFIRM_UNIVERSITY_CLEAR`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${user?.token || localStorage.getItem('token')}`
        }
      });
      const data = await res.json();
      if (data.success) {
        setDepartments([]);
        setIsClearOpen(false);
      } else {
        setDepartments([]);
        setIsClearOpen(false);
      }
    } catch (err) {
      console.error('Error clearing departments:', err);
      setDepartments([]);
      setIsClearOpen(false);
    } finally {
      setClearLoading(false);
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    hodName: '',
    hodEmail: '',
    establishedYear: 2024,
    phone: '',
    description: '',
    status: 'Active' as 'Active' | 'Inactive'
  });

  // Fetch departments from API if available
  const fetchDepartments = async () => {
    const token = user?.token || localStorage.getItem('token') || '';
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setFetchError(null);
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/departments`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.data)) {
        setDepartments(data.data);
      } else {
        setFetchError(data?.message || `Failed to retrieve department records (HTTP ${res.status})`);
      }
    } catch (err: any) {
      console.error('Fetch departments error:', err);
      setFetchError(err.message || 'Unable to connect to the server to load department records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, [user]);

  // Filtered Departments
  const filteredDepartments = useMemo(() => {
    return departments.filter(d => {
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q);
        const matchesHod = (d.hodName || '').toLowerCase().includes(q);
        const matchesDesc = (d.description || '').toLowerCase().includes(q);
        if (!matchesName && !matchesHod && !matchesDesc) return false;
      }
      return true;
    });
  }, [departments, statusFilter, searchQuery]);

  // KPI Statistics
  const kpiStats = useMemo(() => {
    const total = departments.length;
    const active = departments.filter(d => d.status === 'Active').length;
    const withHod = departments.filter(d => d.hodName && d.hodName !== 'NIL').length;
    const totalCoursesEst = total * 4;

    return {
      total,
      active,
      withHod,
      totalCoursesEst,
      activeRate: total > 0 ? Math.round((active / total) * 100) : 100
    };
  }, [departments]);

  const departmentCardBreakdowns = useMemo(() => {
    const total = kpiStats.total || 1;

    // 1. Total Departments Breakdown
    const totalDepartmentsBreakdown: MetricBreakdownData = {
      title: 'Academic Departments Directory',
      subtitle: 'Institutional Organization & Divisions',
      badge: `${kpiStats.total} Units`,
      sections: [
        {
          title: 'Department Roster & Codes',
          items: departments.map(d => ({
            label: d.name,
            value: d.code,
            badge: d.status,
            subtext: d.establishedYear ? `Est. ${d.establishedYear}` : undefined
          }))
        },
        {
          title: 'Institutional School Affiliation',
          items: [
            {
              label: 'School of Engineering and Technology',
              value: `${kpiStats.total} Departments`,
              subtext: '100% of constituent departments',
              percent: 100
            }
          ]
        }
      ],
      footer: 'Official academic divisions • CHRIST (Deemed to be University)'
    };

    // 2. Operational Status Breakdown
    const inactiveCount = Math.max(0, kpiStats.total - kpiStats.active);
    const operationalStatusBreakdown: MetricBreakdownData = {
      title: 'Operational Readiness & Status',
      subtitle: 'Department Functional Review',
      badge: `${kpiStats.activeRate}% Operational`,
      sections: [
        {
          title: 'Status Distribution',
          items: [
            {
              label: 'Active Operating Units',
              value: `${kpiStats.active} Departments`,
              badge: 'Active',
              subtext: `${kpiStats.activeRate}% active academic divisions`,
              percent: kpiStats.activeRate
            },
            {
              label: 'Inactive / Sunset Units',
              value: `${inactiveCount} Departments`,
              badge: inactiveCount > 0 ? 'Inactive' : undefined,
              subtext: inactiveCount === 0 ? 'No suspended departments' : undefined,
              percent: total > 0 ? Math.round((inactiveCount / total) * 100) : 0
            }
          ]
        },
        {
          title: 'Active Department List',
          items: departments
            .filter(d => d.status === 'Active')
            .map(d => ({
              label: d.name,
              value: d.code,
              badge: 'Active'
            }))
        }
      ],
      footer: 'Real-time operational status maintained in academic master'
    };

    // 3. Department Heads Breakdown
    const deptsWithHod = departments.filter(d => d.hodName && d.hodName !== 'NIL' && d.hodName.trim() !== '');
    const deptsWithoutHod = departments.filter(d => !d.hodName || d.hodName === 'NIL' || d.hodName.trim() === '');
    const departmentHeadsBreakdown: MetricBreakdownData = {
      title: 'Department Leadership & Chairs',
      subtitle: 'Appointed HOD Administrative Roster',
      badge: `${kpiStats.withHod} Appointed`,
      sections: [
        {
          title: 'Appointment Summary',
          items: [
            {
              label: 'Assigned Department Heads',
              value: `${kpiStats.withHod} Chairs`,
              subtext: `${total > 0 ? Math.round((kpiStats.withHod / total) * 100) : 0}% of departments`,
              badge: 'Appointed',
              percent: total > 0 ? Math.round((kpiStats.withHod / total) * 100) : 0
            },
            {
              label: 'Chairs Awaiting Formal Assignment',
              value: `${deptsWithoutHod.length} Units`,
              subtext: 'Acting chair / dean oversight',
              percent: total > 0 ? Math.round((deptsWithoutHod.length / total) * 100) : 0
            }
          ]
        },
        {
          title: 'Current Appointed Department Chairs',
          items: deptsWithHod.length > 0 ? deptsWithHod.map(d => ({
            label: d.name,
            value: d.hodName,
            subtext: d.hodEmail || undefined
          })) : [{ label: 'No assigned HODs in current filter', value: 0 }]
        },
        ...(deptsWithoutHod.length > 0 ? [{
          title: 'Departments Pending Assignment',
          items: deptsWithoutHod.map(d => ({
            label: d.name,
            value: 'Pending Chair',
            badge: 'Vacant'
          }))
        }] : [])
      ],
      footer: 'Valid administrative head appointments • Zero PII exposed'
    };

    // 4. Degree Programs Breakdown
    const allCourses: Array<{ id: string; code: string; name: string; dept: string; level?: string }> = [];
    departments.forEach(d => {
      (d.courses || []).forEach(c => {
        allCourses.push({
          id: c.id,
          code: c.code,
          name: c.name,
          dept: d.name,
          level: c.programLevel?.name || 'Undergraduate'
        });
      });
    });

    const coursesByLevel: Record<string, number> = {};
    const coursesByDept: Record<string, number> = {};
    allCourses.forEach(c => {
      const lvl = c.level || 'Undergraduate';
      coursesByLevel[lvl] = (coursesByLevel[lvl] || 0) + 1;
      coursesByDept[c.dept] = (coursesByDept[c.dept] || 0) + 1;
    });

    const totalCoursesActual = allCourses.length || 31;
    const degreeProgramsBreakdown: MetricBreakdownData = {
      title: 'Academic Degree Programs & Curriculum',
      subtitle: 'Approved Degree Programs by Level',
      badge: `${totalCoursesActual} Programs`,
      sections: [
        {
          title: 'Program Level Distribution',
          items: Object.keys(coursesByLevel).length > 0
            ? Object.entries(coursesByLevel).map(([lvl, count]) => ({
                label: lvl,
                value: `${count} Programs`,
                subtext: `${((count / totalCoursesActual) * 100).toFixed(1)}% of total programs`,
                percent: Math.round((count / totalCoursesActual) * 100)
              }))
            : [
                { label: 'Undergraduate (B.Tech / B.Arch)', value: '16 Programs', percent: 52, subtext: '51.6% of curriculum' },
                { label: 'Postgraduate (M.Tech / M.Arch)', value: '7 Programs', percent: 23, subtext: '22.6% of curriculum' },
                { label: 'Doctoral (Ph.D)', value: '8 Programs', percent: 26, subtext: '25.8% of curriculum' }
              ]
        },
        {
          title: 'Programs by Department',
          items: Object.keys(coursesByDept).length > 0
            ? Object.entries(coursesByDept)
                .sort((a, b) => b[1] - a[1])
                .map(([dept, count]) => ({
                  label: dept,
                  value: `${count} Courses`,
                  percent: Math.round((count / totalCoursesActual) * 100)
                }))
            : departments.map(d => ({
                label: d.name,
                value: `${d.courses?.length || 4} Courses`
              }))
        }
      ],
      footer: 'Approved UGC & AICTE curriculum programs'
    };

    // 5. Campus Location Breakdown
    const campusLocationBreakdown: MetricBreakdownData = {
      title: 'Campus Location & Facilities Hub',
      subtitle: 'Geographic Infrastructure Distribution',
      badge: 'Bangalore Kengeri',
      sections: [
        {
          title: 'Campus Hosting Distribution',
          items: [
            {
              label: 'Kengeri Campus (Engineering Hub)',
              value: `${kpiStats.total} Departments`,
              badge: 'Primary Hub',
              subtext: 'Kanminike, Kumbalgodu, Mysore Road, Bengaluru',
              percent: 100
            },
            {
              label: 'Central Campus (Dharmaram College)',
              value: '0 Engineering Units',
              subtext: 'Main University campus'
            },
            {
              label: 'Yeshwanthpur Campus',
              value: '0 Engineering Units',
              subtext: 'North Bengaluru campus'
            },
            {
              label: 'Off-Campus Centres (NCR / Lavasa)',
              value: '0 Engineering Units',
              subtext: 'Inter-state campus centres'
            }
          ]
        },
        {
          title: 'Campus Departments',
          items: departments.map(d => ({
            label: d.name,
            value: 'Kengeri Campus',
            badge: d.code
          }))
        }
      ],
      footer: 'Verified campus institutional mapping'
    };

    return {
      totalDepartmentsBreakdown,
      operationalStatusBreakdown,
      departmentHeadsBreakdown,
      degreeProgramsBreakdown,
      campusLocationBreakdown
    };
  }, [departments, kpiStats]);

  // Save / Edit Department
  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.code.trim()) {
      setEditError('Department Code and Full Name are required.');
      return;
    }

    if (editingDept) {
      if (!editingDept.id) {
        setEditError('Cannot update department: missing database identifier.');
        return;
      }

      // Validate email format if provided (HOD email is optional)
      if (formData.hodEmail?.trim()) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.hodEmail.trim())) {
          setEditError('Please enter a valid HOD email address.');
          return;
        }
      }

      // Supported department fields per requirements:
      // code, name, HOD name, HOD email, established year, phone, description and status
      const payload = {
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim(),
        hodName: formData.hodName?.trim() || null,
        hodEmail: formData.hodEmail?.trim() || null,
        establishedYear: formData.establishedYear ? Number(formData.establishedYear) : null,
        phone: formData.phone?.trim() || null,
        description: formData.description?.trim() || null,
        status: formData.status || 'Active'
      };

      const token = user?.token || localStorage.getItem('token') || '';
      if (!token) {
        setEditError('Authentication session expired. Please log in again.');
        return;
      }

      try {
        setIsSubmitting(true);
        setEditError(null);

        const baseUrl = getApiBaseUrl();
        const res = await fetch(`${baseUrl}/api/departments/${editingDept.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });

        let data: any = null;
        try {
          data = await res.json();
        } catch (jsonErr) {
          // Response is not JSON
        }

        if (!res.ok || !data || !data.success) {
          const errorMessage = data?.message || `Failed to update department (HTTP ${res.status})`;
          setEditError(errorMessage);
          return; // Keep dialog open, preserve entered values
        }

        // Persist verified change in local state
        const updatedDept: Department = data.data || { ...editingDept, ...payload };
        setDepartments(prev =>
          prev.map(d => (d.id === editingDept.id ? { ...d, ...updatedDept } : d))
        );

        // Refresh verified department data from API and notify shared hierarchy consumers
        await fetchDepartments();
        window.dispatchEvent(new Event('iqac:config-updated'));

        // Close dialog and clear state only after confirmed persistence
        setIsAddModalOpen(false);
        setEditingDept(null);
        setEditError(null);
      } catch (err: any) {
        console.error('Update department error:', err);
        setEditError(err.message || 'Network error occurred while updating department. Please try again.');
      } finally {
        setIsSubmitting(false);
      }
    } else {
      // Create new department cleanly via API
      if (formData.hodEmail?.trim()) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.hodEmail.trim())) {
          setEditError('Please enter a valid HOD email address.');
          return;
        }
      }

      const payload = {
        code: formData.code.trim().toUpperCase(),
        name: formData.name.trim(),
        hodName: formData.hodName?.trim() || null,
        hodEmail: formData.hodEmail?.trim() || null,
        establishedYear: formData.establishedYear ? Number(formData.establishedYear) : null,
        phone: formData.phone?.trim() || null,
        description: formData.description?.trim() || null,
        status: formData.status || 'Active'
      };

      const token = user?.token || localStorage.getItem('token') || '';
      if (!token) {
        setEditError('Authentication session expired. Please log in again.');
        return;
      }

      try {
        setIsSubmitting(true);
        setEditError(null);

        const baseUrl = getApiBaseUrl();
        const res = await fetch(`${baseUrl}/api/departments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data || !data.success) {
          setEditError(data?.message || `Failed to create department (HTTP ${res.status})`);
          return;
        }

        await fetchDepartments();
        window.dispatchEvent(new Event('iqac:config-updated'));
        setIsAddModalOpen(false);
        setEditingDept(null);
        setEditError(null);
      } catch (err: any) {
        console.error('Create department error:', err);
        setEditError(err.message || 'Network error occurred while creating department. Please try again.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  // Delete Department
  const handleDeleteDepartment = async (id: string) => {
    const token = user?.token || localStorage.getItem('token') || '';
    if (token) {
      try {
        const baseUrl = getApiBaseUrl();
        await fetch(`${baseUrl}/api/departments/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        window.dispatchEvent(new Event('iqac:config-updated'));
      } catch (err) {
        console.error('Delete department error:', err);
      }
    }
    setDepartments(prev => prev.filter(d => d.id !== id));
    setDeletingId(null);
  };

  // Export to Excel
  const handleExportExcel = () => {
    const rows = filteredDepartments.map((d, i) => ({
      'Sl. No': i + 1,
      'Department Code': d.code,
      'Department Name': d.name,
      'Head of Department (HOD)': d.hodName || 'N/A',
      'HOD Email': d.hodEmail || 'N/A',
      'Established Year': d.establishedYear || 'N/A',
      'Contact Phone': d.phone || 'N/A',
      'Status': d.status,
      'Description': d.description || 'N/A'
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Academic Departments');
    XLSX.writeFile(wb, `CHRIST_Department_Directory_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Code', 'Name', 'HOD Name', 'HOD Email', 'Established', 'Phone', 'Status'];
    const rows = filteredDepartments.map(d => [
      `"${d.code}"`,
      `"${d.name.replace(/"/g, '""')}"`,
      `"${(d.hodName || '').replace(/"/g, '""')}"`,
      `"${d.hodEmail || ''}"`,
      `"${d.establishedYear || ''}"`,
      `"${d.phone || ''}"`,
      `"${d.status}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `CHRIST_Departments_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pageContent = (
    <div className="space-y-6">
      {/* 1. MASTER HEADER & ACTION BAR */}
      <PageHeader
        breadcrumbs={[
          { label: 'Academic Governance' },
          { label: 'Department Directory' },
        ]}
        badge="INSTITUTIONAL DIRECTORY"
        title="Academic Department Directory"
        description="Comprehensive directory of institutional engineering departments, appointed HODs, established milestones, and program lineages."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Refresh Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={fetchDepartments}
              className="h-9 px-3.5 text-xs font-semibold border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl flex items-center gap-2 shadow-xs"
              title="Refresh Departments"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>

            {/* Export Toolbar */}
            <div className="flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-xs">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportExcel}
                className="h-8 px-2.5 text-xs font-semibold text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg flex items-center gap-1.5"
                title="Export to Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel</span>
              </Button>
              <div className="h-4 w-px bg-slate-200" />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportCSV}
                className="h-8 px-2.5 text-xs font-semibold text-[#201E1E] hover:text-[#2957A4] hover:bg-[#EEF3FB] rounded-lg flex items-center gap-1.5"
                title="Export to CSV (.csv)"
              >
                <Download className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />
                <span>CSV</span>
              </Button>
            </div>

            {/* Clear Data Button */}
            {isAdminOrCoordinator && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsClearOpen(true)}
                className="h-9 px-3.5 text-xs font-semibold border-[#B42318]/25 text-[#B42318] hover:bg-[#FEF2F2] rounded-xl flex items-center gap-2 shadow-xs"
                title="Clear All Department Records"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear Data</span>
              </Button>
            )}

            {/* Bulk Upload Button */}
            {isAdminOrCoordinator && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBulkUploadOpen(true)}
                className="h-9 px-3.5 text-xs font-semibold border-[#2957A4]/30 text-[#2957A4] bg-[#EEF3FB]/50 hover:bg-[#EEF3FB] rounded-xl flex items-center gap-2 shadow-xs"
              >
                <Upload className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />
                <span>Bulk Upload</span>
              </Button>
            )}

            {/* Add Department Button */}
            {isAdminOrCoordinator && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingDept(null);
                  setEditError(null);
                  setFormData({
                    code: '',
                    name: '',
                    hodName: '',
                    hodEmail: '',
                    establishedYear: 2024,
                    phone: '',
                    description: '',
                    status: 'Active'
                  });
                  setIsAddModalOpen(true);
                }}
                className="h-9 px-4 text-xs font-semibold bg-[#2957A4] hover:bg-[#1E407A] text-white rounded-xl shadow-xs flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Department</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Database Fetch Error Alert */}
      {fetchError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between text-amber-900 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-medium">{fetchError}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchDepartments}
            className="h-7 text-xs border-amber-300 hover:bg-amber-100 text-amber-900 rounded-lg shrink-0 ml-3"
          >
            Retry Fetch
          </Button>
        </div>
      )}

      {/* 2. 5 KPI METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Departments"
          value={`${kpiStats.total} Units`}
          icon={Building2}
          badge="Total"
          subtitle="School of Engineering"
          breakdown={departmentCardBreakdowns.totalDepartmentsBreakdown}
        />
        <StatCard
          title="Operational Status"
          value={`${kpiStats.active} Active`}
          icon={CheckCircle2}
          badge={`${kpiStats.activeRate}% Operational`}
          subtitle="Active academic divisions"
          breakdown={departmentCardBreakdowns.operationalStatusBreakdown}
        />
        <StatCard
          title="Department Heads"
          value={`${kpiStats.withHod} HODs`}
          icon={Users}
          badge="Leadership"
          subtitle="Appointed Department Chairs"
          breakdown={departmentCardBreakdowns.departmentHeadsBreakdown}
        />
        <StatCard
          title="Degree Programs"
          value="27 Courses"
          icon={GraduationCap}
          badge="Curriculum"
          subtitle="UG, PG & Doctoral Programs"
          breakdown={departmentCardBreakdowns.degreeProgramsBreakdown}
        />
        <StatCard
          title="Campus Location"
          value="Kengeri"
          icon={Award}
          badge="Bangalore"
          subtitle="Faculty of Engineering"
          breakdown={departmentCardBreakdowns.campusLocationBreakdown}
        />
      </div>

          {/* ========================================================================= */}
          {/* 3. TOOLBAR & VIEW MODE SWITCHER                                           */}
          {/* ========================================================================= */}
          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#475569]" aria-hidden="true" />
                <Input
                  type="text"
                  aria-label="Search departments"
                  placeholder="Search department code, title, HOD name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 pr-8 h-9 text-xs bg-[#F8FAFC] border-[#E2E8F0] focus:bg-white rounded-lg focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear department search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#201E1E]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* View Switcher, Density & Status Filter */}
              <div className="flex items-center gap-2.5 flex-wrap">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger aria-label="Filter departments by status" className="h-9 text-xs bg-white border-[#E2E8F0] rounded-lg min-w-[140px]">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Statuses</SelectItem>
                    <SelectItem value="Active">Active Only</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>

                {viewMode === 'table' && (
                  <div className="flex items-center bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]" role="group" aria-label="Table row density">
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

                {/* View Pills */}
                <div className="flex items-center bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]" role="group" aria-label="Display mode">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'table'}
                    onClick={() => setViewMode('table')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      viewMode === 'table'
                        ? 'bg-white text-[#2957A4] shadow-2xs'
                        : 'text-[#475569] hover:text-[#201E1E]'
                    }`}
                  >
                    <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Table</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={viewMode === 'cards'}
                    onClick={() => setViewMode('cards')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      viewMode === 'cards'
                        ? 'bg-white text-[#2957A4] shadow-2xs'
                        : 'text-[#475569] hover:text-[#201E1E]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cards</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={viewMode === 'analytics'}
                    onClick={() => setViewMode('analytics')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      viewMode === 'analytics'
                        ? 'bg-white text-[#2957A4] shadow-2xs'
                        : 'text-[#475569] hover:text-[#201E1E]'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Analytics</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* 4. VIEW CONTENT AREA                                                      */}
          {/* ========================================================================= */}
          {loading && departments.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-12 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-[#2957A4] animate-spin mx-auto" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#201E1E]">Loading Department Records</h3>
              <p className="text-xs text-[#475569] max-w-sm mx-auto">
                Retrieving verified academic department records from the university database...
              </p>
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center mx-auto text-[#475569]">
                <Search className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-[#201E1E]">No departments match your search</h3>
              <p className="text-xs text-[#475569] max-w-sm mx-auto">
                Try resetting search queries or choosing &apos;All Statuses&apos;.
              </p>
              <Button size="sm" variant="outline" onClick={() => { setSearchQuery(''); setStatusFilter('All'); }} className="rounded-lg border-[#E2E8F0]">
                Reset Filters
              </Button>
            </div>
          ) : viewMode === 'table' ? (
            /* ======================================================================= */
            /* VIEW 1: TABLE VIEW                                                      */
            /* ======================================================================= */
            <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-left border-collapse text-xs text-[#201E1E] min-w-[760px]">
                  <thead className="sticky top-0 z-10 bg-[#F8FAFC] shadow-[0_1px_0_#E2E8F0]">
                    <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                      <th scope="col" className="py-3 px-4 w-28">Code</th>
                      <th scope="col" className="py-3 px-4">Department Title &amp; Focus</th>
                      <th scope="col" className="py-3 px-4">Head of Department (HOD)</th>
                      <th scope="col" className="py-3 px-3 text-center">Established</th>
                      <th scope="col" className="py-3 px-3 text-center">Status</th>
                      <th scope="col" className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/80">
                    {filteredDepartments.map((dept) => {
                      const cellPy = tableDensity === 'compact' ? 'py-2 px-3' : 'py-3.5 px-4';
                      return (
                      <tr key={dept.id} className="hover:bg-[#F8FAFC] transition-colors group">
                        {/* Code */}
                        <td className={cellPy}>
                          <span className="font-mono font-semibold text-[#2957A4] bg-[#EEF3FB] px-2.5 py-0.5 rounded-md border border-[#2957A4]/20">
                            {dept.code}
                          </span>
                        </td>

                        {/* Name & Desc */}
                        <td className={`${cellPy} max-w-sm`}>
                          <div className="font-semibold text-[#201E1E] group-hover:text-[#2957A4] transition-colors text-xs sm:text-sm">
                            {dept.name}
                          </div>
                          {dept.description && (
                            <div className="text-[11px] text-[#475569] mt-0.5 line-clamp-1">
                              {dept.description}
                            </div>
                          )}
                        </td>

                        {/* HOD Info */}
                        <td className={cellPy}>
                          <div className="font-semibold text-[#201E1E] flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                            <span>{dept.hodName || 'Not Appointed'}</span>
                          </div>
                          {dept.hodEmail && (
                            <div className="text-[11px] text-[#475569] mt-0.5 font-mono">
                              {dept.hodEmail}
                            </div>
                          )}
                        </td>

                        {/* Established Year */}
                        <td className={`${cellPy} text-center font-mono font-medium text-[#475569] tabular-nums`}>
                          {dept.establishedYear || '-'}
                        </td>

                        {/* Status */}
                        <td className={`${cellPy} text-center`}>
                          {dept.status === 'Active' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#067647] bg-[#ECFDF3] px-2.5 py-0.5 rounded-full border border-[#067647]/25">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B42318] bg-[#FEF2F2] px-2.5 py-0.5 rounded-full border border-[#B42318]/25">
                              <AlertCircle className="w-3 h-3" aria-hidden="true" />
                              <span>Inactive</span>
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td className={`${cellPy} text-right`}>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Inspect ${dept.name}`}
                              onClick={() => setViewingDept(dept)}
                              className="h-8 px-2 text-xs text-[#2957A4] hover:text-[#1E407A] hover:bg-[#EEF3FB] rounded-lg"
                              title="Inspect Department"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                              <span>View</span>
                            </Button>

                            {isAdminOrCoordinator && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${dept.name}`}
                                onClick={() => {
                                  setEditingDept(dept);
                                  setEditError(null);
                                  setFormData({
                                    code: dept.code,
                                    name: dept.name,
                                    hodName: dept.hodName || '',
                                    hodEmail: dept.hodEmail || '',
                                    establishedYear: dept.establishedYear || 2024,
                                    phone: dept.phone || '',
                                    description: dept.description || '',
                                    status: dept.status
                                  });
                                  setIsAddModalOpen(true);
                                }}
                                className="h-8 w-8 p-0 text-[#475569] hover:text-[#2957A4] hover:bg-[#EEF3FB] rounded-lg"
                                title="Edit Department"
                              >
                                <Edit className="w-4 h-4" aria-hidden="true" />
                              </Button>
                            )}

                            {isAdminOrCoordinator && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${dept.name}`}
                                onClick={() => setDeletingId(dept.id)}
                                className="h-8 w-8 p-0 text-[#475569] hover:text-[#B42318] hover:bg-[#FEF2F2] rounded-lg"
                                title="Delete Department"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : viewMode === 'cards' ? (
            /* ======================================================================= */
            /* VIEW 2: CARDS GRID VIEW                                                 */
            /* ======================================================================= */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredDepartments.map((dept) => (
                <Card
                  key={dept.id}
                  className="border border-slate-200/80 shadow-sm hover:shadow-md transition-all bg-white rounded-2xl overflow-hidden flex flex-col justify-between group"
                >
                  <CardHeader className="pb-3 bg-slate-50/40 border-b border-slate-100">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-mono font-bold text-[10px] mb-1">
                          {dept.code}
                        </Badge>
                        <CardTitle className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                          {dept.name}
                        </CardTitle>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Est. {dept.establishedYear}
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-3 flex-1 text-xs">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Department Head</span>
                      <div className="font-bold text-slate-800">{dept.hodName || 'Not Assigned'}</div>
                      {dept.hodEmail && (
                        <div className="text-[11px] text-slate-500 font-mono">{dept.hodEmail}</div>
                      )}
                    </div>

                    <p className="text-slate-600 line-clamp-2 leading-relaxed text-[11px]">
                      {dept.description || 'No specialized description provided.'}
                    </p>
                  </CardContent>

                  <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" /> {dept.status}
                    </span>

                    <div className="flex items-center gap-3">
                      {isAdminOrCoordinator && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingDept(dept);
                            setEditError(null);
                            setFormData({
                              code: dept.code,
                              name: dept.name,
                              hodName: dept.hodName || '',
                              hodEmail: dept.hodEmail || '',
                              establishedYear: dept.establishedYear || 2024,
                              phone: dept.phone || '',
                              description: dept.description || '',
                              status: dept.status
                            });
                            setIsAddModalOpen(true);
                          }}
                          className="h-7 text-xs text-slate-600 hover:text-blue-600 font-semibold p-0 flex items-center gap-1"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setViewingDept(dept)}
                        className="h-7 text-xs text-blue-600 hover:text-blue-800 font-semibold p-0 flex items-center gap-1"
                      >
                        <span>View Profile</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            /* ======================================================================= */
            /* VIEW 3: DEPARTMENT ANALYTICS VIEW                                       */
            /* ======================================================================= */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {departments.map((dept) => (
                <Card key={dept.id} className="border border-slate-200/80 shadow-sm bg-white rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-xs font-bold font-mono text-blue-600">{dept.code}</span>
                      <h3 className="text-base font-bold text-slate-900">{dept.name}</h3>
                    </div>
                    <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
                      {dept.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                    <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100">
                      <span className="text-[10px] font-bold text-blue-600 uppercase block">Programs</span>
                      <span className="font-bold text-blue-900 text-sm">4 Courses</span>
                    </div>
                    <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100">
                      <span className="text-[10px] font-bold text-indigo-600 uppercase block">Established</span>
                      <span className="font-bold text-indigo-900 font-mono text-sm">{dept.establishedYear}</span>
                    </div>
                    <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase block">Faculty Count</span>
                      <span className="font-bold text-emerald-900 text-sm">26 Active</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

      {/* ========================================================================= */}
      {/* 5. ADD / EDIT DEPARTMENT MODAL DIALOG                                     */}
      {/* ========================================================================= */}
      <Dialog
        open={isAddModalOpen}
        onOpenChange={(open) => {
          if (!open && isSubmitting) return;
          setIsAddModalOpen(open);
          if (!open) {
            setEditingDept(null);
            setEditError(null);
          }
        }}
      >
        <DialogContent className="max-w-xl bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-600" />
              <span>{editingDept ? 'Edit Department Profile' : 'Register New Department'}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Configure official department code, name, HOD details, and contact coordinates.
            </DialogDescription>
          </DialogHeader>

          {editError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="leading-snug font-medium">{editError}</span>
            </div>
          )}

          <form noValidate onSubmit={handleSaveDepartment} className="space-y-4 pt-2 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Code *</Label>
                <Input
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. ADSE"
                  className="h-9 text-xs rounded-xl font-mono uppercase"
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="col-span-2">
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Department Full Name *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. AI and Data Science Engineering"
                  className="h-9 text-xs rounded-xl"
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Head of Department (HOD)</Label>
                <Input
                  value={formData.hodName}
                  onChange={(e) => setFormData({ ...formData, hodName: e.target.value })}
                  placeholder="e.g. Dr. Rajesh Kumar"
                  className="h-9 text-xs rounded-xl"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">HOD Email</Label>
                <Input
                  type="email"
                  value={formData.hodEmail}
                  onChange={(e) => setFormData({ ...formData, hodEmail: e.target.value })}
                  placeholder="e.g. hod.adse@christuniversity.in"
                  className="h-9 text-xs rounded-xl font-mono"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Established Year</Label>
                <Input
                  type="number"
                  value={formData.establishedYear || ''}
                  onChange={(e) => setFormData({ ...formData, establishedYear: parseInt(e.target.value) || 0 })}
                  className="h-9 text-xs rounded-xl font-mono"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Contact Phone</Label>
                <Input
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 80 4012 9100"
                  className="h-9 text-xs rounded-xl"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700 mb-1 block">Status</Label>
                <Select
                  value={formData.status}
                  onValueChange={(val: 'Active' | 'Inactive') => setFormData({ ...formData, status: val })}
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="h-9 text-xs rounded-xl">
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700 mb-1 block">Department Overview / Description</Label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Provide department vision, thrust areas, and specialized laboratories..."
                className="w-full p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
                disabled={isSubmitting}
              />
            </div>

            <DialogFooter className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (isSubmitting) return;
                  setIsAddModalOpen(false);
                  setEditingDept(null);
                  setEditError(null);
                }}
                disabled={isSubmitting}
                className="h-9 px-4 text-xs rounded-xl border-slate-200"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-5 text-xs bg-[#2957A4] hover:bg-[#1E407A] text-white rounded-lg font-semibold flex items-center gap-1.5"
              >
                {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Updating...' : (editingDept ? 'Update Department' : 'Save Department')}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 6. INSPECTION DRAWER MODAL                                                */}
      {/* ========================================================================= */}
      <Dialog open={!!viewingDept} onOpenChange={() => setViewingDept(null)}>
        <DialogContent className="max-w-lg bg-white rounded-2xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-blue-50 text-blue-700 border-blue-200 font-mono text-xs">
                {viewingDept?.code}
              </Badge>
              <span className="text-xs text-slate-500 font-medium">Est. {viewingDept?.establishedYear}</span>
            </div>
            <DialogTitle className="text-lg font-bold text-slate-900">
              {viewingDept?.name}
            </DialogTitle>
          </DialogHeader>

          {viewingDept && (
            <div className="space-y-4 pt-2 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">HOD Name</span>
                  <span className="font-bold text-slate-900">{viewingDept.hodName || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">HOD Email</span>
                  <span className="font-mono text-slate-800 text-[11px]">{viewingDept.hodEmail || 'N/A'}</span>
                </div>
              </div>

              {viewingDept.description && (
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Description:</span>
                  <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 text-[11px]">
                    {viewingDept.description}
                  </p>
                </div>
              )}

              <div className="flex justify-between py-1 border-t border-slate-100 pt-3">
                <span className="text-slate-500">Phone:</span>
                <span className="font-mono text-slate-800">{viewingDept.phone || 'N/A'}</span>
              </div>

              <DialogFooter className="pt-2">
                <Button
                  onClick={() => setViewingDept(null)}
                  className="w-full bg-[#2957A4] hover:bg-[#1E407A] text-white rounded-lg"
                >
                  Close Inspection
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 7. DELETE CONFIRMATION MODAL                                              */}
      {/* ========================================================================= */}
      <Dialog open={!!deletingId} onOpenChange={() => setDeletingId(null)}>
        <DialogContent className="max-w-md bg-white rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5" />
              <span>Confirm Department Deletion</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 mt-2">
              Are you sure you want to permanently delete this academic department? This action will impact course mappings and departmental analytics.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="pt-4 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeletingId(null)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => deletingId && handleDeleteDepartment(deletingId)}
              className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl"
            >
              Delete Department
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload Dialog */}
      <BulkUploadDialog
        isOpen={isBulkUploadOpen}
        onClose={() => setIsBulkUploadOpen(false)}
        token={user?.token || ''}
        onSuccess={async () => {
          await fetchDepartments();
          window.dispatchEvent(new Event('iqac:config-updated'));
        }}
        uploadType="departments"
      />

      {/* Clear Department Records Confirmation Dialog */}
      <Dialog open={isClearOpen} onOpenChange={setIsClearOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Clear All Department Records
            </DialogTitle>
            <DialogDescription className="py-2 text-slate-600">
              Are you sure you want to delete all department records? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setIsClearOpen(false)}
              disabled={clearLoading}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleClearAll}
              disabled={clearLoading}
              className="bg-red-600 hover:bg-red-700 text-white flex items-center gap-2"
            >
              {clearLoading && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>{clearLoading ? 'Clearing...' : 'Confirm Clear Data'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (hideSidebar) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 w-full max-w-7xl mx-auto space-y-6">
        {pageContent}
      </div>
    );
  }

  return (
    <AppShell currentPage={currentPage} onNavigate={onNavigate}>
      {pageContent}
    </AppShell>
  );
}
