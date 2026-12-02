import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  RefreshCw,
  Lock,
  Trash2,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  History
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { adminFetch } from './adminApi';
import { convertInrToUsdDecimal, convertUsdToInrDecimal, CurrencyHistoryEntry } from '../../hooks/useExchangeRate';

interface AdminCurrencyManagementTabProps {
  token: string;
  onConfigChanged?: () => Promise<void>;
}

function defaultExpiryLocalInput(): string {
  const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function AdminCurrencyManagementTab({ token, onConfigChanged }: AdminCurrencyManagementTabProps) {
  const [statusData, setStatusData] = useState<any>(null);
  const [historyRows, setHistoryRows] = useState<CurrencyHistoryEntry[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [sourceFilter, setSourceFilter] = useState('all');

  const [overrideRate, setOverrideRate] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideExpiresAt, setOverrideExpiresAt] = useState(defaultExpiryLocalInput);

  const [usdSample, setUsdSample] = useState('10000');
  const [inrSample, setInrSample] = useState('1000000');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadStatusAndHistory = async (page = historyPage, source = sourceFilter) => {
    setLoading(true);
    setError('');
    try {
      const [rateRes, histRes] = await Promise.all([
        adminFetch('/api/admin/currency/rate', token),
        adminFetch(`/api/admin/currency/history?page=${page}&limit=10&sourceType=${encodeURIComponent(source)}`, token)
      ]);
      const ratePayload = rateRes.data;
      setStatusData(ratePayload);
      if (ratePayload?.exchangeRate && !overrideRate) {
        setOverrideRate(String(ratePayload.exchangeRate));
      }
      setHistoryRows(histRes.data?.rows || []);
      setHistoryPage(histRes.data?.page || 1);
      setHistoryTotalPages(histRes.data?.totalPages || 1);
    } catch (err: any) {
      setError(err.message || 'Failed to load currency management diagnostics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatusAndHistory(1, sourceFilter);
  }, [token, sourceFilter]);

  const handleManualRefresh = async () => {
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const res = await adminFetch('/api/admin/currency/refresh', token, {
        method: 'POST',
        body: JSON.stringify({})
      });
      setSuccess(res.message || 'ExchangeRate-API refresh completed.');
      await loadStatusAndHistory(1, sourceFilter);
      if (onConfigChanged) await onConfigChanged();
    } catch (err: any) {
      setError(err.message || 'Provider refresh failed.');
      await loadStatusAndHistory(historyPage, sourceFilter);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const numRate = parseFloat(overrideRate);
    if (isNaN(numRate) || numRate <= 0) {
      setError('Override rate must be a finite positive number.');
      return;
    }
    if (!overrideReason.trim()) {
      setError('Override justification reason is required.');
      return;
    }
    const expiryDate = new Date(overrideExpiresAt);
    if (isNaN(expiryDate.getTime()) || expiryDate.getTime() <= Date.now()) {
      setError('Expiration timestamp must be in the future.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminFetch('/api/admin/currency/override', token, {
        method: 'POST',
        body: JSON.stringify({
          rate: numRate,
          reason: overrideReason.trim(),
          expiresAt: expiryDate.toISOString()
        })
      });
      setSuccess(res.message || 'Manual override activated.');
      await loadStatusAndHistory(1, sourceFilter);
      if (onConfigChanged) await onConfigChanged();
    } catch (err: any) {
      setError(err.message || 'Failed to set manual override.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearOverride = async () => {
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const res = await adminFetch('/api/admin/currency/override', token, {
        method: 'DELETE',
        body: JSON.stringify({ reason: 'Cleared manually from System Administration Currency Management' })
      });
      setSuccess(res.message || 'Manual override cleared.');
      await loadStatusAndHistory(1, sourceFilter);
      if (onConfigChanged) await onConfigChanged();
    } catch (err: any) {
      setError(err.message || 'Failed to clear override.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeRate = statusData?.exchangeRate ? Number(statusData.exchangeRate) : null;
  const previewInrFromUsd = convertUsdToInrDecimal(parseFloat(usdSample) || 0, activeRate);
  const previewUsdFromInr = convertInrToUsdDecimal(parseFloat(inrSample) || 0, activeRate);

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Top Row: Effective Rate Diagnostics & Live Converter */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                <DollarSign className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Central USD / INR Exchange Rate Control</h3>
                <p className="text-[11px] text-slate-500">Single institutional FX truth powered by ExchangeRate-API (daily sync + DB audit)</p>
              </div>
            </div>

            <Button
              size="sm"
              variant="outline"
              disabled={submitting || loading}
              onClick={handleManualRefresh}
              className="h-8 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${submitting ? 'animate-spin' : ''}`} />
              Refresh Provider Rate
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Effective Rate</p>
              <p className="text-xl font-bold font-mono text-slate-900 mt-1">
                {activeRate ? `₹${activeRate.toFixed(4)}` : 'Unavailable'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">per 1 USD</p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Active Source & Status</p>
              <div className="flex flex-wrap gap-1.5 mt-1">
                <Badge
                  variant="outline"
                  className={
                    statusData?.isOverrideActive
                      ? 'bg-amber-50 text-amber-800 border-amber-200 text-[10px]'
                      : 'bg-blue-50 text-blue-800 border-blue-200 text-[10px]'
                  }
                >
                  {statusData?.isOverrideActive ? 'Manual Override' : (statusData?.effectiveSource || 'unavailable')}
                </Badge>
                <Badge
                  variant="outline"
                  className={
                    statusData?.status === 'ok' || statusData?.status === 'override_active'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                      : 'bg-rose-50 text-rose-700 border-rose-200 text-[10px]'
                  }
                >
                  {statusData?.status || 'loading'}
                </Badge>
              </div>
              {statusData?.providerRate && (
                <p className="text-[11px] text-slate-500">Cached provider: ₹{Number(statusData.providerRate).toFixed(4)}</p>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-[11px] text-slate-600">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Sync Schedule</p>
              <div>Updated: {statusData?.providerUpdatedAt ? new Date(statusData.providerUpdatedAt).toLocaleString() : 'Not yet synced'}</div>
              <div>Fetched: {statusData?.fetchedAt ? new Date(statusData.fetchedAt).toLocaleString() : '—'}</div>
              <div>Next update: {statusData?.nextUpdateAt ? new Date(statusData.nextUpdateAt).toLocaleString() : '—'}</div>
            </div>
          </div>

          {statusData?.lastError && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
              <strong>Last Provider Notice:</strong> {statusData.lastError}
            </div>
          )}
        </div>

        {/* Decimal-Safe Preview Calculator */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <ArrowRightLeft className="w-4 h-4 text-blue-600" />
            <h4 className="text-xs font-bold text-slate-900">Live Conversion Preview</h4>
          </div>
          <div className="space-y-2">
            <label className="text-[11px] font-medium text-slate-600 block">USD → INR (10^6 scaled precision)</label>
            <Input
              type="number"
              value={usdSample}
              onChange={(e) => setUsdSample(e.target.value)}
              className="h-8 text-xs font-mono"
            />
            <div className="text-xs font-semibold text-emerald-700 font-mono">
              {previewInrFromUsd !== null
                ? `= ₹${previewInrFromUsd.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : 'USD Rate Unavailable'}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-[11px] font-medium text-slate-600 block">INR → USD</label>
            <Input
              type="number"
              value={inrSample}
              onChange={(e) => setInrSample(e.target.value)}
              className="h-8 text-xs font-mono"
            />
            <div className="text-xs font-semibold text-blue-700 font-mono">
              {previewUsdFromInr !== null
                ? `= $${previewUsdFromInr.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : 'USD Rate Unavailable'}
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Time-Bounded Manual Override Control */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" />
            <div>
              <h4 className="text-sm font-bold text-slate-900">Manual Override Governance</h4>
              <p className="text-[11px] text-slate-500">Time-bounded emergency or institutional fixed FX override (reverts automatically at expiration)</p>
            </div>
          </div>
          {statusData?.isOverrideActive && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submitting}
              onClick={handleClearOverride}
              className="h-8 text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              Clear Active Override
            </Button>
          )}
        </div>

        {statusData?.isOverrideActive && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>Active Override:</strong> 1 USD = ₹{Number(statusData.exchangeRate).toFixed(4)} · Reason: {statusData.overrideReason}
            </div>
            <div className="flex items-center gap-1 font-medium">
              <Clock className="w-3.5 h-3.5" />
              <span>Expires {new Date(statusData.overrideExpiresAt).toLocaleString()}</span>
            </div>
          </div>
        )}

        <form onSubmit={handleApplyOverride} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">Override Rate (INR / 1 USD)</label>
            <Input
              type="number"
              step="0.0001"
              min="1"
              value={overrideRate}
              onChange={(e) => setOverrideRate(e.target.value)}
              placeholder="86.5000"
              className="h-9 text-xs font-mono"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">Expires At</label>
            <Input
              type="datetime-local"
              value={overrideExpiresAt}
              onChange={(e) => setOverrideExpiresAt(e.target.value)}
              className="h-9 text-xs"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-700 mb-1">Audit Reason</label>
            <Input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Fixed rate per IQAC Finance Circular"
              className="h-9 text-xs"
              required
            />
          </div>
          <Button type="submit" disabled={submitting} className="h-9 text-xs bg-[#2855B9] hover:bg-[#1e4296]">
            Apply Override
          </Button>
        </form>
      </div>

      {/* Bottom Row: Paginated Audit History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <h4 className="text-sm font-bold text-slate-900">Currency Rate Audit History</h4>
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
          >
            <option value="all">All Events</option>
            <option value="provider">Provider Sync</option>
            <option value="manual_override">Manual Override</option>
            <option value="override_cleared">Override Cleared</option>
            <option value="override_expired">Override Expired</option>
          </select>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Event Type</th>
                <th className="py-2.5 px-3">Rate (INR)</th>
                <th className="py-2.5 px-3">Provider</th>
                <th className="py-2.5 px-3">Actor</th>
                <th className="py-2.5 px-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No currency rate audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                historyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                      {new Date(row.fetchedAt || row.created_at || '').toLocaleString()}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <Badge variant="outline" className="text-[10px]">
                        {row.sourceType}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                      ₹{Number(row.exchangeRate).toFixed(4)}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.provider}</td>
                    <td className="py-2 px-3 text-slate-600">{row.actor?.name || row.actor?.email || 'System / Scheduler'}</td>
                    <td className="py-2 px-3 text-slate-600 max-w-xs truncate">{row.reason || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Page {historyPage} of {historyTotalPages}</span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={historyPage <= 1 || loading}
              onClick={() => loadStatusAndHistory(historyPage - 1, sourceFilter)}
              className="h-7 px-2.5 text-xs"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={historyPage >= historyTotalPages || loading}
              onClick={() => loadStatusAndHistory(historyPage + 1, sourceFilter)}
              className="h-7 px-2.5 text-xs"
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
