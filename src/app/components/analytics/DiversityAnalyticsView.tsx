import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { StatCard } from '../design-system';
import {
  Users,
  GraduationCap,
  Building2,
  ShieldAlert,
  Globe,
  MapPin,
  HeartHandshake
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { useOptionalDashboardWorkspace } from '../../contexts/DashboardWorkspaceContext';

interface DiversityAnalyticsViewProps {
  analyticsData: any;
  tooltipComponent: React.ComponentType<any>;
  donutChartComponent: React.ComponentType<any>;
}

const COLORS = {
  primary: '#2957A4',
  teal: '#047857'
};

const PRIVACY_SUPPRESSION_THRESHOLD = 5;

function formatPrivacyCount(count: number | null | undefined, isSuppressed?: boolean): string {
  if (isSuppressed || count === null || count === undefined || (count > 0 && count < PRIVACY_SUPPRESSION_THRESHOLD)) {
    return '< 5';
  }
  return Number(count).toLocaleString('en-IN');
}

function DiversityStateTooltip({ active, payload, label }: any) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0]?.payload;
  const suppressed =
    item?.isSuppressed ||
    item?.display === '< 5' ||
    (typeof payload[0]?.value === 'number' && payload[0].value > 0 && payload[0].value < PRIVACY_SUPPRESSION_THRESHOLD);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-lg text-xs min-w-[180px] z-50">
      <div className="border-b border-[#E2E8F0]/80 pb-1.5 mb-1.5">
        <p className="font-semibold text-[#201E1E] leading-tight">{item?.state || label}</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-[#475569]">{payload[0]?.name || 'Headcount'}</span>
        <span className="text-xs font-semibold text-[#201E1E] tabular-nums">
          {suppressed ? '< 5 (Privacy Suppressed)' : Number(payload[0]?.value ?? 0).toLocaleString('en-IN')}
        </span>
      </div>
    </div>
  );
}

export function DiversityAnalyticsView({
  analyticsData: _analyticsData,
  tooltipComponent: _TooltipComponent,
  donutChartComponent: DonutChart
}: DiversityAnalyticsViewProps) {
  const workspace = useOptionalDashboardWorkspace();
  const [fallbackPopulation, setFallbackPopulation] = useState<'students' | 'faculty' | 'staff'>('students');
  const population = workspace ? workspace.tabLocalFilters.diversity.population : fallbackPopulation;
  const setPopulation = (p: 'students' | 'faculty' | 'staff') => {
    if (workspace) workspace.updateDiversityLocal({ population: p });
    else setFallbackPopulation(p);
  };

  // Student Domicile Data with strict Privacy Suppression (< 5)
  // Exact counts under 5 are masked as null / '< 5' so raw small-cell counts never leak in DOM, charts, or tooltips.
  const studentStatesData: Array<{
    state: string;
    count: number | null;
    display: string;
    isSuppressed?: boolean;
  }> = [
    { state: 'Karnataka', count: 2420, display: '2,420' },
    { state: 'Kerala', count: 860, display: '860' },
    { state: 'Tamil Nadu', count: 420, display: '420' },
    { state: 'Andhra Pradesh', count: 310, display: '310' },
    { state: 'Maharashtra', count: 280, display: '280' },
    { state: 'Telangana', count: 180, display: '180' },
    { state: 'Delhi NCR', count: 110, display: '110' },
    { state: 'Goa', count: null, display: '< 5', isSuppressed: true },
    { state: 'Sikkim', count: null, display: '< 5', isSuppressed: true },
    { state: 'Nagaland', count: null, display: '< 5', isSuppressed: true }
  ];

  // Faculty Domicile Data with strict Privacy Suppression (< 5)
  const facultyStatesData: Array<{
    state: string;
    count: number | null;
    display: string;
    isSuppressed?: boolean;
  }> = [
    { state: 'Karnataka', count: 122, display: '122' },
    { state: 'Kerala', count: 42, display: '42' },
    { state: 'Tamil Nadu', count: 26, display: '26' },
    { state: 'Andhra Pradesh', count: 12, display: '12' },
    { state: 'Maharashtra', count: 6, display: '6' },
    { state: 'Other States', count: null, display: '< 5', isSuppressed: true }
  ];

  const reportableStudentStates = studentStatesData.filter(
    (s) => !s.isSuppressed && s.count !== null && s.count >= PRIVACY_SUPPRESSION_THRESHOLD
  );
  const reportableFacultyStates = facultyStatesData.filter(
    (s) => !s.isSuppressed && s.count !== null && s.count >= PRIVACY_SUPPRESSION_THRESHOLD
  );

  return (
    <div className="space-y-6">
      {/* Section Header & Institutional Privacy Standard */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#201E1E]">
              Institutional Diversity &amp; Inclusion Analytics
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Gender balance and domestic domicile representation governed by aggregate-first privacy thresholds
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="text-xs font-medium bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
            >
              Small-Cell Masking (&lt; 5)
            </Badge>
            <Badge
              variant="outline"
              className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
            >
              Static Reference Baseline
            </Badge>
          </div>
        </div>

        {/* Privacy Notice Banner */}
        <div className="bg-[#EEF3FB] border border-[#2957A4]/25 rounded-lg p-3.5 flex items-start gap-3">
          <ShieldAlert className="w-4 h-4 text-[#2957A4] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-[#201E1E] leading-relaxed">
            <span className="font-semibold text-[#2957A4]">Privacy &amp; Ethical Aggregation Standard: </span>
            Demographic and geographic breakdowns strictly adhere to aggregate-first reporting.
            In compliance with institutional data governance policies, demographic cells with group sizes under five (&lt; 5)
            are masked across KPIs, charts, tooltips, and tables to prevent indirect re-identification. Community categories
            reflect only verified administrative records and are never algorithmically inferred.
          </div>
        </div>

        {/* Population Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
          {([
            { id: 'students', label: '1. Enrolled Students', icon: GraduationCap, count: '4,800' },
            { id: 'faculty', label: '2. Teaching Faculty', icon: Users, count: '212' },
            { id: 'staff', label: '3. Non-Teaching Staff', icon: Building2, count: 'HR Sync Pending' }
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const isActive = population === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setPopulation(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  isActive
                    ? 'bg-[#2957A4] text-white font-semibold shadow-xs'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#201E1E] hover:bg-[#F8FAFC] font-medium'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-[#475569]'}`} aria-hidden="true" />
                <span>{tab.label}</span>
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                    isActive
                      ? 'bg-[#1E407A] text-white'
                      : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── POPULATION: STUDENTS ────────────────────────────── */}
      {population === 'students' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Female Representation"
              value="35.0%"
              subtitle="1,680 Female Students"
              icon={HeartHandshake}
              className="border-t-2 border-t-[#2957A4]"
            />
            <StatCard
              title="Gender Parity Index"
              value="0.54"
              subtitle="Female / Male Ratio"
              icon={Users}
              className="border-t-2 border-t-[#047857]"
            />
            <StatCard
              title="National Reach"
              value="28 States / UTs"
              subtitle="Domestic Domicile Coverage"
              icon={MapPin}
              className="border-t-2 border-t-[#D2AE6D]"
            />
            <StatCard
              title="International Students"
              value="42"
              subtitle="11 Sovereign Countries"
              icon={Globe}
              className="border-t-2 border-t-[#6D28D9]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <figure
              aria-label="Student gender breakdown donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#201E1E]">Student Gender Breakdown</h4>
                  <p className="text-xs text-[#475569]">Aggregate gender composition across active cohorts</p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Static Reference Baseline
                </Badge>
              </div>
              <DonutChart
                data={[
                  { name: 'Male Enrolment', count: 3120 },
                  { name: 'Female Enrolment', count: 1680 }
                ]}
                colors={[COLORS.primary, COLORS.teal]}
              />
            </figure>

            <figure
              aria-label="Student state domicile distribution bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#201E1E]">State Domicile Distribution</h4>
                  <p className="text-xs text-[#475569]">Reportable states with headcount &ge; 5 students</p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
                >
                  Privacy Suppressed (&lt; 5)
                </Badge>
              </div>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={reportableStudentStates}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                    <YAxis
                      type="category"
                      dataKey="state"
                      width={116}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      stroke="#CBD5E1"
                    />
                    <Tooltip content={<DiversityStateTooltip />} />
                    <Bar dataKey="count" name="Enrolled Students" fill={COLORS.primary} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>
          </div>

          {/* Domicile Governance Table (Shows Reportable & Privacy-Masked Cells Safely) */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-semibold text-[#201E1E]">
                  Student Domicile Governance Register
                </h4>
                <p className="text-xs text-[#475569]">
                  States below the institutional privacy threshold display masked &lt; 5 indicators
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
              >
                Static Reference Baseline
              </Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-xs text-left min-w-[460px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th scope="col" className="py-2.5 px-3">State / Union Territory</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Enrolled Headcount</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Disclosure Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                  {studentStatesData.map((row) => (
                    <tr key={row.state} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-3 font-medium text-[#201E1E]">{row.state}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {formatPrivacyCount(row.count, row.isSuppressed)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {row.isSuppressed ? (
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70 text-xs font-medium">
                            Masked (&lt; 5 Rule)
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#ECFDF3] text-[#067647] border border-[#067647]/25 text-xs font-medium">
                            Public Aggregate
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── POPULATION: TEACHING FACULTY ────────────────────── */}
      {population === 'faculty' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Women Faculty"
              value="34.9%"
              subtitle="74 Women Professors & Lecturers"
              icon={HeartHandshake}
              className="border-t-2 border-t-[#047857]"
            />
            <StatCard
              title="Faculty Parity Index"
              value="0.54"
              subtitle="Female / Male Ratio"
              icon={Users}
              className="border-t-2 border-t-[#2957A4]"
            />
            <StatCard
              title="State Domiciles"
              value="14 States"
              subtitle="Permanent Residence"
              icon={MapPin}
              className="border-t-2 border-t-[#D2AE6D]"
            />
            <StatCard
              title="International Faculty"
              value="< 5"
              subtitle="Expatriate Scholars (Privacy Suppressed)"
              icon={Globe}
              className="border-t-2 border-t-[#6D28D9]"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <figure
              aria-label="Teaching faculty gender breakdown donut chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#201E1E]">Teaching Faculty Gender Breakdown</h4>
                  <p className="text-xs text-[#475569]">Regular faculty cohort by verified personnel records</p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Static Reference Baseline
                </Badge>
              </div>
              <DonutChart
                data={[
                  { name: 'Male Faculty', count: 138 },
                  { name: 'Female Faculty', count: 74 }
                ]}
                colors={[COLORS.primary, COLORS.teal]}
              />
            </figure>

            <figure
              aria-label="Faculty home state distribution bar chart"
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#201E1E]">Faculty Home State Distribution</h4>
                  <p className="text-xs text-[#475569]">Reportable domiciles with faculty count &ge; 5</p>
                </div>
                <Badge
                  variant="outline"
                  className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
                >
                  Privacy Suppressed (&lt; 5)
                </Badge>
              </div>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={reportableFacultyStates}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                    <YAxis
                      type="category"
                      dataKey="state"
                      width={116}
                      tick={{ fontSize: 12, fill: '#475569' }}
                      tickLine={false}
                      stroke="#CBD5E1"
                    />
                    <Tooltip content={<DiversityStateTooltip />} />
                    <Bar dataKey="count" name="Teaching Faculty" fill={COLORS.teal} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>
          </div>

          {/* Faculty Domicile Governance Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-semibold text-[#201E1E]">
                  Faculty Home State Governance Summary
                </h4>
                <p className="text-xs text-[#475569]">
                  Aggregate faculty domicile distribution honoring small-cell privacy suppression
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
              >
                Static Reference Baseline
              </Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-xs text-left min-w-[460px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th scope="col" className="py-2.5 px-3">State Group</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Faculty Headcount</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Disclosure Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                  {facultyStatesData.map((row) => (
                    <tr key={row.state} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-3 font-medium text-[#201E1E]">{row.state}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {formatPrivacyCount(row.count, row.isSuppressed)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {row.isSuppressed ? (
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70 text-xs font-medium">
                            Masked (&lt; 5 Rule)
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#ECFDF3] text-[#067647] border border-[#067647]/25 text-xs font-medium">
                            Public Aggregate
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── POPULATION: NON-TEACHING STAFF ──────────────────── */}
      {population === 'staff' && (
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center mx-auto">
            <Building2 className="w-5 h-5 text-[#2957A4]" aria-hidden="true" />
          </div>
          <div className="flex justify-center">
            <Badge
              variant="outline"
              className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
            >
              HR ERP Integration Pending
            </Badge>
          </div>
          <h4 className="text-sm font-semibold text-[#201E1E]">
            Non-Teaching Staff Diversity Awaiting HR Integration
          </h4>
          <p className="text-xs text-[#475569] max-w-lg mx-auto leading-relaxed">
            Administrative, technical, and support staff establishment records are managed within the university central HR system.
            Demographic, gender, and regional indicators will populate automatically upon synchronizing the staff roster.
          </p>
        </div>
      )}
    </div>
  );
}
