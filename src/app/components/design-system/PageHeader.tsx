import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  active?: boolean;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

/**
 * PageHeader — Minimal Enterprise SaaS View Header
 * Clean hierarchy: Breadcrumbs -> Title with status/count badge -> Subtitle -> Action toolbar
 */
export function PageHeader({
  title,
  description,
  badge,
  breadcrumbs,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header className={`bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs ${className}`}>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          {/* Breadcrumbs */}
          {breadcrumbs && breadcrumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-[#475569] font-medium mb-1">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  {crumb.onClick && !crumb.active ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="hover:text-[#2957A4] transition-colors rounded px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 focus-visible:underline"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className={crumb.active ? 'text-[#201E1E] font-semibold' : ''}>
                      {crumb.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          )}

          {/* Title and Restrained Institutional Badge */}
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#201E1E] break-words">
              {title}
            </h1>
            {badge && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#FBF6EB] text-[#5C4518] border border-[#D2AE6D]/60 tracking-normal">
                {badge}
              </span>
            )}
          </div>

          {/* Subtitle */}
          {description && (
            <p className="text-xs sm:text-[14px] text-[#475569] leading-relaxed max-w-3xl">
              {description}
            </p>
          )}
        </div>

        {/* Action Controls */}
        {actions && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
