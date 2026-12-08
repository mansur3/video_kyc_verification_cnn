import React, { useEffect, useState } from 'react';
import { ArrowDown, Database, Play } from 'lucide-react';
import type { DataDictionaryEntry } from '../shared/kycTypes';
import { ARCHITECTURE_LAYERS } from '../data/portfolioContent';
import { kycApi } from '../lib/api';

const API_CONTRACT_ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/kyc/metrics',
    purpose: 'Operational KPIs, exception counts by rule, and processing latency summaries',
    livePath: '/api/kyc/metrics',
  },
  {
    method: 'GET',
    path: '/api/kyc/applications?risk=High',
    purpose: 'List and filter applications by workflow outcome, risk priority, rule code, or search',
    livePath: '/api/kyc/applications?risk=High&limit=5',
  },
  {
    method: 'GET',
    path: '/api/kyc/applications/{id}',
    purpose: 'Retrieve application metadata, documents, extracted fields, validations, and audit trail',
    livePath: '/api/kyc/applications/KYC20260003',
  },
  {
    method: 'GET',
    path: '/api/kyc/evaluation?split=holdout',
    purpose: 'Compute live precision, recall, F1, and exact-match accuracy on dev or holdout set',
    livePath: '/api/kyc/evaluation?split=holdout',
  },
  {
    method: 'GET',
    path: '/api/kyc/rules',
    purpose: 'Inspect active configurable deterministic thresholds and rule version',
    livePath: '/api/kyc/rules',
  },
  {
    method: 'GET',
    path: '/api/health',
    purpose: 'Container liveness and readiness probe for Docker, Cloud Run, and Kubernetes',
    livePath: '/api/health',
  },
];

const CORE_DATA_MODEL = [
  {
    entity: 'KycApplication',
    fields:
      'application_id, submitted_name, submitted_dob, mobile_last4, channel, created_at, workflow_outcome, primary_reason_code, risk_level, review_status, rule_version',
  },
  {
    entity: 'KycDocument',
    fields:
      'document_id, application_id, document_type, object_key, file_hash, quality_status, ocr_confidence, mime_type, file_size_bytes, page_count, uploaded_at',
  },
  {
    entity: 'ExtractedField',
    fields:
      'field_id, document_id, field_name, raw_value, normalised_value, corrected_value, confidence, page, bounding_box',
  },
  {
    entity: 'ValidationResult',
    fields:
      'validation_id, application_id, rule_id, outcome, severity, summary, evidence_json, rule_version, created_at',
  },
  {
    entity: 'ReviewTask',
    fields:
      'task_id, application_id, assigned_to, priority, status, reviewer_action, reviewer_notes, updated_at',
  },
  {
    entity: 'AuditEvent',
    fields:
      'event_id, actor, actor_role, action, entity_id, timestamp, correlation_id, before_after_reference',
  },
];

export const ArchitectureApiView: React.FC = () => {
  const [selectedLayerId, setSelectedLayerId] = useState(ARCHITECTURE_LAYERS[0].id);
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState(0);
  const [apiResponse, setApiResponse] = useState<string>('');
  const [apiLatency, setApiLatency] = useState<number | null>(null);
  const [runningApi, setRunningApi] = useState(false);
  const [dictionary, setDictionary] = useState<DataDictionaryEntry[]>([]);

  const selectedLayer =
    ARCHITECTURE_LAYERS.find((l) => l.id === selectedLayerId) ?? ARCHITECTURE_LAYERS[0];

  useEffect(() => {
    kycApi
      .getDataDictionary()
      .then((res) => setDictionary(res.items))
      .catch(() => {});
  }, []);

  const executeLiveRequest = async (idx: number) => {
    const ep = API_CONTRACT_ENDPOINTS[idx];
    setSelectedEndpointIdx(idx);
    setRunningApi(true);
    const t0 = performance.now();
    try {
      const res = await fetch(ep.livePath);
      const data = await res.json();
      setApiLatency(Math.round(performance.now() - t0));
      setApiResponse(JSON.stringify(data, null, 2));
    } catch (err) {
      setApiResponse(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Request failed' },
          null,
          2,
        ),
      );
    } finally {
      setRunningApi(false);
    }
  };

  useEffect(() => {
    executeLiveRequest(0);
  }, []);

  return (
    <div className="space-y-6">
      {/* Interactive System Architecture Diagram */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">
            End-to-End System Architecture &amp; Failure Isolation
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Architecture principle: deterministic code for validation and routing wherever possible. Select any architectural layer below to inspect why it is required, how it scales in production, and its failure fallback.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Vertical Flow Diagram */}
          <div className="lg:col-span-6 space-y-2">
            {ARCHITECTURE_LAYERS.map((layer, index) => {
              const active = layer.id === selectedLayer.id;
              return (
                <React.Fragment key={layer.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {layer.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 truncate max-w-[55%]">
                        {layer.technology.split('·')[0].trim()}
                      </span>
                    </div>
                  </button>
                  {index < ARCHITECTURE_LAYERS.length - 1 && (
                    <div className="flex justify-center">
                      <ArrowDown className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Layer Deep-Dive Inspector */}
          <div className="lg:col-span-6 border border-slate-200 rounded-md p-5 space-y-4 bg-slate-50/50">
            <div>
              <div className="text-xs font-medium text-blue-700">Selected Architecture Layer</div>
              <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                {selectedLayer.name}
              </h2>
              <div className="text-xs font-mono text-slate-600 mt-1">
                {selectedLayer.technology}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">Why It Is Required</div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  {selectedLayer.responsibility}
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Enterprise Production Evolution</div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  {selectedLayer.productionEvolution}
                </p>
              </div>
              <div>
                <div className="font-semibold text-slate-900">Safe Failure Fallback</div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  {selectedLayer.failureFallback}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Interactive API Contract Explorer */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Live REST API Contract Explorer (Section 12)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute real HTTP requests against the running Express KYC backend and inspect live JSON payloads.
            </p>
          </div>
          {apiLatency !== null && (
            <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
              Last response: {apiLatency} ms
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="lg:col-span-5 divide-y divide-slate-200">
            {API_CONTRACT_ENDPOINTS.map((ep, idx) => {
              const active = idx === selectedEndpointIdx;
              return (
                <button
                  key={ep.path}
                  type="button"
                  onClick={() => executeLiveRequest(idx)}
                  className={`w-full text-left p-3.5 transition-colors flex items-start justify-between gap-2 ${
                    active ? 'bg-blue-50/40' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                      <span className="text-blue-700 mr-1.5">{ep.method}</span>
                      {ep.path}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {ep.purpose}
                    </div>
                  </div>
                  <Play className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                </button>
              );
            })}
            <div className="p-3.5 bg-slate-50/60 text-[11px] text-slate-500 space-y-1">
              <div className="font-semibold text-slate-700">Write Endpoints (Tested via UI)</div>
              <div className="font-mono">POST /api/kyc/applications</div>
              <div className="font-mono">POST /api/kyc/applications/:id/documents</div>
              <div className="font-mono">POST /api/kyc/applications/:id/process</div>
              <div className="font-mono">POST /api/kyc/applications/:id/review</div>
              <div className="font-mono">PUT /api/kyc/rules · POST /api/kyc/batch/csv</div>
            </div>
          </div>

          <div className="lg:col-span-7 p-4 bg-slate-900 text-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-400 pb-2 mb-2 border-b border-slate-800 font-mono">
              <span>{API_CONTRACT_ENDPOINTS[selectedEndpointIdx].livePath}</span>
              <span>{runningApi ? 'Executing...' : 'HTTP 200 OK'}</span>
            </div>
            <pre className="text-[11px] font-mono leading-relaxed overflow-auto max-h-96 text-slate-200">
              {apiResponse || '// Select an endpoint to inspect live JSON response'}
            </pre>
          </div>
        </div>
      </section>

      {/* Core 6-Entity Data Model + Supplied CSV Data Dictionary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Core Relational Data Model (Section 11)
            </h2>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {CORE_DATA_MODEL.map((row) => (
              <div key={row.entity} className="p-3.5">
                <div className="font-mono font-semibold text-slate-900">{row.entity}</div>
                <div className="mt-1 font-mono text-[11px] text-slate-600 leading-relaxed">
                  {row.fields}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Supplied Synthetic CSV Data Dictionary ({dictionary.length} definitions)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 px-3.5">Field / Prefix</th>
                  <th className="py-2 px-3.5">Type</th>
                  <th className="py-2 px-3.5">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dictionary.map((d) => (
                  <tr key={d.field_or_prefix}>
                    <td className="py-2 px-3.5 font-mono text-slate-900 whitespace-nowrap">
                      {d.field_or_prefix}
                    </td>
                    <td className="py-2 px-3.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {d.data_type}
                    </td>
                    <td className="py-2 px-3.5 text-slate-600">{d.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
