import React, { useEffect, useState } from 'react';
import { Lock, RefreshCw, Save } from 'lucide-react';
import type { AnalystRole, AuditEvent, RuleConfig } from '../shared/kycTypes';
import { kycApi } from '../lib/api';

interface RulesAndAuditViewProps {
  actor: string;
  role: AnalystRole;
  onConfigUpdated: () => void;
}

export const RulesAndAuditView: React.FC<RulesAndAuditViewProps> = ({
  actor,
  role,
  onConfigUpdated,
}) => {
  const [config, setConfig] = useState<RuleConfig | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, aud] = await Promise.all([
        kycApi.getRuleConfig(),
        kycApi.getAuditLog(120),
      ]);
      setConfig(cfg);
      setAuditEvents(aud.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const canEditRules = role === 'KYC Team Lead' || role === 'Compliance Auditor';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await kycApi.updateRuleConfig(
        {
          ocr_confidence_threshold: config.ocr_confidence_threshold,
          name_similarity_threshold: config.name_similarity_threshold,
          enable_cross_case_duplicate_scan: config.enable_cross_case_duplicate_scan,
          strict_pin_city_validation: config.strict_pin_city_validation,
          simulate_onboarding_api_failure: config.simulate_onboarding_api_failure,
        },
        { actor, role },
      );
      setConfig(updated);
      const aud = await kycApi.getAuditLog(120);
      setAuditEvents(aud.items);
      onConfigUpdated();
      setStatusMsg({
        type: 'success',
        text: `Saved ${updated.rule_version} and deterministically re-evaluated all active applications.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save rule configuration',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <div className="h-5 w-48 bg-slate-100 rounded animate-pulse" />
        <div className="h-28 w-full bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Configurable Deterministic Thresholds */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Configurable Deterministic Rule Thresholds
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Active version <span className="font-mono font-medium text-slate-800">{config.rule_version}</span> · Updated by {config.updated_by}. Threshold edits automatically bump the rule version, append an audit event, and re-run every case.
            </p>
          </div>
          {!canEditRules && (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5" />
              Switch role to Team Lead or Compliance to edit
            </div>
          )}
        </div>

        {statusMsg && (
          <div
            role="status"
            className={`mt-4 px-3.5 py-2.5 rounded-md text-xs font-medium border ${
              statusMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-slate-800">
                  OCR-001 Confidence Threshold
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {config.ocr_confidence_threshold.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.95}
                step={0.01}
                disabled={!canEditRules}
                value={config.ocr_confidence_threshold}
                onChange={(e) =>
                  setConfig({ ...config, ocr_confidence_threshold: Number(e.target.value) })
                }
                className="w-full accent-blue-700"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Any readable document with OCR confidence below this value is routed to recapture/human review rather than trusted.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-slate-800">
                  MATCH-001 Name Similarity Threshold
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {(config.name_similarity_threshold * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.65}
                max={0.99}
                step={0.01}
                disabled={!canEditRules}
                value={config.name_similarity_threshold}
                onChange={(e) =>
                  setConfig({ ...config, name_similarity_threshold: Number(e.target.value) })
                }
                className="w-full accent-blue-700"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Combines normalised Levenshtein and token-sort similarity. Never acts as an automatic rejection rule.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditRules}
                checked={config.enable_cross_case_duplicate_scan}
                onChange={(e) =>
                  setConfig({ ...config, enable_cross_case_duplicate_scan: e.target.checked })
                }
                className="mt-0.5 accent-blue-700"
              />
              <span>
                <span className="block font-medium text-slate-900">
                  DUP-001 Cross-Case Duplicate Screening
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Matches normalised Name + DOB + Mobile last-4 across existing onboarding applications in addition to screening flags.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditRules}
                checked={config.strict_pin_city_validation}
                onChange={(e) =>
                  setConfig({ ...config, strict_pin_city_validation: e.target.checked })
                }
                className="mt-0.5 accent-blue-700"
              />
              <span>
                <span className="block font-medium text-slate-900">
                  ADDR-001 Strict Indian PIN-to-City Prefix Check
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Validates both 6-digit Indian PIN range (100000–899999) and city/state postal zone prefix consistency.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditRules}
                checked={config.simulate_onboarding_api_failure}
                onChange={(e) =>
                  setConfig({ ...config, simulate_onboarding_api_failure: e.target.checked })
                }
                className="mt-0.5 accent-blue-700"
              />
              <span>
                <span className="block font-medium text-slate-900">
                  Simulate Core Banking Onboarding API 503 Outage (Fallback Drill)
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  Tests safe exponential-backoff retry and dead-letter queueing when an analyst approves a case while downstream banking APIs fail.
                </span>
              </span>
            </label>
          </div>

          <div className="lg:col-span-2 pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload
            </button>
            <button
              type="submit"
              disabled={!canEditRules || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Applying & Re-evaluating...' : 'Save Thresholds & Re-evaluate Queue'}
            </button>
          </div>
        </form>
      </section>

      {/* Global Immutable Audit Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Global Immutable AuditEvent Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Append-only trail of bootstraps, rule evaluations, field corrections, threshold changes, and human analyst decisions.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {auditEvents.length} events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Timestamp (UTC)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Event ID / Correlation</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Actor &amp; Role</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Action</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Entity</th>
                <th className="py-2.5 px-4">Before / After Payload (PII-Free)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {auditEvents.map((evt) => (
                <tr key={evt.event_id} className="hover:bg-slate-50/60 align-top">
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {evt.timestamp.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap">
                    <div className="text-slate-900">{evt.event_id}</div>
                    <div className="text-slate-400">{evt.correlation_id}</div>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <div className="font-medium text-slate-900">{evt.actor}</div>
                    <div className="text-[11px] text-slate-500">{evt.actor_role}</div>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-medium text-slate-800 whitespace-nowrap">
                    {evt.action}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-blue-700 whitespace-nowrap">
                    {evt.entity_id}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 max-w-md break-all">
                    {JSON.stringify(evt.before_after_reference)}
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
