import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  FileText,
  FileSpreadsheet,
  Download,
  RefreshCw,
  ShieldCheck,
  Edit3,
  History,
  Settings2,
  Sparkles,
  Lock,
  Archive,
  Send,
  RotateCcw,
  Layers
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { useAuth } from '../../contexts/AuthContext';
import christLogo from '../../../assets/logo.png';
import {
  hasNirfUiAccess,
  NirfCycleConfig,
  NirfSnapshotDetail,
  NirfSnapshotSummary,
  NirfArtifactRecord
} from './nirfTypes';

export interface NirfReportWorkspaceProps {
  initialYear?: number;
  onClose: () => void;
}

function fmtCell(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '-';
  if (typeof val === 'number') return String(val);
  return String(val);
}

function fmtInr(val: number | null | undefined): string {
  if (val === null || val === undefined) return '-';
  return Math.round(val).toLocaleString('en-IN');
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Finalised':
      return 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]';
    case 'Under Review':
      return 'bg-[#EEF3FB] text-[#2957A4] border-[#C7D6EE]';
    case 'Changes Required':
      return 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]';
    case 'Archived':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]';
  }
}

export function NirfReportWorkspace({ initialYear, onClose }: NirfReportWorkspaceProps) {
  const { user } = useAuth();
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const canAccess = hasNirfUiAccess(user);

  const [workspaceTab, setWorkspaceTab] = useState<'configure' | 'preview' | 'export' | 'history'>('configure');
  const [cycles, setCycles] = useState<NirfCycleConfig[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(initialYear || 2026);
  const [snapshots, setSnapshots] = useState<NirfSnapshotSummary[]>([]);
  const [activeSnapshot, setActiveSnapshot] = useState<NirfSnapshotDetail | null>(null);

  const [loadingConfig, setLoadingConfig] = useState(false);
  const [generatingSnapshot, setGeneratingSnapshot] = useState(false);
  const [exportingMode, setExportingMode] = useState<string | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [recentArtifacts, setRecentArtifacts] = useState<NirfArtifactRecord[]>([]);

  // Override Modal State
  const [overrideTarget, setOverrideTarget] = useState<{
    sectionKey: string;
    rowKey: string;
    fieldKey: string;
    cellLabel: string;
    currentValue: string;
    rawValue: string;
  } | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  // Workflow Review Comment Modal
  const [workflowActionModal, setWorkflowActionModal] = useState<{
    targetStatus: string;
    label: string;
  } | null>(null);
  const [workflowComments, setWorkflowComments] = useState('');

  // Config Editor State (Admin / IQAC Admin)
  const [allowAuthorityApprove, setAllowAuthorityApprove] = useState(false);
  const [facultyMinMonths, setFacultyMinMonths] = useState('0');
  const [facultyCutoffDate, setFacultyCutoffDate] = useState('');
  const [homeStateInput, setHomeStateInput] = useState('Karnataka');

  const fetchConfigAndHistory = useCallback(async () => {
    if (!canAccess || !user?.token) return;
    setLoadingConfig(true);
    setErrorBanner(null);
    try {
      const [cfgRes, snapRes] = await Promise.all([
        fetch(`${API_URL}/api/nirf-reports/config`, {
          headers: { Authorization: `Bearer ${user.token}` }
        }),
        fetch(`${API_URL}/api/nirf-reports/snapshots`, {
          headers: { Authorization: `Bearer ${user.token}` }
        })
      ]);

      if (!cfgRes.ok) {
        const e = await cfgRes.json().catch(() => ({}));
        throw new Error(e.message || `Access denied or failed to load NIRF config (${cfgRes.status})`);
      }

      const cfgJson = await cfgRes.json();
      const loadedCycles: NirfCycleConfig[] = cfgJson.data?.cycles || [];
      setCycles(loadedCycles);

      if (loadedCycles.length > 0 && !loadedCycles.some((c) => c.reportingYear === selectedYear)) {
        setSelectedYear(loadedCycles[0].reportingYear);
      }

      if (snapRes.ok) {
        const snapJson = await snapRes.json();
        setSnapshots(snapJson.data || []);
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to initialize NIRF workspace.');
    } finally {
      setLoadingConfig(false);
    }
  }, [canAccess, user?.token, API_URL, selectedYear]);

  useEffect(() => {
    fetchConfigAndHistory();
  }, [fetchConfigAndHistory]);

  const currentCycle = useMemo(
    () => cycles.find((c) => c.reportingYear === selectedYear) || cycles[0] || null,
    [cycles, selectedYear]
  );

  useEffect(() => {
    if (!currentCycle) return;
    setAllowAuthorityApprove(Boolean(currentCycle.eligibilityRules?.approvalPermissions?.allowHigherAuthorityApproval));
    setFacultyMinMonths(String(currentCycle.eligibilityRules?.facultyMinServiceMonths ?? 0));
    setFacultyCutoffDate(currentCycle.eligibilityRules?.facultyCutoffDate || currentCycle.reportingCutoffDate || '');
    setHomeStateInput(currentCycle.homeState || 'Karnataka');
  }, [currentCycle]);

  const loadSnapshotDetail = useCallback(
    async (snapshotId: string) => {
      if (!user?.token) return;
      setErrorBanner(null);
      try {
        const res = await fetch(`${API_URL}/api/nirf-reports/snapshots/${snapshotId}`, {
          headers: { Authorization: `Bearer ${user.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.message || 'Failed to load snapshot details.');
        setActiveSnapshot(json.data);
      } catch (err: unknown) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load snapshot.');
      }
    },
    [API_URL, user?.token]
  );

  const handleGenerateSnapshot = async (parentSnapshotId: string | null = null) => {
    if (!user?.token || !currentCycle) return;
    setGeneratingSnapshot(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const res = await fetch(`${API_URL}/api/nirf-reports/snapshots`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({
          reportingYear: currentCycle.reportingYear,
          parentSnapshotId
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to generate NIRF snapshot.');
      }
      setActiveSnapshot(json.data);
      setSuccessBanner(`Validated snapshot ${json.data.snapshotCode} (v${json.data.versionNumber}) generated from live IQAC database.`);
      await fetchConfigAndHistory();
      setWorkspaceTab('preview');
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to generate snapshot.');
    } finally {
      setGeneratingSnapshot(false);
    }
  };

  const handleOpenOverrideModal = (
    sectionKey: string,
    rowKey: string,
    fieldKey: string,
    cellLabel: string,
    currentVal: number | string | null | undefined,
    rawVal?: number | string | null | undefined
  ) => {
    const curStr = fmtCell(currentVal);
    const rawStr = rawVal !== undefined ? fmtCell(rawVal) : curStr;
    setOverrideTarget({
      sectionKey,
      rowKey,
      fieldKey,
      cellLabel,
      currentValue: curStr,
      rawValue: rawStr
    });
    setOverrideInput(curStr === '-' ? '' : curStr);
    setOverrideReason('');
  };

  const handleSaveOverride = async () => {
    if (!user?.token || !activeSnapshot || !overrideTarget) return;
    if (overrideReason.trim().length < 5) {
      setErrorBanner('Please enter an audit reason (at least 5 characters) for this override.');
      return;
    }
    setSavingOverride(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`${API_URL}/api/nirf-reports/snapshots/${activeSnapshot.id}/overrides`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({
          sectionKey: overrideTarget.sectionKey,
          rowKey: overrideTarget.rowKey,
          fieldKey: overrideTarget.fieldKey,
          overrideValue: overrideInput.trim() === '' ? '-' : overrideInput.trim(),
          reason: overrideReason.trim()
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to save override.');
      }
      setActiveSnapshot(json.data);
      setOverrideTarget(null);
      setSuccessBanner(`Audited override recorded for "${overrideTarget.cellLabel}". Original IQAC database records were left untouched.`);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Override failed.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleDownloadArtifact = useCallback(async (artifact: NirfArtifactRecord) => {
    if (!user?.token) return;
    setDownloadingId(artifact.id);
    setErrorBanner(null);
    try {
      const res = await fetch(`${API_URL}/api/nirf-reports/artifacts/${artifact.id}/download`, {
        headers: { Authorization: `Bearer ${user.token}` }
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.message || `Download failed (${res.status}).`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = artifact.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'File download failed.');
    } finally {
      setDownloadingId(null);
    }
  }, [API_URL, user?.token]);

  const handleGenerateDocuments = async (mode: 'all' | 'pdf' | 'xlsx' | 'docx') => {
    if (!user?.token || !activeSnapshot) return;
    setExportingMode(mode);
    setErrorBanner(null);
    setSuccessBanner(null);
    setRecentArtifacts([]);
    try {
      const res = await fetch(`${API_URL}/api/nirf-reports/snapshots/${activeSnapshot.id}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({ mode })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Failed to generate ${mode.toUpperCase()} document(s).`);
      }
      if (json.data?.snapshot) {
        setActiveSnapshot(json.data.snapshot);
      }
      const createdArtifacts: NirfArtifactRecord[] = Array.isArray(json.data?.artifacts) ? json.data.artifacts : [];
      setRecentArtifacts(createdArtifacts);

      // Immediately initiate file download(s) instead of stopping at server storage
      if (createdArtifacts.length === 1) {
        await handleDownloadArtifact(createdArtifacts[0]);
      } else if (createdArtifacts.length > 1) {
        setWorkspaceTab('export');
        for (let i = 0; i < createdArtifacts.length; i++) {
          await handleDownloadArtifact(createdArtifacts[i]);
          if (i < createdArtifacts.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          }
        }
      }

      setSuccessBanner(
        mode === 'all'
          ? `Generated & downloaded ${createdArtifacts.length} synchronized outputs (PDF, Excel, Word) from snapshot ${activeSnapshot.snapshotCode}. Use the quick buttons below if your browser paused multiple downloads.`
          : `Generated & downloaded ${mode.toUpperCase()} report from snapshot ${activeSnapshot.snapshotCode}.`
      );
      await fetchConfigAndHistory();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportingMode(null);
    }
  };

  const handleTransitionWorkflow = async (targetStatus: string, comments = '') => {
    if (!user?.token || !activeSnapshot) return;
    setTransitioning(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const res = await fetch(`${API_URL}/api/nirf-reports/snapshots/${activeSnapshot.id}/workflow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({ targetStatus, comments })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Workflow transition to ${targetStatus} failed.`);
      }
      setActiveSnapshot(json.data);
      setWorkflowActionModal(null);
      setWorkflowComments('');
      setSuccessBanner(`Snapshot status transitioned to "${targetStatus}".`);
      await fetchConfigAndHistory();
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Workflow transition failed.');
    } finally {
      setTransitioning(false);
    }
  };

  const handleSaveCycleConfig = async () => {
    if (!user?.token || !currentCycle) return;
    setSavingConfig(true);
    setErrorBanner(null);
    setSuccessBanner(null);
    try {
      const approverRoles = allowAuthorityApprove ? ['admin', 'iqac_admin', 'authority'] : ['admin', 'iqac_admin'];
      const res = await fetch(`${API_URL}/api/nirf-reports/config/${currentCycle.reportingYear}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({
          homeState: homeStateInput.trim() || 'Karnataka',
          reportingCutoffDate: facultyCutoffDate || currentCycle.reportingCutoffDate,
          eligibilityRules: {
            ...(currentCycle.eligibilityRules || {}),
            homeState: homeStateInput.trim() || 'Karnataka',
            facultyCutoffDate: facultyCutoffDate || null,
            facultyMinServiceMonths: Math.max(0, parseInt(facultyMinMonths, 10) || 0),
            approvalPermissions: {
              ...(currentCycle.eligibilityRules?.approvalPermissions || {}),
              approverRoles,
              finaliserRoles: approverRoles,
              allowHigherAuthorityApproval: allowAuthorityApprove
            }
          }
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to update NIRF cycle configuration.');
      }
      setSuccessBanner(`Updated NIRF ${currentCycle.reportingYear} eligibility rules & final approval permissions.`);
      await fetchConfigAndHistory();
      if (activeSnapshot && activeSnapshot.reportingYear === currentCycle.reportingYear) {
        await loadSnapshotDetail(activeSnapshot.id);
      }
    } catch (err: unknown) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="bg-white border border-[#FECDCA] rounded-xl p-6 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-[#B42318]">
          <XCircle className="w-5 h-5" />
          <h2 className="text-base font-semibold">Access Restricted — NIRF Report Generation Engine</h2>
        </div>
        <p className="text-xs text-[#475569]">
          Only Admin, IQAC Administrators, and Higher Authorities can access NIRF reporting configuration,
          snapshot generation, and official downloads.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to NIRF Ranking
        </Button>
      </div>
    );
  }

  const rs = activeSnapshot?.resolvedSections;
  const rawS = activeSnapshot?.rawSections;
  const overridesMap = rs?._appliedOverrides || {};
  const canEditOverrides =
    Boolean(activeSnapshot) &&
    !activeSnapshot?.isLocked &&
    ['Draft', 'Changes Required'].includes(activeSnapshot?.status || '');

  function renderEditableCell(
    sectionKey: string,
    rowKey: string,
    fieldKey: string,
    cellLabel: string,
    val: number | null | undefined,
    rawVal?: number | null | undefined,
    displayFormatter?: (v: number | null | undefined) => string
  ) {
    const ovKey = `${sectionKey}|${rowKey}|${fieldKey}`;
    const isOverridden = Boolean(overridesMap[ovKey]);
    const isMissing = val === null || val === undefined;
    const displayStr = displayFormatter ? displayFormatter(val) : fmtCell(val);

    return (
      <div className="inline-flex items-center justify-center gap-1.5 group/cell">
        <span
          className={`tabular-nums ${
            isOverridden
              ? 'px-1.5 py-0.5 rounded bg-[#EEF3FB] text-[#2957A4] font-semibold border border-[#C7D6EE]'
              : isMissing
              ? 'px-1.5 py-0.5 rounded bg-[#FFF4D8] text-[#5C4518] font-semibold'
              : 'text-[#201E1E] font-medium'
          }`}
          title={
            isOverridden
              ? `Overridden from ${overridesMap[ovKey].originalValue} — Reason: ${overridesMap[ovKey].reason}`
              : isMissing
              ? 'Information unavailable or unrecorded in IQAC database'
              : 'Verified live IQAC database value'
          }
        >
          {displayStr}
        </span>
        {canEditOverrides && (
          <button
            type="button"
            onClick={() => handleOpenOverrideModal(sectionKey, rowKey, fieldKey, cellLabel, val, rawVal)}
            className="opacity-70 hover:opacity-100 text-[#2957A4] hover:bg-[#EEF3FB] p-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
            aria-label={`Override ${cellLabel}`}
            title={`Audit override ${cellLabel}`}
          >
            <Edit3 className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Institutional Workspace Header */}
      <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#2957A4] rounded-xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={christLogo}
              alt="CHRIST (Deemed to be University)"
              className="h-10 w-auto object-contain shrink-0 mt-0.5"
              loading="eager"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-[#201E1E] tracking-tight">
                  NIRF Report Generation Engine
                </h2>
                <Badge
                  variant="outline"
                  className="text-xs font-semibold bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]"
                >
                  IR-E-U-0217 • Institution-Wide
                </Badge>
                {activeSnapshot && (
                  <Badge variant="outline" className={`text-xs font-semibold ${getStatusBadgeClass(activeSnapshot.status)}`}>
                    {activeSnapshot.snapshotCode} (v{activeSnapshot.versionNumber} • {activeSnapshot.status})
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                CHRIST (Deemed to be University) — Official statutory reporting workspace aggregated across all
                campuses, schools, departments, and programmes. Dashboard filters never limit this report.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-9 rounded-xl text-xs">
              <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
              Back to NIRF Overview
            </Button>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
      {errorBanner && (
        <div role="alert" className="bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] rounded-xl px-4 py-3 text-xs flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorBanner}</span>
          </div>
          <button type="button" onClick={() => setErrorBanner(null)} className="text-xs font-semibold underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {successBanner && (
        <div role="status" className="bg-[#ECFDF3] border border-[#ABEFC6] text-[#067647] rounded-xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successBanner}</span>
            </div>
            {recentArtifacts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                {recentArtifacts.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => handleDownloadArtifact(art)}
                    disabled={downloadingId === art.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#ABEFC6] hover:border-[#067647] text-[#067647] font-semibold uppercase text-[11px]"
                  >
                    <Download className="w-3 h-3" />
                    <span>{downloadingId === art.id ? 'Downloading...' : `Download ${art.format.toUpperCase()}`}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccessBanner(null);
              setRecentArtifacts([]);
            }}
            className="text-xs font-semibold underline shrink-0 self-start sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Navigation Tabs */}
      <Tabs value={workspaceTab} onValueChange={(v) => setWorkspaceTab(v as typeof workspaceTab)} className="space-y-4">
        <TabsList className="bg-[#F8FAFC] border border-[#E2E8F0] p-1 rounded-xl flex flex-wrap justify-start gap-1 h-auto w-full">
          <TabsTrigger value="configure" className="py-2 px-3.5 text-xs font-semibold rounded-lg data-[state=active]:bg-[#2957A4] data-[state=active]:text-white">
            <Settings2 className="w-3.5 h-3.5 mr-1.5" />
            1. Cycle &amp; Period Configuration
          </TabsTrigger>
          <TabsTrigger value="preview" className="py-2 px-3.5 text-xs font-semibold rounded-lg data-[state=active]:bg-[#2957A4] data-[state=active]:text-white">
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            2. 9-Section Preview &amp; Overrides
          </TabsTrigger>
          <TabsTrigger value="export" className="py-2 px-3.5 text-xs font-semibold rounded-lg data-[state=active]:bg-[#2957A4] data-[state=active]:text-white">
            <Download className="w-3.5 h-3.5 mr-1.5" />
            3. Export Outputs (PDF / XLSX / DOCX)
          </TabsTrigger>
          <TabsTrigger value="history" className="py-2 px-3.5 text-xs font-semibold rounded-lg data-[state=active]:bg-[#2957A4] data-[state=active]:text-white">
            <History className="w-3.5 h-3.5 mr-1.5" />
            4. Versions, Approvals &amp; Governance
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CONFIGURATION */}
        <TabsContent value="configure" className="space-y-5 mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-1 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#201E1E]">Reporting Cycle Selection</h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Select only the NIRF Reporting Year. Academic and financial periods are automatically resolved
                  by versioned NIRF cycle rules.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="nirf-year-select" className="text-xs font-semibold text-[#201E1E]">
                  NIRF Reporting Year
                </Label>
                <select
                  id="nirf-year-select"
                  name="reportingYear"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  disabled={loadingConfig}
                  className="w-full h-10 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#201E1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4]"
                >
                  {cycles.map((c) => (
                    <option key={c.reportingYear} value={c.reportingYear}>
                      India Rankings &apos;{c.reportingYear}&apos; — {c.frameworkCategory} (Base AY {c.baseAcademicYear})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#475569]">Reporting Scope</span>
                  <span className="font-semibold text-[#201E1E]">Institution-wide</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Base Academic Year</span>
                  <span className="font-semibold text-[#2957A4]">{currentCycle?.baseAcademicYear || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Rule Version</span>
                  <span className="font-mono text-[#201E1E]">{currentCycle?.ruleVersion || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Home State</span>
                  <span className="font-semibold text-[#201E1E]">{currentCycle?.homeState || 'Karnataka'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#475569]">Faculty Cutoff Date</span>
                  <span className="font-mono text-[#201E1E]">{currentCycle?.reportingCutoffDate || '-'}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleGenerateSnapshot(null)}
                disabled={generatingSnapshot || !currentCycle}
                className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 text-xs font-semibold text-white bg-[#2957A4] hover:bg-[#1E407A] disabled:opacity-50 rounded-xl transition-all shadow-sm"
              >
                {generatingSnapshot ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Computing Live Snapshot...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Validated NIRF Snapshot</span>
                  </>
                )}
              </button>
            </div>

            {/* Derived Reporting Periods Table */}
            <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#201E1E]">
                    Automatically Determined Reporting Periods — India Rankings &apos;{selectedYear}&apos;
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Every NIRF section uses independent academic-year or financial-year cohort mappings.
                  </p>
                </div>
                <Badge variant="outline" className="text-xs bg-[#EEF3FB] text-[#2957A4] border-[#C7D6EE]">
                  No Hardcoded Sample Periods
                </Badge>
              </div>

              {currentCycle?.periodMapping ? (
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">NIRF Section</th>
                        <th className="py-2.5 px-3 font-semibold">Period Type</th>
                        <th className="py-2.5 px-3 font-semibold">Automatically Derived Window</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      <tr>
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">1. Sanctioned (Approved) Intake</td>
                        <td className="py-2.5 px-3 text-[#475569]">6 Academic Years</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">{currentCycle.periodMapping.intakeYears.join(', ')}</td>
                      </tr>
                      <tr className="bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">2. Total Actual Student Strength</td>
                        <td className="py-2.5 px-3 text-[#475569]">Base Academic Year</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">
                          {currentCycle.periodMapping.studentStrengthYear} (Cutoff {currentCycle.periodMapping.reportingCutoffDate})
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">4. UG [4 Years] Placement &amp; Higher Studies</td>
                        <td className="py-2.5 px-3 text-[#475569]">3 Graduating Cohorts</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E] space-y-1">
                          {currentCycle.periodMapping.ugPlacementCohorts.map((c) => (
                            <div key={c.graduationAcademicYear}>
                              1st Yr {c.firstYearAcademicYear} | Lateral {c.lateralEntryAcademicYear} -&gt; Grad {c.graduationAcademicYear}
                            </div>
                          ))}
                        </td>
                      </tr>
                      <tr className="bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">5. PG [2 Years] Placement &amp; Higher Studies</td>
                        <td className="py-2.5 px-3 text-[#475569]">3 Graduating Cohorts</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E] space-y-1">
                          {currentCycle.periodMapping.pgPlacementCohorts.map((c) => (
                            <div key={c.graduationAcademicYear}>
                              1st Yr {c.firstYearAcademicYear} -&gt; Grad {c.graduationAcademicYear}
                            </div>
                          ))}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">6. Ph.D Student Details</td>
                        <td className="py-2.5 px-3 text-[#475569]">Pursuing + 3 Grad AYs</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">
                          Pursuing till {currentCycle.periodMapping.phdPursuingTillYear}; Graduated: {currentCycle.periodMapping.phdGraduatedYears.join(', ')}
                        </td>
                      </tr>
                      <tr className="bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">7 &amp; 8. Sponsored Research &amp; Consultancy</td>
                        <td className="py-2.5 px-3 text-[#475569]">3 Financial Years (Apr 1 - Mar 31)</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">
                          {currentCycle.periodMapping.financialYears.map((f) => `${f.label} (${f.startDate} to ${f.endDate})`).join('; ')}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 font-medium text-[#201E1E]">9. Faculty Details</td>
                        <td className="py-2.5 px-3 text-[#475569]">Faculty Eligibility Window</td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">
                          AY {currentCycle.periodMapping.facultyAssessmentYear} (Active, excl. Guest/Visiting/Adjunct)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-[#475569]">Loading configured cycle mappings...</div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: INTERACTIVE 9-SECTION PREVIEW & OVERRIDES */}
        <TabsContent value="preview" className="space-y-5 mt-0">
          {!activeSnapshot || !rs ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-3 shadow-xs">
              <p className="text-sm font-semibold text-[#201E1E]">No NIRF snapshot selected yet</p>
              <p className="text-xs text-[#475569]">
                Generate a validated snapshot in Step 1 or select an existing version from Version History to inspect all 9 sections.
              </p>
              <Button type="button" onClick={() => setWorkspaceTab('configure')} className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs rounded-xl h-9">
                Go to Configuration
              </Button>
            </div>
          ) : (
            <>
              {/* Validation & Governance Banner */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#201E1E]">
                      Validation Summary — {activeSnapshot.title}
                    </h3>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Unavailable DB values render strictly as <code className="px-1 py-0.5 rounded bg-[#FFF4D8] text-[#5C4518] font-bold">-</code>;
                      verified zeroes render as <code className="px-1 py-0.5 rounded bg-slate-100 text-[#201E1E] font-bold">0</code>.
                      Highlighted cells reflect audited report-level overrides.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="bg-[#ECFDF3] text-[#067647] border-[#ABEFC6] text-xs">
                      {activeSnapshot.validationSummary.summary.completeSections}/9 Complete
                    </Badge>
                    <Badge variant="outline" className="bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D] text-xs">
                      {activeSnapshot.validationSummary.summary.warningCount} Warning(s)
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`text-xs ${
                        activeSnapshot.hasBlockingErrors
                          ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                          : 'bg-slate-50 text-[#475569] border-[#E2E8F0]'
                      }`}
                    >
                      {activeSnapshot.validationSummary.summary.blockingErrorCount} Blocking Error(s)
                    </Badge>
                    {!canEditOverrides && (
                      <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 text-xs">
                        <Lock className="w-3 h-3 mr-1" /> Snapshot Locked ({activeSnapshot.status})
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Quick Export Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                    <span>Checksum: <strong className="font-mono text-[#201E1E]">{activeSnapshot.checksum.slice(0, 16)}...</strong></span>
                    <span>•</span>
                    <span>Overrides: <strong className="text-[#2957A4]">{Object.keys(overridesMap).length}</strong></span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleGenerateDocuments('all')}
                      disabled={Boolean(exportingMode)}
                      className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs h-8 rounded-lg"
                    >
                      <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                      {exportingMode === 'all' ? 'Generating & Downloading All...' : 'Generate & Download All (PDF + Excel + Word)'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setWorkspaceTab('export')}
                      className="text-xs h-8 rounded-lg"
                    >
                      Export Options &amp; Files ({activeSnapshot.artifacts?.length || 0})
                    </Button>
                  </div>
                </div>
              </div>

              {/* SECTION 1: SANCTIONED INTAKE */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">1. {rs.sanctionedIntake.title}</h4>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Academic Year</th>
                        {rs.sanctionedIntake.years.map((yr) => (
                          <th key={yr} className="py-2.5 px-3 font-semibold text-center">{yr}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rs.sanctionedIntake.rows.map((row) => (
                        <tr key={row.rowKey}>
                          <td className="py-2.5 px-3 font-semibold text-[#201E1E] whitespace-nowrap">{row.programLabel}</td>
                          {rs.sanctionedIntake.years.map((yr) => (
                            <td key={yr} className="py-2.5 px-3 text-center">
                              {renderEditableCell(
                                'sanctionedIntake',
                                row.rowKey,
                                yr,
                                `${row.programLabel} (${yr})`,
                                row.valuesByYear[yr],
                                rawS?.sanctionedIntake.rows.find((r) => r.rowKey === row.rowKey)?.valuesByYear[yr]
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 2: TOTAL ACTUAL STUDENT STRENGTH */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">
                  2. {rs.studentStrength.title} — AY {rs.studentStrength.academicYear}
                </h4>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full min-w-[1050px] text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2.5 px-2.5 font-semibold">(All programs of all years)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Male</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Female</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Total</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Within State</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Outside State</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Outside Country</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Econ. Backward</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Socially Challenged (SC+ST+OBC)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Reimb. State/Central Govt</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Reimb. Institution Funds</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Reimb. Private Bodies</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Not Receiving Reimb.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rs.studentStrength.rows.map((row) => {
                        const rawRow = rawS?.studentStrength.rows.find((r) => r.rowKey === row.rowKey);
                        const fields: Array<[keyof typeof row, string]> = [
                          ['maleStudents', 'Male Students'],
                          ['femaleStudents', 'Female Students'],
                          ['totalStudents', 'Total Students'],
                          ['withinState', 'Within State'],
                          ['outsideState', 'Outside State'],
                          ['outsideCountry', 'Outside Country'],
                          ['economicallyBackward', 'Economically Backward'],
                          ['sociallyChallenged', 'Socially Challenged'],
                          ['reimbursementStateCentral', 'Reimb. State/Central Govt'],
                          ['reimbursementInstitution', 'Reimb. Institution'],
                          ['reimbursementPrivate', 'Reimb. Private'],
                          ['reimbursementNone', 'Not Receiving Reimb.']
                        ];
                        return (
                          <tr key={row.rowKey}>
                            <td className="py-2.5 px-2.5 font-semibold text-[#201E1E] whitespace-nowrap">{row.programLabel}</td>
                            {fields.map(([fk, fl]) => (
                              <td key={String(fk)} className="py-2.5 px-2 text-center">
                                {renderEditableCell(
                                  'studentStrength',
                                  row.rowKey,
                                  String(fk),
                                  `${row.programLabel} — ${fl}`,
                                  row[fk] as number | null,
                                  rawRow?.[fk] as number | null
                                )}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 3: PARENT HEADING ONLY */}
              <div className="bg-[#EEF3FB] border border-[#C7D6EE] border-l-4 border-l-[#2957A4] rounded-xl px-4 py-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">3. {rs.placementHeading.title}</h4>
                <p className="text-xs text-[#475569] mt-0.5">{rs.placementHeading.note}</p>
              </div>

              {/* SECTION 4: UG [4 YEARS] PLACEMENT & HIGHER STUDIES */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">4. {rs.ugPlacement.title}</h4>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2.5 px-2 font-semibold text-center">Academic Year</th>
                        <th className="py-2.5 px-2 font-semibold text-center">1st Yr Intake</th>
                        <th className="py-2.5 px-2 font-semibold text-center">1st Yr Admitted</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Lateral Entry AY</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Lateral Admitted</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Graduation AY</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Graduated (Min Time)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Students Placed</th>
                        <th className="py-2.5 px-2.5 font-semibold">Median Salary per Annum (INR &amp; Words)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Higher Studies</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rs.ugPlacement.rows.map((row) => {
                        const rawRow = rawS?.ugPlacement.rows.find((r) => r.rowKey === row.rowKey);
                        return (
                          <tr key={row.rowKey}>
                            <td className="py-2.5 px-2 text-center font-medium">{row.firstYearAcademicYear}</td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'firstYearIntake', `UG ${row.rowKey} 1st Yr Intake`, row.firstYearIntake, rawRow?.firstYearIntake)}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'firstYearAdmitted', `UG ${row.rowKey} 1st Yr Admitted`, row.firstYearAdmitted, rawRow?.firstYearAdmitted)}
                            </td>
                            <td className="py-2.5 px-2 text-center font-medium">{row.lateralEntryAcademicYear}</td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'lateralEntryAdmitted', `UG ${row.rowKey} Lateral Entry`, row.lateralEntryAdmitted, rawRow?.lateralEntryAdmitted)}
                            </td>
                            <td className="py-2.5 px-2 text-center font-semibold text-[#201E1E]">{row.graduationAcademicYear}</td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'graduatedMinTime', `UG ${row.rowKey} Graduated`, row.graduatedMinTime, rawRow?.graduatedMinTime)}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'studentsPlaced', `UG ${row.rowKey} Placed`, row.studentsPlaced, rawRow?.studentsPlaced)}
                            </td>
                            <td className="py-2.5 px-2.5">
                              {renderEditableCell(
                                'ugPlacement',
                                row.rowKey,
                                'medianSalaryInr',
                                `UG ${row.rowKey} Median Salary (INR)`,
                                row.medianSalaryInr,
                                rawRow?.medianSalaryInr,
                                () => row.medianSalaryDisplay || '-'
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('ugPlacement', row.rowKey, 'higherStudiesSelected', `UG ${row.rowKey} Higher Studies`, row.higherStudiesSelected, rawRow?.higherStudiesSelected)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 5: PG [2 YEARS] PLACEMENT & HIGHER STUDIES */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">5. {rs.pgPlacement.title}</h4>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2.5 px-2 font-semibold text-center">Academic Year</th>
                        <th className="py-2.5 px-2 font-semibold text-center">1st Yr Intake</th>
                        <th className="py-2.5 px-2 font-semibold text-center">1st Yr Admitted</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Graduation AY</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Graduated (Min Time)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Students Placed</th>
                        <th className="py-2.5 px-2.5 font-semibold">Median Salary per Annum (INR &amp; Words)</th>
                        <th className="py-2.5 px-2 font-semibold text-center">Higher Studies</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rs.pgPlacement.rows.map((row) => {
                        const rawRow = rawS?.pgPlacement.rows.find((r) => r.rowKey === row.rowKey);
                        return (
                          <tr key={row.rowKey}>
                            <td className="py-2.5 px-2 text-center font-medium">{row.firstYearAcademicYear}</td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('pgPlacement', row.rowKey, 'firstYearIntake', `PG ${row.rowKey} 1st Yr Intake`, row.firstYearIntake, rawRow?.firstYearIntake)}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('pgPlacement', row.rowKey, 'firstYearAdmitted', `PG ${row.rowKey} 1st Yr Admitted`, row.firstYearAdmitted, rawRow?.firstYearAdmitted)}
                            </td>
                            <td className="py-2.5 px-2 text-center font-semibold text-[#201E1E]">{row.graduationAcademicYear}</td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('pgPlacement', row.rowKey, 'graduatedMinTime', `PG ${row.rowKey} Graduated`, row.graduatedMinTime, rawRow?.graduatedMinTime)}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('pgPlacement', row.rowKey, 'studentsPlaced', `PG ${row.rowKey} Placed`, row.studentsPlaced, rawRow?.studentsPlaced)}
                            </td>
                            <td className="py-2.5 px-2.5">
                              {renderEditableCell(
                                'pgPlacement',
                                row.rowKey,
                                'medianSalaryInr',
                                `PG ${row.rowKey} Median Salary (INR)`,
                                row.medianSalaryInr,
                                rawRow?.medianSalaryInr,
                                () => row.medianSalaryDisplay || '-'
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {renderEditableCell('pgPlacement', row.rowKey, 'higherStudiesSelected', `PG ${row.rowKey} Higher Studies`, row.higherStudiesSelected, rawRow?.higherStudiesSelected)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 6: PH.D STUDENT DETAILS */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
                <h4 className="text-sm font-semibold text-[#2957A4]">6. {rs.phdDetails.title}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#2957A4] text-white">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Ph.D Pursuing till {rs.phdDetails.pursuingTillYear}</th>
                          <th className="py-2 px-3 font-semibold text-center">Total Students</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        <tr>
                          <td className="py-2 px-3 font-semibold">Full Time</td>
                          <td className="py-2 px-3 text-center">
                            {renderEditableCell('phdDetails', 'pursuing', 'fullTime', 'PhD Pursuing Full Time', rs.phdDetails.pursuing.fullTime, rawS?.phdDetails.pursuing.fullTime)}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Part Time</td>
                          <td className="py-2 px-3 text-center">
                            {renderEditableCell('phdDetails', 'pursuing', 'partTime', 'PhD Pursuing Part Time', rs.phdDetails.pursuing.partTime, rawS?.phdDetails.pursuing.partTime)}
                          </td>
                        </tr>
                        <tr className="bg-[#F8FAFC]">
                          <td className="py-2 px-3 font-bold text-[#201E1E]">Total Students</td>
                          <td className="py-2 px-3 text-center font-bold">
                            {renderEditableCell('phdDetails', 'pursuing', 'totalStudents', 'PhD Pursuing Total', rs.phdDetails.pursuing.totalStudents, rawS?.phdDetails.pursuing.totalStudents)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#2957A4] text-white">
                        <tr>
                          <th className="py-2 px-3 font-semibold">No. of Ph.D students graduated</th>
                          {rs.phdDetails.graduatedYears.map((yr) => (
                            <th key={yr} className="py-2 px-3 font-semibold text-center">{yr}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {rs.phdDetails.graduatedRows.map((r) => (
                          <tr key={r.rowKey}>
                            <td className="py-2 px-3 font-semibold">{r.modeLabel}</td>
                            {rs.phdDetails.graduatedYears.map((yr) => (
                              <td key={yr} className="py-2 px-3 text-center">
                                {renderEditableCell(
                                  'phdDetails',
                                  r.rowKey,
                                  yr,
                                  `PhD Graduated ${r.modeLabel} (${yr})`,
                                  r.valuesByYear[yr],
                                  rawS?.phdDetails.graduatedRows.find((x) => x.rowKey === r.rowKey)?.valuesByYear[yr]
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* SECTION 7: SPONSORED RESEARCH & SECTION 8: CONSULTANCY */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                  <h4 className="text-sm font-semibold text-[#2957A4]">7. {rs.sponsoredResearch.title}</h4>
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#2957A4] text-white">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Financial Year</th>
                          {rs.sponsoredResearch.financialYears.map((fy) => (
                            <th key={fy} className="py-2 px-3 font-semibold text-center">{fy}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total no. of Sponsored Projects</td>
                          {rs.sponsoredResearch.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('sponsoredResearch', fy, 'totalProjects', `Sponsored Projects (${fy})`, rs.sponsoredResearch.byFinancialYear[fy]?.totalProjects, rawS?.sponsoredResearch.byFinancialYear[fy]?.totalProjects)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total no. of Funding Agencies</td>
                          {rs.sponsoredResearch.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('sponsoredResearch', fy, 'totalFundingAgencies', `Funding Agencies (${fy})`, rs.sponsoredResearch.byFinancialYear[fy]?.totalFundingAgencies, rawS?.sponsoredResearch.byFinancialYear[fy]?.totalFundingAgencies)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total Amount Received (INR)</td>
                          {rs.sponsoredResearch.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('sponsoredResearch', fy, 'totalAmountReceivedInr', `Sponsored Actual Received INR (${fy})`, rs.sponsoredResearch.byFinancialYear[fy]?.totalAmountReceivedInr, rawS?.sponsoredResearch.byFinancialYear[fy]?.totalAmountReceivedInr, fmtInr)}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-[#F8FAFC]">
                          <td className="py-2 px-3 font-semibold">Amount Received in Words</td>
                          {rs.sponsoredResearch.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-xs text-[#475569]">
                              {rs.sponsoredResearch.byFinancialYear[fy]?.amountReceivedInWords || '-'}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                  <h4 className="text-sm font-semibold text-[#2957A4]">8. {rs.consultancyProjects.title}</h4>
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#2957A4] text-white">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Financial Year</th>
                          {rs.consultancyProjects.financialYears.map((fy) => (
                            <th key={fy} className="py-2 px-3 font-semibold text-center">{fy}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total no. of Consultancy Projects</td>
                          {rs.consultancyProjects.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('consultancyProjects', fy, 'totalProjects', `Consultancy Projects (${fy})`, rs.consultancyProjects.byFinancialYear[fy]?.totalProjects, rawS?.consultancyProjects.byFinancialYear[fy]?.totalProjects)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total no. of Client Organizations</td>
                          {rs.consultancyProjects.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('consultancyProjects', fy, 'totalClientOrganizations', `Client Organizations (${fy})`, rs.consultancyProjects.byFinancialYear[fy]?.totalClientOrganizations, rawS?.consultancyProjects.byFinancialYear[fy]?.totalClientOrganizations)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-semibold">Total Amount Received (INR)</td>
                          {rs.consultancyProjects.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-center">
                              {renderEditableCell('consultancyProjects', fy, 'totalAmountReceivedInr', `Consultancy Actual Received INR (${fy})`, rs.consultancyProjects.byFinancialYear[fy]?.totalAmountReceivedInr, rawS?.consultancyProjects.byFinancialYear[fy]?.totalAmountReceivedInr, fmtInr)}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-[#F8FAFC]">
                          <td className="py-2 px-3 font-semibold">Amount Received in Words</td>
                          {rs.consultancyProjects.financialYears.map((fy) => (
                            <td key={fy} className="py-2 px-3 text-xs text-[#475569]">
                              {rs.consultancyProjects.byFinancialYear[fy]?.amountReceivedInWords || '-'}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* SECTION 9: FACULTY DETAILS */}
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                <h4 className="text-sm font-semibold text-[#2957A4]">9. {rs.facultyDetails.title}</h4>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-w-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#2957A4] text-white">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Faculty Metric</th>
                        <th className="py-2 px-3 font-semibold text-center">Assessment Year {rs.facultyDetails.assessmentYear}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="py-2.5 px-3 font-semibold text-[#201E1E]">Number of faculty members entered</td>
                        <td className="py-2.5 px-3 text-center font-bold text-sm">
                          {renderEditableCell('facultyDetails', 'summary', 'numberOfFacultyEntered', 'Number of faculty members entered', rs.facultyDetails.numberOfFacultyEntered, rawS?.facultyDetails.numberOfFacultyEntered)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section Diagnostics & Override Audit Trail */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                  <h4 className="text-sm font-semibold text-[#201E1E]">Section-Wise Validation Diagnostics</h4>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {activeSnapshot.validationSummary.sections.map((sec) => (
                      <div key={sec.key} className="border border-[#E2E8F0] rounded-lg p-3 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#201E1E]">{sec.sectionNumber}. {sec.title}</span>
                          <Badge
                            variant="outline"
                            className={`text-xs ${
                              sec.status === 'blocking'
                                ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                                : sec.status === 'warning'
                                ? 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]'
                                : 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]'
                            }`}
                          >
                            {sec.status === 'blocking' ? 'Blocking Error' : sec.status === 'warning' ? 'Missing Info' : 'Complete'}
                          </Badge>
                        </div>
                        {sec.blockingErrors.map((msg, i) => (
                          <div key={i} className="text-[#B42318] flex items-start gap-1.5">
                            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{msg}</span>
                          </div>
                        ))}
                        {sec.warnings.map((msg, i) => (
                          <div key={i} className="text-[#5C4518] flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D2AE6D]" />
                            <span>{msg}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5 shadow-xs space-y-3">
                  <h4 className="text-sm font-semibold text-[#201E1E]">Audited Report-Level Overrides Log</h4>
                  {activeSnapshot.overrides.length === 0 ? (
                    <p className="text-xs text-[#475569] py-4">
                      No report-level overrides applied on this snapshot. Click the edit icon next to any cell while in Draft or Changes Required state to record an audited override.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-h-80 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                          <tr>
                            <th className="py-2 px-2.5 font-semibold">Field</th>
                            <th className="py-2 px-2 font-semibold">Original -&gt; Override</th>
                            <th className="py-2 px-2.5 font-semibold">Reason &amp; Auditor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {activeSnapshot.overrides.map((ov) => (
                            <tr key={ov.id} className={ov.isActive ? '' : 'opacity-50 line-through'}>
                              <td className="py-2 px-2.5 font-medium text-[#201E1E]">{ov.cellLabel || ov.fieldKey}</td>
                              <td className="py-2 px-2 font-mono whitespace-nowrap">
                                <span className="text-[#475569]">{ov.originalValue ?? '-'}</span>
                                <span className="mx-1">-&gt;</span>
                                <span className="font-bold text-[#2957A4]">{ov.overrideValue ?? '-'}</span>
                              </td>
                              <td className="py-2 px-2.5 text-[#475569]">
                                <div>{ov.reason}</div>
                                <div className="text-[11px] text-slate-500">
                                  {ov.editedByName} • {new Date(ov.editedAt).toLocaleString('en-IN')}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </TabsContent>

        {/* TAB 3: EXPORT & OUTPUTS */}
        <TabsContent value="export" className="space-y-5 mt-0">
          {!activeSnapshot ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-3 shadow-xs">
              <p className="text-sm font-semibold text-[#201E1E]">Select or generate a snapshot first</p>
              <Button type="button" onClick={() => setWorkspaceTab('configure')} className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs rounded-xl h-9">
                Configure Cycle &amp; Generate Snapshot
              </Button>
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-sm font-semibold text-[#201E1E]">
                    Synchronized Document Generation — {activeSnapshot.snapshotCode}
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Generate All creates PDF, Excel (8 sheets), and Word (.docx) simultaneously from the exact same validated snapshot checksum (<code className="font-mono">{activeSnapshot.checksum.slice(0, 12)}...</code>).
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={() => handleGenerateDocuments('all')}
                  disabled={Boolean(exportingMode)}
                  className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs font-semibold h-10 px-5 rounded-xl shadow-sm shrink-0"
                >
                  {exportingMode === 'all' ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Generating PDF, XLSX &amp; DOCX...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generate &amp; Download All (PDF + Excel + Word)
                    </>
                  )}
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-sm text-[#201E1E]">
                      <FileText className="w-4 h-4 text-[#2957A4]" />
                      <span>PDF Format (A4 Landscape)</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">
                      Official CHRIST branded PDF with multiline headers, repeated continuation headers, and Page X of Y numbering.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerateDocuments('pdf')}
                    disabled={Boolean(exportingMode)}
                    className="w-full text-xs h-9 rounded-lg bg-white"
                  >
                    {exportingMode === 'pdf' ? 'Generating & Downloading PDF...' : 'Generate & Download PDF'}
                  </Button>
                </div>

                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-sm text-[#201E1E]">
                      <FileSpreadsheet className="w-4 h-4 text-[#067647]" />
                      <span>Excel Workbook (.xlsx)</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">
                      8 dedicated editable sheets with CHRIST branding, INR numeric formats, freeze panes, and A4 landscape print setup.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerateDocuments('xlsx')}
                    disabled={Boolean(exportingMode)}
                    className="w-full text-xs h-9 rounded-lg bg-white"
                  >
                    {exportingMode === 'xlsx' ? 'Generating & Downloading Excel...' : 'Generate & Download Excel (.xlsx)'}
                  </Button>
                </div>

                <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-sm text-[#201E1E]">
                      <FileText className="w-4 h-4 text-[#2957A4]" />
                      <span>Word Document (.docx)</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">
                      Editable A4 landscape Word document with native tables, repeated header rows, and Indian currency words.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerateDocuments('docx')}
                    disabled={Boolean(exportingMode)}
                    className="w-full text-xs h-9 rounded-lg bg-white"
                  >
                    {exportingMode === 'docx' ? 'Generating & Downloading Word...' : 'Generate & Download Word (.docx)'}
                  </Button>
                </div>
              </div>

              {/* Generated Artifacts for Active Snapshot */}
              <div className="space-y-2.5 pt-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  Generated Files for Snapshot {activeSnapshot.snapshotCode}
                </h4>
                {activeSnapshot.artifacts.length === 0 ? (
                  <p className="text-xs text-[#475569]">No files generated for this snapshot yet. Click Generate All or any individual format above.</p>
                ) : (
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Format</th>
                          <th className="py-2 px-3 font-semibold">File Name</th>
                          <th className="py-2 px-3 font-semibold">Size</th>
                          <th className="py-2 px-3 font-semibold">Generated By / At</th>
                          <th className="py-2 px-3 font-semibold text-right">Download</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {activeSnapshot.artifacts.map((art) => (
                          <tr key={art.id}>
                            <td className="py-2 px-3 font-semibold uppercase text-[#2957A4]">{art.format}</td>
                            <td className="py-2 px-3 font-mono text-[#201E1E]">{art.fileName}</td>
                            <td className="py-2 px-3 text-[#475569] tabular-nums">{(art.fileSize / 1024).toFixed(1)} KB</td>
                            <td className="py-2 px-3 text-[#475569]">
                              {art.generatedByName} • {new Date(art.generatedAt).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleDownloadArtifact(art)}
                                disabled={downloadingId === art.id}
                                className="h-7 text-xs px-2.5 rounded-lg"
                              >
                                <Download className="w-3.5 h-3.5 mr-1" />
                                {downloadingId === art.id ? 'Downloading...' : 'Download'}
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 4: VERSION HISTORY, APPROVAL WORKFLOW & GOVERNANCE */}
        <TabsContent value="history" className="space-y-5 mt-0">
          {/* Workflow Actions on Active Snapshot */}
          {activeSnapshot && (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#201E1E]">
                    Workflow &amp; Approval Controls — {activeSnapshot.snapshotCode}
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Lifecycle: Draft -&gt; Under Review -&gt; Changes Required / Approved -&gt; Finalised -&gt; Archived.
                    {activeSnapshot.reviewComments ? ` Latest comment: "${activeSnapshot.reviewComments}"` : ''}
                  </p>
                </div>
                <Badge variant="outline" className={`text-xs font-semibold ${getStatusBadgeClass(activeSnapshot.status)}`}>
                  Current State: {activeSnapshot.status}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {['Draft', 'Changes Required'].includes(activeSnapshot.status) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleTransitionWorkflow('Under Review')}
                    disabled={transitioning}
                    className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs h-9 rounded-lg"
                  >
                    <Send className="w-3.5 h-3.5 mr-1.5" /> Submit for Review
                  </Button>
                )}

                {activeSnapshot.status === 'Under Review' && activeSnapshot.capabilities?.canRequestChanges && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setWorkflowActionModal({ targetStatus: 'Changes Required', label: 'Request Changes' })}
                    disabled={transitioning}
                    className="text-xs h-9 rounded-lg border-[#FECDCA] text-[#B42318]"
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Request Changes
                  </Button>
                )}

                {['Under Review', 'Changes Required'].includes(activeSnapshot.status) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setWorkflowActionModal({ targetStatus: 'Approved', label: 'Grant Final Approval' })}
                    disabled={transitioning || !activeSnapshot.capabilities?.canApprove || activeSnapshot.hasBlockingErrors}
                    title={
                      !activeSnapshot.capabilities?.canApprove
                        ? 'Your role does not currently have NIRF approval permission (configurable by Admin).'
                        : activeSnapshot.hasBlockingErrors
                        ? 'Resolve all blocking validation errors before approval.'
                        : 'Approve this NIRF snapshot'
                    }
                    className="bg-[#067647] hover:bg-[#055C37] text-white text-xs h-9 rounded-lg disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Approve Report
                  </Button>
                )}

                {activeSnapshot.status === 'Approved' && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleTransitionWorkflow('Finalised')}
                    disabled={transitioning || !activeSnapshot.capabilities?.canFinalise || activeSnapshot.hasBlockingErrors}
                    className="bg-[#201E1E] hover:bg-black text-white text-xs h-9 rounded-lg disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5 mr-1.5" /> Finalise Snapshot
                  </Button>
                )}

                {activeSnapshot.status !== 'Archived' && activeSnapshot.capabilities?.canArchive && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleTransitionWorkflow('Archived')}
                    disabled={transitioning}
                    className="text-xs h-9 rounded-lg"
                  >
                    <Archive className="w-3.5 h-3.5 mr-1.5" /> Archive
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleGenerateSnapshot(activeSnapshot.id)}
                  disabled={generatingSnapshot}
                  className="text-xs h-9 rounded-lg ml-auto"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Clone as New Draft Version
                </Button>
              </div>
            </div>
          )}

          {/* Snapshots Version History Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-semibold text-[#201E1E]">Snapshot Version History &amp; Secure Downloads</h3>
            {snapshots.length === 0 ? (
              <p className="text-xs text-[#475569]">No NIRF snapshots generated yet.</p>
            ) : (
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#2957A4] text-white">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Year &amp; Ver</th>
                      <th className="py-2.5 px-3 font-semibold">Snapshot Code</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Validation</th>
                      <th className="py-2.5 px-3 font-semibold">Created By</th>
                      <th className="py-2.5 px-3 font-semibold">Files</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {snapshots.map((snap) => (
                      <tr key={snap.id} className={activeSnapshot?.id === snap.id ? 'bg-[#EEF3FB]/60' : ''}>
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          {snap.reportingYear} • v{snap.versionNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#201E1E]">{snap.snapshotCode}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="outline" className={`text-xs ${getStatusBadgeClass(snap.status)}`}>
                            {snap.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          {snap.warningCount} warning(s){snap.hasBlockingErrors ? ' • Blocking' : ''}
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          {snap.createdByName} ({snap.createdByRole})
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {(snap.artifacts || []).slice(0, 3).map((art) => (
                              <button
                                key={art.id}
                                type="button"
                                onClick={() => handleDownloadArtifact(art)}
                                className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] hover:border-[#2957A4] text-[#2957A4] font-semibold uppercase text-[11px]"
                              >
                                {art.format}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await loadSnapshotDetail(snap.id);
                              setWorkspaceTab('preview');
                            }}
                            className="h-7 text-xs rounded-lg"
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Independently Configurable Approval & Eligibility Settings (Admin / IQAC Admin only) */}
          {currentCycle?.capabilities?.canConfigureApprovalPermissions && (
            <div className="bg-white border border-[#E2E8F0] border-t-2 border-t-[#D2AE6D] rounded-xl p-5 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#201E1E]">
                  Admin Governance: NIRF {currentCycle.reportingYear} Eligibility &amp; Approval Permissions
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Independently configure which roles may grant final NIRF report approval and tune faculty eligibility criteria.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="nirf-home-state" className="text-xs font-semibold">Home State (Within-State Rule)</Label>
                  <Input
                    id="nirf-home-state"
                    name="homeState"
                    value={homeStateInput}
                    onChange={(e) => setHomeStateInput(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nirf-faculty-cutoff" className="text-xs font-semibold">Faculty DOJ Cutoff Date</Label>
                  <Input
                    id="nirf-faculty-cutoff"
                    name="facultyCutoffDate"
                    type="date"
                    value={facultyCutoffDate}
                    onChange={(e) => setFacultyCutoffDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nirf-faculty-months" className="text-xs font-semibold">Min Faculty Service (Months)</Label>
                  <Input
                    id="nirf-faculty-months"
                    name="facultyMinServiceMonths"
                    type="number"
                    min={0}
                    value={facultyMinMonths}
                    onChange={(e) => setFacultyMinMonths(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <input
                  id="nirf-allow-authority-approve"
                  name="allowHigherAuthorityApproval"
                  type="checkbox"
                  checked={allowAuthorityApprove}
                  onChange={(e) => setAllowAuthorityApprove(e.target.checked)}
                  className="h-4 w-4 accent-[#2957A4] rounded"
                />
                <Label htmlFor="nirf-allow-authority-approve" className="text-xs font-medium text-[#201E1E] cursor-pointer">
                  Allow Higher Authorities (Dean / Authority role) to grant Final Approval &amp; Finalise NIRF Reports
                </Label>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleSaveCycleConfig}
                disabled={savingConfig}
                className="bg-[#2957A4] hover:bg-[#1E407A] text-white text-xs h-9 rounded-lg"
              >
                {savingConfig ? 'Saving Configuration...' : 'Save Eligibility & Approval Policy'}
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Audited Report-Level Override Modal */}
      <Dialog open={Boolean(overrideTarget)} onOpenChange={(open) => !open && setOverrideTarget(null)}>
        <DialogContent className="sm:max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-[#201E1E]">Audited Report-Level Override</DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Overrides update only this NIRF snapshot&apos;s resolved output and record a permanent audit entry. Underlying IQAC module records are never overwritten.
            </DialogDescription>
          </DialogHeader>
          {overrideTarget && (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1">
                <div><span className="text-[#475569]">Field:</span> <strong className="text-[#201E1E]">{overrideTarget.cellLabel}</strong></div>
                <div><span className="text-[#475569]">Original Extracted Value:</span> <strong className="font-mono">{overrideTarget.rawValue}</strong></div>
                <div><span className="text-[#475569]">Current Snapshot Value:</span> <strong className="font-mono">{overrideTarget.currentValue}</strong></div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nirf-override-val" className="text-xs font-semibold">Corrected Value (numeric, 0, or - for unavailable)</Label>
                <Input
                  id="nirf-override-val"
                  name="overrideValue"
                  value={overrideInput}
                  onChange={(e) => setOverrideInput(e.target.value)}
                  placeholder="Enter integer / INR amount or '-' for unavailable"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nirf-override-reason" className="text-xs font-semibold">Audit Reason (Mandatory)</Label>
                <Textarea
                  id="nirf-override-reason"
                  name="overrideReason"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Document official source reference or reconciliation justification..."
                  rows={3}
                  className="text-xs"
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setOverrideTarget(null)}>Cancel</Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveOverride}
              disabled={savingOverride}
              className="bg-[#2957A4] hover:bg-[#1E407A] text-white"
            >
              {savingOverride ? 'Saving Override...' : 'Save Audited Override'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Workflow Review/Approval Modal */}
      <Dialog open={Boolean(workflowActionModal)} onOpenChange={(open) => !open && setWorkflowActionModal(null)}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-[#201E1E]">{workflowActionModal?.label}</DialogTitle>
            <DialogDescription className="text-xs text-[#475569]">
              Transitioning snapshot status to <strong>{workflowActionModal?.targetStatus}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-xs">
            <Label htmlFor="nirf-wf-comments" className="text-xs font-semibold">Review / Approval Notes</Label>
            <Textarea
              id="nirf-wf-comments"
              name="workflowComments"
              value={workflowComments}
              onChange={(e) => setWorkflowComments(e.target.value)}
              placeholder="Optional verification remarks or required corrections..."
              rows={3}
              className="text-xs"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setWorkflowActionModal(null)}>Cancel</Button>
            <Button
              type="button"
              size="sm"
              disabled={transitioning}
              onClick={() => workflowActionModal && handleTransitionWorkflow(workflowActionModal.targetStatus, workflowComments)}
              className="bg-[#2957A4] hover:bg-[#1E407A] text-white"
            >
              {transitioning ? 'Updating...' : `Confirm ${workflowActionModal?.targetStatus}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
