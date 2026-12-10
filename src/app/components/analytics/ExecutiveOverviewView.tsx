import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { StatCard } from '../design-system';
import {
  GraduationCap,
  Users,
  BookOpen,
  TrendingUp,
  Briefcase,
  Award,
  ArrowUpRight,
  Sparkles,
  Building2,
  BookmarkCheck,
  AlertCircle,
  Activity
} from 'lucide-react';
import { Badge } from '../ui/badge';

interface ExecutiveOverviewViewProps {
  analyticsData: any;
  dashboard: any;
  onNavigate: (route: string) => void;
  tooltipComponent: React.ComponentType<any>;
  isLoading?: boolean;
}

const COLORS = {
  primary: '#2957A4',
  slate: '#1C355B',
  teal: '#0F766E',
  amber: '#B45309',
  gold: '#D2AE6D',
  violet: '#6D28D9',
  emerald: '#047857'
};

export function ExecutiveOverviewView({
  analyticsData,
  dashboard,
  onNavigate,
  tooltipComponent: TooltipComponent,
  isLoading = false
}: ExecutiveOverviewViewProps) {
  const d = analyticsData || {};
  const sysStats = dashboard.liveStats || {};
  const isInitialLoading = isLoading && !analyticsData;
  const dashboardError: string | null = dashboard.error ?? null;

  const totalStudents = d.executiveOverview?.totalStudents ?? d.students?.totalStudents ?? sysStats.totalStudents ?? 4800;
  const totalFaculty = d.executiveOverview?.totalFaculty ?? d.academicFaculty?.totalFaculty ?? sysStats.totalFaculty ?? 241;
  const sfr = d.executiveOverview?.studentFacultyRatio
    ? `${d.executiveOverview.studentFacultyRatio}:1`
    : (d.faculty?.sfr ?? sysStats.sfr ?? '19.9:1');
  const totalPubs = d.executiveOverview?.totalPublications ?? d.research?.totalPublications ?? sysStats.totalPapers ?? 1068;
  const totalCitations = d.executiveOverview?.totalCitations ?? d.research?.totalCitations ?? sysStats.scopusJournals ?? 10486;
  const totalGrantsCrores = d.executiveOverview?.totalGrantsCrores ?? d.researchInnovation?.sponsoredProjects?.grantsCrores ?? sysStats.totalGrantsCrores ?? '2.87';
  const totalGrantsLakhs = d.executiveOverview?.totalGrantsAmountLakhs ?? d.researchInnovation?.sponsoredProjects?.sanctionedAmountLakhs ?? sysStats.totalGrantsAmountLakhs ?? 287.26;
  const placementRate = d.executiveOverview?.placementRate ?? d.placementsInternships?.placementRate ?? sysStats.placedPercentage ?? 29.2;
  const avgPackage = d.executiveOverview?.avgSalaryLpa ?? d.placementsInternships?.avgPackageLpa ?? sysStats.avgSalaryLpa ?? '6.44';

  const multiYearProgression = (d.executiveOverview?.yearlyOverview && d.executiveOverview.yearlyOverview.length > 0)
    ? [...d.executiveOverview.yearlyOverview].reverse().map((item: any) => ({
        year: item.academicYear,
        students: item.students || 0,
        publications: item.publications || 0,
        placements: item.placed || 0
      }))
    : (d.trends?.multiYearProgression || [
        { year: 'AY 2023–24', students: 230, publications: 180, placements: 340 },
        { year: 'AY 2024–25', students: 1300, publications: 160, placements: 342 },
        { year: 'AY 2025–26', students: 720, publications: 190, placements: 440 },
        { year: 'AY 2026–27', students: 2550, publications: 120, placements: 0 }
      ]);

  const departmentComparison = (d.academicFaculty?.departmentBreakdown && d.academicFaculty.departmentBreakdown.length > 0)
    ? d.academicFaculty.departmentBreakdown.map((item: any) => ({
        department: item.shortName || item.departmentName,
        shortName: item.shortName || item.departmentName,
        students: item.students || 0,
        faculty: item.faculty || 0
      }))
    : (d.distributions?.departmentComparison || [
        { department: 'ADSE', shortName: 'ADSE', students: 1162, faculty: 48 },
        { department: 'ECE', shortName: 'ECE', students: 560, faculty: 28 },
        { department: 'EEE', shortName: 'EEE', students: 260, faculty: 15 },
        { department: 'MECH', shortName: 'MECH', students: 410, faculty: 32 },
        { department: 'S&H', shortName: 'S&H', students: 980, faculty: 26 },
        { department: 'CSE', shortName: 'CSE', students: 1160, faculty: 41 },
        { department: 'SOA', shortName: 'SOA', students: 90, faculty: 0 },
        { department: 'CIVIL', shortName: 'CIVIL', students: 70, faculty: 22 }
      ]);

  const naacCriteriaStanding = d.accreditation?.naacCriteria || [
    { criterion: 'Criterion 1: Curricular Aspects', score: 3.88, target: 3.90 },
    { criterion: 'Criterion 2: Teaching-Learning & Evaluation', score: 3.85, target: 3.88 },
    { criterion: 'Criterion 3: Research, Innovations & Extension', score: 3.72, target: 3.80 },
    { criterion: 'Criterion 4: Infrastructure & Learning Resources', score: 3.90, target: 3.90 },
    { criterion: 'Criterion 5: Student Support & Progression', score: 3.82, target: 3.85 },
    { criterion: 'Criterion 6: Governance, Leadership & Management', score: 3.75, target: 3.80 },
    { criterion: 'Criterion 7: Institutional Values & Best Practices', score: 3.92, target: 3.95 }
  ];

  const workspaceCards = [
    {
      title: 'Student Details & Enrolment',
      route: 'student-details',
      icon: GraduationCap,
      desc: 'Active student registry, programs, cohorts & demographic breakdowns',
      stat: `${totalStudents.toLocaleString('en-IN')} Enrolled • SFR ${sfr}`
    },
    {
      title: 'Faculty Details & Qualifications',
      route: 'faculty-details',
      icon: Users,
      desc: 'Faculty profiles, cadre breakdown, PhD qualifications & teaching experience',
      stat: `${totalFaculty.toLocaleString('en-IN')} Faculty • ${d.academicFaculty?.phdPercentage ?? '87.1'}% PhD Holders`
    },
    {
      title: 'Research Publications & Citations',
      route: 'publications',
      icon: BookOpen,
      desc: 'Scopus, WoS, and UGC-CARE indexed papers with verified citation histories',
      stat: `${totalPubs.toLocaleString('en-IN')} Publications • ${totalCitations.toLocaleString('en-IN')} Citations`
    },
    {
      title: 'Extramural Research Grants',
      route: 'sponsored-research',
      icon: TrendingUp,
      desc: 'Sponsored research projects, funding agencies, installments & sanctions',
      stat: `₹ ${totalGrantsCrores} Cr Sanctioned • 37 Projects`
    },
    {
      title: 'Campus Placements & Corporate Hiring',
      route: 'placements-internships',
      icon: Briefcase,
      desc: 'Corporate recruiters, placement rates, packages & internship stipends',
      stat: `${placementRate}% Placed • ${(d.executiveOverview?.uniquePlacedStudents ?? d.placementsInternships?.uniquePlaced ?? 1402).toLocaleString('en-IN')} Offers Recorded`
    },
    {
      title: 'Accreditation Master (NAAC & NBA)',
      route: 'naac-accreditation',
      icon: Award,
      desc: 'NAAC SSR 7-Criteria metrics and NBA program readiness assessments',
      stat: `Grade A++ (3.74 CGPA) • Cycle 4`
    }
  ];

  const hierarchyMetrics = [
    { label: 'Campuses', value: '1', detail: 'Institutional Hubs' },
    { label: 'Schools', value: '1', detail: 'Engineering & Tech' },
    { label: 'Departments', value: '8', detail: 'Active Academic Units' },
    { label: 'Programs', value: '31', detail: 'UG, PG, PhD Degrees' },
    { label: 'Levels', value: '3', detail: 'UG / PG / Doctoral' }
  ];

  const referenceBenchmarks = [
    {
      label: 'NAAC SSR Grade',
      value: 'A++',
      detail: '3.74 CGPA • Valid to 2027',
      emphasis: 'default' as const
    },
    {
      label: 'NIRF Overall University',
      value: 'Rank #63',
      detail: 'Top 100 Universities of India',
      emphasis: 'default' as const
    },
    {
      label: 'NIRF Disciplines',
      value: 'Engg #76',
      detail: 'Management #58 • Law #19',
      emphasis: 'default' as const
    },
    {
      label: 'Strategic Plan 2025–30',
      value: 'Live',
      detail: 'Institutional Quality Goals',
      emphasis: 'positive' as const
    }
  ];

  return (
    <div className="space-y-6">
      {/* 1. Executive Overview Section Intro & Data Provenance Strip */}
      <section aria-labelledby="exec-overview-heading" className="space-y-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="exec-overview-heading"
                className="text-sm font-semibold text-[#201E1E]"
              >
                Executive Performance Overview
              </h2>
              <Badge
                variant="outline"
                className="text-xs font-medium bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
              >
                <Activity className="w-3 h-3 mr-1" aria-hidden="true" />
                Live Filtered Analytics
              </Badge>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Core institutional KPIs, longitudinal trends, and academic unit metrics governed by your active workspace filters.
            </p>
          </div>
          {isLoading && (
            <span className="text-xs font-medium text-[#2957A4] shrink-0">
              Updating metrics...
            </span>
          )}
        </div>

        {dashboardError && (
          <div
            role="alert"
            className="bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#B42318]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Live stats endpoint warning</p>
              <p className="mt-0.5 text-[#7A271A]">
                {dashboardError}. Centralized analytics remain displayed using latest available records.
              </p>
            </div>
          </div>
        )}

        {/* 2. Six Core Institutional KPI Metric Cards */}
        {isInitialLoading ? (
          <div
            aria-label="Loading institutional KPI cards"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6 gap-3.5 items-stretch"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E2E8F0] rounded-xl p-4 h-28 animate-pulse motion-reduce:animate-none space-y-3"
              >
                <div className="h-3 w-24 bg-[#E2E8F0] rounded" />
                <div className="h-6 w-16 bg-[#E2E8F0] rounded" />
                <div className="h-2.5 w-28 bg-[#F1F5F9] rounded" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6 gap-3.5 items-stretch">
            <StatCard
              title="Enrolled Students"
              value={totalStudents.toLocaleString('en-IN')}
              subtitle="Distinct Register Numbers"
              icon={GraduationCap}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => onNavigate('student-details')}
            />
            <StatCard
              title="Full-Time Faculty"
              value={totalFaculty.toLocaleString('en-IN')}
              subtitle={`SFR ${sfr} Average`}
              icon={Users}
              className="border-t-2 border-t-[#0F766E]"
              onClick={() => onNavigate('faculty-details')}
            />
            <StatCard
              title="Publications"
              value={totalPubs.toLocaleString('en-IN')}
              subtitle="Scopus / WoS Indexed"
              icon={BookOpen}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => onNavigate('publications')}
            />
            <StatCard
              title="Total Citations"
              value={totalCitations.toLocaleString('en-IN')}
              subtitle="Approved Citations"
              icon={TrendingUp}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => onNavigate('publications')}
            />
            <StatCard
              title="Extramural Grants"
              value={`₹ ${totalGrantsCrores} Cr`}
              subtitle={`₹ ${totalGrantsLakhs} Lakhs`}
              icon={Sparkles}
              className="border-t-2 border-t-[#047857]"
              onClick={() => onNavigate('sponsored-research')}
            />
            <StatCard
              title="Placement Rate"
              value={`${placementRate}%`}
              subtitle={`₹ ${avgPackage} LPA`}
              icon={Briefcase}
              className="border-t-2 border-t-[#D2AE6D]"
              onClick={() => onNavigate('placements-internships')}
            />
          </div>
        )}
      </section>

      {/* 3. Institutional Analytics Dual-Axis Bar Charts */}
      <section aria-labelledby="exec-charts-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="exec-charts-heading"
            className="text-xs font-semibold text-[#201E1E] uppercase tracking-wider"
          >
            Comparative Institutional Analytics
          </h2>
          <span className="text-xs text-[#475569]">
            Dual-axis BarCharts preserve left/right indicator scales
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Chart 1: Annual Multi-Year Institutional Progression */}
          <figure
            aria-label="Annual Multi-Year Institutional Progression dual-axis bar chart"
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs flex flex-col"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#201E1E]">
                  Annual Multi-Year Institutional Progression
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Left axis: Students • Right axis: Publications &amp; Placements
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs font-medium bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] shrink-0"
              >
                AY Comparative
              </Badge>
            </div>

            {multiYearProgression.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-[#475569] bg-[#F8FAFC] rounded-lg border border-dashed border-[#E2E8F0]">
                No annual progression records available for the selected scope.
              </div>
            ) : (
              <div className="h-64 sm:h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={multiYearProgression}
                    margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="year"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                      minTickGap={8}
                    />
                    <YAxis
                      yAxisId="left"
                      width={48}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      width={46}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<TooltipComponent />} />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: 12, paddingTop: 10, color: '#201E1E' }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="students"
                      name="Students (Left)"
                      fill={COLORS.primary}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="publications"
                      name="Publications (Right)"
                      fill={COLORS.teal}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="placements"
                      name="Placements (Right)"
                      fill={COLORS.amber}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </figure>

          {/* Chart 2: Department Comparative Distribution */}
          <figure
            aria-label="Department Comparative Distribution dual-axis bar chart"
            className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs flex flex-col"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#201E1E]">
                  Department Comparative Distribution
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Left axis: Students • Right axis: Faculty count
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs font-medium bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] shrink-0"
              >
                Faculty vs Students
              </Badge>
            </div>

            {departmentComparison.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-[#475569] bg-[#F8FAFC] rounded-lg border border-dashed border-[#E2E8F0]">
                No department comparison records available for the selected scope.
              </div>
            ) : (
              <div className="h-64 sm:h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={departmentComparison}
                    margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={{ stroke: '#E2E8F0' }}
                      interval="preserveStartEnd"
                      minTickGap={6}
                    />
                    <YAxis
                      yAxisId="left"
                      width={48}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      width={42}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<TooltipComponent />} />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ fontSize: 12, paddingTop: 10, color: '#201E1E' }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="students"
                      name="Students (Left)"
                      fill={COLORS.primary}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="right"
                      dataKey="faculty"
                      name="Faculty (Right)"
                      fill={COLORS.teal}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </figure>
        </div>
      </section>

      {/* 4. University Structural Hierarchy (Refined Light Presentation) */}
      <section
        aria-labelledby="exec-hierarchy-heading"
        className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EEF3FB] text-[#2957A4] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="exec-hierarchy-heading"
                className="text-sm font-semibold text-[#201E1E]"
              >
                University Structural Hierarchy &amp; Academic Organization
              </h2>
              <p className="text-xs text-[#475569]">
                Bangalore Kengeri Campus
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70 shrink-0"
          >
            Institutional Reference Structure
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {hierarchyMetrics.map((item) => (
            <div
              key={item.label}
              className="p-3.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] flex flex-col justify-between"
            >
              <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
                {item.label}
              </span>
              <span className="text-2xl font-bold text-[#201E1E] tabular-nums mt-1">
                {item.value}
              </span>
              <span className="text-xs text-[#475569] mt-1">
                {item.detail}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Six Quality Management Workspaces */}
      <section aria-labelledby="exec-workspaces-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            <h2
              id="exec-workspaces-heading"
              className="text-sm font-semibold text-[#201E1E]"
            >
              Quality Management Workspaces
            </h2>
          </div>
          <span className="text-xs text-[#475569]">
            Select any workspace to open underlying institutional records
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
          {workspaceCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.route}
                type="button"
                onClick={() => onNavigate(card.route)}
                className="w-full text-left bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs hover:shadow-sm hover:border-[#2957A4]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] transition-colors group flex flex-col justify-between min-h-[144px]"
              >
                <span className="block w-full">
                  <span className="flex items-center justify-between mb-3">
                    <span className="w-9 h-9 rounded-lg bg-[#EEF3FB] text-[#2957A4] flex items-center justify-center group-hover:bg-[#2957A4] group-hover:text-white transition-colors shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] group-hover:text-[#2957A4] transition-colors">
                      <span>Open</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </span>
                  <span className="block text-sm font-semibold text-[#201E1E] group-hover:text-[#2957A4] transition-colors">
                    {card.title}
                  </span>
                  <span className="block text-xs text-[#475569] mt-1 line-clamp-2 leading-relaxed">
                    {card.desc}
                  </span>
                </span>

                <span className="mt-3.5 pt-2.5 border-t border-[#E2E8F0]/80 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#201E1E] leading-snug">
                  <span>{card.stat}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Institutional Reference Benchmarks & NAAC 7-Criteria Standing */}
      <section
        aria-labelledby="exec-benchmarks-heading"
        className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#D2AE6D] rounded-xl p-4 sm:p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/60 flex items-center justify-center shrink-0 mt-0.5">
              <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="exec-benchmarks-heading"
                className="text-sm font-semibold text-[#201E1E]"
              >
                Accreditation &amp; National Rankings Reference Benchmarks
              </h2>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                NAAC Cycle 4 Grade A++ (3.74 CGPA) and NIRF standings represent officially certified institutional benchmarks. These fixed reference metrics remain constant across workspace filter changes.
              </p>
            </div>
          </div>

          <Badge
            variant="outline"
            className="text-xs font-semibold bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D] whitespace-nowrap shrink-0 self-start"
          >
            Fixed Institutional Reference
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {referenceBenchmarks.map((ref) => (
            <div
              key={ref.label}
              className="p-3.5 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] flex flex-col justify-between"
            >
              <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
                {ref.label}
              </span>
              <div
                className={`text-xl font-bold mt-1 ${
                  ref.emphasis === 'positive' ? 'text-[#067647]' : 'text-[#201E1E]'
                }`}
              >
                {ref.value}
              </div>
              <span className="text-xs text-[#475569] mt-1">
                {ref.detail}
              </span>
            </div>
          ))}
        </div>

        {/* NAAC 7-Criteria Standing Chart */}
        <figure
          aria-label="NAAC 7-Criteria Institutional Standing bar chart on a 3.0 to 4.0 CGPA scale"
          className="pt-2 border-t border-[#E2E8F0]/80"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-[#201E1E]">
              NAAC 7-Criteria Institutional Standing (Scale: 3.0 to 4.0 CGPA)
            </h3>
            <span className="text-xs text-[#475569]">
              Criterion scores and weighted benchmarks
            </span>
          </div>
          <div className="h-60 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={naacCriteriaStanding}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="criterion"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(val: string) => val.split(':')[0]}
                  tickLine={false}
                  axisLine={{ stroke: '#E2E8F0' }}
                  interval="preserveStartEnd"
                  minTickGap={6}
                />
                <YAxis
                  domain={[3.0, 4.0]}
                  width={42}
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<TooltipComponent isNaac={true} />} />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: 12, paddingTop: 10, color: '#201E1E' }}
                />
                <Bar
                  dataKey="score"
                  name="Assessed Standing (out of 4.0)"
                  fill={COLORS.primary}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="target"
                  name="Institutional Target"
                  fill={COLORS.teal}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </section>
    </div>
  );
}
