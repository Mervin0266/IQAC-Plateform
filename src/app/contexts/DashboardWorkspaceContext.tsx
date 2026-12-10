/**
 * DashboardWorkspaceContext — In-Memory Authenticated Dashboard Session State
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Manages dashboard-only UI/filter workspace state in React Context memory:
 * - No localStorage, sessionStorage, cookies, or URL parameter persistence.
 * - Mounted around /dashboard/* in DashboardLayout so state persists when
 *   navigating between /dashboard and module sub-routes, and clears on logout
 *   or leaving the authenticated dashboard layout.
 * - Strictly isolated from academic/research/admin management modules.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';

export type DashboardTabId =
  | 'overview'
  | 'explore'
  | 'diversity'
  | 'comparison'
  | 'builder'
  | 'formula'
  | 'dashboards'
  | 'governance';

export interface DashboardFilterState {
  campus: string;
  school: string;
  department: string;
  academicYears: string[];
  programLevel: string;
  batch: string;
  indexing: string;
}

export interface HierarchyCampus {
  id: string;
  name: string;
}

export interface HierarchySchool {
  id: string;
  name: string;
  campusId?: string;
}

export interface HierarchyDepartment {
  id: string;
  name: string;
  shortName?: string;
  schoolId?: string;
}

export interface HierarchyProgramLevel {
  id: string;
  name: string;
}

export interface HierarchyConfigState {
  campuses: HierarchyCampus[];
  schools: HierarchySchool[];
  departments: HierarchyDepartment[];
  programLevels: HierarchyProgramLevel[];
  availableYears: string[];
  defaultAcademicYears: string[];
  status: 'idle' | 'loading' | 'ready' | 'fallback';
}

export interface ExploreTabLocalState {
  activeSubTab:
    | 'students'
    | 'academics'
    | 'faculty'
    | 'staff'
    | 'research'
    | 'placements'
    | 'achievements';
  researchSubSection: 'analytics' | 'iprs';
}

export interface IprTabLocalState {
  subView: 'overview' | 'patents' | 'copyrights';
  calendarYear: string;
  attributionBasis: 'original' | 'current';
  compareDepartments: string[];
  isCompareMode: boolean;
}

export interface DiversityTabLocalState {
  population: 'students' | 'faculty' | 'staff';
}

export interface ComparisonTabLocalState {
  mode:
    | 'single_metric'
    | 'multi_metric'
    | 'multi_year'
    | 'target_vs_actual'
    | 'ranking'
    | 'normalized';
  selectedMetric: string;
  selectedDepartments: string[];
  normalizeBy: string;
}

export interface TabLocalFiltersState {
  explore: ExploreTabLocalState;
  ipr: IprTabLocalState;
  diversity: DiversityTabLocalState;
  comparison: ComparisonTabLocalState;
}

export interface DashboardReportScope {
  campus?: string;
  school?: string;
  departments?: string[];
  academicYears: string[];
}

export interface DashboardAnalyticsSnapshot {
  queryString: string;
  data: unknown;
}

const FALLBACK_AVAILABLE_YEARS = [
  'AY 2026–27',
  'AY 2025–26',
  'AY 2024–25',
  'AY 2023–24',
  'AY 2022–23',
  'AY 2021–22',
  'AY 2020–21',
];

const FALLBACK_DEFAULT_YEARS = FALLBACK_AVAILABLE_YEARS.slice(0, 4);

const DEFAULT_EXPLORE_LOCAL: ExploreTabLocalState = {
  activeSubTab: 'students',
  researchSubSection: 'analytics',
};

const DEFAULT_IPR_LOCAL: IprTabLocalState = {
  subView: 'overview',
  calendarYear: 'all',
  attributionBasis: 'original',
  compareDepartments: [],
  isCompareMode: false,
};

const DEFAULT_DIVERSITY_LOCAL: DiversityTabLocalState = {
  population: 'students',
};

const DEFAULT_COMPARISON_LOCAL: ComparisonTabLocalState = {
  mode: 'single_metric',
  selectedMetric: 'research_publications',
  selectedDepartments: [
    'AI and Data Science Engineering',
    'Computer Science and Engineering',
    'Electronics and Communication Engg',
    'Mechanical and Automobile Engg',
  ],
  normalizeBy: 'faculty',
};

function createDefaultTabLocalFilters(): TabLocalFiltersState {
  return {
    explore: { ...DEFAULT_EXPLORE_LOCAL },
    ipr: { ...DEFAULT_IPR_LOCAL, compareDepartments: [] },
    diversity: { ...DEFAULT_DIVERSITY_LOCAL },
    comparison: {
      ...DEFAULT_COMPARISON_LOCAL,
      selectedDepartments: [...DEFAULT_COMPARISON_LOCAL.selectedDepartments],
    },
  };
}

function createDefaultGlobalFilters(defaultYears: string[]): DashboardFilterState {
  return {
    campus: 'All',
    school: 'All',
    department: 'All',
    academicYears: [...defaultYears],
    programLevel: 'All',
    batch: 'All',
    indexing: 'All',
  };
}

function orderYearsByCatalog(years: string[], catalog: string[]): string[] {
  const rank = new Map(catalog.map((yr, idx) => [yr, idx]));
  return [...years].sort((a, b) => {
    const ra = rank.get(a);
    const rb = rank.get(b);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return b.localeCompare(a);
  });
}

function areYearArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((yr) => setB.has(yr));
}

export interface DashboardWorkspaceContextValue {
  activeTab: DashboardTabId;
  setActiveTab: (tab: DashboardTabId) => void;
  appliedFilters: DashboardFilterState;
  draftFilters: DashboardFilterState;
  hierarchy: HierarchyConfigState;
  isAllFiltersOpen: boolean;
  setIsAllFiltersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasPendingDraft: boolean;
  isDefaultScope: boolean;
  hasActiveTabLocalOverrides: boolean;
  canReset: boolean;
  appliedQueryString: string;
  reportScope: DashboardReportScope;
  analyticsSnapshot: DashboardAnalyticsSnapshot | null;
  setAnalyticsSnapshot: (snapshot: DashboardAnalyticsSnapshot | null) => void;
  updateAutoAppliedFilters: (
    patch: Partial<Omit<DashboardFilterState, 'academicYears'>>
  ) => void;
  setDraftAcademicYears: (years: string[]) => void;
  toggleDraftAcademicYear: (year: string) => void;
  toggleSelectAllDraftAcademicYears: () => void;
  applyDraftFilters: () => void;
  discardDraftFilters: () => void;
  resetWorkspace: (targetTab?: DashboardTabId) => void;
  tabLocalFilters: TabLocalFiltersState;
  updateExploreLocal: (patch: Partial<ExploreTabLocalState>) => void;
  updateIprLocal: (patch: Partial<IprTabLocalState>) => void;
  updateDiversityLocal: (patch: Partial<DiversityTabLocalState>) => void;
  updateComparisonLocal: (patch: Partial<ComparisonTabLocalState>) => void;
}

const DashboardWorkspaceContext = createContext<DashboardWorkspaceContextValue | undefined>(
  undefined
);

export function DashboardWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const sessionIdentity = user?.id || user?.username || null;
  const lastSessionIdentityRef = useRef<string | null>(sessionIdentity);
  const hasUserModifiedYearsRef = useRef(false);
  const loadedConfigForTokenRef = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<DashboardTabId>('overview');
  const [hierarchy, setHierarchy] = useState<HierarchyConfigState>({
    campuses: [],
    schools: [],
    departments: [],
    programLevels: [],
    availableYears: FALLBACK_AVAILABLE_YEARS,
    defaultAcademicYears: FALLBACK_DEFAULT_YEARS,
    status: 'idle',
  });
  const [appliedFilters, setAppliedFilters] = useState<DashboardFilterState>(() =>
    createDefaultGlobalFilters(FALLBACK_DEFAULT_YEARS)
  );
  const [draftFilters, setDraftFilters] = useState<DashboardFilterState>(() =>
    createDefaultGlobalFilters(FALLBACK_DEFAULT_YEARS)
  );
  const [isAllFiltersOpen, setIsAllFiltersOpen] = useState(false);
  const [tabLocalFilters, setTabLocalFilters] = useState<TabLocalFiltersState>(() =>
    createDefaultTabLocalFilters()
  );
  const [analyticsSnapshot, setAnalyticsSnapshot] =
    useState<DashboardAnalyticsSnapshot | null>(null);

  // Reset in-memory state immediately if authenticated user identity changes in place
  useEffect(() => {
    if (lastSessionIdentityRef.current !== sessionIdentity) {
      lastSessionIdentityRef.current = sessionIdentity;
      hasUserModifiedYearsRef.current = false;
      loadedConfigForTokenRef.current = null;
      setActiveTab('overview');
      setHierarchy({
        campuses: [],
        schools: [],
        departments: [],
        programLevels: [],
        availableYears: FALLBACK_AVAILABLE_YEARS,
        defaultAcademicYears: FALLBACK_DEFAULT_YEARS,
        status: 'idle',
      });
      setAppliedFilters(createDefaultGlobalFilters(FALLBACK_DEFAULT_YEARS));
      setDraftFilters(createDefaultGlobalFilters(FALLBACK_DEFAULT_YEARS));
      setIsAllFiltersOpen(false);
      setTabLocalFilters(createDefaultTabLocalFilters());
      setAnalyticsSnapshot(null);
    }
  }, [sessionIdentity]);

  // Load report-config metadata once per active workspace token
  useEffect(() => {
    const token = user?.token;
    if (!token || loadedConfigForTokenRef.current === token) {
      return;
    }

    loadedConfigForTokenRef.current = token;
    const controller = new AbortController();
    let settled = false;
    setHierarchy((prev) => ({ ...prev, status: 'loading' }));

    async function loadReportConfig() {
      try {
        const res = await fetch(`${API_URL}/api/institutional-analytics/report-config`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const json = await res.json();
        if (controller.signal.aborted) return;
        settled = true;

        if (json.success && json.data) {
          const apiYears: string[] =
            Array.isArray(json.data.academicYears) && json.data.academicYears.length > 0
              ? json.data.academicYears
              : FALLBACK_AVAILABLE_YEARS;
          const apiDefaults: string[] =
            Array.isArray(json.data.defaultAcademicYears) &&
            json.data.defaultAcademicYears.length > 0
              ? orderYearsByCatalog(json.data.defaultAcademicYears, apiYears)
              : apiYears.slice(0, 4);

          setHierarchy({
            campuses: json.data.campuses || [],
            schools: json.data.schools || [],
            departments: json.data.departments || [],
            programLevels: json.data.programLevels || [],
            availableYears: apiYears,
            defaultAcademicYears: apiDefaults,
            status: 'ready',
          });

          if (!hasUserModifiedYearsRef.current) {
            setAppliedFilters((prev) => ({
              ...prev,
              academicYears: [...apiDefaults],
            }));
            setDraftFilters((prev) => ({
              ...prev,
              academicYears: [...apiDefaults],
            }));
          }
        } else {
          setHierarchy((prev) => ({ ...prev, status: 'fallback' }));
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        settled = true;
        console.warn('Failed to load filter options:', err);
        setHierarchy((prev) => ({ ...prev, status: 'fallback' }));
      }
    }

    loadReportConfig();

    return () => {
      controller.abort();
      if (!settled) {
        loadedConfigForTokenRef.current = null;
      }
    };
  }, [user?.token, API_URL]);

  const updateAutoAppliedFilters = useCallback(
    (patch: Partial<Omit<DashboardFilterState, 'academicYears'>>) => {
      setAppliedFilters((prev) => {
        const next: DashboardFilterState = { ...prev, ...patch };
        if (patch.campus !== undefined && patch.campus !== prev.campus) {
          next.school = patch.school ?? 'All';
          next.department = patch.department ?? 'All';
        } else if (patch.school !== undefined && patch.school !== prev.school) {
          next.department = patch.department ?? 'All';
        }
        return next;
      });

      setDraftFilters((prev) => {
        const next: DashboardFilterState = { ...prev, ...patch };
        if (patch.campus !== undefined && patch.campus !== prev.campus) {
          next.school = patch.school ?? 'All';
          next.department = patch.department ?? 'All';
        } else if (patch.school !== undefined && patch.school !== prev.school) {
          next.department = patch.department ?? 'All';
        }
        return next;
      });
    },
    []
  );

  const setDraftAcademicYears = useCallback(
    (years: string[]) => {
      if (years.length === 0) return;
      const ordered = orderYearsByCatalog(years, hierarchy.availableYears);
      setDraftFilters((prev) => ({ ...prev, academicYears: ordered }));
    },
    [hierarchy.availableYears]
  );

  const toggleDraftAcademicYear = useCallback(
    (year: string) => {
      setDraftFilters((prev) => {
        const exists = prev.academicYears.includes(year);
        if (exists) {
          if (prev.academicYears.length === 1) return prev;
          return {
            ...prev,
            academicYears: prev.academicYears.filter((y) => y !== year),
          };
        }
        return {
          ...prev,
          academicYears: orderYearsByCatalog(
            [...prev.academicYears, year],
            hierarchy.availableYears
          ),
        };
      });
    },
    [hierarchy.availableYears]
  );

  const toggleSelectAllDraftAcademicYears = useCallback(() => {
    setDraftFilters((prev) => {
      const isAllSelected =
        prev.academicYears.length === hierarchy.availableYears.length;
      return {
        ...prev,
        academicYears: isAllSelected
          ? [...hierarchy.defaultAcademicYears]
          : [...hierarchy.availableYears],
      };
    });
  }, [hierarchy.availableYears, hierarchy.defaultAcademicYears]);

  const applyDraftFilters = useCallback(() => {
    hasUserModifiedYearsRef.current = true;
    const orderedDraft = orderYearsByCatalog(
      draftFilters.academicYears,
      hierarchy.availableYears
    );
    setAppliedFilters((prev) => ({
      ...prev,
      academicYears: orderedDraft,
    }));
    setDraftFilters((prev) => ({
      ...prev,
      academicYears: orderedDraft,
    }));
  }, [draftFilters.academicYears, hierarchy.availableYears]);

  const discardDraftFilters = useCallback(() => {
    setDraftFilters((prev) => ({
      ...prev,
      academicYears: [...appliedFilters.academicYears],
    }));
  }, [appliedFilters.academicYears]);

  const updateExploreLocal = useCallback((patch: Partial<ExploreTabLocalState>) => {
    setTabLocalFilters((prev) => ({
      ...prev,
      explore: { ...prev.explore, ...patch },
    }));
  }, []);

  const updateIprLocal = useCallback((patch: Partial<IprTabLocalState>) => {
    setTabLocalFilters((prev) => ({
      ...prev,
      ipr: { ...prev.ipr, ...patch },
    }));
  }, []);

  const updateDiversityLocal = useCallback((patch: Partial<DiversityTabLocalState>) => {
    setTabLocalFilters((prev) => ({
      ...prev,
      diversity: { ...prev.diversity, ...patch },
    }));
  }, []);

  const updateComparisonLocal = useCallback((patch: Partial<ComparisonTabLocalState>) => {
    setTabLocalFilters((prev) => ({
      ...prev,
      comparison: { ...prev.comparison, ...patch },
    }));
  }, []);

  const resetWorkspace = useCallback(
    (targetTab?: DashboardTabId) => {
      const tabToReset = targetTab ?? activeTab;
      hasUserModifiedYearsRef.current = false;
      const defaults = createDefaultGlobalFilters(hierarchy.defaultAcademicYears);
      setAppliedFilters(defaults);
      setDraftFilters(createDefaultGlobalFilters(hierarchy.defaultAcademicYears));

      setTabLocalFilters((prev) => {
        if (tabToReset === 'explore') {
          return {
            ...prev,
            explore: { ...DEFAULT_EXPLORE_LOCAL },
            ipr: { ...DEFAULT_IPR_LOCAL, compareDepartments: [] },
          };
        }
        if (tabToReset === 'diversity') {
          return {
            ...prev,
            diversity: { ...DEFAULT_DIVERSITY_LOCAL },
          };
        }
        if (tabToReset === 'comparison') {
          return {
            ...prev,
            comparison: {
              ...DEFAULT_COMPARISON_LOCAL,
              selectedDepartments: [...DEFAULT_COMPARISON_LOCAL.selectedDepartments],
            },
          };
        }
        return prev;
      });
    },
    [activeTab, hierarchy.defaultAcademicYears]
  );

  const hasPendingDraft = useMemo(
    () => !areYearArraysEqual(draftFilters.academicYears, appliedFilters.academicYears),
    [draftFilters.academicYears, appliedFilters.academicYears]
  );

  const isDefaultScope = useMemo(
    () =>
      appliedFilters.campus === 'All' &&
      appliedFilters.school === 'All' &&
      appliedFilters.department === 'All' &&
      appliedFilters.programLevel === 'All' &&
      appliedFilters.batch === 'All' &&
      appliedFilters.indexing === 'All' &&
      areYearArraysEqual(appliedFilters.academicYears, hierarchy.defaultAcademicYears),
    [appliedFilters, hierarchy.defaultAcademicYears]
  );

  const hasActiveTabLocalOverrides = useMemo(() => {
    if (activeTab === 'explore') {
      return (
        tabLocalFilters.explore.activeSubTab !== DEFAULT_EXPLORE_LOCAL.activeSubTab ||
        tabLocalFilters.explore.researchSubSection !==
          DEFAULT_EXPLORE_LOCAL.researchSubSection ||
        tabLocalFilters.ipr.subView !== DEFAULT_IPR_LOCAL.subView ||
        tabLocalFilters.ipr.calendarYear !== DEFAULT_IPR_LOCAL.calendarYear ||
        tabLocalFilters.ipr.attributionBasis !== DEFAULT_IPR_LOCAL.attributionBasis ||
        tabLocalFilters.ipr.isCompareMode !== DEFAULT_IPR_LOCAL.isCompareMode ||
        tabLocalFilters.ipr.compareDepartments.length > 0
      );
    }
    if (activeTab === 'diversity') {
      return tabLocalFilters.diversity.population !== DEFAULT_DIVERSITY_LOCAL.population;
    }
    if (activeTab === 'comparison') {
      return (
        tabLocalFilters.comparison.mode !== DEFAULT_COMPARISON_LOCAL.mode ||
        tabLocalFilters.comparison.selectedMetric !==
          DEFAULT_COMPARISON_LOCAL.selectedMetric ||
        tabLocalFilters.comparison.normalizeBy !== DEFAULT_COMPARISON_LOCAL.normalizeBy ||
        !areYearArraysEqual(
          tabLocalFilters.comparison.selectedDepartments,
          DEFAULT_COMPARISON_LOCAL.selectedDepartments
        )
      );
    }
    return false;
  }, [activeTab, tabLocalFilters]);

  const canReset = !isDefaultScope || hasPendingDraft || hasActiveTabLocalOverrides;

  // Deterministic backend query serialization matching existing API contract
  const appliedQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (appliedFilters.campus !== 'All') params.append('campus', appliedFilters.campus);
    if (appliedFilters.school !== 'All') params.append('school', appliedFilters.school);
    if (appliedFilters.department !== 'All') {
      params.append('department', appliedFilters.department);
    }
    if (
      appliedFilters.academicYears.length > 0 &&
      appliedFilters.academicYears.length < hierarchy.availableYears.length
    ) {
      params.append('academicYears', appliedFilters.academicYears.join(','));
    }
    if (appliedFilters.programLevel !== 'All') {
      params.append('program', appliedFilters.programLevel);
    }
    if (appliedFilters.indexing !== 'All') {
      params.append('indexing', appliedFilters.indexing);
    }
    if (appliedFilters.batch !== 'All') params.append('batch', appliedFilters.batch);
    return params.toString();
  }, [appliedFilters, hierarchy.availableYears.length]);

  const reportScope = useMemo<DashboardReportScope>(
    () => ({
      campus: appliedFilters.campus !== 'All' ? appliedFilters.campus : undefined,
      school: appliedFilters.school !== 'All' ? appliedFilters.school : undefined,
      departments:
        appliedFilters.department !== 'All' ? [appliedFilters.department] : undefined,
      academicYears: appliedFilters.academicYears,
    }),
    [appliedFilters]
  );

  const value = useMemo<DashboardWorkspaceContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      appliedFilters,
      draftFilters,
      hierarchy,
      isAllFiltersOpen,
      setIsAllFiltersOpen,
      hasPendingDraft,
      isDefaultScope,
      hasActiveTabLocalOverrides,
      canReset,
      appliedQueryString,
      reportScope,
      analyticsSnapshot,
      setAnalyticsSnapshot,
      updateAutoAppliedFilters,
      setDraftAcademicYears,
      toggleDraftAcademicYear,
      toggleSelectAllDraftAcademicYears,
      applyDraftFilters,
      discardDraftFilters,
      resetWorkspace,
      tabLocalFilters,
      updateExploreLocal,
      updateIprLocal,
      updateDiversityLocal,
      updateComparisonLocal,
    }),
    [
      activeTab,
      appliedFilters,
      draftFilters,
      hierarchy,
      isAllFiltersOpen,
      hasPendingDraft,
      isDefaultScope,
      hasActiveTabLocalOverrides,
      canReset,
      appliedQueryString,
      reportScope,
      analyticsSnapshot,
      updateAutoAppliedFilters,
      setDraftAcademicYears,
      toggleDraftAcademicYear,
      toggleSelectAllDraftAcademicYears,
      applyDraftFilters,
      discardDraftFilters,
      resetWorkspace,
      tabLocalFilters,
      updateExploreLocal,
      updateIprLocal,
      updateDiversityLocal,
      updateComparisonLocal,
    ]
  );

  return (
    <DashboardWorkspaceContext.Provider value={value}>
      {children}
    </DashboardWorkspaceContext.Provider>
  );
}

export function useDashboardWorkspace(): DashboardWorkspaceContextValue {
  const ctx = useContext(DashboardWorkspaceContext);
  if (!ctx) {
    throw new Error(
      'useDashboardWorkspace must be used within a DashboardWorkspaceProvider'
    );
  }
  return ctx;
}

export function useOptionalDashboardWorkspace(): DashboardWorkspaceContextValue | undefined {
  return useContext(DashboardWorkspaceContext);
}
