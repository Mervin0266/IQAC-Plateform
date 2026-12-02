'use strict';

/**
 * ExchangeRate-API Provider Client
 * Server-side integration calling GET https://v6.exchangerate-api.com/v6/latest/USD
 * using Bearer authentication via process.env.EXCHANGERATE_API_KEY.
 *
 * Security & Reliability:
 * - Never exposes or logs the API key
 * - Validates HTTP status, response contract, base_code, INR rate, and UTC timestamps
 * - Uses bounded retries ONLY for transient failures (network, timeout, HTTP 5xx, 429)
 */

const PROVIDER_ID = 'exchangerate-api';
const PROVIDER_ENDPOINT = 'https://v6.exchangerate-api.com/v6/latest/USD';
const PERMANENT_ERROR_TYPES = new Set([
  'invalid-key',
  'inactive-account',
  'quota-reached',
  'unsupported-code',
  'malformed-request'
]);

class ExchangeRateProviderError extends Error {
  constructor(message, { code = 'PROVIDER_ERROR', statusCode = 502, transient = false, details = null } = {}) {
    super(message);
    this.name = 'ExchangeRateProviderError';
    this.code = code;
    this.statusCode = statusCode;
    this.transient = transient;
    this.details = details;
  }
}

function parseProviderTimestamp(unixSec, utcStr) {
  if (Number.isFinite(unixSec) && unixSec > 0) {
    const dt = new Date(unixSec * 1000);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  if (utcStr && typeof utcStr === 'string') {
    const dt = new Date(utcStr);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class ExchangeRateProvider {
  constructor(options = {}) {
    this.endpoint = options.endpoint || PROVIDER_ENDPOINT;
    this.fetchImpl = options.fetchImpl || global.fetch;
    this.getApiKey = options.getApiKey || (() => process.env.EXCHANGERATE_API_KEY);
    this.timeoutMs = options.timeoutMs || parseInt(process.env.CURRENCY_RATE_FETCH_TIMEOUT_MS, 10) || 8000;
    this.maxRetries = Number.isInteger(options.maxRetries) ? options.maxRetries : 2;
    this.baseRetryDelayMs = Number.isInteger(options.baseRetryDelayMs) ? options.baseRetryDelayMs : 400;
  }

  /**
   * Validates the parsed ExchangeRate-API JSON payload and normalizes it.
   */
  validateResponsePayload(payload, baseCurrency = 'USD', targetCurrency = 'INR') {
    if (!payload || typeof payload !== 'object') {
      throw new ExchangeRateProviderError('ExchangeRate-API returned an empty or invalid JSON payload', {
        code: 'MALFORMED_PROVIDER_RESPONSE',
        transient: false
      });
    }

    if (payload.result !== 'success') {
      const errorType = payload['error-type'] || 'unknown_provider_error';
      const isPermanent = PERMANENT_ERROR_TYPES.has(errorType);
      throw new ExchangeRateProviderError(`ExchangeRate-API rejected request (${errorType})`, {
        code: `PROVIDER_${String(errorType).toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`,
        statusCode: errorType === 'invalid-key' || errorType === 'inactive-account' ? 502 : 422,
        transient: !isPermanent,
        details: { errorType }
      });
    }

    if (String(payload.base_code || '').toUpperCase() !== baseCurrency) {
      throw new ExchangeRateProviderError(
        `ExchangeRate-API base_code mismatch: expected ${baseCurrency}, got ${payload.base_code || 'missing'}`,
        { code: 'INVALID_BASE_CURRENCY', transient: false }
      );
    }

    const rates = payload.conversion_rates;
    if (!rates || typeof rates !== 'object') {
      throw new ExchangeRateProviderError('ExchangeRate-API response missing conversion_rates object', {
        code: 'MISSING_CONVERSION_RATES',
        transient: false
      });
    }

    const rawTargetRate = rates[targetCurrency];
    const numericRate = Number(rawTargetRate);
    if (typeof rawTargetRate !== 'number' && typeof rawTargetRate !== 'string') {
      throw new ExchangeRateProviderError(`ExchangeRate-API missing target currency rate for ${targetCurrency}`, {
        code: 'MISSING_TARGET_RATE',
        transient: false
      });
    }
    if (!Number.isFinite(numericRate) || numericRate <= 0) {
      throw new ExchangeRateProviderError(`Invalid ${baseCurrency}/${targetCurrency} rate returned by provider`, {
        code: 'INVALID_EXCHANGE_RATE',
        transient: false
      });
    }

    const providerUpdatedAt = parseProviderTimestamp(payload.time_last_update_unix, payload.time_last_update_utc);
    const providerNextUpdateAt = parseProviderTimestamp(payload.time_next_update_unix, payload.time_next_update_utc);

    if (!providerUpdatedAt || !providerNextUpdateAt) {
      throw new ExchangeRateProviderError('ExchangeRate-API response missing valid update timestamps', {
        code: 'INVALID_PROVIDER_TIMESTAMPS',
        transient: false
      });
    }

    return {
      baseCurrency,
      targetCurrency,
      exchangeRate: Number(numericRate.toFixed(6)),
      provider: PROVIDER_ID,
      providerUpdatedAt,
      providerNextUpdateAt,
      fetchedAt: new Date(),
      rawPayloadMetadata: {
        result: payload.result,
        base_code: payload.base_code,
        time_last_update_unix: payload.time_last_update_unix ?? null,
        time_last_update_utc: payload.time_last_update_utc ?? null,
        time_next_update_unix: payload.time_next_update_unix ?? null,
        time_next_update_utc: payload.time_next_update_utc ?? null,
        documentation: payload.documentation ?? null,
        terms_of_use: payload.terms_of_use ?? null,
        supportedCurrencyCount: Object.keys(rates).length
      }
    };
  }

  /**
   * Executes a single HTTP request with AbortController timeout and zero secret leakage.
   */
  async _fetchOnce(apiKey, baseCurrency, targetCurrency) {
    if (typeof this.fetchImpl !== 'function') {
      throw new ExchangeRateProviderError('Global fetch implementation unavailable in runtime', {
        code: 'FETCH_UNAVAILABLE',
        statusCode: 500,
        transient: false
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json'
        },
        signal: controller.signal
      });

      let payload = null;
      const textBody = await response.text();
      try {
        payload = textBody ? JSON.parse(textBody) : null;
      } catch (parseErr) {
        throw new ExchangeRateProviderError(`Malformed non-JSON response from ExchangeRate-API (HTTP ${response.status})`, {
          code: 'MALFORMED_PROVIDER_RESPONSE',
          statusCode: 502,
          transient: response.status >= 500
        });
      }

      if (!response.ok) {
        const errorType = payload && payload['error-type'];
        const isTransient = response.status >= 500 || response.status === 429;
        throw new ExchangeRateProviderError(
          `ExchangeRate-API HTTP ${response.status}${errorType ? ` (${errorType})` : ''}`,
          {
            code: errorType
              ? `PROVIDER_${String(errorType).toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`
              : `PROVIDER_HTTP_${response.status}`,
            statusCode: response.status >= 500 ? 502 : response.status,
            transient: isTransient && !PERMANENT_ERROR_TYPES.has(errorType),
            details: { httpStatus: response.status, errorType: errorType || null }
          }
        );
      }

      return this.validateResponsePayload(payload, baseCurrency, targetCurrency);
    } catch (err) {
      if (err instanceof ExchangeRateProviderError) {
        throw err;
      }
      if (err && err.name === 'AbortError') {
        throw new ExchangeRateProviderError(`ExchangeRate-API request timed out after ${this.timeoutMs}ms`, {
          code: 'PROVIDER_TIMEOUT',
          statusCode: 504,
          transient: true
        });
      }
      throw new ExchangeRateProviderError(`Network error contacting ExchangeRate-API: ${err?.message || 'unknown error'}`, {
        code: 'PROVIDER_NETWORK_ERROR',
        statusCode: 502,
        transient: true
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetches latest USD->INR rate with bounded backoff for transient errors.
   */
  async fetchLatestUsdToInrRate() {
    const apiKey = String(this.getApiKey() || '').trim();
    if (!apiKey) {
      throw new ExchangeRateProviderError(
        'EXCHANGERATE_API_KEY is not configured in backend environment variables.',
        {
          code: 'PROVIDER_API_KEY_MISSING',
          statusCode: 503,
          transient: false
        }
      );
    }

    let attempt = 0;
    let lastError = null;
    while (attempt <= this.maxRetries) {
      try {
        return await this._fetchOnce(apiKey, 'USD', 'INR');
      } catch (err) {
        lastError = err;
        if (!err.transient || attempt >= this.maxRetries) {
          throw err;
        }
        const delayMs = this.baseRetryDelayMs * (2 ** attempt);
        attempt += 1;
        await sleep(delayMs);
      }
    }

    throw lastError;
  }
}

module.exports = {
  PROVIDER_ID,
  PROVIDER_ENDPOINT,
  ExchangeRateProvider,
  ExchangeRateProviderError
};
