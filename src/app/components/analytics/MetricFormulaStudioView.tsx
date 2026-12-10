import React, { useState } from 'react';
import {
  Calculator,
  Plus,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Play,
  RotateCcw,
  Save,
  Database
} from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';

interface CustomMetricItem {
  id: string;
  name: string;
  code?: string;
  description?: string;
  formula: string;
  domain: string;
  unit?: string;
  format?: string;
  isSystem?: boolean;
}

interface MetricFormulaStudioViewProps {
  customMetrics?: CustomMetricItem[];
  onRefreshMetrics?: () => void;
}

const AVAILABLE_TOKENS = [
  { token: 'total_publications', label: 'Total Publications (papers)', domain: 'Research' },
  { token: 'total_citations', label: 'Approved Citations (count)', domain: 'Research' },
  { token: 'total_faculty', label: 'Total Teaching Faculty (count)', domain: 'Faculty' },
  { token: 'total_students', label: 'Total Enrolled Students (count)', domain: 'Students' },
  { token: 'placed_students', label: 'Distinct Placed Students (count)', domain: 'Placements' },
  { token: 'eligible_students', label: 'Eligible Graduating Students (count)', domain: 'Placements' },
  { token: 'sponsored_grants_lakhs', label: 'Extramural Grants (₹ Lakhs)', domain: 'Research' },
  { token: 'consultancy_inflow_lakhs', label: 'Consultancy Inflow (₹ Lakhs)', domain: 'Research' },
  { token: 'patents_granted', label: 'Patents Granted (count)', domain: 'Research' }
];

const OPERATORS = [
  { op: '+', name: 'Addition (+)' },
  { op: '-', name: 'Subtraction (-)' },
  { op: '*', name: 'Multiplication (*)' },
  { op: '/', name: 'Division (/)' },
  { op: '(', name: 'Open parenthesis (()' },
  { op: ')', name: 'Close parenthesis ())' }
] as const;

export function MetricFormulaStudioView({
  customMetrics = [],
  onRefreshMetrics
}: MetricFormulaStudioViewProps) {
  const [metricName, setMetricName] = useState('');
  const [domain, setDomain] = useState('Research');
  const [unit, setUnit] = useState('units');
  const [format, setFormat] = useState('ratio');
  const [formula, setFormula] = useState('');
  const [description, setDescription] = useState('');
  const [validationResult, setValidationResult] = useState<{ isValid: boolean; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Pre-configured default system metrics
  const defaultSystemMetrics: CustomMetricItem[] = [
    {
      id: 'sys-1',
      name: 'Publications per Faculty Member',
      code: 'PUBS_PER_FACULTY',
      description: 'Average research papers per full-time faculty member',
      formula: 'total_publications / total_faculty',
      domain: 'Research',
      unit: 'papers/faculty',
      format: 'ratio',
      isSystem: true
    },
    {
      id: 'sys-2',
      name: 'Student-to-Faculty Ratio (SFR)',
      code: 'SFR_RATIO',
      description: 'Number of enrolled students per full-time teaching faculty member',
      formula: 'total_students / total_faculty',
      domain: 'Academic',
      unit: ':1',
      format: 'ratio',
      isSystem: true
    },
    {
      id: 'sys-3',
      name: 'Consultancy Inflow per Faculty',
      code: 'CONSULTANCY_PER_FACULTY',
      description: 'Total consultancy earnings generated per teaching faculty (in INR Lakhs)',
      formula: 'consultancy_inflow_lakhs / total_faculty',
      domain: 'Research',
      unit: 'Lakhs/faculty',
      format: 'currency',
      isSystem: true
    },
    {
      id: 'sys-4',
      name: 'Verified Placement Percentage',
      code: 'PLACEMENT_PCT',
      description: 'Ratio of distinct placed students over eligible cohort',
      formula: '(placed_students / eligible_students) * 100',
      domain: 'Placements',
      unit: '%',
      format: 'percentage',
      isSystem: true
    }
  ];

  const allMetrics = [
    ...defaultSystemMetrics,
    ...customMetrics.filter((m) => !defaultSystemMetrics.some((s) => s.code === m.code))
  ];

  const handleInsertToken = (tok: string) => {
    setFormula((prev) => (prev ? `${prev} ${tok}` : tok));
  };

  const handleInsertOperator = (op: string) => {
    setFormula((prev) => `${prev} ${op} `);
  };

  const handleClearFormula = () => {
    setFormula('');
    setValidationResult(null);
  };

  const handleValidateFormula = () => {
    if (!formula.trim()) {
      setValidationResult({ isValid: false, message: 'Formula expression cannot be empty.' });
      return;
    }

    // Replace valid tokens with sample numeric test values (avoid 0 for denominators)
    let testExpr = formula.toLowerCase();
    AVAILABLE_TOKENS.forEach((t) => {
      const regex = new RegExp(`\\b${t.token.toLowerCase()}\\b`, 'g');
      testExpr = testExpr.replace(regex, '10');
    });

    // Check for disallowed characters
    if (!/^[0-9\s\+\-\*\/\.\(\)]+$/.test(testExpr)) {
      setValidationResult({
        isValid: false,
        message: 'Invalid syntax: Unknown tokens or disallowed characters detected. Use catalog tokens only.'
      });
      return;
    }

    try {
      const val = Function(`"use strict"; return (${testExpr});`)();
      if (typeof val === 'number' && !isNaN(val) && isFinite(val)) {
        setValidationResult({
          isValid: true,
          message: `Expression valid. Test output with baseline values: ${val.toFixed(2)} ${unit}`
        });
      } else {
        setValidationResult({
          isValid: false,
          message: 'Evaluation failed: Check for division by zero or unbalanced parentheses.'
        });
      }
    } catch (err: any) {
      setValidationResult({
        isValid: false,
        message: `Syntax error: ${err.message}`
      });
    }
  };

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    handleValidateFormula();
    if (!metricName.trim() || !formula.trim()) return;

    setIsSubmitting(true);
    try {
      const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const token =
        localStorage.getItem('token') ||
        (() => {
          try {
            return JSON.parse(localStorage.getItem('iqac_user') || '{}')?.token;
          } catch {
            return null;
          }
        })();

      const res = await fetch(`${API_URL}/api/institutional-analytics/custom-metrics`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          name: metricName.trim(),
          domain,
          unit,
          format,
          formula: formula.trim(),
          description: description.trim()
        })
      });

      if (res.ok) {
        setMetricName('');
        setFormula('');
        setDescription('');
        setValidationResult({ isValid: true, message: 'Custom metric successfully created and registered!' });
        if (onRefreshMetrics) onRefreshMetrics();
      } else {
        const errPayload = await res.json().catch(() => null);
        setValidationResult({
          isValid: false,
          message:
            errPayload?.message ||
            errPayload?.error ||
            `Failed to register custom metric (HTTP ${res.status}).`
        });
      }
    } catch (err: any) {
      console.warn('Failed to save custom metric:', err);
      setValidationResult({
        isValid: false,
        message: err?.message ? `Network error: ${err.message}` : 'Failed to connect to analytics service.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Technical Workspace Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0 mt-0.5">
              <Terminal className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[#201E1E]">
                  Custom Metric &amp; Formula Studio
                </h3>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25"
                >
                  Validated Arithmetic Engine
                </Badge>
                <Badge
                  variant="outline"
                  className="text-xs font-medium bg-[#ECFDF3] text-[#067647] border-[#067647]/25"
                >
                  <Database className="w-3 h-3 mr-1" aria-hidden="true" />
                  Live API Persistence
                </Badge>
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                Author normalized institutional ratios and composite formulas with catalog tokens (<code className="font-mono text-[#201E1E]">+ - * / ( )</code>), syntax verification, and division-by-zero safeguards.
              </p>
            </div>
          </div>

          <span className="text-xs font-mono text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-md">
            Endpoint: POST /custom-metrics
          </span>
        </div>
      </div>

      {/* Main Two-Column Formula Engineering Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Structured Technical Formula Editor */}
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Formula Definition &amp; Validation Editor
              </h4>
            </div>
            <span className="text-xs text-[#475569]">9 System Tokens &bull; 6 Operators</span>
          </div>

          <form onSubmit={handleSaveMetric} className="space-y-5">
            {/* Section 1: Metric Metadata */}
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                  1. Metric Metadata
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="formula-metric-name" className="block text-xs font-semibold text-[#201E1E] mb-1">
                    Metric Display Name *
                  </label>
                  <input
                    id="formula-metric-name"
                    type="text"
                    required
                    value={metricName}
                    onChange={(e) => setMetricName(e.target.value)}
                    placeholder="e.g. Publications per Faculty"
                    className="w-full h-9 text-xs bg-white border border-[#E2E8F0] rounded-lg px-3 text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
                  />
                </div>

                <div>
                  <label htmlFor="formula-domain" className="block text-xs font-semibold text-[#201E1E] mb-1">
                    Institutional Domain *
                  </label>
                  <Select value={domain} onValueChange={setDomain}>
                    <SelectTrigger
                      id="formula-domain"
                      aria-label="Institutional Domain"
                      className="w-full h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                    >
                      <SelectValue placeholder="Domain" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Research">Research &amp; Innovation</SelectItem>
                      <SelectItem value="Faculty">Teaching Faculty</SelectItem>
                      <SelectItem value="Students">Student Analytics</SelectItem>
                      <SelectItem value="Placements">Placements &amp; Internships</SelectItem>
                      <SelectItem value="Diversity">Diversity &amp; Inclusion</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="formula-unit" className="block text-xs font-semibold text-[#201E1E] mb-1">
                    Unit Label
                  </label>
                  <input
                    id="formula-unit"
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="e.g. papers/faculty, %, :1"
                    className="w-full h-9 text-xs bg-white border border-[#E2E8F0] rounded-lg px-3 text-[#201E1E] focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
                  />
                </div>

                <div>
                  <label htmlFor="formula-format" className="block text-xs font-semibold text-[#201E1E] mb-1">
                    Format Type
                  </label>
                  <Select value={format} onValueChange={setFormat}>
                    <SelectTrigger
                      id="formula-format"
                      aria-label="Format Type"
                      className="w-full h-9 text-xs bg-white border border-[#E2E8F0] text-[#201E1E]"
                    >
                      <SelectValue placeholder="Format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ratio">Ratio (e.g. 2.4 : 1)</SelectItem>
                      <SelectItem value="percentage">Percentage (e.g. 78.5%)</SelectItem>
                      <SelectItem value="currency">Currency (INR Lakhs)</SelectItem>
                      <SelectItem value="number">Raw Number</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Section 2: Token Catalog */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#201E1E]">
                  2. Available Database Metric Tokens ({AVAILABLE_TOKENS.length})
                </span>
                <span className="text-xs text-[#475569]">Click token to append at end of expression</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {AVAILABLE_TOKENS.map((t) => (
                  <button
                    key={t.token}
                    type="button"
                    onClick={() => handleInsertToken(t.token)}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#F8FAFC] hover:bg-[#EEF3FB] border border-[#E2E8F0] hover:border-[#2957A4]/40 text-left transition-colors group focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30"
                  >
                    <div className="min-w-0">
                      <span className="block text-xs font-mono font-semibold text-[#2957A4] group-hover:text-[#1E407A] truncate">
                        {t.token}
                      </span>
                      <span className="block text-xs text-[#475569] truncate">{t.label}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 shrink-0 text-[11px] font-medium px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569]">
                      <Plus className="w-2.5 h-2.5 text-[#2957A4]" aria-hidden="true" />
                      {t.domain}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Section 3: Arithmetic Expression Editor & Operators */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="formula-expression" className="text-xs font-semibold text-[#201E1E]">
                  3. Formula Expression *
                </label>
                <div className="flex items-center gap-1.5" role="group" aria-label="Arithmetic Operators">
                  {OPERATORS.map(({ op, name }) => (
                    <button
                      key={op}
                      type="button"
                      aria-label={`Insert ${name}`}
                      onClick={() => handleInsertOperator(op)}
                      className="w-8 h-8 rounded-lg bg-[#F8FAFC] hover:bg-[#EEF3FB] text-[#201E1E] hover:text-[#2957A4] font-mono font-bold text-xs flex items-center justify-center border border-[#E2E8F0] hover:border-[#2957A4]/40 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30"
                    >
                      {op}
                    </button>
                  ))}
                  {formula && (
                    <button
                      type="button"
                      onClick={handleClearFormula}
                      aria-label="Clear formula expression"
                      className="h-8 px-2.5 rounded-lg bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#201E1E] text-xs font-medium inline-flex items-center gap-1 border border-[#E2E8F0] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden focus-within:ring-2 focus-within:ring-[#2957A4]/30 focus-within:border-[#2957A4]">
                <div className="px-3 py-1.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between text-xs text-[#475569]">
                  <span className="font-mono font-semibold text-[#2957A4]">fx = expression</span>
                  <span>Supported: catalog tokens, numbers, + - * / ( )</span>
                </div>
                <textarea
                  id="formula-expression"
                  required
                  rows={3}
                  value={formula}
                  onChange={(e) => setFormula(e.target.value)}
                  placeholder="e.g. total_publications / total_faculty"
                  className="w-full text-xs font-mono bg-[#F8FAFC] p-3 text-[#201E1E] placeholder-[#475569]/70 focus:outline-hidden resize-y"
                />
              </div>

              {/* Expression Preview Strip */}
              <div className="rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#475569]">Expression Preview:</span>
                <code className="text-xs font-mono text-[#2957A4] break-all">
                  {formula.trim() || 'No expression authored yet'}
                </code>
              </div>
            </div>

            {/* Section 4: Validation & Baseline Evaluation Result */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#201E1E]">
                4. Validation State
              </span>
              {validationResult ? (
                <div
                  role="status"
                  className={`p-3 rounded-lg text-xs flex items-start gap-2.5 ${
                    validationResult.isValid
                      ? 'bg-[#ECFDF3] text-[#067647] border border-[#067647]/30'
                      : 'bg-[#FEF2F2] text-[#B42318] border border-[#B42318]/30'
                  }`}
                >
                  {validationResult.isValid ? (
                    <CheckCircle2 className="w-4 h-4 text-[#067647] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#B42318] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span className="leading-relaxed">{validationResult.message}</span>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-[#2957A4] shrink-0" aria-hidden="true" />
                  <span>
                    Click <strong className="text-[#201E1E]">Test Expression</strong> to verify token syntax and check division-by-zero behavior using baseline test value <code className="font-mono">10</code> per token.
                  </span>
                </div>
              )}
            </div>

            {/* Section 5: Action Controls */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
              <Button
                type="button"
                variant="outline"
                onClick={handleValidateFormula}
                className="h-9 px-3.5 text-xs text-[#201E1E] border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white font-semibold"
              >
                <Play className="w-3.5 h-3.5 mr-1.5 text-[#2957A4]" aria-hidden="true" />
                Test Expression
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 text-xs text-white bg-[#2957A4] hover:bg-[#1E407A] font-semibold shadow-xs disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                {isSubmitting ? 'Saving...' : 'Register Custom Metric'}
              </Button>
            </div>
          </form>
        </div>

        {/* Right Column: Predefined & User Custom Metrics Registry */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h4 className="text-sm font-semibold text-[#201E1E]">
                Active Institutional Metric Registry
              </h4>
              <p className="text-xs text-[#475569]">
                Built-in verified formulas alongside saved database custom metrics
              </p>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25 tabular-nums"
            >
              {allMetrics.length} Active Formulas
            </Badge>
          </div>

          <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {allMetrics.map((m, idx) => (
              <div
                key={m.id || idx}
                className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2 hover:border-[#2957A4]/40 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#201E1E]">{m.name}</span>
                  {m.isSystem ? (
                    <Badge
                      variant="outline"
                      className="text-[11px] bg-[#EEF3FB] text-[#2957A4] border-[#2957A4]/25 font-medium"
                    >
                      System Verified
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-[11px] bg-[#ECFDF3] text-[#067647] border-[#067647]/25 font-medium"
                    >
                      User Custom (Live DB)
                    </Badge>
                  )}
                </div>
                {m.description && (
                  <p className="text-xs text-[#475569] leading-relaxed">{m.description}</p>
                )}
                <div className="p-2 bg-white rounded-lg border border-[#E2E8F0] font-mono text-[11px] text-[#2957A4] break-all">
                  {m.formula}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#475569] pt-0.5">
                  <span>Domain: <strong className="text-[#201E1E] font-medium">{m.domain}</strong></span>
                  <span>Unit: <strong className="text-[#201E1E] font-medium">{m.unit || '—'}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
