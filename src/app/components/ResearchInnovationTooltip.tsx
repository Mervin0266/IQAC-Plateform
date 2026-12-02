import React from 'react';

export interface ResearchInnovationTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string | number;
  formatter?: (
    value: any,
    name: any,
    item: any,
    index: number
  ) => [React.ReactNode, React.ReactNode];
}

/**
 * Light-themed institutional chart tooltip strictly scoped to Homepage -> Research & Innovation.
 * Visual styling only: preserves exact titles, labels, series colors, values, and hierarchy.
 */
export function ResearchInnovationTooltip({
  active,
  payload,
  label,
  formatter
}: ResearchInnovationTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const hasLabel = label !== undefined && label !== null && String(label).trim() !== '';

  return (
    <div
      className="ri-hover-card"
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: '#FFFFFF',
        color: '#1E293B',
        border: '1px solid #E2E8F0',
        borderRadius: '10px',
        boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08)',
        padding: '10px 14px',
        minWidth: '176px',
        maxWidth: '320px',
        fontSize: '12px',
        lineHeight: 1.45
      }}
    >
      {hasLabel && (
        <div
          style={{
            borderBottom: '1px solid #E2E8F0',
            paddingBottom: '6px',
            marginBottom: '8px',
            color: '#172554',
            fontWeight: 600,
            fontSize: '12.5px',
            wordBreak: 'break-word',
            overflowWrap: 'anywhere'
          }}
        >
          {label}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {payload.map((entry: any, idx: number) => {
          const seriesColor = entry?.payload?.fill || entry?.color || entry?.fill || '#2F4692';
          let displayVal: React.ReactNode = entry?.value;
          let displayName: React.ReactNode = entry?.name ?? entry?.dataKey;

          if (typeof formatter === 'function') {
            const formatted = formatter(entry?.value, entry?.name, entry, idx);
            if (Array.isArray(formatted)) {
              displayVal = formatted[0];
              if (formatted.length > 1) {
                displayName = formatted[1];
              }
            } else if (formatted !== undefined) {
              displayVal = formatted;
            }
          }

          return (
            <div
              key={`ri-tip-row-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  minWidth: 0,
                  flex: '1 1 auto'
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '9999px',
                    backgroundColor: seriesColor,
                    flexShrink: 0,
                    marginTop: '1px'
                  }}
                />
                <span
                  style={{
                    color: '#64748B',
                    fontWeight: 500,
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere'
                  }}
                >
                  {displayName}
                </span>
              </div>

              <span
                style={{
                  color: '#172554',
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                  textAlign: 'right',
                  whiteSpace: 'normal',
                  wordBreak: 'break-word',
                  flexShrink: 0,
                  maxWidth: '185px'
                }}
              >
                {displayVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
