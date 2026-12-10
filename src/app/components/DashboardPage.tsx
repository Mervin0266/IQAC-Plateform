/**
 * DashboardPage — Institutional Intelligence & Analytics Platform V2.0
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Comprehensive, interactive, fully customizable Institutional Analytics and Intelligence Platform:
 * 1. Executive Overview: University performance snapshot, dual-axis progression, department comparison, hierarchy & workspaces.
 * 2. Explore Analytics: Dedicated views for Students, Academic Performance, Teaching Faculty, Non-Teaching Staff, Research, Placements, Achievements.
 * 3. Diversity & Inclusion: Multi-population diversity, gender parity, geographic domicile with privacy suppression (< 5).
 * 4. Advanced Comparison Studio: Single-metric, multi-metric, normalized (per faculty/SFR), rankings, target vs actual.
 * 5. Custom Analysis Builder: Multi-step interactive builder with chart switcher and "Save to My Dashboards".
 * 6. Metric & Formula Studio: Validated mathematical expression creator for custom ratios and normalized KPIs.
 * 7. My Dashboards: Personalized customizable workspace with pre-built template kits and widget management.
 * 8. Data Quality & Governance: Verification rates, profile completeness %, and proof compliance scorecards.
 *
 * STRICT PRESERVATION:
 * - InstitutionalReportGeneratorDialog and backend report services are 100% preserved and accessible via header button.
 */

import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip
} from 'recharts';
import { AppShell, PageHeader } from './design-system';
import { useDashboardData } from '../hooks/useDashboardData';
import { useAuth } from '../contexts/AuthContext';
import {
  DashboardTabId,
  useDashboardWorkspace,
} from '../contexts/DashboardWorkspaceContext';
import {
  LayoutGrid,
  Compass,
  Users,
  Scale,
  Sparkles,
  Calculator,
  Layers,
  ShieldCheck,
  RefreshCw,
  FileText,
  ChevronDown,
  Check,
  MoreHorizontal,
} from 'lucide-react';
import { InstitutionalReportGeneratorDialog } from './InstitutionalReportGeneratorDialog';
import { UniversalFilterBar } from './analytics/UniversalFilterBar';
import { ExecutiveOverviewView } from './analytics/ExecutiveOverviewView';
import { ExploreAnalyticsView } from './analytics/ExploreAnalyticsView';
import { DiversityAnalyticsView } from './analytics/DiversityAnalyticsView';
import { ComparisonStudioView } from './analytics/ComparisonStudioView';
import { AnalysisBuilderView } from './analytics/AnalysisBuilderView';
import { MetricFormulaStudioView } from './analytics/MetricFormulaStudioView';
import { MyDashboardsView } from './analytics/MyDashboardsView';
import { DataQualityGovernanceView } from './analytics/DataQualityGovernanceView';

interface DashboardPageProps {
  onNavigate: (page: string) => void;
}

const COLORS = {
  primary: '#2855B9',
  slate: '#1C355B',
  teal: '#0F766E',
  amber: '#D97706',
  violet: '#7C3AED',
  sky: '#0284C7',
  rose: '#E11D48',
  gray: '#64748B'
};

const PIE_COLORS = ['#2855B9', '#0F766E', '#7C3AED', '#D97706', '#0284C7', '#64748B'];

/**
 * Shared Light-Themed Chart Tooltip Component
 */
export interface DashboardChartTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string | number;
  valuePrefix?: string;
  valueSuffix?: string;
  isNaac?: boolean;
}

export function DashboardChartTooltip({
  active,
  payload,
  label,
  valuePrefix = '',
  valueSuffix = '',
  isNaac = false
}: DashboardChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const firstItem = payload[0];
  const itemData = firstItem?.payload;

  let title: React.ReactNode = label;
  let subtitle: string | null = null;

  if (isNaac && itemData?.criterion) {
    title = itemData.criterion;
  } else if (itemData?.departmentName) {
    title = itemData.departmentName;
    if (itemData.shortName && itemData.shortName !== itemData.departmentName) {
      subtitle = itemData.shortName;
    }
  } else if (itemData?.fullName) {
    title = itemData.fullName;
    subtitle = itemData.name;
  } else if (itemData?.name && !label) {
    title = itemData.name;
  }

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-lg text-xs min-w-[190px] max-w-[300px] z-50">
      <div className="border-b border-[#E2E8F0]/80 pb-2 mb-2">
        <p className="font-semibold text-[#201E1E] leading-tight">{title}</p>
        {subtitle && (
          <p className="text-xs text-[#475569] font-medium mt-0.5">{subtitle}</p>
        )}
      </div>
      <div className="space-y-1.5">
        {payload.map((entry: any, idx: number) => {
          const color = entry.color || entry.fill || COLORS.primary;
          const name = entry.name || entry.dataKey;
          const val = entry.value;
          const formattedVal = typeof val === 'number'
            ? `${valuePrefix}${val.toLocaleString('en-IN')}${valueSuffix}`
            : `${valuePrefix}${val ?? '—'}${valueSuffix}`;

          return (
            <div key={`tooltip-${idx}`} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="text-xs text-[#475569] truncate">{name}</span>
              </div>
              <span className="text-xs font-semibold text-[#201E1E] tabular-nums shrink-0">
                {formattedVal}
              </span>
            </div>
          );
        })}
      </div>
      {isNaac && itemData?.score !== undefined && itemData?.target !== undefined && (
        <div className="mt-2 pt-2 border-t border-[#E2E8F0]/80 flex items-center justify-between text-xs">
          <span className="text-[#475569] font-medium">Attainment Status</span>
          <span
            className={`font-semibold px-1.5 py-0.5 rounded ${
              Number(itemData.score) >= Number(itemData.target)
                ? 'bg-[#ECFDF3] text-[#067647] border border-[#ABEFC6]'
                : 'bg-[#FFF4D8] text-[#8A5C00] border border-[#D2AE6D]/70'
            }`}
          >
            {Number(itemData.score) >= Number(itemData.target) ? 'Target Met' : 'In Progress'}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Shared Proportioned Donut Chart Component
 */
export function DashboardDonutChart({
  data = [],
  colors = PIE_COLORS,
  emptyMessage = 'No distribution records available',
  height = 180
}: {
  data: Array<{ name: string; count: number }>;
  colors?: string[];
  emptyMessage?: string;
  height?: number;
}) {
  const total = useMemo(() => {
    return data.reduce((acc, curr) => acc + (Number(curr.count) || 0), 0);
  }, [data]);

  const activeData = useMemo(() => {
    return data.filter(d => (Number(d.count) || 0) > 0);
  }, [data]);

  if (total === 0 || data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={activeData}
              dataKey="count"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={74}
              innerRadius={46}
              paddingAngle={activeData.length > 1 ? 3 : 0}
            >
              {activeData.map((entry, idx) => {
                const originalIndex = data.findIndex(d => d.name === entry.name);
                const color = colors[(originalIndex >= 0 ? originalIndex : idx) % colors.length];
                return <Cell key={`cell-${idx}`} fill={color} />;
              })}
            </Pie>
            <Tooltip content={<DashboardChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 mt-2 pt-2 border-t border-slate-100 w-full text-xs">
        {data.map((item, idx) => {
          const count = Number(item.count) || 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const color = colors[idx % colors.length];
          return (
            <div key={idx} className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-xs text-slate-600">{item.name}:</span>
              <span className="text-xs font-semibold text-slate-900 tabular-nums">
                {count.toLocaleString('en-IN')} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface MainTabDefinition {
  id: DashboardTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MAIN_TABS: MainTabDefinition[] = [
  { id: 'overview', label: '1. Executive Overview', icon: LayoutGrid },
  { id: 'explore', label: '2. Explore Analytics', icon: Compass },
  { id: 'diversity', label: '3. Diversity & Inclusion', icon: Users },
  { id: 'comparison', label: '4. Comparison Studio', icon: Scale },
  { id: 'builder', label: '5. Custom Analysis Builder', icon: Sparkles },
  { id: 'formula', label: '6. Metric & Formula Studio', icon: Calculator },
  { id: 'dashboards', label: '7. My Dashboards', icon: Layers },
  { id: 'governance', label: '8. Data Governance', icon: ShieldCheck },
];

interface DashboardTabNavProps {
  activeTab: DashboardTabId;
  onSelectTab: (tabId: DashboardTabId) => void;
  idPrefix: string;
}

function DashboardTabNav({ activeTab, onSelectTab, idPrefix }: DashboardTabNavProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureTabRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const measureMoreRef = useRef<HTMLSpanElement>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const moreMenuId = useId();

  const [visibleCount, setVisibleCount] = useState<number>(MAIN_TABS.length);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const computeVisibleCount = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const availableWidth = container.clientWidth - 16; // account for container px-2 + borders
    if (availableWidth <= 0) return;

    const widths = MAIN_TABS.map(
      (_, idx) => measureTabRefs.current[idx]?.offsetWidth ?? 138
    );
    const gap = 2; // gap-0.5
    const totalAllWidth =
      widths.reduce((sum, w) => sum + w, 0) + gap * (MAIN_TABS.length - 1);

    if (totalAllWidth <= availableWidth) {
      setVisibleCount(MAIN_TABS.length);
      return;
    }

    // Reserve worst-case More button width (base trigger + active badge/suffix) so switching into More never overflows
    const minActiveMoreReserve = availableWidth < 480 ? 190 : 244;
    const moreWidth = Math.max(
      measureMoreRef.current?.offsetWidth ?? minActiveMoreReserve,
      minActiveMoreReserve
    );
    const navGap = 8; // gap-2 between tablist and More button
    const budget = availableWidth - moreWidth - navGap;

    let used = 0;
    let fit = 0;
    for (let i = 0; i < widths.length; i += 1) {
      const nextWidth = (i > 0 ? gap : 0) + widths[i];
      if (used + nextWidth <= budget) {
        used += nextWidth;
        fit += 1;
      } else {
        break;
      }
    }

    setVisibleCount(Math.max(1, Math.min(fit, MAIN_TABS.length - 1)));
  }, []);

  useLayoutEffect(() => {
    computeVisibleCount();

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) computeVisibleCount();
      });
    }

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const observer = new ResizeObserver(() => {
      computeVisibleCount();
    });
    observer.observe(container);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [computeVisibleCount]);

  // Close More menu if all tabs fit again
  useEffect(() => {
    if (visibleCount >= MAIN_TABS.length && isMoreOpen) {
      setIsMoreOpen(false);
    }
  }, [visibleCount, isMoreOpen]);

  // Click outside & Escape handling for More menu with focus restoration
  useEffect(() => {
    if (!isMoreOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setIsMoreOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsMoreOpen(false);
        requestAnimationFrame(() => moreButtonRef.current?.focus());
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoreOpen]);

  const visibleTabs = useMemo(
    () => MAIN_TABS.slice(0, visibleCount),
    [visibleCount]
  );
  const overflowTabs = useMemo(
    () => MAIN_TABS.slice(visibleCount),
    [visibleCount]
  );

  const activeOverflowTab = useMemo(
    () => overflowTabs.find((t) => t.id === activeTab) ?? null,
    [overflowTabs, activeTab]
  );

  const handleTabListKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (visibleTabs.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % visibleTabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = visibleTabs.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetTab = visibleTabs[nextIndex];
      tabButtonRefs.current[targetTab.id]?.focus();
    }
  };

  const handleMenuKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (overflowTabs.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = (index + 1) % overflowTabs.length;
      menuItemRefs.current[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = (index - 1 + overflowTabs.length) % overflowTabs.length;
      menuItemRefs.current[prev]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      menuItemRefs.current[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      menuItemRefs.current[overflowTabs.length - 1]?.focus();
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative bg-white border border-[#E2E8F0] px-2 py-1.5 rounded-xl shadow-xs"
    >
      {/* Hidden intrinsic measurement strip clipped to container so it never causes viewport overflow */}
      <div
        aria-hidden="true"
        className="invisible pointer-events-none absolute top-0 left-0 flex items-center gap-0.5 whitespace-nowrap overflow-hidden max-w-full"
      >
        {MAIN_TABS.map((tab, idx) => {
          const Icon = tab.icon;
          return (
            <span
              key={`measure-${tab.id}`}
              ref={(el) => {
                measureTabRefs.current[idx] = el;
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 border border-transparent text-xs font-semibold shrink-0"
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </span>
          );
        })}
        <span
          ref={measureMoreRef}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-transparent text-xs font-semibold shrink-0"
        >
          <MoreHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>More (7)</span>
          <span className="max-w-[84px] sm:max-w-[140px] truncate text-xs">
            • Analysis Builder
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
        </span>
      </div>

      {/* Visible Responsive Tab Bar + Sibling Overflow More Menu */}
      <nav
        aria-label="Dashboard views"
        className="flex items-center justify-between gap-2 min-w-0"
      >
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="flex items-center gap-0.5 min-w-0 flex-1"
        >
          {visibleTabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const isFocusable = isActive || (Boolean(activeOverflowTab) && idx === 0);

            return (
              <button
                key={tab.id}
                id={`${idPrefix}-tab-${tab.id}`}
                ref={(el) => {
                  tabButtonRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={isActive ? `${idPrefix}-panel` : undefined}
                tabIndex={isFocusable ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => handleTabListKeyDown(e, idx)}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  isActive
                    ? 'bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/30 font-semibold'
                    : 'text-[#475569] hover:text-[#201E1E] hover:bg-[#F8FAFC] border border-transparent font-medium'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {overflowTabs.length > 0 && (
          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              ref={moreButtonRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={isMoreOpen}
              aria-controls={isMoreOpen ? moreMenuId : undefined}
              onClick={() => {
                setIsMoreOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    requestAnimationFrame(() => menuItemRefs.current[0]?.focus());
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                activeOverflowTab
                  ? 'bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/30 font-semibold'
                  : 'bg-[#F8FAFC] text-[#201E1E] hover:bg-[#F1F5F9] border border-[#E2E8F0] font-medium'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>More ({overflowTabs.length})</span>
              {activeOverflowTab && (
                <span className="max-w-[84px] sm:max-w-[140px] truncate text-xs font-semibold text-[#2957A4]">
                  • {activeOverflowTab.label.replace(/^\d+\.\s*/, '')}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                  isMoreOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {isMoreOpen && (
              <div
                id={moreMenuId}
                role="menu"
                aria-label="Additional dashboard views"
                className="absolute right-0 top-full mt-1.5 w-[min(256px,calc(100vw-2rem))] bg-white border border-[#E2E8F0] rounded-xl shadow-xl p-1.5 z-50 space-y-0.5"
              >
                {overflowTabs.map((tab, idx) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        menuItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        onSelectTab(tab.id);
                        setIsMoreOpen(false);
                        requestAnimationFrame(() => moreButtonRef.current?.focus());
                      }}
                      onKeyDown={(e) => handleMenuKeyDown(e, idx)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                        isActive
                          ? 'bg-[#EEF3FB] text-[#2957A4] font-semibold'
                          : 'text-[#201E1E] hover:bg-[#F8FAFC] font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-[#2957A4]' : 'text-[#64748B]'
                          }`}
                        />
                        <span className="truncate">{tab.label}</span>
                      </span>
                      {isActive && (
                        <Check className="w-3.5 h-3.5 text-[#2957A4] shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>
    </div>
  );
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user } = useAuth();
  const dashboard = useDashboardData();
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const tabsIdPrefix = useId();

  const {
    activeTab,
    setActiveTab,
    appliedFilters,
    draftFilters,
    hierarchy,
    isAllFiltersOpen,
    setIsAllFiltersOpen,
    hasPendingDraft,
    canReset,
    appliedQueryString,
    reportScope,
    analyticsSnapshot,
    setAnalyticsSnapshot,
    updateAutoAppliedFilters,
    setDraftAcademicYears,
    applyDraftFilters,
    discardDraftFilters,
    resetWorkspace,
  } = useDashboardWorkspace();

  // Complete Institutional Report Dialog Modal state
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);

  // Live Analytics Data synced with DashboardWorkspaceContext snapshot
  const [analyticsData, setAnalyticsData] = useState<any>(() =>
    analyticsSnapshot?.queryString === appliedQueryString ? analyticsSnapshot.data : null
  );
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);
  const analyticsSnapshotRef = useRef(analyticsSnapshot);
  analyticsSnapshotRef.current = analyticsSnapshot;
  const lastHandledRefreshTickRef = useRef(manualRefreshTick);

  // Custom metrics list
  const [customMetrics, setCustomMetrics] = useState<any[]>([]);

  // Load custom metrics from API
  const fetchCustomMetrics = useCallback(async () => {
    try {
      const token = user?.token;
      const res = await fetch(`${API_URL}/api/institutional-analytics/metric-catalog`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.customMetrics) {
          setCustomMetrics(json.customMetrics);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch metric catalog:', err);
    }
  }, [user?.token, API_URL]);

  useEffect(() => {
    fetchCustomMetrics();
  }, [fetchCustomMetrics]);

  // Fetch Centralized Institutional Analytics only after hierarchy/default years settle
  useEffect(() => {
    if (hierarchy.status === 'idle' || hierarchy.status === 'loading') {
      return;
    }

    const isManualRefresh = manualRefreshTick !== lastHandledRefreshTickRef.current;
    if (
      !isManualRefresh &&
      analyticsSnapshotRef.current &&
      analyticsSnapshotRef.current.queryString === appliedQueryString
    ) {
      setAnalyticsData(analyticsSnapshotRef.current.data);
      return;
    }

    lastHandledRefreshTickRef.current = manualRefreshTick;
    const controller = new AbortController();

    async function loadDashboardAnalytics() {
      setLoadingAnalytics(true);
      try {
        const token = user?.token;
        const url = appliedQueryString
          ? `${API_URL}/api/institutional-analytics/dashboard?${appliedQueryString}`
          : `${API_URL}/api/institutional-analytics/dashboard`;
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        });

        if (res.ok) {
          const json = await res.json();
          if (!controller.signal.aborted && json.success && json.data) {
            setAnalyticsData(json.data);
            setAnalyticsSnapshot({
              queryString: appliedQueryString,
              data: json.data,
            });
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Analytics fetch error:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingAnalytics(false);
        }
      }
    }

    loadDashboardAnalytics();

    return () => {
      controller.abort();
    };
  }, [
    hierarchy.status,
    appliedQueryString,
    user?.token,
    API_URL,
    manualRefreshTick,
    setAnalyticsSnapshot,
  ]);

  // Fetch Faculty Expansion & Achievements Analytics
  const [expansionStats, setExpansionStats] = useState({
    profDev: 0,
    invitedTalks: 0,
    awards: 0,
    eContents: 0,
    periodicals: 0
  });

  useEffect(() => {
    const controller = new AbortController();

    const fetchExpansion = async () => {
      try {
        const token = user?.token || (() => {
          try {
            const u = localStorage.getItem('iqac_user');
            return u ? JSON.parse(u)?.token : null;
          } catch {
            return null;
          }
        })() || localStorage.getItem('token');
        if (!token) return;
        const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
        const opts = { headers, signal: controller.signal };
        const [pdRes, itRes, awRes, ecRes, perRes] = await Promise.allSettled([
          fetch(`${API_URL}/api/professional-developments/stats`, opts).then(r => r.json()),
          fetch(`${API_URL}/api/invited-talks/stats`, opts).then(r => r.json()),
          fetch(`${API_URL}/api/awards/stats`, opts).then(r => r.json()),
          fetch(`${API_URL}/api/e-contents/stats`, opts).then(r => r.json()),
          fetch(`${API_URL}/api/periodicals/stats`, opts).then(r => r.json())
        ]);

        if (controller.signal.aborted) return;

        setExpansionStats({
          profDev: pdRes.status === 'fulfilled' && pdRes.value?.success ? (pdRes.value.data?.totalPrograms || pdRes.value.data?.totalCount || 0) : 0,
          invitedTalks: itRes.status === 'fulfilled' && itRes.value?.success ? (itRes.value.data?.totalTalks || itRes.value.data?.totalCount || 0) : 0,
          awards: awRes.status === 'fulfilled' && awRes.value?.success ? (awRes.value.stats?.totalAwards || 0) : 0,
          eContents: ecRes.status === 'fulfilled' && ecRes.value?.success ? (ecRes.value.stats?.totalEContents || 0) : 0,
          periodicals: perRes.status === 'fulfilled' && perRes.value?.success ? (perRes.value.data?.totalPeriodicals || perRes.value.data?.totalCount || 0) : 0
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          console.warn('Failed to load expansion stats:', err);
        }
      }
    };
    fetchExpansion();

    return () => controller.abort();
  }, [user?.token, API_URL, appliedFilters.campus, appliedFilters.school, appliedFilters.department]);

  return (
    <AppShell currentPage="dashboard" onNavigate={onNavigate}>
      {/* 1. Universal Page Header */}
      <PageHeader
        breadcrumbs={[{ label: 'Home' }, { label: 'Institutional Intelligence & Analytics Platform V2.0', active: true }]}
        title="Institutional Intelligence & Analytics Platform"
        badge="Accreditation Cycle 4 • Grade A++"
        description="Comprehensive institutional intelligence platform providing multi-dimensional analytics, custom formula authoring, cross-entity comparisons, and personalized workspaces."
        actions={
          <div className="flex items-center gap-2.5">
            {/* Centralized "Generate Report" Button — STRICTLY PRESERVED */}
            <button
              type="button"
              onClick={() => setIsReportDialogOpen(true)}
              className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] rounded-xl transition-all shadow-sm group"
            >
              <FileText className="w-4 h-4 text-white/80 group-hover:scale-105 transition-transform" />
              <span>Generate Report</span>
            </button>

            <button
              type="button"
              onClick={() => {
                dashboard.refetchDashboard();
                setManualRefreshTick((prev) => prev + 1);
                fetchCustomMetrics();
              }}
              disabled={loadingAnalytics}
              className="inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold text-[#201E1E] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] rounded-xl transition-all shadow-xs disabled:opacity-50"
              title="Refresh Live Analytics"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#475569] ${loadingAnalytics ? 'animate-spin' : ''}`} />
              <span>{loadingAnalytics ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      {/* 2. Responsive Eight-Tab Navigation Header */}
      <DashboardTabNav activeTab={activeTab} onSelectTab={setActiveTab} idPrefix={tabsIdPrefix} />

      {/* 3. Global Hybrid Universal Filter Bar */}
      <UniversalFilterBar
        filters={appliedFilters}
        draftFilters={draftFilters}
        onChange={updateAutoAppliedFilters}
        onDraftYearsChange={setDraftAcademicYears}
        onApplyDraft={applyDraftFilters}
        onDiscardDraft={discardDraftFilters}
        hasPendingDraft={hasPendingDraft}
        onReset={() => resetWorkspace(activeTab)}
        canReset={canReset}
        availableYears={hierarchy.availableYears}
        defaultYears={hierarchy.defaultAcademicYears}
        campuses={hierarchy.campuses}
        schools={hierarchy.schools}
        departments={hierarchy.departments}
        isAllFiltersOpen={isAllFiltersOpen}
        onToggleAllFilters={() => setIsAllFiltersOpen((prev) => !prev)}
        isLoading={loadingAnalytics || hierarchy.status === 'loading'}
      />

      {/* 4. Tab Content Panes */}
      <div
        role="tabpanel"
        id={`${tabsIdPrefix}-panel`}
        aria-label={MAIN_TABS.find((t) => t.id === activeTab)?.label || 'Dashboard panel'}
      >
        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {activeTab === 'overview' && (
          <ExecutiveOverviewView
            analyticsData={analyticsData}
            dashboard={dashboard}
            onNavigate={onNavigate}
            tooltipComponent={DashboardChartTooltip}
            isLoading={loadingAnalytics || hierarchy.status === 'loading'}
          />
        )}

        {/* TAB 2: EXPLORE ANALYTICS */}
        {activeTab === 'explore' && (
          <ExploreAnalyticsView
            analyticsData={analyticsData}
            dashboard={dashboard}
            expansionStats={expansionStats}
            onNavigate={onNavigate}
            tooltipComponent={DashboardChartTooltip}
            donutChartComponent={DashboardDonutChart}
          />
        )}

        {/* TAB 3: DIVERSITY & INCLUSION */}
        {activeTab === 'diversity' && (
          <DiversityAnalyticsView
            analyticsData={analyticsData}
            tooltipComponent={DashboardChartTooltip}
            donutChartComponent={DashboardDonutChart}
          />
        )}

        {/* TAB 4: ADVANCED COMPARISON STUDIO */}
        {activeTab === 'comparison' && (
          <ComparisonStudioView
            departments={hierarchy.departments}
            academicYears={appliedFilters.academicYears}
            tooltipComponent={DashboardChartTooltip}
          />
        )}

        {/* TAB 5: CUSTOM ANALYSIS BUILDER */}
        {activeTab === 'builder' && (
          <AnalysisBuilderView
            tooltipComponent={DashboardChartTooltip}
            onSaveWidget={(widget) => {
              console.log('Saved custom widget:', widget);
            }}
          />
        )}

        {/* TAB 6: METRIC & FORMULA STUDIO */}
        {activeTab === 'formula' && (
          <MetricFormulaStudioView
            customMetrics={customMetrics}
            onRefreshMetrics={fetchCustomMetrics}
          />
        )}

        {/* TAB 7: MY DASHBOARDS */}
        {activeTab === 'dashboards' && (
          <MyDashboardsView
            tooltipComponent={DashboardChartTooltip}
            onNavigateToBuilder={() => setActiveTab('builder')}
          />
        )}

        {/* TAB 8: DATA QUALITY & GOVERNANCE */}
        {activeTab === 'governance' && (
          <DataQualityGovernanceView onNavigate={onNavigate} />
        )}
      </div>

      {/* Complete Institutional Report Generator Dialog Modal — PRESERVED */}
      <InstitutionalReportGeneratorDialog
        isOpen={isReportDialogOpen}
        onClose={() => setIsReportDialogOpen(false)}
        initialScope={reportScope}
      />
    </AppShell>
  );
}
