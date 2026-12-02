'use strict';

/**
 * Decimal-Safe Financial & Currency Conversion Utilities
 * CHRIST (Deemed to be University) — IQAC Platform
 *
 * Uses scaled BigInt integer arithmetic (scale = 6 -> 10^6 micro-units)
 * so USD/INR multiplications, divisions, and conversions never accumulate
 * IEEE-754 binary floating-point representation errors.
 */

const DEFAULT_SCALE = 6;
const SCALE_POW = 10n ** BigInt(DEFAULT_SCALE);

/**
 * Parses a decimal string or finite number into a scaled BigInt with exact precision.
 * Supports up to `scale` decimal digits without floating-point inaccuracy.
 */
function parseDecimalToScaledBigInt(value, scale = DEFAULT_SCALE) {
  if (value === null || value === undefined || value === '') {
    throw new Error('Numeric value is required');
  }
  const str = typeof value === 'number'
    ? (Number.isFinite(value) ? value.toFixed(scale) : '')
    : String(value).trim();

  if (!str || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(str)) {
    throw new Error(`Invalid decimal value: "${value}"`);
  }

  const negative = str.startsWith('-');
  const unsigned = str.replace(/^[+-]/, '');
  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');
  const intPart = intPartRaw || '0';

  const paddedFrac = fracPartRaw.padEnd(scale + 1, '0');
  const keptFrac = paddedFrac.slice(0, scale);
  const nextDigit = Number(paddedFrac.charAt(scale) || '0');

  let scaled = BigInt(intPart) * (10n ** BigInt(scale)) + BigInt(keptFrac || '0');
  if (nextDigit >= 5) {
    scaled += 1n;
  }

  return negative ? -scaled : scaled;
}

/**
 * Divides a positive/signed BigInt numerator by a positive BigInt denominator
 * with standard half-up rounding to an exact integer quotient.
 */
function divideBigIntHalfUp(numerator, denominator) {
  if (denominator <= 0n) {
    throw new Error('Exchange rate denominator must be positive');
  }
  if (numerator === 0n) return 0n;
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

/**
 * Converts a scaled BigInt back into a fixed-decimal string and JS Number.
 */
function scaledBigIntToNumber(scaledValue, scale = DEFAULT_SCALE) {
  const negative = scaledValue < 0n;
  const absVal = negative ? -scaledValue : scaledValue;
  const divisor = 10n ** BigInt(scale);
  const intPart = absVal / divisor;
  const fracPart = absVal % divisor;
  const fracStr = fracPart.toString().padStart(scale, '0');
  const formatted = `${negative ? '-' : ''}${intPart.toString()}${scale > 0 ? '.' + fracStr : ''}`;
  return {
    decimalString: formatted,
    numberValue: Number(formatted)
  };
}

function assertPositiveRate(rate) {
  const rateNum = Number(rate);
  if (!Number.isFinite(rateNum) || rateNum <= 0) {
    throw new Error('Exchange rate must be a finite positive number');
  }
  return parseDecimalToScaledBigInt(rate, DEFAULT_SCALE);
}

/**
 * Converts an amount in USD to INR using exact scaled decimal arithmetic.
 * Formula: INR = USD * (INR per 1 USD rate)
 *
 * @param {number|string} amountUSD
 * @param {number|string} rate - INR per 1 USD
 * @param {number} [decimals=2]
 * @returns {{ amountInr: number, amountInrDecimal: string, amountUsd: number, exchangeRate: number }}
 */
function convertUSDToINR(amountUSD, rate, decimals = 2) {
  const outScale = Math.max(0, Math.min(6, Number.isInteger(decimals) ? decimals : 2));
  const usdScaled = parseDecimalToScaledBigInt(amountUSD, DEFAULT_SCALE);
  const rateScaled = assertPositiveRate(rate);

  // usdScaled (10^6) * rateScaled (10^6) -> factor of 10^12; target factor 10^outScale
  const targetPow = 10n ** BigInt(outScale);
  const denominator = SCALE_POW * SCALE_POW;
  const inrScaled = divideBigIntHalfUp(usdScaled * rateScaled * targetPow, denominator);
  const { decimalString, numberValue } = scaledBigIntToNumber(inrScaled, outScale);

  return {
    amountInr: numberValue,
    amountInrDecimal: decimalString,
    amountUsd: Number(scaledBigIntToNumber(usdScaled, DEFAULT_SCALE).numberValue),
    exchangeRate: Number(rate)
  };
}

/**
 * Converts an amount in INR (Rupees) to USD using exact scaled decimal arithmetic.
 * Formula: USD = INR / (INR per 1 USD rate)
 *
 * @param {number|string} amountINR - Amount in INR Rupees
 * @param {number|string} rate - INR per 1 USD
 * @param {number} [decimals=2]
 * @returns {{ amountUsd: number, amountUsdDecimal: string, amountInr: number, exchangeRate: number }}
 */
function convertINRToUSD(amountINR, rate, decimals = 2) {
  const outScale = Math.max(0, Math.min(6, Number.isInteger(decimals) ? decimals : 2));
  const inrScaled = parseDecimalToScaledBigInt(amountINR, DEFAULT_SCALE);
  const rateScaled = assertPositiveRate(rate);

  // (inrScaled / 10^6) / (rateScaled / 10^6) = inrScaled / rateScaled
  const targetPow = 10n ** BigInt(outScale);
  const usdScaled = divideBigIntHalfUp(inrScaled * targetPow, rateScaled);
  const { decimalString, numberValue } = scaledBigIntToNumber(usdScaled, outScale);

  return {
    amountUsd: numberValue,
    amountUsdDecimal: decimalString,
    amountInr: Number(scaledBigIntToNumber(inrScaled, DEFAULT_SCALE).numberValue),
    exchangeRate: Number(rate)
  };
}

/**
 * Converts an amount in INR Lakhs (1 Lakh = 100,000 INR) to USD.
 */
function convertINRLakhsToUSD(amountInLakhs, rate, decimals = 2) {
  const lakhsScaled = parseDecimalToScaledBigInt(amountInLakhs, DEFAULT_SCALE);
  const rupeesScaled = lakhsScaled * 100000n;
  const { decimalString } = scaledBigIntToNumber(rupeesScaled, DEFAULT_SCALE);
  return convertINRToUSD(decimalString, rate, decimals);
}

/**
 * Formats an amount in either INR or USD using standard locale conventions.
 */
function formatCurrency(amount, currency = 'INR', options = {}) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return currency === 'USD' ? '$ 0' : '₹ 0';
  }
  const code = String(currency || 'INR').toUpperCase();
  const compact = Boolean(options.compact);

  if (code === 'USD') {
    if (compact) {
      if (Math.abs(num) >= 1_000_000) {
        return `$ ${(num / 1_000_000).toFixed(2)}M`;
      }
      if (Math.abs(num) >= 10_000) {
        return `$ ${(num / 1_000).toFixed(1)}K`;
      }
      if (Math.abs(num) >= 1_000) {
        return `$ ${(num / 1_000).toFixed(2)}K`;
      }
      return `$ ${Math.round(num).toLocaleString('en-US')}`;
    }
    const maxDecimals = Number.isInteger(options.maximumFractionDigits) ? options.maximumFractionDigits : 2;
    const minDecimals = Number.isInteger(options.minimumFractionDigits) ? options.minimumFractionDigits : maxDecimals;
    return `$${num.toLocaleString('en-US', { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals })}`;
  }

  // Primary INR formatting
  const maxDecimals = Number.isInteger(options.maximumFractionDigits) ? options.maximumFractionDigits : 2;
  const minDecimals = Number.isInteger(options.minimumFractionDigits) ? options.minimumFractionDigits : 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: minDecimals, maximumFractionDigits: maxDecimals })}`;
}

module.exports = {
  DEFAULT_SCALE,
  parseDecimalToScaledBigInt,
  divideBigIntHalfUp,
  convertUSDToINR,
  convertINRToUSD,
  convertINRLakhsToUSD,
  formatCurrency
};
