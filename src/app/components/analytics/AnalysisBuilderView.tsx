import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  Sparkles,
  BarChart2,
  PieChart as PieIcon,
  TrendingUp,
  Table as TableIcon,
  Save,
  Check,
  Layers,
  Palette,
  Info,
  Sliders
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../ui/dialog';

interface AnalysisBuilderViewProps {
  onSaveWidget?: (widgetConfig: any) => void;
  tooltipComponent: React.ComponentType<any>;
}

const DOMAINS = [
  { id: 'research', label: 'Research & Innovation', color: '#6D28D9' },
  { id: 'faculty', label: 'Teaching Faculty', color: '#047857' },
  { id: 'students', label: 'Student Analytics', color: '#2957A4' },
  { id: 'placements', label: 'Placements & Internships', color: '#B45309' },
  { id: 'diversity', label: 'Diversity & Inclusion', color: '#0284C7' },
  { id: 'achievements', label: 'Achievements & Outreach', color: '#9D174D' },
  { id: 'governance', label: 'Data Quality & Governance', color: '#0F766E' }
];

const METRICS: Record<string, Array<{ id: string; name: string; unit: string }>> = {
  research: [
    { id: 'pubs', name: 'Total Publications (Scopus / WoS)', unit: 'papers' },
    { id: 'citations', name: 'Approved Citations', unit: 'citations' },
    { id: 'grants', name: 'Extramural Grants (₹ Lakhs)', unit: '₹ Lakhs' },
    { id: 'consultancy', name: 'Consultancy Inflow (₹ Lakhs)', unit: '₹ Lakhs' },
    { id: 'patents', name: 'Patents Granted', unit: 'patents' }
  ],
  faculty: [
    { id: 'faculty_count', name: 'Teaching Faculty Headcount', unit: 'faculty' },
    { id: 'phd_count', name: 'PhD Degree Holders', unit: 'holders' },
    { id: 'sfr', name: 'Student-to-Faculty Ratio (SFR)', unit: ':1' }
  ],
  students: [
    { id: 'students_count', name: 'Enrolled Student Cohort', unit: 'students' },
    { id: 'ug_count', name: 'Undergraduate Enrolment', unit: 'students' },
    { id: 'pg_count', name: 'Postgraduate Enrolment', unit: 'students' }
  ],
  placements: [
    { id: 'placed_count', name: 'Distinct Placed Students', unit: 'students' },
    { id: 'offers_count', name: 'Total Job Offers', unit: 'offers' },
    { id: 'avg_ctc', name: 'Average Salary Package (CTC)', unit: '₹ LPA' }
  ],
  diversity: [
    { id: 'female_count', name: 'Female Student Enrolment', unit: 'students' },
    { id: 'state_count', name: 'State Representation', unit: 'states' }
  ],
  achievements: [
    { id: 'awards_count', name: 'Awards & Honors Conferred', unit: 'awards' },
    { id: 'talks_count', name: 'Invited Keynotes & Lectures', unit: 'talks' }
  ],
  governance: [
    { id: 'verification_rate', name: 'Record Approval Rate', unit: '%' }
  ]
};

const CHART_TYPES = [
  { id: 'bar', label: 'Bar Chart', icon: BarChart2 },
  { id: 'line', label: 'Line Chart', icon: TrendingUp },
  { id: 'area', label: 'Area Chart', icon: Layers },
  { id: 'donut', label: 'Donut Chart', icon: PieIcon },
  { id: 'table', label: 'Data Table', icon: TableIcon }
] as const;

const COLOR_THEMES = [
  { id: 'christ', name: 'CHRIST Blue', primary: '#2957A4', accent: '#D2AE6D' },
  { id: 'teal', name: 'Emerald Teal', primary: '#047857', accent: '#0284C7' },
  { id: 'purple', name: 'Imperial Violet', primary: '#6D28D9', accent: '#2957A4' },
  { id: 'amber', name: 'Academic Amber', primary: '#B45309', accent: '#2957A4' }
] as const;

export function AnalysisBuilderView({
  onSaveWidget,
  tooltipComponent: TooltipComponent
}: AnalysisBuilderViewProps) {
  const [selectedDomain, setSelectedDomain] = useState<string>('research');
  const [selectedMetric, setSelectedMetric] = useState<string>('pubs');
  const [dimension, setDimension] = useState<string>('department');
  const [chartType, setChartType] = useState<string>('bar');
  const [colorTheme, setColorTheme] = useState<string>('christ');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [dashboardTarget, setDashboardTarget] = useState<string>('Executive Workspace');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Available metrics for the selected domain
  const availableMetrics = METRICS[selectedDomain] || [];

  // Active theme colors
  const activeTheme = COLOR_THEMES.find((t) => t.id === colorTheme) || COLOR_THEMES[0];

  // Dynamic preview reference dataset
  const previewData = useMemo(() => {
    if (dimension === 'department') {
      return [
        { name: 'ADSE', value: 142, label: 'AI and Data Science Engineering' },
        { name: 'CSE', value: 168, label: 'Computer Science and Engineering' },
        { name: 'ECE', value: 64, label: 'Electronics and Communication Engg' },
        { name: 'MECH', value: 48, label: 'Mechanical and Automobile Engg' },
        { name: 'S&H', value: 22, label: 'Sciences and Humanities' },
        { name: 'EEE', value: 10, label: 'Electrical and Electronics Engg' }
      ];
    }
    if (dimension === 'year') {
      return [
        { name: 'AY 2023–24', value: 215 },
        { name: 'AY 2024–25', value: 198 },
        { name: 'AY 2025–26', value: 208 },
        { name: 'AY 2026–27', value: 112 }
      ];
    }
    return [
      { name: 'Undergraduate', value: 4620 },
      { name: 'Postgraduate', value: 180 },
      { name: 'Doctoral', value: 0 }
    ];
  }, [dimension, selectedMetric]);

  const currentDomainObj = DOMAINS.find((d) => d.id === selectedDomain) || DOMAINS[0];
  const currentMetricObj = availableMetrics.find((m) => m.id === selectedMetric) || availableMetrics[0];
  const currentChartObj = CHART_TYPES.find((c) => c.id === chartType) || CHART_TYPES[0];
  const dimensionLabel =
    dimension === 'department' ? 'Department' : dimension === 'year' ? 'Academic Year' : 'Academic Level';
  const chartTitle = customTitle.trim() || `${currentMetricObj?.name || 'Analysis'} by ${dimensionLabel}`;

  const handleSaveToDashboard = () => {
    if (onSaveWidget) {
      onSaveWidget({
        title: chartTitle,
        domain: selectedDomain,
        metric: selectedMetric,
        dimension,
        chartType,
        theme: colorTheme,
        dashboard: dashboardTarget
      });
    }
    setSavedSuccess(true);
    setTimeout(() => {
      setIsSaveModalOpen(false);
      setSavedSuccess(false);
    }, 1200);
  };

  return (
    <div className="space-y-6">
      {/* Studio Workspace Header & 5-Step Progress Rail */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EEF3FB] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#201E1E]">
                  Interactive Custom Analysis Builder
                </h3>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
                >
                  Visual Widget Designer
                </Badge>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Sample Reference Preview
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Configure institutional domain, target metric, grouping dimension, chart type, and visual palette across 5 structured steps
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => setIsSaveModalOpen(true)}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] shadow-xs self-start sm:self-auto shrink-0"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Save to My Dashboards
          </Button>
        </div>

        {/* Visual 5-Step Summary Track */}
        <ol
          aria-label="Five-step widget configuration progress"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-[#E2E8F0]"
        >
          {[
            { step: 1, title: '1. Institutional Domain', value: currentDomainObj.label },
            { step: 2, title: '2. Target Metric', value: currentMetricObj?.name || 'Select Metric' },
            { step: 3, title: '3. Group By (Dimension)', value: dimensionLabel },
            { step: 4, title: '4. Visualization', value: currentChartObj.label },
            { step: 5, title: '5. Palette Theme', value: activeTheme.name }
          ].map((item) => (
            <li
              key={item.step}
              className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-start gap-2.5 min-w-0"
            >
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#2957A4] text-white text-xs font-bold shrink-0 mt-0.5 tabular-nums">
                {item.step}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#475569] truncate">{item.title}</p>
                <p className="text-xs font-semibold text-[#201E1E] truncate">{item.value}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Main Two-Pane Studio: Configuration Workbench (Left) + Visual Preview Canvas (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Pane: 5-Step Configuration Controls */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
              <h4 className="text-sm font-semibold text-[#201E1E]">Widget Configuration</h4>
            </div>
            <span className="text-xs font-medium text-[#475569]">5 Steps</span>
          </div>

          <div className="space-y-4">
            {/* Step 1: Institutional Domain */}
            <div>
              <label htmlFor="builder-domain" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                1. Institutional Domain
              </label>
              <Select
                value={selectedDomain}
                onValueChange={(v) => {
                  setSelectedDomain(v);
                  const first = METRICS[v]?.[0]?.id || 'pubs';
                  setSelectedMetric(first);
                }}
              >
                <SelectTrigger
                  id="builder-domain"
                  aria-label="1. Institutional Domain"
                  className="h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                >
                  <SelectValue placeholder="Domain" />
                </SelectTrigger>
                <SelectContent>
                  {DOMAINS.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Step 2: Target Metric */}
            <div>
              <label htmlFor="builder-metric" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                2. Target Metric
              </label>
              <Select value={selectedMetric} onValueChange={setSelectedMetric}>
                <SelectTrigger
                  id="builder-metric"
                  aria-label="2. Target Metric"
                  className="h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                >
                  <SelectValue placeholder="Metric" />
                </SelectTrigger>
                <SelectContent>
                  {availableMetrics.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Step 3: Group By (Dimension) */}
            <div>
              <label htmlFor="builder-dimension" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                3. Group By (Dimension)
              </label>
              <Select value={dimension} onValueChange={setDimension}>
                <SelectTrigger
                  id="builder-dimension"
                  aria-label="3. Group By (Dimension)"
                  className="h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                >
                  <SelectValue placeholder="Dimension" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="department">Academic Department</SelectItem>
                  <SelectItem value="year">Academic Year (Multi-Year)</SelectItem>
                  <SelectItem value="level">Academic Program Level</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Step 4: Visualization */}
            <div>
              <span className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                4. Visualization
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="group" aria-label="4. Visualization">
                {CHART_TYPES.map((c) => {
                  const Icon = c.icon;
                  const isActive = chartType === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setChartType(c.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 ${
                        isActive
                          ? 'bg-[#EEF3FB] border-[#2957A4] text-[#2957A4] font-semibold'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-white hover:text-[#201E1E] font-medium'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 5: Palette Theme & Custom Title */}
            <div>
              <span className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                5. Palette Theme
              </span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="5. Palette Theme">
                {COLOR_THEMES.map((t) => {
                  const isActive = colorTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setColorTheme(t.id)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 ${
                        isActive
                          ? 'bg-[#EEF3FB] border-[#2957A4] text-[#201E1E] font-semibold'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-white hover:text-[#201E1E] font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.primary }} />
                        <span className="w-3 h-3 rounded-full -ml-1 border border-white" style={{ backgroundColor: t.accent }} />
                      </span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Visualization Title */}
            <div>
              <label htmlFor="builder-custom-title" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
                Custom Visualization Title (Optional)
              </label>
              <input
                id="builder-custom-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={`e.g. ${chartTitle}`}
                className="w-full h-9 text-xs bg-white border border-[#E2E8F0] rounded-lg px-3 text-[#201E1E] placeholder-[#475569]/70 focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
              />
            </div>
          </div>
        </div>

        {/* Right Pane: Interactive Widget Preview Canvas */}
        <figure
          aria-label={`Analysis builder preview: ${chartTitle}`}
          className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-[#201E1E] leading-snug">{chartTitle}</h4>
              <p className="text-xs text-[#475569] mt-0.5">
                Interactive reference preview shaped by selected dimension ({dimensionLabel}) and unit ({currentMetricObj?.unit || 'count'})
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Badge
                variant="outline"
                className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
              >
                <Palette className="w-3 h-3 mr-1" aria-hidden="true" />
                {activeTheme.name}
              </Badge>
              <Badge
                variant="outline"
                className="text-xs bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
              >
                Reference Preview
              </Badge>
            </div>
          </div>

          {/* Render Chart or Table by Visualization Selection */}
          <div className="h-80 w-full min-w-0">
            {chartType === 'bar' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <YAxis width={54} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <Tooltip content={<TooltipComponent />} />
                  <Bar
                    dataKey="value"
                    name={currentMetricObj?.name || 'Value'}
                    fill={activeTheme.primary}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartType === 'line' && (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={previewData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <YAxis width={54} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <Tooltip content={<TooltipComponent />} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={currentMetricObj?.name || 'Value'}
                    stroke={activeTheme.primary}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: activeTheme.primary }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}

            {chartType === 'area' && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={previewData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <YAxis width={54} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                  <Tooltip content={<TooltipComponent />} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name={currentMetricObj?.name || 'Value'}
                    stroke={activeTheme.primary}
                    fill={activeTheme.primary}
                    fillOpacity={0.18}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {chartType === 'donut' && (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={previewData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={84}
                    innerRadius={52}
                    paddingAngle={3}
                  >
                    {previewData.map((_, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={[activeTheme.primary, activeTheme.accent, '#047857', '#6D28D9', '#0284C7', '#475569'][idx % 6]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<TooltipComponent />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                </PieChart>
              </ResponsiveContainer>
            )}

            {chartType === 'table' && (
              <div className="overflow-x-auto h-full rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-xs text-left min-w-[380px]">
                  <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
                    <tr>
                      <th scope="col" className="py-2.5 px-3">#</th>
                      <th scope="col" className="py-2.5 px-3">Entity / Dimension</th>
                      <th scope="col" className="py-2.5 px-3 text-right">
                        Value ({currentMetricObj?.unit || 'count'})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
                    {previewData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-3 text-[#475569] tabular-nums">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-semibold text-[#201E1E]">{row.name}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#2957A4] tabular-nums">
                          {row.value.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#2957A4] shrink-0" aria-hidden="true" />
              Preview series uses static sample values; backend widget persistence is not yet connected.
            </span>
            <span className="font-medium text-[#201E1E]">
              {currentDomainObj.label} &bull; {currentChartObj.label}
            </span>
          </div>
        </figure>
      </div>

      {/* Save Widget to Dashboard Dialog */}
      <Dialog open={isSaveModalOpen} onOpenChange={setIsSaveModalOpen}>
        <DialogContent className="w-[min(95vw,28rem)] bg-white border border-[#E2E8F0] p-5 rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-[#201E1E]">
              Save Widget to My Dashboards
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 rounded-lg bg-[#FFF4D8] border border-[#D2AE6D]/70 text-xs text-[#5C4518] flex items-start gap-2">
              <Info className="w-4 h-4 text-[#8A5C00] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Preview Mode:</strong> Submitting sends your widget specification to the local workspace handler; permanent dashboard saving awaits backend persistence support.
              </span>
            </div>

            <div>
              <label htmlFor="save-widget-title" className="block text-xs font-semibold text-[#201E1E] mb-1">
                Widget Title
              </label>
              <input
                id="save-widget-title"
                type="text"
                value={chartTitle}
                disabled
                className="w-full text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 text-[#475569]"
              />
            </div>

            <div>
              <label htmlFor="save-widget-target" className="block text-xs font-semibold text-[#201E1E] mb-1">
                Target Dashboard Workspace
              </label>
              <Select value={dashboardTarget} onValueChange={setDashboardTarget}>
                <SelectTrigger
                  id="save-widget-target"
                  aria-label="Target Dashboard Workspace"
                  className="w-full h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                >
                  <SelectValue placeholder="Select Dashboard" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Executive Workspace">Executive Workspace (Default)</SelectItem>
                  <SelectItem value="NAAC Criterion 3 Kit">NAAC Criterion 3 Research Kit</SelectItem>
                  <SelectItem value="Dean Academic Review">Dean&apos;s Academic Review</SelectItem>
                  <SelectItem value="Career & Placements">Placement &amp; Career Readiness</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {savedSuccess && (
              <div
                role="status"
                className="p-3 bg-[#ECFDF3] border border-[#067647]/30 rounded-lg text-xs text-[#067647] font-medium flex items-start gap-2"
              >
                <Check className="w-4 h-4 text-[#067647] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Widget configuration dispatched for {dashboardTarget} (session preview only — not permanently saved).
                </span>
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsSaveModalOpen(false)}
              className="h-8 text-xs border-[#E2E8F0] text-[#475569] hover:text-[#201E1E]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveToDashboard}
              className="h-8 text-xs text-white bg-[#2957A4] hover:bg-[#1E407A] font-semibold shadow-xs"
            >
              Save Widget
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
