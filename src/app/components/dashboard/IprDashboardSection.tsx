/**
 * IprDashboardSection — Institutional Intellectual Property Rights (Patents & Copyrights) Analytics
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Implements:
 * 1. Three views: IPR Overview, Patents Analytics, Copyrights Analytics.
 * 2. Dedicated Calendar Year filtering (independent from Academic Year).
 * 3. Multi-Department Comparison with deduplicated combined totals.
 * 4. Original vs Current Department attribution basis.
 * 5. Interactive Drill-Down modal for records inspection.
 * 6. High-contrast Recharts visualizations and StatCard KPI metrics.
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { StatCard } from '../design-system';
import {
  Award,
  BookOpen,
  FileText,
  TrendingUp,
  DollarSign,
  Building2,
  Users,
  CheckCircle2,
  Clock,
  ExternalLink,
  Search,
  Filter,
  Layers,
  ArrowRight,
  Info,
  Calendar,
  Sparkles,
  Scale
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';
import { Input } from '../ui/input';
import { useAuth } from '../../contexts/AuthContext';
import { useOptionalDashboardWorkspace } from '../../contexts/DashboardWorkspaceContext';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const IPR_COLORS = {
  primary: '#2957A4',
  purple: '#6D28D9',
  teal: '#0F766E',
  amber: '#B45309',
  gold: '#D2AE6D',
  green: '#047857',
  sky: '#0284C7',
  slate: '#475569'
};

const PIE_COLORS = ['#2957A4', '#6D28D9', '#0F766E', '#B45309', '#0284C7', '#475569', '#B42318'];

interface IprDashboardSectionProps {
  filterCampus?: string;
  filterSchool?: string;
  filterDepartment?: string;
  availableDepartments?: string[];
  onNavigate?: (page: string) => void;
}

export function IprDashboardSection({
  filterCampus = 'All',
  filterSchool = 'All',
  filterDepartment = 'All',
  availableDepartments = [],
  onNavigate
}: IprDashboardSectionProps) {
  const { user } = useAuth();
  const workspace = useOptionalDashboardWorkspace();

  // ── Section View State (synced to tab-local workspace memory when mounted in DashboardLayout) ──
  const [fallbackSubView, setFallbackSubView] = useState<'overview' | 'patents' | 'copyrights'>('overview');
  const [fallbackCalendarYear, setFallbackCalendarYear] = useState<string>('all');
  const [fallbackAttributionBasis, setFallbackAttributionBasis] = useState<'original' | 'current'>('original');
  const [fallbackCompareDepartments, setFallbackCompareDepartments] = useState<string[]>([]);
  const [fallbackIsCompareMode, setFallbackIsCompareMode] = useState<boolean>(false);

  const subView = workspace ? workspace.tabLocalFilters.ipr.subView : fallbackSubView;
  const setSubView = (v: 'overview' | 'patents' | 'copyrights') => {
    if (workspace) workspace.updateIprLocal({ subView: v });
    else setFallbackSubView(v);
  };

  const calendarYear = workspace ? workspace.tabLocalFilters.ipr.calendarYear : fallbackCalendarYear;
  const setCalendarYear = (v: string) => {
    if (workspace) workspace.updateIprLocal({ calendarYear: v });
    else setFallbackCalendarYear(v);
  };

  const attributionBasis = workspace ? workspace.tabLocalFilters.ipr.attributionBasis : fallbackAttributionBasis;
  const setAttributionBasis = (v: 'original' | 'current') => {
    if (workspace) workspace.updateIprLocal({ attributionBasis: v });
    else setFallbackAttributionBasis(v);
  };

  const compareDepartments = workspace ? workspace.tabLocalFilters.ipr.compareDepartments : fallbackCompareDepartments;
  const setCompareDepartments = (updater: string[] | ((prev: string[]) => string[])) => {
    if (workspace) {
      const next = typeof updater === 'function' ? updater(workspace.tabLocalFilters.ipr.compareDepartments) : updater;
      workspace.updateIprLocal({ compareDepartments: next });
    } else {
      setFallbackCompareDepartments(updater);
    }
  };

  const isCompareMode = workspace ? workspace.tabLocalFilters.ipr.isCompareMode : fallbackIsCompareMode;
  const setIsCompareMode = (v: boolean) => {
    if (workspace) workspace.updateIprLocal({ isCompareMode: v });
    else setFallbackIsCompareMode(v);
  };

  // ── Data & Loading State ───────────────────────────────────
  const [loading, setLoading] = useState<boolean>(true);
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // ── Drill-Down Modal State ─────────────────────────────────
  const [drilldownOpen, setDrilldownOpen] = useState<boolean>(false);
  const [drilldownTitle, setDrilldownTitle] = useState<string>('');
  const [drilldownLoading, setDrilldownLoading] = useState<boolean>(false);
  const [drilldownRecords, setDrilldownRecords] = useState<any[]>([]);
  const [drilldownSearch, setDrilldownSearch] = useState<string>('');

  // ── Fetch Analytics ────────────────────────────────────────
  const fetchIprAnalytics = useCallback(async () => {
    if (!user?.token) return;
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set('view', subView);
      if (calendarYear !== 'all') params.set('calendarYear', calendarYear);
      params.set('attributionBasis', attributionBasis);

      if (isCompareMode && compareDepartments.length > 0) {
        params.set('departments', compareDepartments.join(','));
      } else if (filterDepartment && filterDepartment !== 'All') {
        params.set('department', filterDepartment);
      }

      if (filterSchool && filterSchool !== 'All') params.set('school', filterSchool);
      if (filterCampus && filterCampus !== 'All') params.set('campus', filterCampus);

      const res = await fetch(`${API_BASE}/api/institutional-analytics/ipr?${params.toString()}`, {
        headers: { Authorization: `Bearer ${user.token}` }
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `HTTP ${res.status}: Failed to load IPR analytics.`);
      }

      const json = await res.json();
      setAnalyticsData(json);
    } catch (err: any) {
      console.error('Error loading IPR analytics:', err);
      setError(err.message || 'Failed to load IPR intelligence.');
    } finally {
      setLoading(false);
    }
  }, [user?.token, subView, calendarYear, attributionBasis, isCompareMode, compareDepartments, filterDepartment, filterSchool, filterCampus]);

  useEffect(() => {
    fetchIprAnalytics();
  }, [fetchIprAnalytics]);

  // ── Trigger Drill-Down ─────────────────────────────────────
  const handleOpenDrilldown = async (kpi: string, label: string, moduleType: 'patents' | 'copyrights' | 'all' = 'all', extraParams: Record<string, string> = {}) => {
    if (!user?.token) return;
    setDrilldownTitle(`${label} — Contributing Source Records`);
    setDrilldownOpen(true);
    setDrilldownLoading(true);
    setDrilldownSearch('');

    try {
      const params = new URLSearchParams();
      params.set('module', moduleType);
      params.set('kpi', kpi);
      if (calendarYear !== 'all') params.set('calendarYear', calendarYear);
      params.set('attributionBasis', attributionBasis);

      if (isCompareMode && compareDepartments.length > 0) {
        params.set('departments', compareDepartments.join(','));
      } else if (filterDepartment && filterDepartment !== 'All') {
        params.set('department', filterDepartment);
      }

      if (filterSchool && filterSchool !== 'All') params.set('school', filterSchool);
      if (filterCampus && filterCampus !== 'All') params.set('campus', filterCampus);

      Object.entries(extraParams).forEach(([k, v]) => {
        if (v) params.set(k, v);
      });

      const res = await fetch(`${API_BASE}/api/institutional-analytics/ipr/drilldown?${params.toString()}`, {
        headers: { Authorization: `Bearer ${user.token}` }
      });

      if (!res.ok) {
        throw new Error('Failed to retrieve source drill-down records.');
      }

      const json = await res.json();
      setDrilldownRecords(json.records || []);
    } catch (err: any) {
      console.error('Drilldown fetch error:', err);
      setDrilldownRecords([]);
    } finally {
      setDrilldownLoading(false);
    }
  };

  const filteredDrilldownList = useMemo(() => {
    if (!drilldownSearch.trim()) return drilldownRecords;
    const q = drilldownSearch.toLowerCase();
    return drilldownRecords.filter(r =>
      (r.title && r.title.toLowerCase().includes(q)) ||
      (r.inventorsOrCreators && r.inventorsOrCreators.toLowerCase().includes(q)) ||
      (r.department && r.department.toLowerCase().includes(q)) ||
      (r.registrationOrAppNo && r.registrationOrAppNo.toLowerCase().includes(q))
    );
  }, [drilldownRecords, drilldownSearch]);

  const overview = analyticsData?.overview || {};
  const patents = analyticsData?.patents || {};
  const copyrights = analyticsData?.copyrights || {};
  const availableYears = analyticsData?.availableCalendarYears || [];
  const missingDates = analyticsData?.missingDates || {};

  return (
    <div className="space-y-6">
      {/* ── Sub-Navigation & Filter Toolbar ────────────────────── */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-[#201E1E] uppercase tracking-wider flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
              IPRs Intelligence:
            </span>
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 rounded-lg flex flex-wrap items-center gap-0.5" role="group" aria-label="IPR analytical subviews">
              <button
                type="button"
                aria-pressed={subView === 'overview'}
                onClick={() => setSubView('overview')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  subView === 'overview'
                    ? 'bg-[#2957A4] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#201E1E] hover:bg-white'
                }`}
              >
                1. IPR Overview
              </button>
              <button
                type="button"
                aria-pressed={subView === 'patents'}
                onClick={() => setSubView('patents')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  subView === 'patents'
                    ? 'bg-[#2957A4] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#201E1E] hover:bg-white'
                }`}
              >
                2. Patents Analytics
              </button>
              <button
                type="button"
                aria-pressed={subView === 'copyrights'}
                onClick={() => setSubView('copyrights')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  subView === 'copyrights'
                    ? 'bg-[#2957A4] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#201E1E] hover:bg-white'
                }`}
              >
                3. Copyrights Analytics
              </button>
            </div>
          </div>

          {/* Date Basis Explanation Badge */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-md">
            <Info className="w-3.5 h-3.5 text-[#2957A4] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#201E1E]">Date Basis:</strong> Patents (Publication Date) | Copyrights (Application Date)
            </span>
          </div>
        </div>

        {/* ── Filter Controls Row ──────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Calendar Year Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor="ipr-calendar-year" className="text-[#475569] font-medium flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />
                Calendar Year:
              </label>
              <Select value={calendarYear} onValueChange={setCalendarYear}>
                <SelectTrigger id="ipr-calendar-year" aria-label="IPR Calendar Year (independent of Academic Year)" className="w-44 h-8 text-xs bg-[#F8FAFC] border-[#E2E8F0] text-[#201E1E]">
                  <SelectValue placeholder="All Calendar Years" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Calendar Years</SelectItem>
                  {availableYears.map((yr: string) => (
                    <SelectItem key={yr} value={yr}>
                      Calendar Year {yr}
                    </SelectItem>
                  ))}
                  <SelectItem value="missing">Missing / Undated Records</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/20">
                Independent of AY Scope
              </span>
            </div>

            {/* Attribution Basis Selector */}
            <div className="flex flex-wrap items-center gap-1.5 sm:pl-2 sm:border-l sm:border-[#E2E8F0]">
              <span className="text-[#475569] font-medium">Attribution:</span>
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 rounded-md flex items-center text-xs" role="group" aria-label="Department attribution basis">
                <button
                  type="button"
                  aria-pressed={attributionBasis === 'original'}
                  onClick={() => setAttributionBasis('original')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                    attributionBasis === 'original'
                      ? 'bg-white text-[#2957A4] font-semibold shadow-2xs border border-[#E2E8F0]'
                      : 'text-[#475569] hover:text-[#201E1E]'
                  }`}
                  title="Historical department assigned at creation/filing time"
                >
                  Original Department
                </button>
                <button
                  type="button"
                  aria-pressed={attributionBasis === 'current'}
                  onClick={() => setAttributionBasis('current')}
                  className={`px-2.5 py-1 rounded font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                    attributionBasis === 'current'
                      ? 'bg-white text-[#2957A4] font-semibold shadow-2xs border border-[#E2E8F0]'
                      : 'text-[#475569] hover:text-[#201E1E]'
                  }`}
                  title="Live current department from Faculty Management"
                >
                  Current Department
                </button>
              </div>
            </div>

            {/* Department Comparison Mode Toggle */}
            {availableDepartments.length > 1 && (
              <div className="flex items-center gap-1.5 sm:pl-2 sm:border-l sm:border-[#E2E8F0]">
                <Button
                  variant={isCompareMode ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={isCompareMode}
                  onClick={() => {
                    setIsCompareMode(!isCompareMode);
                    if (!isCompareMode && compareDepartments.length === 0) {
                      setCompareDepartments(availableDepartments.slice(0, 3));
                    }
                  }}
                  className={`h-8 text-xs ${isCompareMode ? 'bg-[#2957A4] hover:bg-[#1E407A] text-white' : 'text-[#201E1E] border-[#E2E8F0] hover:bg-[#F8FAFC]'}`}
                >
                  <Layers className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                  {isCompareMode ? 'Exit Comparison' : 'Compare Departments'}
                </Button>
              </div>
            )}
          </div>

          {/* Quick Module Navigation Links */}
          <div className="flex items-center gap-2">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('patents')}
                  className="text-xs font-semibold text-[#2957A4] hover:underline flex items-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] rounded px-1"
                >
                  <span>Patents Section</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </button>
                <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => onNavigate('copyrights')}
                  className="text-xs font-semibold text-[#6D28D9] hover:underline flex items-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] rounded px-1"
                >
                  <span>Copyrights Section</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-Department Selector when Compare Mode is active */}
        {isCompareMode && (
          <div className="p-3 bg-[#EEF3FB]/60 border border-[#2957A4]/25 rounded-lg space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#201E1E] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />
                Select Departments for Side-by-Side Comparison:
              </span>
              <span className="text-xs text-[#2957A4] font-medium">
                {compareDepartments.length} Selected (Deduplicated university total maintained)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {availableDepartments.map(dept => {
                const isSelected = compareDepartments.includes(dept);
                return (
                  <button
                    key={dept}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (isSelected) {
                        setCompareDepartments(compareDepartments.filter(d => d !== dept));
                      } else {
                        setCompareDepartments([...compareDepartments, dept]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                      isSelected
                        ? 'bg-[#2957A4] text-white border-[#2957A4] shadow-2xs'
                        : 'bg-white text-[#201E1E] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {dept}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Missing Dates Notice */}
        {(missingDates.patentsMissingPublicationDate > 0 || missingDates.copyrightsMissingApplicationDate > 0) && (
          <div className="text-xs text-[#5C4518] bg-[#FFF4D8] border border-[#D2AE6D] px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#8A5C00] shrink-0" aria-hidden="true" />
              <span>
                <strong>Data Notice:</strong>{' '}
                {missingDates.patentsMissingPublicationDate > 0 && `${missingDates.patentsMissingPublicationDate} Patent(s) missing Publication Date. `}
                {missingDates.copyrightsMissingApplicationDate > 0 && `${missingDates.copyrightsMissingApplicationDate} Copyright(s) missing Application Date.`}{' '}
                {missingDates.note}
              </span>
            </span>
            {calendarYear !== 'missing' && (
              <button
                type="button"
                onClick={() => setCalendarYear('missing')}
                className="underline hover:text-[#201E1E] font-semibold shrink-0 ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] rounded px-1"
              >
                Inspect Undated Records
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Loading Skeleton / Error State ─────────────────────── */}
      {loading && (
        <div className="p-12 text-center text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-xl">
          <Clock className="w-5 h-5 animate-spin motion-reduce:animate-none mx-auto mb-2 text-[#2957A4]" />
          <span>Aggregating institutional IPRs intelligence...</span>
        </div>
      )}

      {error && !loading && (
        <div role="alert" className="p-4 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#B42318] flex items-center gap-2">
          <Info className="w-4 h-4 text-[#B42318] shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. VIEW 1: COMBINED IPR OVERVIEW                         */}
      {/* ======================================================== */}
      {!loading && !error && subView === 'overview' && (
        <div className="space-y-6">
          {/* KPI Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-stretch">
            <StatCard
              title="Total IPRs"
              value={Number(overview.totalIprs || 0).toLocaleString('en-IN')}
              subtitle="Distinct Patents + Copyrights"
              icon={Scale}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => handleOpenDrilldown('total', 'Total IPRs', 'all')}
            />
            <StatCard
              title="Total Patents"
              value={Number(overview.totalPatents || 0).toLocaleString('en-IN')}
              subtitle="Distinct Patent Records"
              icon={Award}
              className="border-t-2 border-t-[#0284C7]"
              onClick={() => handleOpenDrilldown('total', 'Total Patents', 'patents')}
            />
            <StatCard
              title="Total Copyrights"
              value={Number(overview.totalCopyrights || 0).toLocaleString('en-IN')}
              subtitle="Distinct Copyright Records"
              icon={BookOpen}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => handleOpenDrilldown('total', 'Total Copyrights', 'copyrights')}
            />
            <StatCard
              title="Patent Apps Filed"
              value={Number(overview.patentApplicationsFiled || 0).toLocaleString('en-IN')}
              subtitle="Submitted Patent Filings"
              icon={FileText}
              className="border-t-2 border-t-[#0F766E]"
              onClick={() => handleOpenDrilldown('filed', 'Patent Applications Filed', 'patents')}
            />
            <StatCard
              title="Copyright Apps Filed"
              value={Number(overview.copyrightApplicationsFiled || 0).toLocaleString('en-IN')}
              subtitle="Submitted Copyright Filings"
              icon={FileText}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => handleOpenDrilldown('filed', 'Copyright Applications Filed', 'copyrights')}
            />
            <StatCard
              title="Total Patent Revenue"
              value={overview.totalRevenueFormatted || '₹ 0.00'}
              subtitle="Commercialized Royalty / Fee"
              icon={DollarSign}
              className="border-t-2 border-t-[#047857]"
              onClick={() => handleOpenDrilldown('licensed', 'Commercialized Patents with Revenue', 'patents')}
            />
          </div>

          {/* Charts Row 1: Distribution & Progression Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Donut Chart: IPR Breakdown */}
            <figure
              aria-label="IPRs distribution donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">IPRs Distribution</h3>
              <p className="text-xs text-[#475569] mb-4">Patents vs Copyrights proportion</p>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={overview.distribution || []}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {(overview.distribution || []).map((entry: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={entry.fill || PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: any) => [`${Number(v).toLocaleString('en-IN')} Records`, 'Count']}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '11px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </figure>

            {/* Bar Chart: IPR by Calendar Year */}
            <figure
              aria-label="IPR records by calendar year bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h3 className="text-sm font-semibold text-[#201E1E]">IPR Records by Calendar Year</h3>
                <Badge variant="outline" className="text-xs bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]">
                  Patents (Pub Date) | Copyrights (App Date)
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mb-4">Chronological institutional output by respective record date</p>
              <div className="h-56 w-full min-w-0">
                {(!overview.yearlyTrend || overview.yearlyTrend.length === 0) ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#475569]">
                    No calendar year trend data available for current scope
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.yearlyTrend} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="year" stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <YAxis width={42} stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                        formatter={(val: any, name: any) => [Number(val).toLocaleString('en-IN'), name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar dataKey="patents" name="Patents (Pub Year)" fill={IPR_COLORS.primary} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="copyrights" name="Copyrights (App Year)" fill={IPR_COLORS.purple} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </figure>
          </div>

          {/* Charts Row 2: Department-wise Contribution & Patent Revenue Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Department-wise Contribution */}
            <figure
              aria-label="Department-wise IPR contribution horizontal bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Department-wise IPR Contribution</h3>
              <p className="text-xs text-[#475569] mb-4">Total intellectual property volume across departments</p>
              <div className="h-64 w-full min-w-0">
                {(!overview.departmentContribution || overview.departmentContribution.length === 0) ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#475569]">
                    No department contribution data available
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={overview.departmentContribution.slice(0, 7)}
                      layout="vertical"
                      margin={{ top: 5, right: 16, left: 0, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="department"
                        stroke="#CBD5E1"
                        tick={{ fill: '#475569', fontSize: 11.5 }}
                        width={96}
                        tickFormatter={(v) => v.length > 14 ? `${v.slice(0, 12)}…` : v}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar dataKey="patents" name="Patents" stackId="a" fill={IPR_COLORS.primary} />
                      <Bar dataKey="copyrights" name="Copyrights" stackId="a" fill={IPR_COLORS.purple} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </figure>

            {/* Patent Revenue Trend by Publication Year */}
            <figure
              aria-label="Patent commercial revenue trend bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Patent Commercial Revenue Trend</h3>
              <p className="text-xs text-[#475569] mb-4">Royalty and commercial licensing inflow by Publication Year</p>
              <div className="h-64 w-full min-w-0">
                {(!overview.revenueTrend || overview.revenueTrend.length === 0) ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#475569]">
                    No commercial revenue data recorded for current scope
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.revenueTrend} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="year" stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <YAxis
                        width={54}
                        stroke="#CBD5E1"
                        tick={{ fill: '#475569', fontSize: 12 }}
                        tickLine={false}
                        tickFormatter={(v) => `₹ ${v}L`}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                        formatter={(val: any) => [`₹ ${Number(val).toFixed(2)} Lakhs`, 'Revenue']}
                      />
                      <Bar dataKey="revenueLakhs" name="Revenue (₹ Lakhs)" fill={IPR_COLORS.green} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </figure>
          </div>

            {/* Top Faculty Contributors Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Leading Faculty IPR Contributors</h3>
            <p className="text-xs text-[#475569] mb-3">
              Faculty members participating in Patents and Copyrights (Inventors & Creators)
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left text-xs text-[#201E1E] min-w-[540px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-3">Faculty Name</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3 text-center">Patents</th>
                    <th className="py-2.5 px-3 text-center">Copyrights</th>
                    <th className="py-2.5 px-3 text-center font-bold text-[#2957A4]">Total IPRs</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80">
                  {(!overview.topFacultyContributors || overview.topFacultyContributors.length === 0) ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#475569]">
                        No faculty inventor records found
                      </td>
                    </tr>
                  ) : (
                    overview.topFacultyContributors.map((f: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2 px-3 font-semibold text-[#201E1E]">
                          {f.name}
                          {f.employeeId && <span className="ml-1.5 text-[11px] text-[#475569] font-mono">({f.employeeId})</span>}
                        </td>
                        <td className="py-2 px-3 text-[#475569]">{f.department}</td>
                        <td className="py-2 px-3 text-center font-medium tabular-nums">{f.patentsCount}</td>
                        <td className="py-2 px-3 text-center font-medium tabular-nums">{f.copyrightsCount}</td>
                        <td className="py-2 px-3 text-center font-bold text-[#2957A4] tabular-nums">{f.totalIprs}</td>
                        <td className="py-2 px-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs px-2 text-[#2957A4] hover:text-[#1E407A] hover:bg-[#EEF3FB]"
                            onClick={() => handleOpenDrilldown('faculty', `Faculty IPRs: ${f.name}`, 'all', { facultyName: f.name })}
                          >
                            View Records
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. VIEW 2: PATENTS ANALYTICS                             */}
      {/* ======================================================== */}
      {!loading && !error && subView === 'patents' && (
        <div className="space-y-6">
          {/* KPI Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 items-stretch">
            <StatCard
              title="Total Patents"
              value={Number(patents.totalPatents || 0).toLocaleString('en-IN')}
              subtitle="Distinct Patent Records"
              icon={Award}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => handleOpenDrilldown('total', 'Total Patents', 'patents')}
            />
            <StatCard
              title="Applications Filed"
              value={Number(patents.applicationsFiled || 0).toLocaleString('en-IN')}
              subtitle="Filed / Submitted Patents"
              icon={FileText}
              className="border-t-2 border-t-[#0284C7]"
              onClick={() => handleOpenDrilldown('filed', 'Filed Patents', 'patents')}
            />
            <StatCard
              title="Granted Patents"
              value={Number(patents.grantedPatents || 0).toLocaleString('en-IN')}
              subtitle="Formally Granted by IPO/WIPO"
              icon={CheckCircle2}
              className="border-t-2 border-t-[#047857]"
              onClick={() => handleOpenDrilldown('granted', 'Granted Patents', 'patents')}
            />
            <StatCard
              title="Licensed Patents"
              value={Number(patents.licensedPatents || 0).toLocaleString('en-IN')}
              subtitle="Commercialized Technologies"
              icon={TrendingUp}
              className="border-t-2 border-t-[#D2AE6D]"
              onClick={() => handleOpenDrilldown('licensed', 'Licensed / Commercialized Patents', 'patents')}
            />
            <StatCard
              title="Total Revenue"
              value={patents.totalRevenueFormatted || '₹ 0.00'}
              subtitle="Cumulative Licensing Income"
              icon={DollarSign}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => handleOpenDrilldown('licensed', 'Revenue-Generating Patents', 'patents')}
            />
          </div>

          {/* Charts Row 1: Status Distribution & Type Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <figure
              aria-label="Patent status distribution donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Patent Status Distribution</h3>
              <p className="text-xs text-[#475569] mb-4">Breakdown by current examination/grant stage</p>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={patents.statusDistribution || []}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {(patents.statusDistribution || []).map((entry: any, index: number) => (
                        <Cell key={`cell-status-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: any) => [`${v} Patents`, 'Count']}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure
              aria-label="Patent type classification donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Patent Type Classification</h3>
              <p className="text-xs text-[#475569] mb-4">National (Indian) vs International (PCT/USPTO)</p>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={patents.typeDistribution || []}
                      dataKey="count"
                      nameKey="type"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {(patents.typeDistribution || []).map((entry: any, index: number) => (
                        <Cell key={`cell-type-${index}`} fill={PIE_COLORS[(index + 2) % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: any) => [`${v} Patents`, 'Count']}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </figure>
          </div>

          {/* Charts Row 2: Patents by Publication Year */}
          <figure
            aria-label="Patents by publication year bar chart"
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h3 className="text-sm font-semibold text-[#201E1E]">Patents by Publication Year</h3>
              <Badge variant="outline" className="text-xs bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] font-normal">
                Derived exclusively from Publication Date
              </Badge>
            </div>
            <p className="text-xs text-[#475569] mb-4">Official publication timeline of institutional patents</p>
            <div className="h-56 w-full min-w-0">
              {(!patents.patentsByPublicationYear || patents.patentsByPublicationYear.length === 0) ? (
                <div className="h-full flex items-center justify-center text-xs text-[#475569]">
                  No publication year data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={patents.patentsByPublicationYear} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="year" stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                    <YAxis width={42} stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                      formatter={(val: any) => [`${val} Patents`, 'Count']}
                    />
                    <Bar dataKey="count" name="Patents Published" fill={IPR_COLORS.primary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </figure>

          {/* Commercial Partners Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Commercial & Industry Partners</h3>
            <p className="text-xs text-[#475569] mb-3">Leading technology transfer and licensing corporate partners</p>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left text-xs text-[#201E1E] min-w-[520px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-3">Commercial Partner</th>
                    <th className="py-2.5 px-3 text-center">Licensed Patents</th>
                    <th className="py-2.5 px-3 text-right">Revenue Generated (INR)</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80">
                  {(!patents.topCommercialPartners || patents.topCommercialPartners.length === 0) ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#475569]">
                        No commercial partner records recorded
                      </td>
                    </tr>
                  ) : (
                    patents.topCommercialPartners.map((part: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-[#201E1E]">{part.partner}</td>
                        <td className="py-2.5 px-3 text-center font-medium tabular-nums">{part.count}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#067647] tabular-nums">{part.revenueFormatted}</td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs px-2.5 text-[#2957A4] hover:text-[#1E407A] hover:bg-[#EEF3FB]"
                            onClick={() => handleOpenDrilldown('partner', `Partner: ${part.partner}`, 'patents', { partnerName: part.partner })}
                          >
                            View Records
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. VIEW 3: COPYRIGHTS ANALYTICS                          */}
      {/* ======================================================== */}
      {!loading && !error && subView === 'copyrights' && (
        <div className="space-y-6">
          {/* KPI Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              title="Total Copyrights"
              value={Number(copyrights.totalCopyrights || 0).toLocaleString('en-IN')}
              subtitle="Distinct Copyright Records"
              icon={BookOpen}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => handleOpenDrilldown('total', 'Total Copyrights', 'copyrights')}
            />
            <StatCard
              title="Applications Filed"
              value={Number(copyrights.applicationsFiled || 0).toLocaleString('en-IN')}
              subtitle="Submitted Applications (Excl. Drafts)"
              icon={FileText}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => handleOpenDrilldown('filed', 'Filed Copyright Applications', 'copyrights')}
            />
            <StatCard
              title="Registered Copyrights"
              value={Number(copyrights.registeredCopyrights || 0).toLocaleString('en-IN')}
              subtitle="Registration No. Formally Issued"
              icon={CheckCircle2}
              className="border-t-2 border-t-[#047857]"
              onClick={() => handleOpenDrilldown('registered', 'Registered Copyrights', 'copyrights')}
            />
            <StatCard
              title="Pending Registration"
              value={Number(copyrights.pendingRegistration || 0).toLocaleString('en-IN')}
              subtitle="Diary No. / Awaiting Certificate"
              icon={Clock}
              className="border-t-2 border-t-[#D2AE6D]"
              onClick={() => handleOpenDrilldown('pending', 'Pending Copyright Registrations', 'copyrights')}
            />
          </div>

          {/* Charts Row 1: Registration Status & Application Year */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <figure
              aria-label="Copyright registration status donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <h3 className="text-sm font-semibold text-[#201E1E] mb-1">Registration Status</h3>
              <p className="text-xs text-[#475569] mb-4">Registration No. Issued vs Pending Diary</p>
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={copyrights.registrationDistribution || []}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={74}
                      paddingAngle={3}
                    >
                      {(copyrights.registrationDistribution || []).map((entry: any, index: number) => (
                        <Cell key={`cell-reg-${index}`} fill={entry.fill || PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: any) => [`${v} Copyrights`, 'Count']}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure
              aria-label="Copyrights by application year bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs lg:col-span-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h3 className="text-sm font-semibold text-[#201E1E]">Copyrights by Application Year</h3>
                <Badge variant="outline" className="text-xs bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] font-normal">
                  Calendar Year from Date of Application
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mb-4">Annual trend of intellectual creative work filings</p>
              <div className="h-56 w-full min-w-0">
                {(!copyrights.copyrightsByApplicationYear || copyrights.copyrightsByApplicationYear.length === 0) ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#475569]">
                    No application year data available
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={copyrights.copyrightsByApplicationYear} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="year" stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <YAxis width={42} stroke="#CBD5E1" tick={{ fill: '#475569', fontSize: 12 }} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                        formatter={(val: any) => [`${val} Copyrights`, 'Count']}
                      />
                      <Bar dataKey="count" name="Applications" fill={IPR_COLORS.purple} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </figure>
          </div>

          {/* Department Contribution Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h3 className="text-sm font-semibold text-[#201E1E]">Department-wise Copyright Filings</h3>
              <Badge variant="outline" className="text-xs bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]">
                Attribution Basis: {attributionBasis === 'current' ? 'Current Department' : 'Original Department'}
              </Badge>
            </div>
            <p className="text-xs text-[#475569] mb-3">Distinct copyright contributions mapped to academic departments</p>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-left text-xs text-[#201E1E] min-w-[520px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-3">Academic Department</th>
                    <th className="py-2.5 px-3 text-center">Copyrights Count</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80">
                  {(!copyrights.departmentContribution || copyrights.departmentContribution.length === 0) ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-[#475569]">
                        No department copyright records found
                      </td>
                    </tr>
                  ) : (
                    copyrights.departmentContribution.map((d: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-[#201E1E]">{d.department}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-[#6D28D9] tabular-nums">{d.count}</td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs px-2.5 text-[#6D28D9] hover:text-[#4C1D95] hover:bg-[#F5F3FF]"
                            onClick={() => handleOpenDrilldown('department', `Copyrights: ${d.department}`, 'copyrights', { department: d.department })}
                          >
                            View Records
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. MULTI-DEPARTMENT COMPARISON MATRIX (When Active)     */}
      {/* ======================================================== */}
      {isCompareMode && compareDepartments.length > 0 && !loading && (
        <div className="bg-white border border-[#2957A4]/30 rounded-xl p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#201E1E] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
                Multi-Department IPRs Comparison Matrix
              </h3>
              <p className="text-xs text-[#475569]">
                Side-by-side benchmarking across {compareDepartments.length} selected academic departments
              </p>
            </div>
            <Badge variant="outline" className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25">
              Deduplication Guard Active
            </Badge>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-left text-xs text-[#201E1E] min-w-[640px]">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                <tr>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3 text-center">Patents</th>
                  <th className="py-2.5 px-3 text-center">Copyrights</th>
                  <th className="py-2.5 px-3 text-center font-bold text-[#2957A4]">Total IPRs</th>
                  <th className="py-2.5 px-3 text-center">Granted Patents</th>
                  <th className="py-2.5 px-3 text-center">Reg. Copyrights</th>
                  <th className="py-2.5 px-3 text-right">Revenue (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/80">
                {overview.departmentContribution
                  ?.filter((d: any) => compareDepartments.includes(d.department))
                  .map((dept: any, idx: number) => (
                    <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2 px-3 font-semibold text-[#201E1E]">{dept.department}</td>
                      <td className="py-2 px-3 text-center font-medium tabular-nums">{dept.patents}</td>
                      <td className="py-2 px-3 text-center font-medium tabular-nums">{dept.copyrights}</td>
                      <td className="py-2 px-3 text-center font-bold text-[#2957A4] tabular-nums">{dept.totalIprs}</td>
                      <td className="py-2 px-3 text-center text-[#047857] font-medium tabular-nums">
                        {patents.statusDistribution?.find((s: any) => s.status.toLowerCase().includes('grant'))?.count || 0}
                      </td>
                      <td className="py-2 px-3 text-center text-[#047857] font-medium tabular-nums">
                        {copyrights.registeredCopyrights || 0}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#067647] tabular-nums">
                        {dept.revenueFormatted || '₹ 0.00'}
                      </td>
                    </tr>
                  ))}

                {/* Deduplicated Union Total Row */}
                <tr className="bg-[#EEF3FB] font-bold text-[#201E1E] border-t-2 border-[#2957A4]/30">
                  <td className="py-2.5 px-3">
                    Multi-Department Deduplicated Total:
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums">{overview.totalPatents || 0}</td>
                  <td className="py-2.5 px-3 text-center tabular-nums">{overview.totalCopyrights || 0}</td>
                  <td className="py-2.5 px-3 text-center text-[#2957A4] text-sm tabular-nums">
                    {overview.totalIprs || 0}
                  </td>
                  <td className="py-2.5 px-3 text-center text-[#067647] tabular-nums">
                    {patents.grantedPatents || 0}
                  </td>
                  <td className="py-2.5 px-3 text-center text-[#067647] tabular-nums">
                    {copyrights.registeredCopyrights || 0}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#067647] tabular-nums">
                    {overview.totalRevenueFormatted || '₹ 0.00'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="p-2.5 bg-[#EEF3FB]/60 border border-[#2957A4]/20 rounded-lg text-xs text-[#201E1E] flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-[#2957A4] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Deduplication Safeguard:</strong> Shared patents or copyrights co-authored by faculty members across multiple selected departments are attributed once to each participating department in the individual breakdown, but counted exactly once in the combined Multi-Department Total.
            </span>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. INTERACTIVE DRILL-DOWN SOURCE RECORDS MODAL            */}
      {/* ======================================================== */}
      <Dialog open={drilldownOpen} onOpenChange={setDrilldownOpen}>
        <DialogContent className="w-[min(95vw,56rem)] max-w-4xl p-0 overflow-hidden bg-white border-[#E2E8F0]">
          <DialogHeader className="p-5 pb-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="text-base font-semibold text-[#201E1E]">
                  {drilldownTitle}
                </DialogTitle>
                <p className="text-xs text-[#475569] mt-0.5">
                  Showing authorized, filtered source records from institutional database
                </p>
              </div>
              <Badge variant="outline" className="text-xs font-semibold bg-white border-[#E2E8F0] text-[#2957A4]">
                {filteredDrilldownList.length} Records Found
              </Badge>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
            {/* Search filter in modal */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#64748B]" aria-hidden="true" />
              <Input
                placeholder="Search by title, inventor, registration number, or department..."
                aria-label="Filter IPR source records"
                value={drilldownSearch}
                onChange={(e) => setDrilldownSearch(e.target.value)}
                className="pl-9 h-9 text-xs border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            {drilldownLoading ? (
              <div className="p-12 text-center text-xs text-[#475569]">
                <Clock className="w-5 h-5 animate-spin motion-reduce:animate-none mx-auto mb-2 text-[#2957A4]" />
                <span>Loading source records...</span>
              </div>
            ) : filteredDrilldownList.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#475569] bg-[#F8FAFC] rounded-lg border border-dashed border-[#E2E8F0]">
                No matching source records found for the selected scope and filters.
              </div>
            ) : (
              <div className="border border-[#E2E8F0] rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs text-[#201E1E] min-w-[680px]">
                  <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                    <tr>
                      <th className="py-2.5 px-3">Title & Details</th>
                      <th className="py-2.5 px-3">Module</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Year / Date</th>
                      <th className="py-2.5 px-3 text-right">Identifier / Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/80">
                    {filteredDrilldownList.map((rec: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-3 max-w-[280px]">
                          <p className="font-semibold text-[#201E1E] line-clamp-2 leading-snug">{rec.title}</p>
                          <p className="text-xs text-[#475569] truncate mt-0.5">
                            {rec.inventorsOrCreators}
                          </p>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge
                            variant="outline"
                            className={`text-xs ${
                              rec.module === 'Patent'
                                ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                                : 'bg-[#F5F3FF] text-[#6D28D9] border-[#6D28D9]/25'
                            }`}
                          >
                            {rec.module}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569] max-w-[140px] truncate">{rec.department}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                              rec.status.toLowerCase().includes('grant') || rec.status.toLowerCase().includes('register')
                                ? 'bg-[#ECFDF3] text-[#067647] border border-[#067647]/25'
                                : rec.status.toLowerCase().includes('commercial')
                                ? 'bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/25'
                                : 'bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-[#201E1E] tabular-nums">{rec.year}</p>
                          <p className="text-xs text-[#475569]">{rec.date}</p>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <p className="font-mono text-xs text-[#201E1E]">{rec.registrationOrAppNo}</p>
                          {rec.revenue > 0 && (
                            <p className="text-xs font-bold text-[#067647] tabular-nums">₹ {Number(rec.revenue).toLocaleString('en-IN')}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <DialogFooter className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#475569]">
              Records are strictly restricted to your authorized organizational scope.
            </span>
            <Button
              size="sm"
              onClick={() => setDrilldownOpen(false)}
              className="bg-[#2957A4] text-white hover:bg-[#1E407A] text-xs px-5"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

