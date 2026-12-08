import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { EvaluationReport } from '../shared/kycTypes';
import { kycApi } from '../lib/api';

interface EvaluationViewProps {
  onSelectCase: (id: string) => void;
}

export const EvaluationView: React.FC<EvaluationViewProps> = ({ onSelectCase }) => {
  const [split, setSplit] = useState<'all' | 'dev' | 'holdout'>('all');
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    kycApi
      .getEvaluation(split)
      .then((res) => setReport(res))
      .finally(() => setLoading(false));
  }, [split]);

  if (loading || !report) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="h-5 w-56 bg-slate-100 rounded animate-pulse" />
        <div className="h-44 w-full bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  const failures = report.cases.filter((c) => !c.matched_exact);

  return (
    <div className="space-y-6">
      {/* Header & Dev / Holdout Split Control */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Live Expected-vs-Actual Evaluation Suite
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluates all 40 labelled synthetic KYC records against <code className="font-mono">expected_review_outcome</code> under active{' '}
              <span className="font-mono font-medium text-slate-800">{report.rule_version}</span>. Follows Section 13 dev/holdout separation discipline.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All 40 Cases' },
                { id: 'dev', label: 'Dev Set (28)' },
                { id: 'holdout', label: 'Holdout Set (12)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSplit(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  split === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <div className="text-xs text-slate-500">Evaluated Cases</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {report.total_evaluated}
            </div>
            <div className="text-[11px] text-slate-500">Stratified synthetic corpus</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Exception Recall</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              {report.overall_exception_recall}%
            </div>
            <div className="text-[11px] text-slate-500">MVP Target: &gt;= 95%</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Exception Precision / F1</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {report.overall_exception_precision}%
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              F1 Score: {report.overall_f1}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Exact Rule Match</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {report.exact_rule_accuracy}%
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Workflow match: {report.workflow_accuracy}%
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1">
            <div className="text-xs text-slate-500">Low-Confidence Safety</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              {report.low_confidence_safety_rate}%
            </div>
            <div className="text-[11px] text-slate-500">Target: 100% routed safely</div>
          </div>
        </div>
      </div>

      {/* Charts Row: Per-Rule Precision/Recall/F1 + Field Exact-Match & OCR Calibration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Per-Rule Precision, Recall &amp; F1 (%)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Adjust thresholds in Rules &amp; Audit Trail to observe live false-positive / false-negative trade-offs here.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={report.by_rule}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="rule_id"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '6px',
                    border: '1px solid #E2E8F0',
                  }}
                />
                <Bar dataKey="precision" name="Precision %" fill="#1D4ED8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="recall" name="Recall %" fill="#16A34A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Field-Level Exact Match (Clean Synthetic Records)
            </h2>
            <div className="mt-3 divide-y divide-slate-200 text-xs">
              {report.field_exact_match.map((f) => (
                <div key={f.field} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700">{f.field}</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                    {f.matched}/{f.total} ({f.rate}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              OCR Confidence Calibration &amp; Routing
            </h2>
            <div className="mt-3 divide-y divide-slate-200 text-xs">
              {report.confidence_calibration.map((b) => (
                <div key={b.bucket} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700">{b.bucket}</span>
                  <span className="font-mono text-slate-900 tabular-nums whitespace-nowrap">
                    {b.flagged_for_review}/{b.total} routed
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Per-Rule Confusion Metrics Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Rule-Level Confusion Breakdown &amp; Failure Analysis
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {failures.length === 0
              ? 'Zero mismatches against expected labels'
              : `${failures.length} discrepancy row(s) detected`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4">Rule ID</th>
                <th className="py-2.5 px-4">Seeded Scenario</th>
                <th className="py-2.5 px-4 text-right">Expected</th>
                <th className="py-2.5 px-4 text-right">TP</th>
                <th className="py-2.5 px-4 text-right">FP</th>
                <th className="py-2.5 px-4 text-right">FN</th>
                <th className="py-2.5 px-4 text-right">Precision</th>
                <th className="py-2.5 px-4 text-right">Recall</th>
                <th className="py-2.5 px-4 text-right">F1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
              {report.by_rule.map((r) => (
                <tr key={r.rule_id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{r.rule_id}</td>
                  <td className="py-2.5 px-4 font-sans text-slate-700">{r.scenario_label}</td>
                  <td className="py-2.5 px-4 text-right text-slate-700">{r.expected_positive}</td>
                  <td className="py-2.5 px-4 text-right text-emerald-700">{r.true_positive}</td>
                  <td className="py-2.5 px-4 text-right text-amber-700">{r.false_positive}</td>
                  <td className="py-2.5 px-4 text-right text-red-700">{r.false_negative}</td>
                  <td className="py-2.5 px-4 text-right text-slate-900">{r.precision}%</td>
                  <td className="py-2.5 px-4 text-right text-slate-900">{r.recall}%</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-slate-900">{r.f1}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Case-by-Case Expected vs Actual Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Case-by-Case Expected vs. Actual Verification Matrix ({report.cases.length} rows)
          </h2>
        </div>
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="py-2 px-4">Application ID</th>
                <th className="py-2 px-4">Split</th>
                <th className="py-2 px-4">Expected Label (CSV)</th>
                <th className="py-2 px-4">Expected Rule</th>
                <th className="py-2 px-4">Actual Rule(s)</th>
                <th className="py-2 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.cases.map((row) => (
                <tr
                  key={row.application_id}
                  onClick={() => onSelectCase(row.application_id)}
                  className="hover:bg-slate-50 cursor-pointer"
                >
                  <td className="py-2 px-4 font-mono font-medium text-blue-700 tabular-nums whitespace-nowrap">
                    {row.application_id}
                  </td>
                  <td className="py-2 px-4 font-mono text-[11px] text-slate-500 uppercase">
                    {row.dataset_split}
                  </td>
                  <td className="py-2 px-4 text-slate-700">{row.expected_label}</td>
                  <td className="py-2 px-4 font-mono text-slate-800 whitespace-nowrap">
                    {row.expected_rule}
                  </td>
                  <td className="py-2 px-4 font-mono text-slate-800 whitespace-nowrap">
                    {row.actual_reason_codes.join(', ')}
                  </td>
                  <td className="py-2 px-4 whitespace-nowrap">
                    {row.matched_exact ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Match
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                        <XCircle className="w-3.5 h-3.5" />
                        Mismatch
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
