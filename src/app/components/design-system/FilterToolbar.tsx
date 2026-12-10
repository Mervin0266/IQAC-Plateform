import React from 'react';
import { Search, X, RotateCcw } from 'lucide-react';

export interface FilterToolbarProps {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  totalResults?: number;
  resultLabel?: string;
  className?: string;
  actions?: React.ReactNode;
}

export function FilterToolbar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search records...',
  children,
  onReset,
  hasActiveFilters = false,
  totalResults,
  resultLabel = 'records',
  className = '',
  actions,
}: FilterToolbarProps) {
  return (
    <div
      className={`bg-white border border-[#E2E8F0] rounded-xl p-4 shadow-xs space-y-3 ${className}`}
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Search input */}
        {onSearchChange && (
          <div className="relative flex-1 min-w-0 sm:min-w-[260px] xl:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-9 pl-9 pr-8 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#201E1E] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2957A4]/20 focus:border-[#2957A4] transition-colors"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#201E1E] rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/30"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Filter slots & Reset */}
        <div className="flex flex-wrap items-center gap-2">
          {children}

          {onReset && hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#201E1E] hover:bg-slate-200/70 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/25"
              title="Reset all active filters"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#475569]" />
              <span>Reset</span>
            </button>
          )}

          {actions}
        </div>
      </div>

      {/* Result counter indicator */}
      {typeof totalResults === 'number' && (
        <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-xs text-[#475569]">
          <span>
            Showing <strong className="text-[#201E1E] font-semibold tabular-nums">{totalResults}</strong> {resultLabel}
          </span>
          {hasActiveFilters && (
            <span className="inline-flex items-center gap-1 text-xs text-[#2957A4] font-medium bg-[#EAF0FA] px-2.5 py-0.5 rounded-full border border-[#C7D6EE]">
              Filters applied
            </span>
          )}
        </div>
      )}
    </div>
  );
}
