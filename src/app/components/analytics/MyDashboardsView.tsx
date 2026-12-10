import React, { useState } from 'react';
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
import {
  LayoutGrid,
  Plus,
  Trash2,
  FolderOpen,
  RotateCcw,
  CheckCircle2,
  Info
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

interface MyDashboardsViewProps {
  tooltipComponent: React.ComponentType<any>;
  onNavigateToBuilder?: () => void;
}

interface DashboardWidget {
  id: string;
  title: string;
  domain: string;
  chartType: 'bar' | 'line' | 'donut';
  color: string;
  data: Array<{ name: string; value: number }>;
}

const TEMPLATES = [
  {
    id: 'exec',
    name: 'Executive Workspace',
    description: 'High-level university executive performance cockpit with cross-domain KPIs',
    widgets: [
      {
        id: 'w-1',
        title: 'Publications by Academic Department',
        domain: 'Research',
        chartType: 'bar' as const,
        color: '#2957A4',
        data: [
          { name: 'ADSE', value: 142 },
          { name: 'CSE', value: 168 },
          { name: 'ECE', value: 64 },
          { name: 'MECH', value: 48 },
          { name: 'S&H', value: 22 },
          { name: 'EEE', value: 10 }
        ]
      },
      {
        id: 'w-2',
        title: 'Student Cohort by Program Level',
        domain: 'Students',
        chartType: 'donut' as const,
        color: '#047857',
        data: [
          { name: 'Undergraduate (UG)', value: 4620 },
          { name: 'Postgraduate (PG)', value: 180 },
          { name: 'Doctoral (PhD)', value: 0 }
        ]
      },
      {
        id: 'w-3',
        title: 'Multi-Year Approved Citations Trend',
        domain: 'Research',
        chartType: 'line' as const,
        color: '#6D28D9',
        data: [
          { name: 'AY 2023–24', value: 2420 },
          { name: 'AY 2024–25', value: 1100 },
          { name: 'AY 2025–26', value: 320 },
          { name: 'AY 2026–27', value: 80 }
        ]
      },
      {
        id: 'w-4',
        title: 'Corporate Placement CTC Distribution',
        domain: 'Placements',
        chartType: 'bar' as const,
        color: '#B45309',
        data: [
          { name: '< 5 LPA', value: 180 },
          { name: '5–8 LPA', value: 680 },
          { name: '8–12 LPA', value: 210 },
          { name: '12–15 LPA', value: 48 },
          { name: '15+ LPA', value: 15 }
        ]
      }
    ]
  },
  {
    id: 'naac',
    name: 'NAAC Criterion 3 Research Kit',
    description: 'Targeted research publications, citations, grants, and IPR analytical suite',
    widgets: [
      {
        id: 'w-1',
        title: 'Publications by Academic Department',
        domain: 'Research',
        chartType: 'bar' as const,
        color: '#2957A4',
        data: [
          { name: 'ADSE', value: 142 },
          { name: 'CSE', value: 168 },
          { name: 'ECE', value: 64 },
          { name: 'MECH', value: 48 },
          { name: 'S&H', value: 22 },
          { name: 'EEE', value: 10 }
        ]
      },
      {
        id: 'w-3',
        title: 'Multi-Year Approved Citations Trend',
        domain: 'Research',
        chartType: 'line' as const,
        color: '#6D28D9',
        data: [
          { name: 'AY 2023–24', value: 2420 },
          { name: 'AY 2024–25', value: 1100 },
          { name: 'AY 2025–26', value: 320 },
          { name: 'AY 2026–27', value: 80 }
        ]
      }
    ]
  },
  {
    id: 'placements',
    name: 'Placement & Career Readiness',
    description: 'Corporate offers, package tiers, and recruiter recruitment analytics',
    widgets: [
      {
        id: 'w-4',
        title: 'Corporate Placement CTC Distribution',
        domain: 'Placements',
        chartType: 'bar' as const,
        color: '#B45309',
        data: [
          { name: '< 5 LPA', value: 180 },
          { name: '5–8 LPA', value: 680 },
          { name: '8–12 LPA', value: 210 },
          { name: '12–15 LPA', value: 48 },
          { name: '15+ LPA', value: 15 }
        ]
      }
    ]
  }
];

export function MyDashboardsView({
  tooltipComponent: TooltipComponent,
  onNavigateToBuilder
}: MyDashboardsViewProps) {
  const [activeTemplateId, setActiveTemplateId] = useState<string>('exec');
  const [widgets, setWidgets] = useState<DashboardWidget[]>(TEMPLATES[0].widgets);

  const currentTemplate = TEMPLATES.find((t) => t.id === activeTemplateId) || TEMPLATES[0];
  const hasRemovedWidgets = widgets.length < currentTemplate.widgets.length;

  const handleSelectTemplate = (id: string) => {
    setActiveTemplateId(id);
    const tmpl = TEMPLATES.find((t) => t.id === id);
    if (tmpl) {
      setWidgets([...tmpl.widgets]);
    }
  };

  const handleRemoveWidget = (widgetId: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== widgetId));
  };

  return (
    <div className="space-y-6">
      {/* Workspace Header & Template Comparison Deck */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EEF3FB] flex items-center justify-center shrink-0 mt-0.5">
              <LayoutGrid className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#201E1E]">
                  My Dashboards &mdash; Curated Workspace Templates
                </h3>
                <Badge
                  variant="outline"
                  className="text-[11px] font-medium bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70"
                >
                  Static Reference Templates
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Compare curated institutional board templates below. Widget removals apply to the active view only and are not saved permanently.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasRemovedWidgets && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectTemplate(currentTemplate.id)}
                className="h-9 px-3 text-xs font-medium border-[#E2E8F0] text-[#201E1E] hover:bg-[#F8FAFC]"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-[#2957A4]" aria-hidden="true" />
                Restore Template
              </Button>
            )}
            {onNavigateToBuilder && (
              <Button
                type="button"
                size="sm"
                onClick={onNavigateToBuilder}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Add Custom Widget
              </Button>
            )}
          </div>
        </div>

        {/* Three Template Selector Cards */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#E2E8F0]"
          role="group"
          aria-label="Dashboard Workspace Templates"
        >
          {TEMPLATES.map((tmpl) => {
            const isActive = activeTemplateId === tmpl.id;
            return (
              <button
                key={tmpl.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleSelectTemplate(tmpl.id)}
                className={`text-left rounded-xl p-4 border transition-colors flex flex-col justify-between gap-2.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 ${
                  isActive
                    ? 'bg-[#EEF3FB]/60 border-[#2957A4] ring-1 ring-[#2957A4]/20'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white hover:border-[#2957A4]/40'
                }`}
              >
                <span className="flex items-start justify-between gap-2 w-full">
                  <span className="text-xs font-semibold text-[#201E1E]">{tmpl.name}</span>
                  {isActive ? (
                    <Badge className="text-[11px] bg-[#2957A4] text-white border-none shrink-0 font-medium">
                      <CheckCircle2 className="w-3 h-3 mr-1" aria-hidden="true" />
                      Active
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-[11px] bg-white text-[#475569] border-[#E2E8F0] shrink-0 tabular-nums"
                    >
                      {tmpl.widgets.length} {tmpl.widgets.length === 1 ? 'Widget' : 'Widgets'}
                    </Badge>
                  )}
                </span>
                <span className="block text-xs text-[#475569] leading-relaxed">{tmpl.description}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Board Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs text-[#475569]">
          <span className="font-semibold text-[#201E1E]">{currentTemplate.name}</span>
          <span>&bull;</span>
          <span className="tabular-nums">
            Showing {widgets.length} of {currentTemplate.widgets.length} template {currentTemplate.widgets.length === 1 ? 'widget' : 'widgets'}
          </span>
        </div>
        <span className="text-[11px] text-[#475569] inline-flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#2957A4]" aria-hidden="true" />
          Template boards reset to defaults when switched or reloaded.
        </span>
      </div>

      {/* Empty State or Widgets Grid */}
      {widgets.length === 0 ? (
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center mx-auto">
            <FolderOpen className="w-5 h-5 text-[#2957A4]" aria-hidden="true" />
          </div>
          <h4 className="text-sm font-semibold text-[#201E1E]">
            All Widgets Removed from {currentTemplate.name}
          </h4>
          <p className="text-xs text-[#475569] max-w-md mx-auto leading-relaxed">
            Restore the built-in template widgets or open the Analysis Builder to design a custom visualization.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSelectTemplate(currentTemplate.id)}
              className="h-9 text-xs border-[#E2E8F0] bg-white text-[#201E1E]"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-[#2957A4]" aria-hidden="true" />
              Restore Template Widgets
            </Button>
            {onNavigateToBuilder && (
              <Button
                type="button"
                size="sm"
                onClick={onNavigateToBuilder}
                className="h-9 text-xs text-white bg-[#2957A4] hover:bg-[#1E407A]"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                Add Custom Widget
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {widgets.map((widget) => (
            <figure
              key={widget.id}
              aria-label={widget.title}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-[#201E1E] leading-snug">{widget.title}</h4>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <Badge
                      variant="outline"
                      className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25 font-medium"
                    >
                      {widget.domain}
                    </Badge>
                    <span className="text-xs text-[#475569] uppercase font-medium">
                      {widget.chartType}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveWidget(widget.id)}
                  aria-label={`Remove ${widget.title}`}
                  title="Remove from board"
                  className="h-8 px-2.5 text-xs text-[#475569] hover:text-[#B42318] hover:bg-[#FEF2F2] shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                  Remove
                </Button>
              </div>

              {/* Widget Chart Area */}
              <div className="h-60 w-full min-w-0">
                {widget.chartType === 'bar' && (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={widget.data} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                      <YAxis width={50} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                      <Tooltip content={<TooltipComponent />} />
                      <Bar dataKey="value" fill={widget.color} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}

                {widget.chartType === 'line' && (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={widget.data} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                      <YAxis width={50} tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} stroke="#CBD5E1" />
                      <Tooltip content={<TooltipComponent />} />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke={widget.color}
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: widget.color }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}

                {widget.chartType === 'donut' && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={widget.data}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={76}
                        innerRadius={46}
                        paddingAngle={3}
                      >
                        {widget.data.map((_, idx) => (
                          <Cell
                            key={`cell-${idx}`}
                            fill={['#2957A4', '#047857', '#6D28D9', '#D2AE6D'][idx % 4]}
                          />
                        ))}
                      </Pie>
                      <Tooltip content={<TooltipComponent />} />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
                <span>Static Template Series &bull; Session View</span>
                <span className="font-medium text-[#201E1E]">CHRIST IQAC Platform</span>
              </div>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
