import React, { useState, useEffect } from 'react';
import { X, RefreshCw, DollarSign, ShieldAlert, CheckCircle2, AlertCircle, Lock, Clock } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useAuth } from '../contexts/AuthContext';
import { useExchangeRate } from '../hooks/useExchangeRate';

interface ExchangeRateConfigDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onRateUpdated?: () => void;
}

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ExchangeRateConfigDialog({ isOpen, onClose, onRateUpdated }: ExchangeRateConfigDialogProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'iqac_admin' || Boolean(user?.isSystemAdmin);
  const { rateInfo, setOverride, resetOverride, refreshRate, refetch, loading } = useExchangeRate();

  const [overrideInput, setOverrideInput] = useState<string>('');
  const [reasonInput, setReasonInput] = useState<string>('');
  const [expiresAtInput, setExpiresAtInput] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setOverrideInput(rateInfo.rate ? String(rateInfo.rate) : '');
      setReasonInput(rateInfo.overrideReason || '');
      const defaultExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
      setExpiresAtInput(
        rateInfo.overrideExpiresAt
          ? toLocalDatetimeInputValue(new Date(rateInfo.overrideExpiresAt))
          : toLocalDatetimeInputValue(defaultExpiry)
      );
      setStatusMsg(null);
      refetch();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRefreshProvider = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await refreshRate();
      setStatusMsg({
        type: 'success',
        text: updated.rate
          ? `Synced ExchangeRate-API rate: 1 USD = ₹${Number(updated.rate).toFixed(4)} INR`
          : 'Refresh completed.'
      });
      if (onRateUpdated) onRateUpdated();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Provider refresh failed. Existing valid rate preserved if available.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(overrideInput);
    if (isNaN(num) || num <= 0 || num > 100000) {
      setStatusMsg({ type: 'error', text: 'Please enter a valid positive INR/USD exchange rate.' });
      return;
    }
    if (!reasonInput.trim()) {
      setStatusMsg({ type: 'error', text: 'Please enter a justification reason for this manual override.' });
      return;
    }
    if (!expiresAtInput) {
      setStatusMsg({ type: 'error', text: 'Please choose an expiration timestamp for this override.' });
      return;
    }

    const expiryIso = new Date(expiresAtInput).toISOString();
    if (new Date(expiryIso).getTime() <= Date.now()) {
      setStatusMsg({ type: 'error', text: 'Override expiration timestamp must be in the future.' });
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    try {
      await setOverride(num, reasonInput.trim(), expiryIso);
      setStatusMsg({
        type: 'success',
        text: `Exchange rate manually locked at 1 USD = ₹${num.toFixed(4)} INR until ${new Date(expiryIso).toLocaleString()}.`
      });
      if (onRateUpdated) onRateUpdated();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update exchange rate override.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetToAuto = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await resetOverride('Cleared via USD/INR configuration dialog');
      setStatusMsg({
        type: 'success',
        text: res.rate
          ? `Override cleared. Reverted to ExchangeRate-API rate: 1 USD = ₹${Number(res.rate).toFixed(4)} INR.`
          : 'Override cleared.'
      });
      if (onRateUpdated) onRateUpdated();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to reset manual override.' });
    } finally {
      setSaving(false);
    }
  };

  const isOverride = Boolean(rateInfo.isOverrideActive ?? rateInfo.isManualOverride);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0D9488]/10 flex items-center justify-center text-[#0D9488]">
              <DollarSign className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Currency Conversion Rate (USD / INR)</h3>
              <p className="text-[11px] text-slate-500">Centralized Institutional Reference Rate</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/50 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Effective Reference Rate</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  !rateInfo.rate
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : isOverride
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : rateInfo.stale
                        ? 'bg-orange-50 text-orange-700 border-orange-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {!rateInfo.rate
                  ? 'Unavailable'
                  : isOverride
                    ? 'Manual Override Active'
                    : rateInfo.stale
                      ? 'Cached (Stale)'
                      : 'ExchangeRate-API'}
              </span>
            </div>

            <div className="text-2xl font-bold text-slate-900 font-mono">
              {rateInfo.rate ? `1 USD = ₹${Number(rateInfo.rate).toFixed(4)} INR` : 'Rate Unavailable'}
            </div>

            <div className="text-[11px] text-slate-500 mt-1.5 space-y-1">
              {rateInfo.providerUpdatedAt && (
                <div>Provider updated: {new Date(rateInfo.providerUpdatedAt).toLocaleString()}</div>
              )}
              {rateInfo.nextUpdateAt && (
                <div>Next scheduled update: {new Date(rateInfo.nextUpdateAt).toLocaleString()}</div>
              )}
              {isOverride && rateInfo.overrideExpiresAt && (
                <div className="flex items-center gap-1 text-amber-700 font-medium">
                  <Clock className="w-3 h-3" />
                  <span>Expires: {new Date(rateInfo.overrideExpiresAt).toLocaleString()}</span>
                </div>
              )}
              {rateInfo.lastError && (
                <div className="text-rose-600">Last provider notice: {rateInfo.lastError}</div>
              )}
            </div>
          </div>

          {statusMsg && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {isAdmin ? (
            <form onSubmit={handleSaveOverride} className="space-y-4 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Lock className="w-3.5 h-3.5 text-[#1C355B]" />
                  <span>Time-Bounded Override (Admin Only)</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving || loading}
                  onClick={handleRefreshProvider}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <RefreshCw className={`w-3 h-3 mr-1 ${saving ? 'animate-spin' : ''}`} />
                  Refresh API
                </Button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Override Rate (INR per 1 USD):</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm font-semibold">₹</span>
                    <Input
                      type="number"
                      step="0.0001"
                      min="1"
                      value={overrideInput}
                      onChange={(e) => setOverrideInput(e.target.value)}
                      className="pl-7 h-9 text-sm font-mono bg-white"
                      placeholder="86.8500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Override Expires At (Local Time):</label>
                  <Input
                    type="datetime-local"
                    value={expiresAtInput}
                    onChange={(e) => setExpiresAtInput(e.target.value)}
                    className="h-9 text-xs bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Justification Reason:</label>
                  <Input
                    type="text"
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    className="h-9 text-xs bg-white"
                    placeholder="e.g. Fixed institutional audit rate for AQAR 2025-26"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="submit"
                  disabled={saving || loading}
                  className="flex-1 bg-[#1C355B] hover:bg-[#152845] text-white text-xs h-9"
                >
                  {saving ? 'Applying...' : 'Apply Override'}
                </Button>
                {isOverride && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || loading}
                    onClick={handleResetToAuto}
                    className="text-xs h-9 text-slate-700 border-slate-300"
                  >
                    Clear Override
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-2.5 text-xs text-slate-600">
              <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <p>Only Institutional / System Administrators can modify overrides or trigger manual provider refreshes.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
