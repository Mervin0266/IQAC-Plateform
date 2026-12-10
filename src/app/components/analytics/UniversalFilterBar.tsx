import React, { useId, useMemo, useRef, useState } from 'react';
import {
  Filter,
  RotateCcw,
  Calendar,
  SlidersHorizontal,
  ChevronDown,
  Check,
  X,
  AlertCircle,
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Checkbox } from '../ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import type { DashboardFilterState } from '../../contexts/DashboardWorkspaceContext';

export type FilterState = DashboardFilterState;

interface UniversalFilterBarProps {
  filters: FilterState;
  draftFilters?: FilterState;
  onChange: (updated: Partial<Omit<FilterState, 'academicYears'>>) => void;
  onDraftYearsChange?: (years: string[]) => void;
  onApplyDraft?: () => void;
  onDiscardDraft?: () => void;
  hasPendingDraft?: boolean;
  onReset: () => void;
  canReset?: boolean;
  availableYears: string[];
  defaultYears?: string[];
  campuses: Array<{ id: string; name: string }>;
  schools: Array<{ id: string; name: string; campusId?: string }>;
  departments: Array<{ id: string; name: string; shortName?: string; schoolId?: string }>;
  isAllFiltersOpen?: boolean;
  onToggleAllFilters?: () => void;
  isLoading?: boolean;
}

export function UniversalFilterBar({
  filters,
  draftFilters,
  onChange,
  onDraftYearsChange,
  onApplyDraft,
  onDiscardDraft,
  hasPendingDraft = false,
  onReset,
  canReset,
  availableYears,
  defaultYears,
  campuses,
  schools,
  departments,
  isAllFiltersOpen: controlledAllFiltersOpen,
  onToggleAllFilters,
  isLoading = false,
}: UniversalFilterBarProps) {
  const [localAllFiltersOpen, setLocalAllFiltersOpen] = useState(false);
  const [yearsPopoverOpen, setYearsPopoverOpen] = useState(false);
  const yearsTriggerRef = useRef<HTMLButtonElement>(null);
  const allFiltersPanelId = useId();

  const isAllFiltersOpen = controlledAllFiltersOpen ?? localAllFiltersOpen;
  const activeDraft = draftFilters ?? filters;
  const resolvedDefaultYears =
    defaultYears && defaultYears.length > 0 ? defaultYears : availableYears.slice(0, 4);

  const handleToggleAllFilters = () => {
    if (onToggleAllFilters) {
      onToggleAllFilters();
    } else {
      setLocalAllFiltersOpen((prev) => !prev);
    }
  };

  // Cascaded schools based on selected campus
  const filteredSchools = useMemo(() => {
    if (filters.campus === 'All') return schools;
    return schools.filter((s) => s.campusId === filters.campus || !s.campusId);
  }, [schools, filters.campus]);

  // Cascaded departments based on selected school and campus
  const filteredDepartments = useMemo(() => {
    if (filters.school !== 'All') {
      return departments.filter((d) => d.schoolId === filters.school || !d.schoolId);
    }
    if (filters.campus !== 'All') {
      const allowedSchoolIds = new Set(filteredSchools.map((s) => s.id));
      return departments.filter((d) => !d.schoolId || allowedSchoolIds.has(d.schoolId));
    }
    return departments;
  }, [departments, filters.school, filters.campus, filteredSchools]);

  const handleToggleDraftYear = (yr: string) => {
    const current = activeDraft.academicYears;
    if (current.includes(yr)) {
      if (current.length <= 1) return; // Maintain at least one selected year
      onDraftYearsChange?.(current.filter((y) => y !== yr));
    } else {
      onDraftYearsChange?.([...current, yr]);
    }
  };

  const handleToggleAllDraftYears = () => {
    const isAllSelected =
      availableYears.length > 0 && activeDraft.academicYears.length === availableYears.length;
    if (isAllSelected) {
      onDraftYearsChange?.([...resolvedDefaultYears]);
    } else {
      onDraftYearsChange?.([...availableYears]);
    }
  };

  const handleApplyYears = () => {
    onApplyDraft?.();
    setYearsPopoverOpen(false);
    requestAnimationFrame(() => yearsTriggerRef.current?.focus());
  };

  const handleCancelYears = () => {
    onDiscardDraft?.();
    setYearsPopoverOpen(false);
    requestAnimationFrame(() => yearsTriggerRef.current?.focus());
  };

  const activeSecondaryCount = useMemo(() => {
    let count = 0;
    if (filters.programLevel !== 'All') count += 1;
    if (filters.batch !== 'All') count += 1;
    if (filters.indexing !== 'All') count += 1;
    return count;
  }, [filters.programLevel, filters.batch, filters.indexing]);

  const showResetButton =
    canReset ??
    (filters.campus !== 'All' ||
      filters.school !== 'All' ||
      filters.department !== 'All' ||
      filters.programLevel !== 'All' ||
      filters.batch !== 'All' ||
      filters.indexing !== 'All' ||
      hasPendingDraft ||
      filters.academicYears.length !== resolvedDefaultYears.length ||
      !filters.academicYears.every((yr) => resolvedDefaultYears.includes(yr)));

  const selectedCampusLabel =
    filters.campus === 'All'
      ? 'All Campuses'
      : campuses.find((c) => c.id === filters.campus)?.name || filters.campus;
  const selectedSchoolLabel =
    filters.school === 'All'
      ? 'All Schools'
      : schools.find((s) => s.id === filters.school)?.name || filters.school;
  const selectedDeptLabel =
    filters.department === 'All' ? 'All Departments' : filters.department;

  const isAllYearsApplied =
    availableYears.length > 0 && filters.academicYears.length === availableYears.length;
  const appliedYearsSummary = isAllYearsApplied
    ? `All Academic Years (${availableYears.length})`
    : filters.academicYears.join(', ');

  return (
    <section
      aria-label="Institutional Hierarchy and Temporal Filters"
      className="bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs space-y-3.5"
    >
      {/* Top Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Filter className="w-4 h-4 text-[#2957A4] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#201E1E] uppercase tracking-wider">
            Institutional Scope &amp; Filters
          </span>
          <span className="text-xs text-[#475569] font-medium px-2 py-0.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full whitespace-nowrap shrink-0">
            Scope Aware
          </span>
          {hasPendingDraft && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-[#FFF4D8] text-[#8A5C00] border border-[#D2AE6D]/60 whitespace-nowrap shrink-0">
              <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              Pending Year Changes
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleAllFilters}
            aria-expanded={isAllFiltersOpen}
            aria-controls={allFiltersPanelId}
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] whitespace-nowrap ${
              isAllFiltersOpen || activeSecondaryCount > 0
                ? 'bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/30'
                : 'bg-[#F8FAFC] text-[#201E1E] border-[#E2E8F0] hover:bg-[#F1F5F9]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>All Filters</span>
            {activeSecondaryCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[11px] font-semibold bg-[#2957A4] text-white">
                {activeSecondaryCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-150 ${
                isAllFiltersOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showResetButton && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[#475569] hover:text-[#201E1E] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] whitespace-nowrap"
              title="Reset global filters and active tab local filters to defaults"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Core Scope Controls (Campus, School, Department, Academic Years) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Campus Filter (Auto-apply) */}
        <div className="min-w-0">
          <label
            htmlFor="filter-campus"
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Campus
          </label>
          <Select
            value={filters.campus}
            onValueChange={(v) => {
              onChange({ campus: v, school: 'All', department: 'All' });
            }}
          >
            <SelectTrigger
              id="filter-campus"
              aria-label="Campus"
              className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
            >
              <SelectValue placeholder="All Campuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Campuses (University-wide)</SelectItem>
              {campuses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* School Filter (Auto-apply, cascaded from Campus) */}
        <div className="min-w-0">
          <label
            htmlFor="filter-school"
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            School / Faculty
          </label>
          <Select
            value={filters.school}
            onValueChange={(v) => {
              onChange({ school: v, department: 'All' });
            }}
          >
            <SelectTrigger
              id="filter-school"
              aria-label="School or Faculty"
              className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
            >
              <SelectValue placeholder="All Schools" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Schools</SelectItem>
              {filteredSchools.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Department Filter (Auto-apply, cascaded from School/Campus) */}
        <div className="min-w-0">
          <label
            htmlFor="filter-department"
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Department
          </label>
          <Select
            value={filters.department}
            onValueChange={(v) => onChange({ department: v })}
          >
            <SelectTrigger
              id="filter-department"
              aria-label="Department"
              className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
            >
              <SelectValue placeholder="All Departments" />
            </SelectTrigger>
            <SelectContent className="max-h-64">
              <SelectItem value="All">All Departments</SelectItem>
              {filteredDepartments.map((d) => (
                <SelectItem key={d.id} value={d.name}>
                  {d.shortName ? `${d.shortName} – ${d.name}` : d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Academic Years Multi-Select Popover (Draft + Explicit Apply) */}
        <div className="min-w-0">
          <label
            htmlFor="filter-academic-years"
            className="block text-xs font-medium text-[#475569] mb-1"
          >
            Academic Years ({filters.academicYears.length}
            {hasPendingDraft ? ` → ${activeDraft.academicYears.length} draft` : ''})
          </label>
          <Popover
            open={yearsPopoverOpen}
            onOpenChange={(open) => {
              setYearsPopoverOpen(open);
            }}
          >
            <PopoverTrigger asChild>
              <button
                ref={yearsTriggerRef}
                id="filter-academic-years"
                type="button"
                aria-expanded={yearsPopoverOpen}
                className={`w-full h-9 text-xs border rounded-md px-3 flex items-center justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  hasPendingDraft
                    ? 'bg-[#FFF4D8]/60 border-[#D2AE6D] text-[#5C4518] font-medium'
                    : 'bg-[#F8FAFC] hover:bg-white border-[#E2E8F0] text-[#201E1E]'
                }`}
              >
                <span className="truncate">
                  {activeDraft.academicYears.length === availableYears.length
                    ? `All Academic Years (${availableYears.length})${
                        hasPendingDraft ? ' (Pending)' : ''
                      }`
                    : activeDraft.academicYears.length === 1
                    ? `${activeDraft.academicYears[0]}${
                        hasPendingDraft ? ' (Pending)' : ''
                      }`
                    : `${activeDraft.academicYears.length} Years${
                        hasPendingDraft ? ' (Pending Apply)' : ' Selected'
                      }`}
                </span>
                <Calendar className="w-3.5 h-3.5 text-[#475569] shrink-0 ml-2" aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              onEscapeKeyDown={() => {
                onDiscardDraft?.();
              }}
              className="w-[min(288px,calc(100vw-2rem))] p-3 bg-white border border-[#E2E8F0] shadow-lg rounded-xl z-50"
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E2E8F0]">
                <span className="text-xs font-semibold text-[#201E1E]">
                  Select Academic Years
                </span>
                <button
                  type="button"
                  onClick={handleToggleAllDraftYears}
                  className="text-xs text-[#2957A4] hover:text-[#1E407A] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] rounded px-1"
                >
                  {activeDraft.academicYears.length === availableYears.length
                    ? `Latest ${resolvedDefaultYears.length} Years`
                    : 'All Academic Years'}
                </button>
              </div>

              <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                {availableYears.map((yr) => {
                  const isChecked = activeDraft.academicYears.includes(yr);
                  return (
                    <label
                      key={yr}
                      className="flex items-center justify-between p-1.5 rounded-lg hover:bg-[#F8FAFC] cursor-pointer text-xs"
                    >
                      <span
                        className={`font-medium ${
                          isChecked ? 'text-[#201E1E]' : 'text-[#475569]'
                        }`}
                      >
                        {yr}
                      </span>
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => handleToggleDraftYear(yr)}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleCancelYears}
                  className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium text-[#475569] hover:text-[#201E1E] hover:bg-[#F1F5F9] border border-[#E2E8F0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={handleApplyYears}
                  className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-lg text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] focus-visible:ring-offset-1"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Apply</span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Collapsible All Filters Panel */}
      {isAllFiltersOpen && (
        <div
          id={allFiltersPanelId}
          className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {/* Academic Level (Auto-apply) */}
          <div className="min-w-0">
            <label
              htmlFor="filter-program-level"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Academic Level
            </label>
            <Select
              value={filters.programLevel}
              onValueChange={(v) => onChange({ programLevel: v })}
            >
              <SelectTrigger
                id="filter-program-level"
                aria-label="Academic Level"
                className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
              >
                <SelectValue placeholder="All Levels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Levels</SelectItem>
                <SelectItem value="Undergraduate">Undergraduate (UG)</SelectItem>
                <SelectItem value="Postgraduate">Postgraduate (PG)</SelectItem>
                <SelectItem value="Doctoral">Doctoral (PhD)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Graduating Batch (Auto-apply) */}
          <div className="min-w-0">
            <label
              htmlFor="filter-batch"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Graduating Batch
            </label>
            <Select
              value={filters.batch}
              onValueChange={(v) => onChange({ batch: v })}
            >
              <SelectTrigger
                id="filter-batch"
                aria-label="Graduating Batch"
                className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
              >
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Batches</SelectItem>
                <SelectItem value="2026-27">Batch 2026–27</SelectItem>
                <SelectItem value="2025-26">Batch 2025–26</SelectItem>
                <SelectItem value="2024-25">Batch 2024–25</SelectItem>
                <SelectItem value="2023-24">Batch 2023–24</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Indexing Tier (Auto-apply) */}
          <div className="min-w-0">
            <label
              htmlFor="filter-indexing"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Indexing Tier
            </label>
            <Select
              value={filters.indexing}
              onValueChange={(v) => onChange({ indexing: v })}
            >
              <SelectTrigger
                id="filter-indexing"
                aria-label="Indexing Tier"
                className="w-full bg-[#F8FAFC] hover:bg-white h-9 text-xs text-[#201E1E] border border-[#E2E8F0] focus:ring-2 focus:ring-[#2957A4]/30"
              >
                <SelectValue placeholder="All Indexing" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Indexing Tiers</SelectItem>
                <SelectItem value="Scopus">Scopus Indexed</SelectItem>
                <SelectItem value="Web of Science">Web of Science (WoS)</SelectItem>
                <SelectItem value="UGC-CARE">UGC-CARE Group I/II</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {/* Active-Scope Summary + Pending Draft Banner */}
      <div className="pt-2 border-t border-[#E2E8F0]/80 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#475569]">
          <span className="font-semibold text-[#201E1E] mr-0.5">Applied Scope:</span>
          <Badge
            variant="outline"
            className="text-xs font-normal py-0.5 bg-[#F8FAFC] text-[#201E1E] border-[#E2E8F0]"
          >
            Campus: {selectedCampusLabel}
          </Badge>
          <Badge
            variant="outline"
            className="text-xs font-normal py-0.5 bg-[#F8FAFC] text-[#201E1E] border-[#E2E8F0]"
          >
            School: {selectedSchoolLabel}
          </Badge>
          <Badge
            variant="outline"
            className="text-xs font-normal py-0.5 bg-[#F8FAFC] text-[#201E1E] border-[#E2E8F0]"
          >
            Dept: {selectedDeptLabel}
          </Badge>
          <Badge
            variant="outline"
            className="text-xs font-medium py-0.5 bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
          >
            Years: {appliedYearsSummary}
          </Badge>
          {filters.programLevel !== 'All' && (
            <Badge
              variant="outline"
              className="text-xs font-medium py-0.5 bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
            >
              Level: {filters.programLevel}
            </Badge>
          )}
          {filters.batch !== 'All' && (
            <Badge
              variant="outline"
              className="text-xs font-medium py-0.5 bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
            >
              Batch: {filters.batch}
            </Badge>
          )}
          {filters.indexing !== 'All' && (
            <Badge
              variant="outline"
              className="text-xs font-medium py-0.5 bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
            >
              Indexing: {filters.indexing}
            </Badge>
          )}
          {isLoading && (
            <span className="inline-flex items-center text-[#2957A4] font-medium ml-1">
              Syncing analytics...
            </span>
          )}
        </div>

        {hasPendingDraft && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFF4D8] border border-[#D2AE6D]/70 px-3 py-2 text-xs text-[#5C4518]"
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="font-semibold">Unapplied Draft Years:</span>
              <span className="text-[#5C4518]">
                {activeDraft.academicYears.length === availableYears.length
                  ? `All Academic Years (${availableYears.length})`
                  : activeDraft.academicYears.join(', ')}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCancelYears}
                className="h-7 px-2.5 rounded-md text-xs font-medium text-[#5C4518] bg-white/80 hover:bg-white border border-[#D2AE6D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleApplyYears}
                className="h-7 px-3 rounded-md text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
              >
                Apply Filters
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
