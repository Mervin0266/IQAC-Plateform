import { useState, useEffect, useCallback } from 'react';
import { getApiBaseUrl, getAuthToken } from '../services/apiClient';

export interface ExchangeRateInfo {
  available?: boolean;
  baseCurrency: string;
  targetCurrency: string;
  rate: number | null;
  exchangeRate?: number | null;
  effectiveSource?: string;
  effectiveDate?: string;
  isManualOverride: boolean;
  isOverrideActive?: boolean;
  source: string;
  provider?: string;
  providerRate?: number | null;
  providerUpdatedAt?: string | null;
  fetchedAt?: string | null;
  nextUpdateAt?: string | null;
  status?: string;
  providerStatus?: string;
  stale?: boolean;
  overrideReason?: string | null;
  overrideExpiresAt?: string | null;
  lastError?: string | null;
  lastAttemptAt?: string | null;
  updatedBy?: string | null;
  notes?: string | null;
  updatedAt?: string;
}

export interface CurrencyHistoryEntry {
  id: string;
  baseCurrency: string;
  targetCurrency: string;
  exchangeRate: string | number;
  provider: string;
  sourceType: 'provider' | 'manual_override' | 'override_cleared' | 'override_expired';
  providerUpdatedAt?: string | null;
  providerNextUpdateAt?: string | null;
  fetchedAt: string;
  reason?: string | null;
  created_at?: string;
  actor?: {
    id: string;
    name?: string;
    email?: string;
  } | null;
}

const SCALE = 1_000_000n;

function toScaledBigInt(val: number | string): bigint | null {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return null;
  const fixed = num.toFixed(6);
  const negative = fixed.startsWith('-');
  const unsigned = fixed.replace(/^[+-]/, '');
  const [iPart, fPart = '000000'] = unsigned.split('.');
  const scaled = BigInt(iPart || '0') * SCALE + BigInt(fPart.padEnd(6, '0').slice(0, 6));
  return negative ? -scaled : scaled;
}

function divideHalfUpScaled(num: bigint, den: bigint): number {
  if (den <= 0n) return 0;
  const neg = num < 0n;
  const absNum = neg ? -num : num;
  const targetPow = 100n; // 2 decimals
  const expanded = absNum * targetPow;
  const q = expanded / den;
  const r = expanded % den;
  const rounded = r * 2n >= den ? q + 1n : q;
  const signed = neg ? -rounded : rounded;
  return Number(signed) / 100;
}

export function convertInrToUsdDecimal(amountInInrRupees: number, rate: number | null | undefined): number | null {
  if (rate === null || rate === undefined || !Number.isFinite(rate) || rate <= 0) return null;
  const inrScaled = toScaledBigInt(amountInInrRupees);
  const rateScaled = toScaledBigInt(rate);
  if (inrScaled === null || rateScaled === null || rateScaled <= 0n) return null;
  return divideHalfUpScaled(inrScaled, rateScaled);
}

export function convertUsdToInrDecimal(amountInUsd: number, rate: number | null | undefined): number | null {
  if (rate === null || rate === undefined || !Number.isFinite(rate) || rate <= 0) return null;
  const usdScaled = toScaledBigInt(amountInUsd);
  const rateScaled = toScaledBigInt(rate);
  if (usdScaled === null || rateScaled === null || rateScaled <= 0n) return null;
  const absScaled = divideHalfUpScaled(usdScaled * rateScaled, SCALE * SCALE);
  return absScaled;
}

export function formatUsdEquivalent(amountInInrRupees: number, rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate) || rate <= 0) {
    return 'USD Rate Unavailable';
  }
  if (!amountInInrRupees || isNaN(amountInInrRupees)) {
    return '≈ $0 USD';
  }
  const usd = convertInrToUsdDecimal(amountInInrRupees, rate);
  if (usd === null) {
    return 'USD Rate Unavailable';
  }
  if (usd >= 1_000_000) {
    return `≈ $${(usd / 1_000_000).toFixed(2)}M USD`;
  }
  if (usd >= 10_000) {
    return `≈ $${(usd / 1_000).toFixed(1)}K USD`;
  }
  if (usd >= 1_000) {
    return `≈ $${(usd / 1_000).toFixed(2)}K USD`;
  }
  return `≈ $${Math.round(usd).toLocaleString('en-US')} USD`;
}

export function formatInrLakhsWithUsd(
  amountInLakhs: number,
  rate: number | null | undefined
): { inr: string; usd: string } {
  const inrVal = Number(amountInLakhs || 0);
  const inr = `₹${inrVal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Lakhs`;
  const usd = formatUsdEquivalent(inrVal * 100_000, rate);
  return { inr, usd };
}

export function formatRawInrWithUsd(
  amountInRupees: number,
  rate: number | null | undefined
): { inr: string; usd: string } {
  const num = Number(amountInRupees || 0);
  let inr: string;
  if (num >= 10_000_000) {
    inr = `₹${(num / 10_000_000).toFixed(2)} Cr`;
  } else if (num >= 100_000) {
    inr = `₹${(num / 100_000).toFixed(2)} L`;
  } else {
    inr = `₹${num.toLocaleString('en-IN')}`;
  }
  const usd = formatUsdEquivalent(num, rate);
  return { inr, usd };
}

function normalizeRateInfo(payload: any): ExchangeRateInfo {
  const resolvedRate = payload?.exchangeRate ?? payload?.rate ?? null;
  const numericRate = resolvedRate !== null && resolvedRate !== undefined && Number(resolvedRate) > 0
    ? Number(resolvedRate)
    : null;
  const overrideActive = Boolean(payload?.isOverrideActive ?? payload?.isManualOverride);

  return {
    available: payload?.available !== undefined ? Boolean(payload.available) : numericRate !== null,
    baseCurrency: payload?.baseCurrency || 'USD',
    targetCurrency: payload?.targetCurrency || 'INR',
    rate: numericRate,
    exchangeRate: numericRate,
    effectiveSource: payload?.effectiveSource || payload?.source || 'unavailable',
    effectiveDate: payload?.effectiveDate || (payload?.providerUpdatedAt ? String(payload.providerUpdatedAt).split('T')[0] : ''),
    isManualOverride: overrideActive,
    isOverrideActive: overrideActive,
    source: payload?.effectiveSource || payload?.source || 'unavailable',
    provider: payload?.provider || 'exchangerate-api',
    providerRate: payload?.providerRate ?? null,
    providerUpdatedAt: payload?.providerUpdatedAt ?? null,
    fetchedAt: payload?.fetchedAt ?? null,
    nextUpdateAt: payload?.nextUpdateAt ?? null,
    status: payload?.status || (numericRate ? 'ok' : 'unavailable'),
    providerStatus: payload?.providerStatus,
    stale: Boolean(payload?.stale),
    overrideReason: payload?.overrideReason ?? payload?.notes ?? null,
    overrideExpiresAt: payload?.overrideExpiresAt ?? null,
    lastError: payload?.lastError ?? null,
    lastAttemptAt: payload?.lastAttemptAt ?? null,
    updatedBy: payload?.updatedBy ?? null,
    notes: payload?.overrideReason ?? payload?.notes ?? null,
    updatedAt: payload?.fetchedAt || payload?.updatedAt
  };
}

const INITIAL_UNLOADED_STATE: ExchangeRateInfo = {
  available: false,
  baseCurrency: 'USD',
  targetCurrency: 'INR',
  rate: null,
  exchangeRate: null,
  effectiveSource: 'unavailable',
  isManualOverride: false,
  isOverrideActive: false,
  source: 'unavailable',
  status: 'unavailable'
};

export function useExchangeRate() {
  const [rateInfo, setRateInfo] = useState<ExchangeRateInfo>(INITIAL_UNLOADED_STATE);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<boolean>(false);

  const authHeaders = (): Record<string, string> => {
    const token = getAuthToken();
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
  };

  const fetchRate = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      let res = await fetch(`${baseUrl}/api/currency/rate`, {
        headers: authHeaders()
      });

      if (res.status === 404) {
        res = await fetch(`${baseUrl}/api/system/exchange-rate`, {
          headers: authHeaders()
        });
      }

      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        const normalized = normalizeRateInfo(json.data);
        setRateInfo(normalized);
        setUnavailable(!normalized.available || normalized.rate === null);
      } else {
        setRateInfo(normalizeRateInfo({ ...(json.data || {}), available: false }));
        setUnavailable(true);
        setError(json.message || 'USD/INR exchange rate is currently unavailable.');
      }
    } catch (err: any) {
      setUnavailable(true);
      setError(err?.message || 'Unable to fetch central exchange rate.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRate();
  }, [fetchRate]);

  const refreshRate = async (): Promise<ExchangeRateInfo> => {
    setLoading(true);
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/admin/currency/refresh`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({})
      });
      const json = await res.json().catch(() => ({}));
      if (json.data) {
        const normalized = normalizeRateInfo(json.data);
        setRateInfo(normalized);
        setUnavailable(!normalized.available || normalized.rate === null);
      }
      if (!res.ok || !json.success) {
        const msg = json.message || 'Failed to refresh exchange rate from provider.';
        setError(msg);
        throw new Error(msg);
      }
      return normalizeRateInfo(json.data);
    } finally {
      setLoading(false);
    }
  };

  const setOverride = async (rate: number, reason: string, expiresAt?: string): Promise<ExchangeRateInfo> => {
    setLoading(true);
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const effectiveExpiresAt = expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const res = await fetch(`${baseUrl}/api/admin/currency/override`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          rate,
          reason,
          notes: reason,
          expiresAt: effectiveExpiresAt
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.message || 'Failed to set exchange rate override.';
        setError(msg);
        throw new Error(msg);
      }
      const normalized = normalizeRateInfo(json.data);
      setRateInfo(normalized);
      setUnavailable(false);
      return normalized;
    } finally {
      setLoading(false);
    }
  };

  const resetOverride = async (reason?: string): Promise<ExchangeRateInfo> => {
    setLoading(true);
    setError(null);
    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/admin/currency/override`, {
        method: 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({ reason: reason || 'Cleared override via configuration panel' })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.message || 'Failed to clear exchange rate override.';
        setError(msg);
        throw new Error(msg);
      }
      const normalized = normalizeRateInfo(json.data);
      setRateInfo(normalized);
      setUnavailable(!normalized.available || normalized.rate === null);
      return normalized;
    } finally {
      setLoading(false);
    }
  };

  const getHistory = async (
    page = 1,
    limit = 15,
    sourceType = 'all'
  ): Promise<{ rows: CurrencyHistoryEntry[]; total: number; page: number; totalPages: number }> => {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(
      `${baseUrl}/api/admin/currency/history?page=${page}&limit=${limit}&sourceType=${encodeURIComponent(sourceType)}`,
      { headers: authHeaders() }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Failed to fetch currency history.');
    }
    return json.data;
  };

  return {
    rateInfo,
    rate: rateInfo.rate,
    loading,
    error,
    unavailable,
    setOverride,
    resetOverride,
    refreshRate,
    getHistory,
    refetch: fetchRate
  };
}
