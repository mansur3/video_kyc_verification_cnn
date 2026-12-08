import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  PlayCircle,
  Search,
} from 'lucide-react';
import type {
  KycApplication,
  OperationalMetrics,
  RuleId,
} from '../shared/kycTypes';

interface CaseQueueViewProps {
  applications: KycApplication[];
  metrics: OperationalMetrics | null;
  loading: boolean;
  search: string;
  outcomeFilter: string;
  riskFilter: string;
  ruleFilter: string;
  onSearchChange: (v: string) => void;
  onOutcomeChange: (v: string) => void;
  onRiskChange: (v: string) => void;
  onRuleChange: (v: string) => void;
  onSelectCase: (id: string) => void;
  onOpenNewIntake: () => void;
}

const DEMO_WALKTHROUGH_CASES = [
  {
    id: 'KYC20260008',
    title: 'Clean Auto-Pass Candidate',
    detail: 'All 3 docs readable & consistent · PASS-001',
  },
  {
    id: 'KYC20260001',
    title: 'Name Mismatch Exception',
    detail: 'Rahul Das vs Rahul Dutta on PAN · MATCH-001',
  },
  {
    id: 'KYC20260002',
    title: 'Blurred / Low OCR Safety',
    detail: 'Aadhaar OCR 0.44 < 0.75 threshold · OCR-001',
  },
  {
    id: 'KYC20260003',
    title: 'High-Priority DOB Conflict',
    detail: '1999-02-13 vs 2000-02-13 on PAN · MATCH-002',
  },
  {
    id: 'KYC20260005',
    title: 'Potential Duplicate Investigation',
    detail: 'Routed to investigation, never auto-rejected · DUP-001',
  },
];

export function formatWorkflowOutcome(outcome: KycApplication['workflow_outcome']) {
  switch (outcome) {
    case 'ready_for_analyst_confirmation':
      return {
        label: 'Ready for confirmation',
        textClass: 'text-emerald-700',
        Icon: CheckCircle2,
      };
    case 'request_document':
      return {
        label: 'Request document',
        textClass: 'text-amber-700',
        Icon: FileWarning,
      };
    case 'manual_investigation':
      return {
        label: 'Manual investigation',
        textClass: 'text-red-700',
        Icon: AlertTriangle,
      };
  }
}

export function formatReviewStatus(status: KycApplication['review_status']): string {
  switch (status) {
    case 'pending_review':
      return 'Pending review';
    case 'approved_next_step':
      return 'Approved for next step';
    case 'recapture_requested':
      return 'Recapture requested';
    case 'escalated_investigation':
      return 'Escalated';
  }
}

export const CaseQueueView: React.FC<CaseQueueViewProps> = ({
  applications,
  metrics,
  loading,
  search,
  outcomeFilter,
  riskFilter,
  ruleFilter,
  onSearchChange,
  onOutcomeChange,
  onRiskChange,
  onRuleChange,
  onSelectCase,
  onOpenNewIntake,
}) => {
  const ruleOptions: Array<{ value: string; label: string }> = useMemo(
    () => [
      { value: 'all', label: 'All rules' },
      { value: 'PASS-001', label: 'PASS-001 · Clean' },
      { value: 'DOC-001', label: 'DOC-001 · Missing Doc' },
      { value: 'IMG-001', label: 'IMG-001 · Unreadable' },
      { value: 'OCR-001', label: 'OCR-001 · Low OCR' },
      { value: 'MATCH-001', label: 'MATCH-001 · Name Mismatch' },
      { value: 'MATCH-002', label: 'MATCH-002 · DOB Conflict' },
      { value: 'ADDR-001', label: 'ADDR-001 · PIN Inconsistency' },
      { value: 'DUP-001', label: 'DUP-001 · Duplicate' },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      {/* Operational KPI Strip — Clean single-elevation flat grid with hairline vertical dividers */}
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs font-medium text-slate-500">Total Cases Loaded</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {metrics ? metrics.total_applications : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {metrics ? `${metrics.by_review_status.pending_review} pending review` : 'Loading queue'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-slate-500">Ready for Confirmation</div>
            <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {metrics ? metrics.by_outcome.ready_for_analyst_confirmation : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics ? `${metrics.first_time_right_rate}% first-time-right` : '—'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-slate-500">Request Document</div>
            <div className="mt-1 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
              {metrics ? metrics.by_outcome.request_document : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500">Missing, blurred, or unreadable</div>
          </div>

          <div className="p-4">
            <div className="text-xs font-medium text-slate-500">Manual Investigation</div>
            <div className="mt-1 text-2xl font-semibold text-red-700 font-mono tabular-nums">
              {metrics ? metrics.by_outcome.manual_investigation : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics ? `${metrics.by_risk.High} high-priority conflicts` : '—'}
            </div>
          </div>

          <div className="p-4 col-span-2 lg:col-span-1">
            <div className="text-xs font-medium text-slate-500">Low-Confidence Safety</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {metrics ? `${metrics.low_confidence_routed_rate}%` : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics ? `Prefill ${metrics.auto_prefill_field_rate}% · ${metrics.rule_version}` : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Guided 5-Minute Client Demo Walkthrough Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Client Demo Storyline — 1 Clean Case &amp; 4 Key Exceptions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any curated synthetic case below to inspect side-by-side OCR evidence, deterministic rule output, and analyst actions.
            </p>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Fictional data only · Human sign-off required
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-3">
          {DEMO_WALKTHROUGH_CASES.map((demo) => (
            <button
              key={demo.id}
              type="button"
              onClick={() => onSelectCase(demo.id)}
              className="group text-left p-3 rounded-md border border-slate-200 hover:border-blue-600 hover:bg-blue-50/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-medium text-blue-700 tabular-nums">
                  {demo.id}
                </span>
                <PlayCircle className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0" />
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-900 leading-snug">
                {demo.title}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                {demo.detail}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Queue Filters & High-Density Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Interactive Segmented Workflow Filter */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {[
              { id: 'all', label: 'All Cases' },
              { id: 'manual_investigation', label: 'Manual Investigation' },
              { id: 'request_document', label: 'Request Document' },
              { id: 'ready_for_analyst_confirmation', label: 'Ready to Confirm' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onOutcomeChange(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  outcomeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search, Risk & Rule Selectors */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search ID, name, rule..."
                aria-label="Search applications"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 w-52"
              />
            </div>

            <select
              aria-label="Filter by risk priority"
              value={riskFilter}
              onChange={(e) => onRiskChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
            >
              <option value="all">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>

            <select
              aria-label="Filter by rule code"
              value={ruleFilter}
              onChange={(e) => onRuleChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-blue-600"
            >
              {ruleOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* High-Density Operations Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Application ID</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Applicant</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Workflow Outcome</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Primary Rule</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Priority</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Recommended Next Action</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Analyst Status</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx} className="h-11">
                    <td colSpan={8} className="px-4 py-2.5">
                      <div className="h-4 bg-slate-100 rounded w-full animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      No KYC applications match the active filters
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Adjust your search criteria or submit a new synthetic test application.
                    </p>
                    <div className="mt-4 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSearchChange('');
                          onOutcomeChange('all');
                          onRiskChange('all');
                          onRuleChange('all');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                      >
                        Reset Filters
                      </button>
                      <button
                        type="button"
                        onClick={onOpenNewIntake}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800"
                      >
                        Submit Application
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                applications.map((app) => {
                  const outcome = formatWorkflowOutcome(app.workflow_outcome);
                  const OutcomeIcon = outcome.Icon;
                  const riskColor =
                    app.risk_level === 'High'
                      ? 'text-red-700 font-semibold'
                      : app.risk_level === 'Medium'
                        ? 'text-amber-700 font-medium'
                        : 'text-emerald-700 font-medium';

                  return (
                    <tr
                      key={app.application_id}
                      onClick={() => onSelectCase(app.application_id)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-900 font-medium tabular-nums whitespace-nowrap">
                        {app.application_id}
                        <span className="block text-[11px] font-sans font-normal text-slate-400">
                          {app.application_date} · {app.channel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">{app.submitted_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          DOB {app.submitted_dob} · ••{app.mobile_last4}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${outcome.textClass}`}
                        >
                          <OutcomeIcon className="w-3.5 h-3.5 shrink-0" />
                          {outcome.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {app.primary_reason_code}
                        {app.reason_codes.length > 1 && (
                          <span className="text-slate-400 ml-1">
                            +{app.reason_codes.length - 1}
                          </span>
                        )}
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${riskColor}`}>
                        {app.risk_level}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate">
                        {app.recommended_next_action}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {formatReviewStatus(app.review_status)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCase(app.application_id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                        >
                          Inspect
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Quiet Table Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Showing {applications.length} application{applications.length === 1 ? '' : 's'}
          </span>
          <span>Sorted by risk priority (High → Medium → Low)</span>
        </div>
      </section>
    </div>
  );
};
