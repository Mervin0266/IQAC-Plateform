import React, { useState, useRef, useEffect } from 'react';
import { LucideIcon, ChevronRight } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '../ui/popover';

export interface MetricBreakdownItem {
  label: string;
  value: string | number;
  subtext?: string;
  badge?: string;
  percent?: number;
}

export interface MetricBreakdownSection {
  title?: string;
  items: MetricBreakdownItem[];
}

export interface MetricBreakdownData {
  title?: string;
  subtitle?: string;
  badge?: string;
  sections: MetricBreakdownSection[];
  footer?: string;
}

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  change?: {
    value: string | number;
    positive?: boolean;
    neutral?: boolean;
    label?: string;
  };
  icon?: LucideIcon;
  badge?: string;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
  breakdown?: MetricBreakdownData;
  hoverContent?: React.ReactNode;
}

/**
 * StatCard — Minimal Enterprise SaaS Metric Card with Contextual Hover Details
 * Structured for modern analytics dashboards:
 * - Clean white container with subtle 1px border
 * - Rounded corners (rounded-xl)
 * - Inter tabular typography
 * - Contextual hover popover on desktop, tap on mobile, keyboard accessible
 */
export function StatCard({
  title,
  value,
  subtitle,
  change,
  icon: Icon,
  badge,
  loading = false,
  onClick,
  className = '',
  breakdown,
  hoverContent,
}: StatCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasInteractiveDetails = Boolean(breakdown || hoverContent);

  const handleMouseEnter = () => {
    if (!hasInteractiveDetails) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsOpen(true);
    }, 120);
  };

  const handleMouseLeave = () => {
    if (!hasInteractiveDetails) return;
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 180);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!hasInteractiveDetails) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (!onClick) {
        e.preventDefault();
        setIsOpen(prev => !prev);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  const cardInner = (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onKeyDown={handleKeyDown}
      tabIndex={hasInteractiveDetails ? 0 : undefined}
      role={hasInteractiveDetails ? 'region' : undefined}
      aria-label={hasInteractiveDetails ? `${title} metric with contextual details` : undefined}
      className={`h-full flex flex-col justify-between bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs relative transition-[border-color,box-shadow] duration-150 ${
        onClick
          ? 'cursor-pointer hover:border-[#2957A4]/40 hover:shadow-sm'
          : hasInteractiveDetails
          ? 'cursor-help hover:border-[#2957A4]/35 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/30'
          : ''
      } ${className}`}
    >
      {/* Top Header Row: Title, Badge, and Restrained Icon */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 min-w-0 text-xs font-semibold text-[#475569] uppercase tracking-wider leading-snug">
              <span className="min-w-0 break-normal">{title}</span>
              {hasInteractiveDetails && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#2957A4] shrink-0"
                  title="Contextual breakdown available"
                  aria-hidden="true"
                />
              )}
            </span>
            {badge && (
              <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-[#FBF6EB] text-[#5C4518] border border-[#D2AE6D]/60 shrink-0">
                {badge}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {Icon && (
            <div className="w-8 h-8 rounded-lg bg-[#EAF0FA] border border-[#C7D6EE]/80 flex items-center justify-center shrink-0 text-[#2957A4]">
              <Icon className="w-4 h-4 text-[#2957A4]" />
            </div>
          )}
        </div>
      </div>

      {/* Metric Value: Bold & Prominent Inter Tabular Numbers */}
      <div className="my-auto py-1">
        {loading ? (
          <div className="h-8 w-24 bg-slate-100 rounded my-1" />
        ) : (
          <div className="text-2xl font-bold tracking-tight text-[#201E1E] tabular-nums truncate leading-none">
            {value}
          </div>
        )}
      </div>

      {/* Bottom Row: Subtitle & Restrained Trend Indicator */}
      {(subtitle || change || hasInteractiveDetails) && (
        <div className="mt-auto pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {change && (
              <span
                className={`inline-flex items-center font-medium shrink-0 ${
                  change.neutral
                    ? 'text-[#475569]'
                    : change.positive
                    ? 'text-[#167447]'
                    : 'text-[#B42318]'
                }`}
              >
                {change.positive && '+'}
                {change.value}
                {change.label && (
                  <span className="text-[#475569] ml-1 font-normal">{change.label}</span>
                )}
              </span>
            )}
            {subtitle && (
              <span className="text-[#475569] leading-snug break-words" title={subtitle}>
                {subtitle}
              </span>
            )}
          </div>

          {hasInteractiveDetails && (
            <span className="text-xs text-[#2957A4] font-medium shrink-0 flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
              <span>Details</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (!hasInteractiveDetails) {
    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 rounded-xl block"
        >
          {cardInner}
        </button>
      );
    }
    return cardInner;
  }

  // Popover breakdown content rendering
  const popoverBody = hoverContent ? (
    hoverContent
  ) : breakdown ? (
    <div className="space-y-3.5">
      {/* Popover Header */}
      <div className="border-b border-[#E2E8F0] pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-[#475569] uppercase tracking-wider">
            {breakdown.subtitle || `${title} Breakdown`}
          </span>
          {breakdown.badge && (
            <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-[#EAF0FA] text-[#2957A4] border border-[#C7D6EE]">
              {breakdown.badge}
            </span>
          )}
        </div>
        <div className="flex items-baseline justify-between mt-1">
          <h4 className="text-sm font-bold text-[#201E1E]">{breakdown.title || title}</h4>
          <span className="text-sm font-extrabold text-[#2957A4] tabular-nums">{value}</span>
        </div>
      </div>

      {/* Breakdown Sections */}
      <div className="space-y-3">
        {breakdown.sections.map((section, sIdx) => (
          <div key={sIdx} className="space-y-1.5">
            {section.title && (
              <div className="text-[11px] font-bold text-[#475569] uppercase tracking-wider pb-0.5 border-b border-[#E2E8F0]/70 flex items-center justify-between">
                <span>{section.title}</span>
                <span className="text-[10.5px] font-normal text-slate-400">
                  {section.items.length} {section.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
            )}
            <div className="divide-y divide-slate-100">
              {section.items.map((item, iIdx) => (
                <div key={iIdx} className="py-1.5 first:pt-0.5 last:pb-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="text-[#201E1E] font-medium truncate" title={item.label}>
                        {item.label}
                      </div>
                      {item.subtext && (
                        <div className="text-[11px] text-[#475569] truncate">{item.subtext}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge && (
                        <span className="px-1.5 py-0.2 rounded text-[11px] font-medium bg-[#F1F5F9] text-[#475569]">
                          {item.badge}
                        </span>
                      )}
                      <span className="font-semibold text-[#201E1E] tabular-nums">
                        {item.value}
                      </span>
                    </div>
                  </div>
                  {item.percent !== undefined && (
                    <div className="w-full bg-slate-100 rounded-full h-1 mt-1 overflow-hidden">
                      <div
                        className="bg-[#2957A4] h-1 rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, item.percent))}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Popover Footer */}
      <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#475569]">
        <span>{breakdown.footer || 'Verified records • No sensitive PII'}</span>
        <span className="text-slate-300">•</span>
        <span>IQAC Intelligence</span>
      </div>
    </div>
  ) : null;

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        {onClick ? (
          <button
            type="button"
            onClick={onClick}
            className="w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 rounded-xl block group"
          >
            {cardInner}
          </button>
        ) : (
          <div
            onClick={() => setIsOpen(prev => !prev)}
            className="w-full h-full block group"
          >
            {cardInner}
          </div>
        )}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="w-80 sm:w-96 max-h-[75vh] overflow-y-auto p-4 bg-white border border-[#E2E8F0] rounded-xl shadow-md z-50 text-[#201E1E] text-xs focus:outline-none"
      >
        {popoverBody}
      </PopoverContent>
    </Popover>
  );
}
