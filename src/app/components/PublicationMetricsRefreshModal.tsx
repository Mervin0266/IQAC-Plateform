import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  History,
  BookOpen,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Ban
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';

export interface MetricsRefreshJob {
  id: string;
  initiatedBy?: string | null;
  initiatedByName?: string | null;
  initiatedByEmail?: string | null;
  triggerType: string;
  status: string;
  currentStage: string;
  totalPublicationsExamined: number;
  eligiblePublicationsCount: number;
  nonEligibleSkippedCount: number;
  uniqueJournalsIdentified: number;
  journalsProcessed: number;
  publicationsUpdated: number;
  publicationsUnchanged: number;
  metricsInserted: number;
  metricsUpdated: number;
  metricsUnchanged: number;
  historicalRecordsPreserved: number;
  verificationRequiredCount: number;
  failedCount: number;
  errorSummary?: string | null;
  cancelRequested?: boolean;
  startedAt: string;
  completedAt?: string | null;
}

interface RefreshDetailRow {
  id: string;
  journalId?: string | null;
  journalTitle: string;
  issn?: string | null;
  eIssn?: string | null;
  scopusSourceId?: string | null;
  publicationsCount: number;
  matchedBy: string;
  status: string;
  metricsProcessed: number;
  metricsUpdated: number;
  metricsUnchanged: number;
  failedMetrics: number;
  previousValues: Record<string, any>;
  newValues: Record<string, any>;
  verificationIssues?: string | null;
  errorDetails?: string | null;
  processedAt: string;
}

interface JournalHistoryEntry {
  id: string;
  metricName: string;
  metricValue: number | string | null;
  metricUnit: string;
  metricYear: number;
  subjectCategory: string;
  quartile?: string | null;
  rank?: number | null;
  rankTotal?: number | null;
  percentile?: number | string | null;
  sourceName: string;
  metricStatus?: string | null;
}

interface PublicationMetricsRefreshModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
  token: string;
  activeJob: MetricsRefreshJob | null;
  onJobStateChange: (job: MetricsRefreshJob | null) => void;
  onRefreshCompleted: () => void;
}

const ACTIVE_STATUSES = new Set([
  'pending',
  'initializing',
  'scanning_publications',
  'identifying_journals',
  'fetching_metrics',
  'validating_responses',
  'updating_database',
  'generating_summary'
]);

function formatStatusBadge(status: string) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'updated') {
    return <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">{status}</Badge>;
  }
  if (s === 'completed_with_exceptions' || s === 'pending_verification' || s === 'ambiguous') {
    return <Badge className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px]">{status}</Badge>;
  }
  if (s === 'failed' || s === 'source_unavailable') {
    return <Badge className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px]">{status}</Badge>;
  }
  if (s === 'cancelled' || s === 'unchanged') {
    return <Badge className="bg-slate-100 text-slate-700 border border-slate-200 text-[10px]">{status}</Badge>;
  }
  return <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">{status}</Badge>;
}

export function PublicationMetricsRefreshModal({
  isOpen,
  onClose,
  apiBase,
  token,
  activeJob,
  onJobStateChange,
  onRefreshCompleted
}: PublicationMetricsRefreshModalProps) {
  const [viewMode, setViewMode] = useState<'confirm' | 'progress' | 'history'>('confirm');
  const [selectedJob, setSelectedJob] = useState<MetricsRefreshJob | null>(activeJob);
  const [detailsRows, setDetailsRows] = useState<RefreshDetailRow[]>([]);
  const [detailStatusFilter, setDetailStatusFilter] = useState<string>('all');
  const [detailPage, setDetailPage] = useState(1);
  const [detailTotalPages, setDetailTotalPages] = useState(1);

  const [historyJobs, setHistoryJobs] = useState<MetricsRefreshJob[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);

  const [expandedJournalId, setExpandedJournalId] = useState<string | null>(null);
  const [journalHistoryRows, setJournalHistoryRows] = useState<JournalHistoryEntry[]>([]);
  const [loadingJournalHistory, setLoadingJournalHistory] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isSelectedJobActive = Boolean(selectedJob && ACTIVE_STATUSES.has(selectedJob.status));

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (activeJob && ACTIVE_STATUSES.has(activeJob.status)) {
      setSelectedJob(activeJob);
      setViewMode('progress');
    } else if (activeJob && !selectedJob) {
      setSelectedJob(activeJob);
    } else {
      setViewMode('confirm');
    }
  }, [isOpen]);

  const fetchJobDetails = useCallback(async (jobId: string, page = 1, statusFilter = detailStatusFilter) => {
    if (!jobId || !token) return;
    try {
      const res = await fetch(
        `${apiBase}/api/publications/metrics-refresh/jobs/${jobId}/details?page=${page}&limit=15&status=${encodeURIComponent(statusFilter)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setDetailsRows(json.data.rows || []);
        setDetailPage(json.data.page || 1);
        setDetailTotalPages(json.data.totalPages || 1);
      }
    } catch {
      // non-fatal during polling
    }
  }, [apiBase, token, detailStatusFilter]);

  const fetchRefreshHistory = useCallback(async (page = 1) => {
    if (!token) return;
    try {
      const res = await fetch(`${apiBase}/api/publications/metrics-refresh/jobs?page=${page}&limit=10`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setHistoryJobs(json.data.rows || []);
        setHistoryPage(json.data.page || 1);
        setHistoryTotalPages(json.data.totalPages || 1);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load refresh history.');
    }
  }, [apiBase, token]);

  // Poll active job progress every 2s while running
  useEffect(() => {
    if (!isOpen || !selectedJob || !ACTIVE_STATUSES.has(selectedJob.status)) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`${apiBase}/api/publications/metrics-refresh/jobs/${selectedJob.id}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const json = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && json.success && json.job) {
          setSelectedJob(json.job);
          onJobStateChange(json.job);
          await fetchJobDetails(json.job.id, detailPage, detailStatusFilter);
          if (!ACTIVE_STATUSES.has(json.job.status)) {
            onRefreshCompleted();
          }
        }
      } catch {
        // retry on next interval
      }
    };

    const timer = setInterval(poll, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isOpen, selectedJob?.id, selectedJob?.status, detailPage, detailStatusFilter, apiBase, token]);

  useEffect(() => {
    if (isOpen && viewMode === 'progress' && selectedJob?.id) {
      fetchJobDetails(selectedJob.id, 1, detailStatusFilter);
    }
  }, [isOpen, viewMode, selectedJob?.id, detailStatusFilter]);

  useEffect(() => {
    if (isOpen && viewMode === 'history') {
      fetchRefreshHistory(1);
    }
  }, [isOpen, viewMode]);

  const handleStartRefresh = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${apiBase}/api/publications/metrics-refresh/start`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409 && json.activeJobId) {
        const activeRes = await fetch(`${apiBase}/api/publications/metrics-refresh/jobs/${json.activeJobId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const activeJson = await activeRes.json().catch(() => ({}));
        if (activeJson.job) {
          setSelectedJob(activeJson.job);
          onJobStateChange(activeJson.job);
          setViewMode('progress');
        }
        return;
      }
      if (!res.ok || !json.success || !json.job) {
        setErrorMsg(json.message || 'Unable to initiate publication metrics refresh.');
        return;
      }
      setSelectedJob(json.job);
      onJobStateChange(json.job);
      setDetailsRows([]);
      setViewMode('progress');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Network error initiating metrics refresh.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async () => {
    if (!selectedJob) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${apiBase}/api/publications/metrics-refresh/jobs/${selectedJob.id}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.job) {
        setSelectedJob(json.job);
        onJobStateChange(json.job);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleJournalHistory = async (journalId?: string | null) => {
    if (!journalId) return;
    if (expandedJournalId === journalId) {
      setExpandedJournalId(null);
      setJournalHistoryRows([]);
      return;
    }
    setExpandedJournalId(journalId);
    setLoadingJournalHistory(true);
    try {
      const res = await fetch(`${apiBase}/api/publications/journals/${journalId}/history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setJournalHistoryRows(json.history || []);
      }
    } finally {
      setLoadingJournalHistory(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <RefreshCw className={`w-4 h-4 text-[#2855B9] ${isSelectedJobActive ? 'animate-spin' : ''}`} />
              <span>Publication Metrics & Year-Wise Quartile Refresh</span>
            </DialogTitle>

            <div className="flex items-center gap-1.5">
              {selectedJob && (
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === 'progress' ? 'default' : 'outline'}
                  onClick={() => setViewMode('progress')}
                  className="h-7 px-2.5 text-xs"
                >
                  {isSelectedJobActive ? 'Live Progress' : 'Latest Summary'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant={viewMode === 'history' ? 'default' : 'outline'}
                onClick={() => setViewMode('history')}
                className="h-7 px-2.5 text-xs"
              >
                <History className="w-3.5 h-3.5 mr-1" />
                Refresh History
              </Button>
              {!isSelectedJobActive && (
                <Button
                  type="button"
                  size="sm"
                  variant={viewMode === 'confirm' ? 'default' : 'outline'}
                  onClick={() => setViewMode('confirm')}
                  className="h-7 px-2.5 text-xs"
                >
                  New Refresh
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* VIEW 1: CONFIRMATION DIALOG */}
        {viewMode === 'confirm' && (
          <div className="space-y-4 py-2 text-xs text-slate-700">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">Refresh Publication Metrics?</p>
              <p className="text-slate-600">
                This operation will process all eligible publication records across all academic years.
              </p>
              <ul className="space-y-1.5 list-disc pl-5 text-slate-700">
                <li>Identify unique journals across the institutional database (ISSN, eISSN, Source ID, and verified title matching).</li>
                <li>Retrieve all currently supported verified journal metrics (CiteScore, SJR, SNIP, Scholarly Output).</li>
                <li>Update and preserve historical year-wise quartile and subject-category classifications.</li>
                <li>Validate external API responses and save verified updates permanently in Supabase PostgreSQL.</li>
                <li>Preserve existing values whenever external data is unavailable, ambiguous, or failed.</li>
                <li>Maintain a complete per-journal audit and refresh history.</li>
              </ul>
              <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-[11px] text-blue-900 flex items-center gap-2 mt-2">
                <ShieldAlert className="w-4 h-4 shrink-0 text-blue-700" />
                <span>
                  Citation counts and existing publication registration details will <strong>not</strong> be refreshed or modified by this operation.
                </span>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={submitting || Boolean(activeJob && ACTIVE_STATUSES.has(activeJob.status))}
                onClick={handleStartRefresh}
                className="bg-[#2855B9] hover:bg-[#1C355B] text-white text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${submitting ? 'animate-spin' : ''}`} />
                {submitting ? 'Starting...' : 'Start Refresh'}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* VIEW 2: PROGRESS & SUMMARY + PER-JOURNAL DETAILS */}
        {viewMode === 'progress' && selectedJob && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">Job ID: {selectedJob.id.slice(0, 8)}</span>
                    {formatStatusBadge(selectedJob.status)}
                  </div>
                  <p className="text-xs font-semibold text-slate-900 mt-1">{selectedJob.currentStage}</p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">
                    Started: {new Date(selectedJob.startedAt).toLocaleString()}
                  </span>
                  {isSelectedJobActive && !selectedJob.cancelRequested && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={submitting}
                      onClick={handleCancelJob}
                      className="h-7 px-2.5 text-[11px] border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <Ban className="w-3 h-3 mr-1" />
                      Cancel
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Journals Identified</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">
                    {selectedJob.uniqueJournalsIdentified}
                    <span className="text-[11px] font-normal text-slate-500 ml-1">
                      ({selectedJob.eligiblePublicationsCount} eligible pubs)
                    </span>
                  </p>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Processed / Pending</p>
                  <p className="text-base font-bold text-blue-700 mt-0.5">
                    {selectedJob.journalsProcessed} / {Math.max(0, selectedJob.uniqueJournalsIdentified - selectedJob.journalsProcessed)}
                  </p>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Metrics Updated / Unchanged</p>
                  <p className="text-base font-bold text-emerald-700 mt-0.5">
                    {selectedJob.metricsInserted + selectedJob.metricsUpdated}
                    <span className="text-[11px] font-normal text-slate-500 ml-1">
                      / {selectedJob.metricsUnchanged} unchanged
                    </span>
                  </p>
                </div>
                <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Verification / Failed</p>
                  <p className="text-base font-bold text-amber-700 mt-0.5">
                    {selectedJob.verificationRequiredCount}
                    <span className="text-[11px] font-normal text-rose-700 ml-1">
                      / {selectedJob.failedCount} failed
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-[11px] text-slate-600 pt-1">
                <span>Examined: <strong>{selectedJob.totalPublicationsExamined}</strong></span>
                <span>Skipped (non-eligible/WoS-only): <strong>{selectedJob.nonEligibleSkippedCount}</strong></span>
                <span>Publications updated: <strong>{selectedJob.publicationsUpdated}</strong></span>
                <span>Unchanged: <strong>{selectedJob.publicationsUnchanged}</strong></span>
                {selectedJob.completedAt && (
                  <span>Completed: <strong>{new Date(selectedJob.completedAt).toLocaleString()}</strong></span>
                )}
              </div>

              {selectedJob.errorSummary && (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                  {selectedJob.errorSummary}
                </div>
              )}
            </div>

            {/* Per-journal breakdown */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#2855B9]" />
                  <span>Journal-Wise Refresh Results</span>
                </h4>
                <select
                  value={detailStatusFilter}
                  onChange={(e) => {
                    setDetailStatusFilter(e.target.value);
                    setDetailPage(1);
                  }}
                  className="h-7 rounded border border-slate-200 bg-white px-2 text-xs text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="updated">Updated</option>
                  <option value="unchanged">Unchanged</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="ambiguous">Ambiguous Journal</option>
                  <option value="source_unavailable">Source Unavailable</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Journal Title & Identifiers</th>
                      <th className="py-2 px-3">Match</th>
                      <th className="py-2 px-3 text-center">Pubs</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Previous → Verified Values</th>
                      <th className="py-2 px-3">Year History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailsRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          {isSelectedJobActive ? 'Processing journals...' : 'No journal records match this filter.'}
                        </td>
                      </tr>
                    ) : (
                      detailsRows.map((row) => (
                        <React.Fragment key={row.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 max-w-[230px]">
                              <div className="font-semibold text-slate-900 truncate" title={row.journalTitle}>
                                {row.journalTitle}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {row.issn ? `ISSN ${row.issn}` : 'No ISSN'}
                                {row.scopusSourceId ? ` · Src ${row.scopusSourceId}` : ''}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-slate-600 font-mono">{row.matchedBy}</td>
                            <td className="py-2 px-3 text-center font-semibold text-slate-800">{row.publicationsCount}</td>
                            <td className="py-2 px-3">{formatStatusBadge(row.status)}</td>
                            <td className="py-2 px-3 text-[10px] text-slate-700 max-w-[220px]">
                              {row.verificationIssues || row.errorDetails ? (
                                <span className="text-amber-800">{row.verificationIssues || row.errorDetails}</span>
                              ) : (
                                <div>
                                  <span>
                                    Prev: {row.previousValues?.quartile ?? '—'}
                                    {row.previousValues?.citeScoreValue !== undefined && row.previousValues?.citeScoreValue !== null
                                      ? ` (CS ${row.previousValues.citeScoreValue})`
                                      : ''}
                                  </span>
                                  <span className="mx-1 text-slate-400">→</span>
                                  <span className="font-semibold text-slate-900">
                                    New: {row.newValues?.quartile ?? '—'}
                                    {row.newValues?.citeScoreValue !== undefined && row.newValues?.citeScoreValue !== null
                                      ? ` (CS ${row.newValues.citeScoreValue} · ${row.newValues.citeScoreYear || ''})`
                                      : ''}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              {row.journalId ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleJournalHistory(row.journalId)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2855B9] hover:underline"
                                >
                                  {expandedJournalId === row.journalId ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                  Years
                                </button>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                          {expandedJournalId === row.journalId && (
                            <tr>
                              <td colSpan={6} className="bg-slate-50/90 p-3">
                                {loadingJournalHistory ? (
                                  <span className="text-slate-500">Loading historical year-wise metrics...</span>
                                ) : journalHistoryRows.length === 0 ? (
                                  <span className="text-slate-400">No historical metric rows stored yet for this journal.</span>
                                ) : (
                                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded bg-white">
                                    <table className="w-full text-[10px]">
                                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                        <tr>
                                          <th className="py-1.5 px-2">Year</th>
                                          <th className="py-1.5 px-2">Metric</th>
                                          <th className="py-1.5 px-2">Category</th>
                                          <th className="py-1.5 px-2">Value</th>
                                          <th className="py-1.5 px-2">Quartile</th>
                                          <th className="py-1.5 px-2">Source</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {journalHistoryRows.map((h) => (
                                          <tr key={h.id}>
                                            <td className="py-1 px-2 font-mono font-semibold">{h.metricYear}</td>
                                            <td className="py-1 px-2">{h.metricName}</td>
                                            <td className="py-1 px-2">{h.subjectCategory}</td>
                                            <td className="py-1 px-2 font-mono">{h.metricValue ?? '—'}</td>
                                            <td className="py-1 px-2 font-semibold">{h.quartile ?? '—'}</td>
                                            <td className="py-1 px-2 text-slate-500">{h.sourceName}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Page {detailPage} of {detailTotalPages}</span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={detailPage <= 1}
                    onClick={() => fetchJobDetails(selectedJob.id, detailPage - 1, detailStatusFilter)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={detailPage >= detailTotalPages}
                    onClick={() => fetchJobDetails(selectedJob.id, detailPage + 1, detailStatusFilter)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: REFRESH HISTORY */}
        {viewMode === 'history' && (
          <div className="space-y-3 text-xs">
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3">Refresh ID</th>
                    <th className="py-2 px-3">Started By</th>
                    <th className="py-2 px-3">Started At</th>
                    <th className="py-2 px-3 text-center">Journals</th>
                    <th className="py-2 px-3 text-center">Pubs Updated</th>
                    <th className="py-2 px-3 text-center">Unchanged</th>
                    <th className="py-2 px-3 text-center">Failed / Verify</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historyJobs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400">
                        No publication metrics refresh history recorded yet.
                      </td>
                    </tr>
                  ) : (
                    historyJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono text-slate-700" title={j.id}>{j.id.slice(0, 8)}</td>
                        <td className="py-2 px-3 text-slate-700">{j.initiatedByName || j.initiatedByEmail || 'System Admin'}</td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {new Date(j.startedAt).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-center font-semibold">{j.uniqueJournalsIdentified}</td>
                        <td className="py-2 px-3 text-center font-semibold text-emerald-700">{j.publicationsUpdated}</td>
                        <td className="py-2 px-3 text-center text-slate-600">{j.publicationsUnchanged}</td>
                        <td className="py-2 px-3 text-center text-amber-700">
                          {j.failedCount} / {j.verificationRequiredCount}
                        </td>
                        <td className="py-2 px-3">{formatStatusBadge(j.status)}</td>
                        <td className="py-2 px-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedJob(j);
                              setDetailStatusFilter('all');
                              setViewMode('progress');
                            }}
                            className="h-6 px-2 text-[10px]"
                          >
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Page {historyPage} of {historyTotalPages}</span>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={historyPage <= 1}
                  onClick={() => fetchRefreshHistory(historyPage - 1)}
                  className="h-7 px-2.5 text-xs"
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={historyPage >= historyTotalPages}
                  onClick={() => fetchRefreshHistory(historyPage + 1)}
                  className="h-7 px-2.5 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
