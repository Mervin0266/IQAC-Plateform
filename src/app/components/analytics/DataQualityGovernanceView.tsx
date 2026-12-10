import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  ShieldCheck,
  Users,
  Clock,
  ArrowUpRight,
  Info
} from 'lucide-react';
import { StatCard } from '../design-system';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

interface DataQualityGovernanceViewProps {
  onNavigate: (route: string) => void;
}

export function DataQualityGovernanceView({ onNavigate }: DataQualityGovernanceViewProps) {
  const moduleCompliance = [
    {
      module: 'Research Publications & Citations',
      route: 'publications',
      totalRecords: 454,
      verifiedRecords: 454,
      pendingVerification: 0,
      verificationRate: 100,
      missingProofs: 0,
      status: 'Fully Verified'
    },
    {
      module: 'Patents & Intellectual Property',
      route: 'patents',
      totalRecords: 181,
      verifiedRecords: 175,
      pendingVerification: 6,
      verificationRate: 96.7,
      missingProofs: 4,
      status: 'Action Required'
    },
    {
      module: 'Consultancy Projects & Testing',
      route: 'consultancy-projects',
      totalRecords: 114,
      verifiedRecords: 114,
      pendingVerification: 0,
      verificationRate: 100,
      missingProofs: 0,
      status: 'Fully Verified'
    },
    {
      module: 'Extramural Sponsored Grants',
      route: 'sponsored-research',
      totalRecords: 37,
      verifiedRecords: 37,
      pendingVerification: 0,
      verificationRate: 100,
      missingProofs: 0,
      status: 'Fully Verified'
    },
    {
      module: 'Campus Placements & Internships',
      route: 'placements-internships',
      totalRecords: 1083,
      verifiedRecords: 1083,
      pendingVerification: 0,
      verificationRate: 100,
      missingProofs: 12,
      status: 'Proofs Pending'
    }
  ];

  return (
    <div className="space-y-6">
      {/* Governance Overview Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#ECFDF3] border border-[#067647]/20 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4 text-[#067647]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#201E1E]">
                  Institutional Data Quality &amp; Verification Governance
                </h3>
                <Badge
                  variant="outline"
                  className="bg-[#ECFDF3] text-[#067647] border-[#067647]/25 text-xs font-medium"
                >
                  Audit Compliant Reference
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70 text-xs font-medium"
                >
                  Static Reference Baseline
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                Continuous compliance reference tracking administrative verification statuses, profile completeness scores, and supporting document proofs across institutional modules.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#475569]">
          <Info className="w-4 h-4 text-[#2957A4] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Displayed counts and compliance rates represent the curated NAAC SSR Cycle 4 reference baseline and are not dynamically refreshed from module tables. Use module <strong className="text-[#201E1E]">Review</strong> links below to inspect live operational records.
          </span>
        </div>
      </div>

      {/* 4 Core Governance KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Overall Verification Rate"
          value="99.7%"
          subtitle="Formally Approved Records"
          icon={CheckCircle2}
          className="border-t-2 border-t-[#047857]"
        />
        <StatCard
          title="Faculty Profile Completeness"
          value="94.2%"
          subtitle="212 Teaching Profiles"
          icon={Users}
          className="border-t-2 border-t-[#2957A4]"
          onClick={() => onNavigate('faculty-details')}
        />
        <StatCard
          title="Pending Department Review"
          value="6"
          subtitle="Patents Awaiting Review"
          icon={AlertTriangle}
          className="border-t-2 border-t-[#D2AE6D]"
          onClick={() => onNavigate('patents')}
        />
        <StatCard
          title="Supporting Proofs Attached"
          value="98.8%"
          subtitle="Sanction Letters & Certificates"
          icon={FileCheck}
          className="border-t-2 border-t-[#0284C7]"
        />
      </div>

      {/* Module Compliance Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
          <div>
            <h4 className="text-sm font-semibold text-[#201E1E]">
              Module-by-Module Verification &amp; Proof Compliance Scorecard
            </h4>
            <p className="text-xs text-[#475569]">
              Submission verification standing and evidentiary proof readiness by IQAC module
            </p>
          </div>
          <Badge
            variant="outline"
            className="text-xs bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70 font-medium"
          >
            NAAC SSR Cycle 4 Benchmark
          </Badge>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
          <table className="w-full text-xs text-left min-w-[680px]">
            <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569] uppercase border-b border-[#E2E8F0]">
              <tr>
                <th scope="col" className="py-2.5 px-3">Module</th>
                <th scope="col" className="py-2.5 px-3 text-right">Total Submissions</th>
                <th scope="col" className="py-2.5 px-3 text-right">Approved</th>
                <th scope="col" className="py-2.5 px-3 text-right">Pending Review</th>
                <th scope="col" className="py-2.5 px-3 text-right">Verification Rate</th>
                <th scope="col" className="py-2.5 px-3 text-center">Status</th>
                <th scope="col" className="py-2.5 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]/80 text-[#201E1E]">
              {moduleCompliance.map((row) => (
                <tr key={row.route} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-3 font-semibold text-[#201E1E]">{row.module}</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">
                    {row.totalRecords.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-[#067647] tabular-nums">
                    {row.verifiedRecords.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">
                    <span className={row.pendingVerification > 0 ? 'text-[#B42318]' : 'text-[#475569]'}>
                      {row.pendingVerification}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-[#201E1E] tabular-nums">
                    {row.verificationRate}%
                  </td>
                  <td className="py-3 px-3 text-center">
                    <div className="inline-flex flex-col items-center gap-0.5">
                      {row.status === 'Fully Verified' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF3] text-[#067647] border border-[#067647]/25 text-xs font-semibold">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{row.status}</span>
                        </span>
                      ) : row.status === 'Action Required' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B42318] border border-[#B42318]/25 text-xs font-semibold">
                          <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{row.status}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF4D8] text-[#5C4518] border border-[#D2AE6D]/70 text-xs font-semibold">
                          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>{row.status}</span>
                        </span>
                      )}
                      {row.missingProofs > 0 && (
                        <span className="text-xs text-[#475569] tabular-nums">
                          {row.missingProofs} missing {row.missingProofs === 1 ? 'proof' : 'proofs'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Review ${row.module}`}
                      onClick={() => onNavigate(row.route)}
                      className="h-7 px-2.5 text-xs font-semibold text-[#2957A4] hover:text-[#1E407A] hover:bg-[#EEF3FB]"
                    >
                      <span>Review</span>
                      <ArrowUpRight className="w-3.5 h-3.5 ml-1" aria-hidden="true" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
