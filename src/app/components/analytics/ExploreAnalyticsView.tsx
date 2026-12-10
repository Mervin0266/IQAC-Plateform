import React, { useState } from 'react';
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
  Briefcase,
  Award,
  AlertCircle,
  Building2,
  Sparkles,
  TrendingUp,
  FileText,
  DollarSign,
  Mic,
  Video,
  Newspaper
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { IprDashboardSection } from '../dashboard/IprDashboardSection';
import { useOptionalDashboardWorkspace } from '../../contexts/DashboardWorkspaceContext';

interface ExploreAnalyticsViewProps {
  analyticsData: any;
  dashboard: any;
  expansionStats: {
    profDev: number;
    invitedTalks: number;
    awards: number;
    eContents: number;
    periodicals: number;
  };
  onNavigate: (route: string) => void;
  tooltipComponent: React.ComponentType<any>;
  donutChartComponent: React.ComponentType<any>;
}

const COLORS = {
  primary: '#2957A4',
  slate: '#1C355B',
  teal: '#0F766E',
  amber: '#B45309',
  violet: '#6D28D9',
  emerald: '#047857',
  sky: '#0284C7'
};

export function ExploreAnalyticsView({
  analyticsData,
  dashboard,
  expansionStats,
  onNavigate,
  tooltipComponent: TooltipComponent,
  donutChartComponent: DonutChart
}: ExploreAnalyticsViewProps) {
  const workspace = useOptionalDashboardWorkspace();
  const [fallbackSubTab, setFallbackSubTab] = useState<
    'students' | 'academics' | 'faculty' | 'staff' | 'research' | 'placements' | 'achievements'
  >('students');
  const [fallbackResearchSubSection, setFallbackResearchSubSection] = useState<'analytics' | 'iprs'>('analytics');

  const activeSubTab = workspace ? workspace.tabLocalFilters.explore.activeSubTab : fallbackSubTab;
  const setActiveSubTab = (tab: typeof fallbackSubTab) => {
    if (workspace) {
      workspace.updateExploreLocal({ activeSubTab: tab });
    } else {
      setFallbackSubTab(tab);
    }
  };

  const researchSubSection = workspace ? workspace.tabLocalFilters.explore.researchSubSection : fallbackResearchSubSection;
  const setResearchSubSection = (section: typeof fallbackResearchSubSection) => {
    if (workspace) {
      workspace.updateExploreLocal({ researchSubSection: section });
    } else {
      setFallbackResearchSubSection(section);
    }
  };

  const d = analyticsData || {};
  const sysStats = dashboard.liveStats || {};

  // Live vs static provenance checks (preserving exact existing data sources & fallbacks)
  const hasLiveProgramLevels = Boolean(
    d.academicFaculty?.programLevelDistribution && d.academicFaculty.programLevelDistribution.length > 0
  );
  const hasLiveFacultyCadre = Boolean(
    d.academicFaculty?.designationDistribution && d.academicFaculty.designationDistribution.length > 0
  );
  const hasLiveFacultyGender = Boolean(
    d.academicFaculty?.genderDistribution && d.academicFaculty.genderDistribution.length > 0
  );
  const hasLiveDeptBreakdown = Boolean(
    d.academicFaculty?.departmentBreakdown && d.academicFaculty.departmentBreakdown.length > 0
  );
  const hasLiveResearchTrend = Boolean(
    d.executiveOverview?.yearlyOverview && d.executiveOverview.yearlyOverview.length > 0
  );
  const hasLiveSalaryRanges = Boolean(
    d.placementsInternships?.salaryRanges && d.placementsInternships.salaryRanges.length > 0
  );
  const hasLiveRecruiters = Boolean(
    d.placementsInternships?.topRecruiters && d.placementsInternships.topRecruiters.length > 0
  );

  // Placements live/dynamic distributions
  const compensationBrackets = hasLiveSalaryRanges
    ? d.placementsInternships.salaryRanges.map((r: any) => ({ name: r.range, count: r.count }))
    : [
        { name: '< 5 LPA', count: 315 },
        { name: '5–8 LPA', count: 770 },
        { name: '8–12 LPA', count: 227 },
        { name: '12–15 LPA', count: 53 },
        { name: '15+ LPA', count: 5 }
      ];

  const leadingRecruiters = hasLiveRecruiters
    ? d.placementsInternships.topRecruiters.map((r: any) => ({ company: r.company, offers: r.offers ?? r.count }))
    : [
        { company: 'Capgemini', offers: 67 },
        { company: 'LTI Mindtree', offers: 63 },
        { company: 'Bosch', offers: 61 },
        { company: 'TVS Motor', offers: 54 },
        { company: 'Cognizant', offers: 54 },
        { company: 'Infosys', offers: 51 },
        { company: 'TCS', offers: 51 },
        { company: 'Schneider Electric', offers: 50 }
      ];

  const studentCount = d.executiveOverview?.totalStudents ?? d.students?.totalStudents ?? 4800;
  const ugCount = d.academicFaculty?.ugStudentsCount ?? 4604;
  const pgCount = d.academicFaculty?.pgStudentsCount ?? 196;
  const ugPercentage = studentCount > 0 ? ((ugCount / studentCount) * 100).toFixed(1) : '95.9';
  const pgPercentage = studentCount > 0 ? ((pgCount / studentCount) * 100).toFixed(1) : '4.1';

  const domainTabs = [
    { id: 'students', label: 'Student Analytics', icon: GraduationCap },
    { id: 'academics', label: 'Academic Performance', icon: BookOpen },
    { id: 'faculty', label: 'Teaching Faculty', icon: Users },
    { id: 'staff', label: 'Non-Teaching Staff', icon: Building2 },
    { id: 'research', label: 'Research & Innovation', icon: Sparkles },
    { id: 'placements', label: 'Placements & Internships', icon: Briefcase },
    { id: 'achievements', label: 'Achievements & Outreach', icon: Award }
  ] as const;

  return (
    <div className="space-y-6">
      {/* Sub-Navigation Domain Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-2.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Explore domains">
          {domainTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  isActive
                    ? 'bg-[#2957A4] text-white font-semibold shadow-xs'
                    : 'text-[#475569] hover:text-[#201E1E] hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] font-medium'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-[#64748B]'}`} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <span className="text-xs text-[#475569] font-medium px-2 hidden xl:inline shrink-0">
          Granular Domain Analytics
        </span>
      </div>

      {/* ── 1. STUDENT ANALYTICS SUB-TAB ────────────────────── */}
      {activeSubTab === 'students' && (
        <section aria-label="Student Analytics domain" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
            <StatCard
              title="Enrolled Students"
              value={studentCount.toLocaleString('en-IN')}
              subtitle="Distinct Register Numbers"
              icon={GraduationCap}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => onNavigate('student-details')}
            />
            <StatCard
              title="UG Enrolment"
              value={ugCount.toLocaleString('en-IN')}
              subtitle={`${ugPercentage}% of Total Students`}
              icon={BookOpen}
              className="border-t-2 border-t-[#0284C7]"
            />
            <StatCard
              title="PG Enrolment"
              value={pgCount.toLocaleString('en-IN')}
              subtitle={`${pgPercentage}% of Total Students`}
              icon={GraduationCap}
              className="border-t-2 border-t-[#0F766E]"
            />
            <StatCard
              title="Doctoral Scholars"
              value="0"
              subtitle="Awaiting PhD Scholar Portal"
              icon={Sparkles}
              className="border-t-2 border-t-[#D2AE6D]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <figure
              aria-label="Enrolment by Academic Level bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">Enrolment by Academic Level</h4>
                  <Badge
                    variant="outline"
                    className={`text-xs font-medium ${
                      hasLiveProgramLevels
                        ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                        : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                    }`}
                  >
                    {hasLiveProgramLevels ? 'Live Scoped Data' : 'Static Reference Baseline'}
                  </Badge>
                </div>
                <div className="h-60 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={
                        hasLiveProgramLevels
                          ? d.academicFaculty.programLevelDistribution.map((item: any) => ({ level: item.name, count: item.count }))
                          : [
                              { level: 'Undergraduate (UG)', count: ugCount },
                              { level: 'Postgraduate (PG)', count: pgCount },
                              { level: 'Doctoral (PhD)', count: 0 }
                            ]
                      }
                      margin={{ top: 10, right: 10, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="level" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={{ stroke: '#E2E8F0' }} interval="preserveStartEnd" minTickGap={6} />
                      <YAxis width={48} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
                    <Tooltip content={<TooltipComponent />} />
                    <Bar dataKey="count" name="Enrolled Students" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure
              aria-label="Student Gender Ratio donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">Student Gender Ratio</h4>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Static Reference Baseline
                </Badge>
              </div>
              <DonutChart
                data={[
                  { name: 'Male', count: 3120 },
                  { name: 'Female', count: 1680 }
                ]}
                colors={[COLORS.primary, COLORS.teal]}
              />
            </figure>
          </div>
        </section>
      )}

      {/* ── 2. ACADEMIC PERFORMANCE SUB-TAB ─────────────────── */}
      {activeSubTab === 'academics' && (
        <section aria-label="Academic Performance integration notice" className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#D2AE6D] rounded-xl p-5 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#FFF4D8] text-[#8A5C00] border border-[#D2AE6D]/60 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#201E1E]">
                    Awaiting Academic &amp; Examination Record Integration
                  </h4>
                  <Badge variant="outline" className="text-xs font-semibold bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]">
                    CoE Integration Pending
                  </Badge>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">
                  In compliance with CHRIST University IQAC integrity standards, no placeholder, simulated, or fabricated
                  examination marks, CGPA tiers, or pass percentages are rendered in the production dashboard.
                </p>
                <p className="text-xs font-medium text-[#201E1E] pt-1">
                  When the Office of Examinations (CoE) and student assessment ledger APIs are synchronized, this domain
                  will automatically calculate:
                </p>
                <ul className="list-disc list-inside text-xs text-[#475569] space-y-1.5 pt-0.5 ml-1">
                  <li>First-attempt semester examination clearance percentage by program &amp; batch</li>
                  <li>Cumulative Grade Point Average (CGPA) tier distributions (Distinction, First Class, Second Class)</li>
                  <li>Continuous Internal Assessment (CIA) attainment versus Semester End Examination (SEE) variance</li>
                  <li>Academic progression rates and graduation outcome ratios across campuses</li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 3. TEACHING FACULTY SUB-TAB ─────────────────────── */}
      {activeSubTab === 'faculty' && (
        <section aria-label="Teaching Faculty domain" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
            <StatCard
              title="Full-Time Faculty"
              value={(d.executiveOverview?.totalFaculty ?? d.academicFaculty?.totalFaculty ?? 241).toLocaleString('en-IN')}
              subtitle="Teaching Staff"
              icon={Users}
              className="border-t-2 border-t-[#0F766E]"
              onClick={() => onNavigate('faculty-details')}
            />
            <StatCard
              title="PhD Qualified"
              value={(d.academicFaculty?.phdFacultyCount ?? 210).toLocaleString('en-IN')}
              subtitle={`${d.academicFaculty?.phdPercentage ?? '87.1'}% PhD Holders`}
              icon={GraduationCap}
              className="border-t-2 border-t-[#2957A4]"
            />
            <StatCard
              title="Professors & Assoc."
              value={(d.academicFaculty?.seniorFacultyCount ?? 119).toLocaleString('en-IN')}
              subtitle={`${((Number(d.academicFaculty?.seniorFacultyCount || 119) / Number(d.academicFaculty?.totalFaculty || 241)) * 100).toFixed(1)}% Senior Cadre`}
              icon={Award}
              className="border-t-2 border-t-[#6D28D9]"
            />
            <StatCard
              title="Assistant Professors"
              value={(d.academicFaculty?.assistantProfCount ?? 121).toLocaleString('en-IN')}
              subtitle={`${((Number(d.academicFaculty?.assistantProfCount || 121) / Number(d.academicFaculty?.totalFaculty || 241)) * 100).toFixed(1)}% Teaching Cadre`}
              icon={Users}
              className="border-t-2 border-t-[#D2AE6D]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <figure
              aria-label="Faculty Cadre Distribution donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">Faculty Cadre Distribution</h4>
                <Badge
                  variant="outline"
                  className={`text-xs font-medium ${
                    hasLiveFacultyCadre
                      ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                      : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                  }`}
                >
                  {hasLiveFacultyCadre ? 'Live Scoped Data' : 'Static Reference Baseline'}
                </Badge>
              </div>
              <DonutChart
                data={
                  hasLiveFacultyCadre
                    ? d.academicFaculty.designationDistribution
                    : [
                        { name: 'Professor / Assoc. Prof', count: 119 },
                        { name: 'Assistant Professor', count: 121 },
                        { name: 'Other Academic Cadre', count: 1 }
                      ]
                }
                colors={[COLORS.primary, COLORS.teal, COLORS.violet]}
              />
            </figure>

            <figure
              aria-label="Faculty Gender Distribution donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">Faculty Gender Distribution</h4>
                <Badge
                  variant="outline"
                  className={`text-xs font-medium ${
                    hasLiveFacultyGender
                      ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                      : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                  }`}
                >
                  {hasLiveFacultyGender ? 'Live Scoped Data' : 'Static Reference Baseline'}
                </Badge>
              </div>
              <DonutChart
                data={
                  hasLiveFacultyGender
                    ? d.academicFaculty.genderDistribution
                    : [
                        { name: 'Male', count: 150 },
                        { name: 'Female', count: 91 }
                      ]
                }
                colors={[COLORS.primary, COLORS.teal]}
              />
            </figure>
          </div>

          {/* Departmental Ratios Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Departmental Academic &amp; Faculty Ratios
              </h4>
              <Badge
                variant="outline"
                className={`text-xs font-medium ${
                  hasLiveDeptBreakdown
                    ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                    : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                }`}
              >
                {hasLiveDeptBreakdown ? 'Live Scoped Data' : 'Static Reference Baseline'}
              </Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-xs text-left min-w-[600px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3 text-right">Students</th>
                    <th className="py-2.5 px-3 text-right">Faculty</th>
                    <th className="py-2.5 px-3 text-right">SFR</th>
                    <th className="py-2.5 px-3 text-right">PhD Holders</th>
                    <th className="py-2.5 px-3 text-right">Avg Experience</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                  {(
                    hasLiveDeptBreakdown
                      ? d.academicFaculty.departmentBreakdown.map((row: any) => ({
                          dept: row.departmentName,
                          students: row.students,
                          faculty: row.faculty,
                          sfr: row.sfr ? `${row.sfr}:1` : '—',
                          phd: row.phdCount,
                          exp: row.avgExperience ? `${row.avgExperience} yrs` : '—'
                        }))
                      : [
                          { dept: 'AI and Data Science Engineering', students: 1162, faculty: 48, sfr: '24.2:1', phd: 44, exp: '4.9 yrs' },
                          { dept: 'Computer Science and Engineering', students: 1158, faculty: 41, sfr: '28.2:1', phd: 39, exp: '6.3 yrs' },
                          { dept: 'Sciences and Humanities', students: 979, faculty: 26, sfr: '37.7:1', phd: 26, exp: '9.1 yrs' },
                          { dept: 'Electronics and Communication Engg', students: 555, faculty: 29, sfr: '19.1:1', phd: 29, exp: '7.0 yrs' },
                          { dept: 'Mechanical and Automobile Engg', students: 405, faculty: 33, sfr: '12.3:1', phd: 33, exp: '10.2 yrs' },
                          { dept: 'Electrical and Electronics Engg', students: 247, faculty: 15, sfr: '16.5:1', phd: 14, exp: '9.1 yrs' },
                          { dept: 'Civil Engineering', students: 63, faculty: 20, sfr: '3.1:1', phd: 18, exp: '12.3 yrs' },
                          { dept: 'School of Architecture', students: 90, faculty: 29, sfr: '3.1:1', phd: 7, exp: '3.6 yrs' }
                        ]
                  ).map((row: any, idx: number) => (
                    <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-3 font-medium text-[#201E1E]">{row.dept}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{Number(row.students ?? 0).toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">{row.faculty}</td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="px-2 py-0.5 rounded bg-[#EEF3FB] text-[#2957A4] font-semibold text-xs tabular-nums">
                          {row.sfr}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.phd}</td>
                      <td className="py-2.5 px-3 text-right text-[#475569] tabular-nums">{row.exp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ── 4. NON-TEACHING STAFF SUB-TAB ──────────────────── */}
      {activeSubTab === 'staff' && (
        <section aria-label="Non-Teaching Staff integration notice" className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#D2AE6D] rounded-xl p-5 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#FFF4D8] text-[#8A5C00] border border-[#D2AE6D]/60 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#201E1E]">
                    Awaiting Non-Teaching Staff / HR Dataset Integration
                  </h4>
                  <Badge variant="outline" className="text-xs font-semibold bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]">
                    HR ERP Integration Pending
                  </Badge>
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Non-teaching personnel, laboratory technicians, administrative officers, and facility operations staff
                  are maintained in the University Human Resources Enterprise Resource Planning (HR ERP) system.
                </p>
                <p className="text-xs font-medium text-[#201E1E] pt-1">
                  Once the HR staff establishment sync adapter is deployed, this view will provide:
                </p>
                <ul className="list-disc list-inside text-xs text-[#475569] space-y-1.5 pt-0.5 ml-1">
                  <li>Total non-teaching establishment headcount by campus and department</li>
                  <li>Technical staff to laboratory ratio for statutory AICTE and NBA compliance</li>
                  <li>Administrative support staff distribution and qualification levels</li>
                  <li>Staff professional development and technical upskilling analytics</li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 5. RESEARCH & INNOVATION SUB-TAB ───────────────── */}
      {activeSubTab === 'research' && (
        <section aria-label="Research and Innovation domain" className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-2.5">
            <button
              type="button"
              aria-pressed={researchSubSection === 'analytics'}
              onClick={() => setResearchSubSection('analytics')}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                researchSubSection === 'analytics'
                  ? 'bg-[#2957A4] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#201E1E] hover:bg-[#F1F5F9] bg-white border border-[#E2E8F0]'
              }`}
            >
              Research Analytics
            </button>
            <button
              type="button"
              aria-pressed={researchSubSection === 'iprs'}
              onClick={() => setResearchSubSection('iprs')}
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                researchSubSection === 'iprs'
                  ? 'bg-[#2957A4] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#201E1E] hover:bg-[#F1F5F9] bg-white border border-[#E2E8F0]'
              }`}
            >
              IPRs (Patents &amp; Copyrights)
            </button>
          </div>

          {researchSubSection === 'iprs' ? (
            <IprDashboardSection />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-stretch">
                <StatCard
                  title="Publications"
                  value={(d.executiveOverview?.totalPublications ?? 1068).toLocaleString('en-IN')}
                  subtitle="Scopus / WoS Indexed"
                  icon={BookOpen}
                  className="border-t-2 border-t-[#2957A4]"
                  onClick={() => onNavigate('publications')}
                />
                <StatCard
                  title="Approved Citations"
                  value={(d.executiveOverview?.totalCitations ?? 10486).toLocaleString('en-IN')}
                  subtitle="Verified Total Count"
                  icon={TrendingUp}
                  className="border-t-2 border-t-[#6D28D9]"
                  onClick={() => onNavigate('publications')}
                />
                <StatCard
                  title="Extramural Grants"
                  value={`₹ ${d.executiveOverview?.totalGrantsCrores ?? '2.87'} Cr`}
                  subtitle={`₹ ${d.executiveOverview?.totalGrantsAmountLakhs ?? '287.26'} Lakhs`}
                  icon={Sparkles}
                  className="border-t-2 border-t-[#047857]"
                  onClick={() => onNavigate('sponsored-research')}
                />
                <StatCard
                  title="Consultancy Inflow"
                  value={`₹ ${(d.executiveOverview?.consultancyAmountLakhs ?? 148.57).toFixed(1)} L`}
                  subtitle="Sanctioned Revenue"
                  icon={DollarSign}
                  className="border-t-2 border-t-[#0F766E]"
                  onClick={() => onNavigate('consultancy-projects')}
                />
                <StatCard
                  title="Total Patents"
                  value={String(d.executiveOverview?.patentsCount ?? 253)}
                  subtitle="Intellectual Property"
                  icon={Award}
                  className="border-t-2 border-t-[#D2AE6D]"
                  onClick={() => onNavigate('patents')}
                />
                <StatCard
                  title="Periodicals"
                  value={String(expansionStats.periodicals || 47)}
                  subtitle="Articles & Columns"
                  icon={Newspaper}
                  className="border-t-2 border-t-[#2957A4]"
                  onClick={() => onNavigate('periodicals')}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <figure
                  aria-label="Annual Publications and Citations Trend dual-axis bar chart"
                  className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                    <h4 className="text-sm font-semibold text-[#201E1E]">
                      Annual Publications &amp; Citations Trend
                    </h4>
                    <Badge
                      variant="outline"
                      className={`text-xs font-medium ${
                        hasLiveResearchTrend
                          ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                          : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                      }`}
                    >
                      {hasLiveResearchTrend ? 'Live Scoped Data' : 'Static Reference Baseline'}
                    </Badge>
                  </div>
                  <div className="h-60 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={
                          hasLiveResearchTrend
                            ? [...d.executiveOverview.yearlyOverview].reverse().map((y: any) => ({
                                year: y.academicYear,
                                pubs: y.publications,
                                citations: y.citations
                              }))
                            : [
                                { year: 'AY 2023–24', pubs: 229, citations: 2332 },
                                { year: 'AY 2024–25', pubs: 211, citations: 1148 },
                                { year: 'AY 2025–26', pubs: 223, citations: 482 },
                                { year: 'AY 2026–27', pubs: 125, citations: 137 }
                              ]
                        }
                        margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={{ stroke: '#E2E8F0' }} interval="preserveStartEnd" minTickGap={6} />
                        <YAxis yAxisId="left" width={46} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
                        <YAxis yAxisId="right" orientation="right" width={50} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
                        <Tooltip content={<TooltipComponent />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8, color: '#201E1E' }} />
                        <Bar yAxisId="left" dataKey="pubs" name="Publications (Left)" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                        <Bar yAxisId="right" dataKey="citations" name="Citations (Right)" fill={COLORS.teal} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </figure>

                <figure
                  aria-label="Journal Indexing Classification donut chart"
                  className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                    <h4 className="text-sm font-semibold text-[#201E1E]">Journal Indexing Classification</h4>
                    <Badge
                      variant="outline"
                      className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                    >
                      Static Reference Baseline
                    </Badge>
                  </div>
                  <DonutChart
                    data={[
                      { name: 'Scopus Indexed', count: 454 },
                      { name: 'Web of Science', count: 0 },
                      { name: 'UGC-CARE Listed', count: 0 },
                      { name: 'Other Peer-Reviewed', count: 0 }
                    ]}
                    colors={[COLORS.primary, COLORS.teal, COLORS.violet, COLORS.amber]}
                  />
                </figure>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── 6. PLACEMENTS & INTERNSHIPS SUB-TAB ────────────── */}
      {activeSubTab === 'placements' && (
        <section aria-label="Placements and Internships domain" className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-stretch">
            <StatCard
              title="Unique Placed"
              value={(d.executiveOverview?.uniquePlacedStudents ?? d.placementsInternships?.uniquePlaced ?? 1402).toLocaleString('en-IN')}
              subtitle="Distinct Student Offers"
              icon={Briefcase}
              className="border-t-2 border-t-[#D2AE6D]"
              onClick={() => onNavigate('placements-internships')}
            />
            <StatCard
              title="Total Job Offers"
              value={(d.placementsInternships?.totalOffers ?? d.executiveOverview?.uniquePlacedStudents ?? 1402).toLocaleString('en-IN')}
              subtitle="Including Multiple Offers"
              icon={FileText}
              className="border-t-2 border-t-[#2957A4]"
            />
            <StatCard
              title="Placement Rate"
              value={`${d.executiveOverview?.placementRate ?? d.placementsInternships?.placementRate ?? '29.2'}%`}
              subtitle="Eligible Cohort Ratio"
              icon={TrendingUp}
              className="border-t-2 border-t-[#0F766E]"
            />
            <StatCard
              title="Average Package"
              value={`₹ ${d.executiveOverview?.avgSalaryLpa ?? d.placementsInternships?.avgPackageLpa ?? '6.44'} LPA`}
              subtitle="Per-Student Peak Offer CTC"
              icon={Sparkles}
              className="border-t-2 border-t-[#B45309]"
            />
            <StatCard
              title="Highest Package"
              value={`₹ ${d.executiveOverview?.highestSalaryLpa ?? d.placementsInternships?.highestPackageLpa ?? '46.00'} LPA`}
              subtitle="Institutional Peak"
              icon={Award}
              className="border-t-2 border-t-[#6D28D9]"
            />
            <StatCard
              title="Median Package"
              value={`₹ ${d.executiveOverview?.medianSalaryLpa ?? d.placementsInternships?.medianPackageLpa ?? '6.00'} LPA`}
              subtitle="Median Placed CTC"
              icon={GraduationCap}
              className="border-t-2 border-t-[#0284C7]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <figure
              aria-label="Compensation Range Breakdown bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">
                  Compensation Range Breakdown (LPA)
                </h4>
                <Badge
                  variant="outline"
                  className={`text-xs font-medium ${
                    hasLiveSalaryRanges
                      ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                      : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                  }`}
                >
                  {hasLiveSalaryRanges ? 'Live Scoped Data' : 'Static Reference Baseline'}
                </Badge>
              </div>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compensationBrackets} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={{ stroke: '#E2E8F0' }} interval="preserveStartEnd" minTickGap={6} />
                    <YAxis width={46} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={false} />
                    <Tooltip content={<TooltipComponent />} />
                    <Bar dataKey="count" name="Placed Students" fill={COLORS.teal} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure
              aria-label="Leading Corporate Recruiters horizontal bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#E2E8F0]/80">
                <h4 className="text-sm font-semibold text-[#201E1E]">Leading Corporate Recruiters</h4>
                <Badge
                  variant="outline"
                  className={`text-xs font-medium ${
                    hasLiveRecruiters
                      ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25'
                      : 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70'
                  }`}
                >
                  {hasLiveRecruiters ? 'Live Scoped Data' : 'Static Reference Baseline'}
                </Badge>
              </div>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={leadingRecruiters}
                    margin={{ top: 6, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} axisLine={{ stroke: '#E2E8F0' }} />
                    <YAxis
                      type="category"
                      dataKey="company"
                      width={104}
                      tick={{ fontSize: 11.5, fill: '#475569' }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 12)}…` : v)}
                    />
                    <Tooltip content={<TooltipComponent />} />
                    <Bar dataKey="offers" name="Student Offers" fill={COLORS.primary} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>
          </div>
        </section>
      )}

      {/* ── 7. ACHIEVEMENTS & OUTREACH SUB-TAB ──────────────── */}
      {activeSubTab === 'achievements' && (
        <section aria-label="Achievements and Outreach domain" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 items-stretch">
            <StatCard
              title="Professional Dev."
              value={expansionStats.profDev || 0}
              subtitle="Faculty FDPs & Workshops"
              icon={Sparkles}
              className="border-t-2 border-t-[#2957A4]"
              onClick={() => onNavigate('professional-developments')}
            />
            <StatCard
              title="Invited Talks"
              value={expansionStats.invitedTalks || 166}
              subtitle="Keynotes & Guest Lectures"
              icon={Mic}
              className="border-t-2 border-t-[#0F766E]"
              onClick={() => onNavigate('invited-talks')}
            />
            <StatCard
              title="Awards & Honors"
              value={expansionStats.awards || 177}
              subtitle="State, National & Global"
              icon={Award}
              className="border-t-2 border-t-[#D2AE6D]"
              onClick={() => onNavigate('awards')}
            />
            <StatCard
              title="E-Contents Developed"
              value={expansionStats.eContents || 71}
              subtitle="Courses, Modules & MOOCs"
              icon={Video}
              className="border-t-2 border-t-[#6D28D9]"
              onClick={() => onNavigate('e-contents')}
            />
            <StatCard
              title="Periodicals"
              value={expansionStats.periodicals || 47}
              subtitle="Articles & Columns"
              icon={Newspaper}
              className="border-t-2 border-t-[#B42318]"
              onClick={() => onNavigate('periodicals')}
            />
          </div>
        </section>
      )}
    </div>
  );
}
