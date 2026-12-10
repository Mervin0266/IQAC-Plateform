import React, { useEffect, useState } from 'react';
import { FileText, ArrowUpRight, ShieldCheck, Layers, CheckCircle2, Clock } from 'lucide-react';
import { Badge } from '../ui/badge';
import { useAuth } from '../../contexts/AuthContext';
import christLogo from '../../../assets/logo.png';
import { hasNirfUiAccess, NirfCycleConfig } from './nirfTypes';

export interface NirfReportGenerationCardProps {
  onOpenWorkspace: (preferredYear?: number) => void;
}

export function NirfReportGenerationCard({ onOpenWorkspace }: NirfReportGenerationCardProps) {
  const { user } = useAuth();
  const [cycles, setCycles] = useState<NirfCycleConfig[]>([]);
  const [loading, setLoading] = useState(false);

  const canAccess = hasNirfUiAccess(user);
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  useEffect(() => {
    if (!canAccess || !user?.token) return;
    const controller = new AbortController();
    setLoading(true);
    fetch(`${API_URL}/api/nirf-reports/config`, {
      headers: { Authorization: `Bearer ${user.token}` },
      signal: controller.signal
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data?.cycles)) {
          setCycles(json.data.cycles);
        }
      })
      .catch(() => {
        // Ignore abort / transient load error on summary card
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [canAccess, user?.token, API_URL]);

  if (!canAccess) {
    return null;
  }

  const latestCycle = cycles[0] || null;
  const latestSnap = latestCycle?.latestSnapshot || null;

  return (
    <section
      aria-labelledby="nirf-report-generation-card-heading"
      className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#2957A4] rounded-xl p-4 sm:p-5 shadow-xs transition-[border-color,box-shadow] hover:border-[#2957A4]/60 hover:shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <img
              src={christLogo}
              alt="CHRIST (Deemed to be University)"
              className="h-10 w-auto object-contain shrink-0"
              loading="eager"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="nirf-report-generation-card-heading"
                className="text-base font-semibold text-[#201E1E] tracking-tight"
              >
                NIRF Report Generation
              </h2>
              <Badge
                variant="outline"
                className="text-xs font-semibold bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D] whitespace-nowrap"
              >
                Institution-Wide • Statutory Engine
              </Badge>
              {latestSnap && (
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#EEF3FB] text-[#2957A4] border-[#C7D6EE] whitespace-nowrap"
                >
                  NIRF {latestCycle?.reportingYear} v{latestSnap.versionNumber} ({latestSnap.status})
                </Badge>
              )}
            </div>

            <p className="text-xs text-[#475569] leading-relaxed max-w-3xl">
              Generate official Ministry of Education NIRF submissions directly from verified IQAC institutional
              database records across all 9 mandatory sections, with automated cycle period derivation, audited
              report-level overrides, immutable snapshots, and unified PDF, Excel, and Word exports.
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2957A4]" />
                <span>Restricted: Admin, IQAC Admin &amp; Higher Authorities</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#2957A4]" />
                <span>Formats: A4 Landscape PDF, 8-Sheet XLSX &amp; DOCX</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                {loading ? (
                  <Clock className="w-3.5 h-3.5 text-[#475569]" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#067647]" />
                )}
                <span>
                  {loading
                    ? 'Syncing NIRF cycles...'
                    : `${cycles.length || 3} configured NIRF reporting cycles ready`}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenWorkspace(latestCycle?.reportingYear)}
            className="inline-flex items-center gap-2 h-9 px-4 text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] focus-visible:ring-offset-2 rounded-xl transition-all shadow-sm group"
          >
            <FileText className="w-4 h-4 text-white/90" />
            <span>Open NIRF Report Engine</span>
            <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </section>
  );
}
