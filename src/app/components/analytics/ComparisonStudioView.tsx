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
import {
  Scale,
  BarChart3,
  Award,
  Layers,
  ArrowUpDown,
  Check,
  RotateCcw
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { useOptionalDashboardWorkspace } from '../../contexts/DashboardWorkspaceContext';

interface ComparisonStudioViewProps {
  departments: Array<{ id: string; name: string; shortName?: string }>;
  academicYears: string[];
  tooltipComponent: React.ComponentType<any>;
}

const COLORS = {
  primary: '#2957A4',
  teal: '#047857',
  purple: '#6D28D9',
  gold: '#D2AE6D'
};

export function ComparisonStudioView({
  departments: _departments,
  academicYears,
  tooltipComponent: TooltipComponent
}: ComparisonStudioViewProps) {
  const workspace = useOptionalDashboardWorkspace();
  const [fallbackMode, setFallbackMode] = useState<
    'single_metric' | 'multi_metric' | 'multi_year' | 'target_vs_actual' | 'ranking' | 'normalized'
  >('single_metric');

  const [fallbackSelectedMetric, setFallbackSelectedMetric] = useState<string>('research_publications');
  const [fallbackSelectedDepartments, setFallbackSelectedDepartments] = useState<string[]>([
    'AI and Data Science Engineering',
    'Computer Science and Engineering',
    'Electronics and Communication Engg',
    'Mechanical and Automobile Engg'
  ]);
  const [fallbackNormalizeBy, setFallbackNormalizeBy] = useState<string>('faculty');

  const mode = workspace ? workspace.tabLocalFilters.comparison.mode : fallbackMode;
  const setMode = (m: typeof fallbackMode) => {
    if (workspace) workspace.updateComparisonLocal({ mode: m });
    else setFallbackMode(m);
  };

  const selectedMetric = workspace ? workspace.tabLocalFilters.comparison.selectedMetric : fallbackSelectedMetric;
  const setSelectedMetric = (m: string) => {
    if (workspace) workspace.updateComparisonLocal({ selectedMetric: m });
    else setFallbackSelectedMetric(m);
  };

  const selectedDepartments = workspace
    ? workspace.tabLocalFilters.comparison.selectedDepartments
    : fallbackSelectedDepartments;
  const setSelectedDepartments = (updater: string[] | ((prev: string[]) => string[])) => {
    if (workspace) {
      const next =
        typeof updater === 'function'
          ? updater(workspace.tabLocalFilters.comparison.selectedDepartments)
          : updater;
      workspace.updateComparisonLocal({ selectedDepartments: next });
    } else {
      setFallbackSelectedDepartments(updater);
    }
  };

  const normalizeBy = workspace ? workspace.tabLocalFilters.comparison.normalizeBy : fallbackNormalizeBy;
  const setNormalizeBy = (n: string) => {
    if (workspace) workspace.updateComparisonLocal({ normalizeBy: n });
    else setFallbackNormalizeBy(n);
  };

  // Institutional baseline comparison dataset (Static Reference Benchmark Baseline)
  const baseDeptData = [
    { name: 'ADSE', fullName: 'AI and Data Science Engineering', pubs: 142, citations: 920, faculty: 48, students: 1162, placed: 290, grantsCr: 0.85 },
    { name: 'CSE', fullName: 'Computer Science and Engineering', pubs: 168, citations: 1140, faculty: 41, students: 1160, placed: 310, grantsCr: 0.62 },
    { name: 'ECE', fullName: 'Electronics and Communication Engg', pubs: 64, citations: 410, faculty: 28, students: 560, placed: 185, grantsCr: 0.45 },
    { name: 'MECH', fullName: 'Mechanical and Automobile Engg', pubs: 48, citations: 215, faculty: 32, students: 410, placed: 125, grantsCr: 0.22 },
    { name: 'S&H', fullName: 'Sciences and Humanities', pubs: 22, citations: 90, faculty: 26, students: 980, placed: 0, grantsCr: 0.12 },
    { name: 'EEE', fullName: 'Electrical and Electronics Engg', pubs: 10, citations: 34, faculty: 15, students: 260, placed: 95, grantsCr: 0.02 }
  ];

  const handleToggleDept = (name: string) => {
    setSelectedDepartments((prev) => {
      if (prev.includes(name)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== name);
      }
      return [...prev, name];
    });
  };

  const handleSelectAllDepts = () => {
    if (selectedDepartments.length === baseDeptData.length) {
      setSelectedDepartments(['AI and Data Science Engineering', 'Computer Science and Engineering']);
    } else {
      setSelectedDepartments(baseDeptData.map((d) => d.fullName));
    }
  };

  // Filtered dataset for rendering
  const activeRecords = baseDeptData.filter(
    (d) => selectedDepartments.includes(d.fullName) || selectedDepartments.includes(d.name)
  );

  // Normalized records
  const normalizedRecords = activeRecords
    .map((d) => {
      const fac = d.faculty || 1;
      const pubsPerFac = Number((d.pubs / fac).toFixed(2));
      const sfr = Number((d.students / fac).toFixed(1));
      const grantsPerFacLakhs = Number(((d.grantsCr * 100) / fac).toFixed(2));
      return {
        ...d,
        pubsPerFac,
        sfr,
        grantsPerFacLakhs
      };
    })
    .sort((a, b) => b.pubsPerFac - a.pubsPerFac);

  // Ranked records
  const rankedRecords = [...baseDeptData]
    .sort((a, b) => b.pubs - a.pubs)
    .map((r, idx) => ({
      ...r,
      rank: idx + 1
    }));

  // Target vs Actual records
  const targetVsActualData = [
    { criterion: 'Criterion 1: Curricular Aspects', score: 3.88, target: 3.90 },
    { criterion: 'Criterion 2: Teaching-Learning & Evaluation', score: 3.85, target: 3.88 },
    { criterion: 'Criterion 3: Research & Innovations', score: 3.72, target: 3.80 },
    { criterion: 'Criterion 4: Infrastructure', score: 3.90, target: 3.90 },
    { criterion: 'Criterion 5: Student Support', score: 3.82, target: 3.85 },
    { criterion: 'Criterion 6: Governance', score: 3.75, target: 3.80 },
    { criterion: 'Criterion 7: Institutional Values', score: 3.92, target: 3.95 }
  ];

  const isAllSelected = selectedDepartments.length === baseDeptData.length;

  return (
    <div className="space-y-6">
      {/* Comparison Studio Header & Mode Switcher */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EEF3FB] flex items-center justify-center shrink-0">
              <Scale className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#201E1E]">
                  Advanced Comparison Studio
                </h3>
                <Badge
                  variant="outline"
                  className="text-[11px] font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Static Reference Baseline
                </Badge>
              </div>
              <p className="text-xs text-[#475569]">
                Cross-entity benchmarking and institutional attainment reference profiles
                {academicYears && academicYears.length > 0 ? ` • Session Context: ${academicYears.join(', ')}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSelectAllDepts}
              className="h-8 text-xs font-medium text-[#2957A4] border-[#2957A4]/30 hover:bg-[#EEF3FB] hover:text-[#1E407A]"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
              {isAllSelected ? 'Reset 2 Entities' : 'Select All Departments'}
            </Button>
          </div>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E2E8F0]">
          {([
            { id: 'single_metric', label: '1. Single-Metric Comparison', icon: BarChart3 },
            { id: 'multi_metric', label: '2. Multi-Metric Matrix', icon: Layers },
            { id: 'normalized', label: '3. Normalized (per Faculty / SFR)', icon: Scale },
            { id: 'ranking', label: '4. Institutional Rankings', icon: ArrowUpDown },
            { id: 'target_vs_actual', label: '5. Target vs Actual Attainment', icon: Award }
          ] as const).map((m) => {
            const Icon = m.icon;
            const isActive = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setMode(m.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  isActive
                    ? 'bg-[#2957A4] text-white font-semibold shadow-xs'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#201E1E] hover:bg-[#F8FAFC] font-medium'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-[#475569]'}`} aria-hidden="true" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Entity Selection Filter Chips */}
      {mode !== 'target_vs_actual' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold text-[#201E1E]">
              Compare Departments ({selectedDepartments.length} Selected)
            </span>
            <span className="text-[11px] text-[#475569]">
              Click to toggle entity inclusion (minimum 1 unit active)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {baseDeptData.map((d) => {
              const isSelected = selectedDepartments.includes(d.fullName) || selectedDepartments.includes(d.name);
              const isLockedLast = isSelected && selectedDepartments.length === 1;
              return (
                <button
                  key={d.name}
                  type="button"
                  aria-pressed={isSelected}
                  aria-disabled={isLockedLast}
                  title={isLockedLast ? 'At least one department must remain selected' : `Toggle ${d.fullName}`}
                  onClick={() => handleToggleDept(d.fullName)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    isSelected
                      ? 'bg-[#EEF3FB] border-[#2957A4]/40 text-[#2957A4] font-semibold'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-white hover:text-[#201E1E]'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />}
                  <span>{d.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MODE 1: SINGLE METRIC COMPARISON ────────────────── */}
      {mode === 'single_metric' && (
        <figure
          aria-label="Cross-department single metric comparison bar chart"
          className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Cross-Department Single Metric Comparison
              </h4>
              <p className="text-xs text-[#475569]">
                Direct comparative bar distribution across active selected academic units
              </p>
            </div>
            <div className="w-full sm:w-64">
              <Select value={selectedMetric} onValueChange={setSelectedMetric}>
                <SelectTrigger aria-label="Select comparison metric" className="h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]">
                  <SelectValue placeholder="Select Metric" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="research_publications">Research Publications (Scopus / WoS)</SelectItem>
                  <SelectItem value="research_citations">Approved Citations</SelectItem>
                  <SelectItem value="faculty_count">Teaching Faculty Strength</SelectItem>
                  <SelectItem value="students_enrolled">Enrolled Students</SelectItem>
                  <SelectItem value="placements_placed">Placed Students</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeRecords} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                <YAxis width={54} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                <Tooltip content={<TooltipComponent />} />
                <Bar
                  dataKey={
                    selectedMetric === 'research_publications' ? 'pubs' :
                    selectedMetric === 'research_citations' ? 'citations' :
                    selectedMetric === 'faculty_count' ? 'faculty' :
                    selectedMetric === 'students_enrolled' ? 'students' : 'placed'
                  }
                  name="Value"
                  fill={COLORS.primary}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}

      {/* ── MODE 2: MULTI-METRIC MATRIX ─────────────────────── */}
      {mode === 'multi_metric' && (
        <div className="space-y-6">
          <figure
            aria-label="Multi-metric correlation bar chart"
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h4 className="text-sm font-semibold text-[#201E1E]">
                  Multi-Metric Correlation Matrix
                </h4>
                <p className="text-xs text-[#475569]">
                  Comparative evaluation across Publications, Citations, Faculty Strength, and Placements
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
              >
                Dual-Scaled
              </Badge>
            </div>

            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeRecords} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <YAxis yAxisId="left" width={48} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <YAxis yAxisId="right" width={54} orientation="right" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <Tooltip content={<TooltipComponent />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar yAxisId="left" dataKey="pubs" name="Publications" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="left" dataKey="faculty" name="Faculty" fill={COLORS.teal} radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="citations" name="Citations (Right)" fill={COLORS.purple} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </figure>

          {/* Contained Multi-Metric Matrix Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-[#201E1E]">
                  Department Comparison Matrix ({activeRecords.length} Active Units)
                </h4>
                <p className="text-xs text-[#475569]">
                  Side-by-side multi-indicator breakdown for selected academic units
                </p>
              </div>
              <Badge
                variant="outline"
                className="text-xs bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
              >
                Static Reference Baseline
              </Badge>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
              <table className="w-full text-xs text-left min-w-[680px]">
                <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                  <tr>
                    <th scope="col" className="py-2.5 px-3">Department</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Publications</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Citations</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Faculty</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Students</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Placements</th>
                    <th scope="col" className="py-2.5 px-3 text-right">Grants (₹ Cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                  {activeRecords.map((row) => (
                    <tr key={row.name} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-[#201E1E]">
                        <span>{row.fullName}</span>
                        <span className="ml-1.5 text-xs font-medium text-[#475569]">({row.name})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#2957A4] tabular-nums">{row.pubs}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.citations.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.faculty}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.students.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{row.placed}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#067647] tabular-nums">
                        {row.grantsCr.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── MODE 3: NORMALIZED COMPARISON ───────────────────── */}
      {mode === 'normalized' && (
        <figure
          aria-label="Normalized department performance bar chart"
          className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Normalized Performance (Controlled for Faculty / Size)
              </h4>
              <p className="text-xs text-[#475569]">
                Fair institutional assessment adjusting for department size variance
              </p>
            </div>
            <div className="w-full sm:w-64">
              <Select value={normalizeBy} onValueChange={setNormalizeBy}>
                <SelectTrigger aria-label="Select normalization basis" className="h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]">
                  <SelectValue placeholder="Normalize Metric" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="faculty">Publications per Faculty Member</SelectItem>
                  <SelectItem value="sfr">Student-to-Faculty Ratio (SFR)</SelectItem>
                  <SelectItem value="grants">Grants per Faculty (₹ Lakhs)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={normalizedRecords} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                <YAxis width={48} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                <Tooltip content={<TooltipComponent />} />
                <Bar
                  dataKey={
                    normalizeBy === 'faculty' ? 'pubsPerFac' :
                    normalizeBy === 'sfr' ? 'sfr' : 'grantsPerFacLakhs'
                  }
                  name={
                    normalizeBy === 'faculty' ? 'Papers / Faculty' :
                    normalizeBy === 'sfr' ? 'SFR Ratio (:1)' : 'Grants (₹ Lakhs / Faculty)'
                  }
                  fill={COLORS.teal}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}

      {/* ── MODE 4: RANKING TABLE ───────────────────────────── */}
      {mode === 'ranking' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Department Performance Standings &amp; Hierarchy
              </h4>
              <p className="text-xs text-[#475569]">
                Institutional rank order derived from reference publication output
              </p>
            </div>
            <Badge
              variant="outline"
              className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
            >
              Sorted by Publications
            </Badge>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-xs text-left min-w-[640px]">
              <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                <tr>
                  <th scope="col" className="py-2.5 px-3">Rank</th>
                  <th scope="col" className="py-2.5 px-3">Department</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Publications</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Citations</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Faculty</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Pubs / Faculty</th>
                  <th scope="col" className="py-2.5 px-3 text-right">Placements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                {rankedRecords.map((row) => (
                  <tr key={row.name} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold tabular-nums ${
                          row.rank === 1
                            ? 'bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70'
                            : row.rank === 2
                            ? 'bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/25'
                            : row.rank === 3
                            ? 'bg-[#ECFDF3] text-[#067647] border border-[#067647]/25'
                            : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                        }`}
                      >
                        #{row.rank}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#201E1E]">{row.fullName}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#2957A4] tabular-nums">{row.pubs}</td>
                    <td className="py-2.5 px-3 text-right font-medium tabular-nums">{row.citations.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{row.faculty}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#067647] tabular-nums">
                      {(row.pubs / (row.faculty || 1)).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium tabular-nums">{row.placed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── MODE 5: TARGET VS ACTUAL ────────────────────────── */}
      {mode === 'target_vs_actual' && (
        <figure
          aria-label="NAAC accreditation target vs actual attainment bar chart"
          className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <div>
              <h4 className="text-sm font-semibold text-[#201E1E]">
                NAAC Accreditation Target vs Actual Attainment
              </h4>
              <p className="text-xs text-[#475569]">
                Assessed CGPA score standing across Cycle 4 SSR criteria (Scale 3.0 to 4.0)
              </p>
            </div>
            <Badge
              variant="outline"
              className="text-xs bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
            >
              Grade A++ Benchmark
            </Badge>
          </div>

          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={targetVsActualData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="criterion"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickFormatter={(val: string) => val.split(':')[0]}
                  tickLine={false}
                  stroke="#CBD5E1"
                />
                <YAxis
                  domain={[3.0, 4.0]}
                  width={42}
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickLine={false}
                  stroke="#CBD5E1"
                />
                <Tooltip content={<TooltipComponent isNaac={true} />} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Bar dataKey="score" name="Assessed Standing (out of 4.0)" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
                <Bar dataKey="target" name="Institutional Target" fill={COLORS.gold} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </div>
  );
}
