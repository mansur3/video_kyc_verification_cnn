import React, { useState } from 'react';
import { FileSpreadsheet, Plus, ShieldCheck, Upload } from 'lucide-react';
import type { AnalystRole, KycDocument } from '../shared/kycTypes';
import { kycApi } from '../lib/api';

interface IntakeSandboxViewProps {
  actor: string;
  role: AnalystRole;
  onCaseCreated: (applicationId: string) => void;
  onBatchIngested: () => void;
}

const PRESET_SCENARIOS = [
  {
    id: 'clean',
    label: 'Clean Candidate',
    values: {
      submitted_name: 'Kavita Rao',
      submitted_dob: '1991-08-14',
      mobile_last4: '4821',
      channel: 'Web Portal' as const,
      aadhaar_number: '5512-8834-4821',
      aadhaar_name_ocr: 'Kavita Rao',
      aadhaar_dob_ocr: '1991-08-14',
      aadhaar_status: 'Readable' as KycDocument['quality_status'],
      aadhaar_confidence: 0.95,
      pan_number: 'ABCDE1234F',
      pan_name_ocr: 'Kavita Rao',
      pan_dob_ocr: '1991-08-14',
      pan_status: 'Readable' as KycDocument['quality_status'],
      pan_confidence: 0.97,
      address_line_ocr: '18 Indiranagar 100ft Road',
      address_city_ocr: 'Bengaluru',
      address_state_ocr: 'Karnataka',
      address_pin_ocr: '560038',
      address_status: 'Readable' as KycDocument['quality_status'],
      address_confidence: 0.92,
      possible_duplicate_flag: 'No' as const,
    },
  },
  {
    id: 'dob_conflict',
    label: 'High-Risk DOB Conflict',
    values: {
      submitted_name: 'Vikram Menon',
      submitted_dob: '1988-03-21',
      mobile_last4: '7742',
      channel: 'Mobile App' as const,
      aadhaar_number: 'XXXX-XXXX-7742',
      aadhaar_name_ocr: 'Vikram Menon',
      aadhaar_dob_ocr: '1988-03-21',
      aadhaar_status: 'Readable' as KycDocument['quality_status'],
      aadhaar_confidence: 0.94,
      pan_number: 'ZXCVBXXXXK',
      pan_name_ocr: 'Vikram Menon',
      pan_dob_ocr: '1989-03-21',
      pan_status: 'Readable' as KycDocument['quality_status'],
      pan_confidence: 0.96,
      address_line_ocr: '42 Marine Drive',
      address_city_ocr: 'Mumbai',
      address_state_ocr: 'Maharashtra',
      address_pin_ocr: '400020',
      address_status: 'Readable' as KycDocument['quality_status'],
      address_confidence: 0.91,
      possible_duplicate_flag: 'No' as const,
    },
  },
  {
    id: 'blurred',
    label: 'Blurred Low-OCR Aadhaar',
    values: {
      submitted_name: 'Deepa Kulkarni',
      submitted_dob: '1994-11-05',
      mobile_last4: '3309',
      channel: 'Branch Assisted' as const,
      aadhaar_number: 'XXXX-XXXX-3309',
      aadhaar_name_ocr: 'Deepa Kulkarni',
      aadhaar_dob_ocr: '1994-11-05',
      aadhaar_status: 'Blurred / low quality' as KycDocument['quality_status'],
      aadhaar_confidence: 0.48,
      pan_number: 'QWERTXXXXM',
      pan_name_ocr: 'Deepa Kulkarni',
      pan_dob_ocr: '1994-11-05',
      pan_status: 'Readable' as KycDocument['quality_status'],
      pan_confidence: 0.95,
      address_line_ocr: '104 FC Road',
      address_city_ocr: 'Pune',
      address_state_ocr: 'Maharashtra',
      address_pin_ocr: '411004',
      address_status: 'Readable' as KycDocument['quality_status'],
      address_confidence: 0.92,
      possible_duplicate_flag: 'No' as const,
    },
  },
  {
    id: 'pin_mismatch',
    label: 'Address PIN Mismatch',
    values: {
      submitted_name: 'Siddharth Verma',
      submitted_dob: '1985-06-18',
      mobile_last4: '6190',
      channel: 'Web Portal' as const,
      aadhaar_number: 'XXXX-XXXX-6190',
      aadhaar_name_ocr: 'Siddharth Verma',
      aadhaar_dob_ocr: '1985-06-18',
      aadhaar_status: 'Readable' as KycDocument['quality_status'],
      aadhaar_confidence: 0.94,
      pan_number: 'ASDFGXXXXR',
      pan_name_ocr: 'Siddharth Verma',
      pan_dob_ocr: '1985-06-18',
      pan_status: 'Readable' as KycDocument['quality_status'],
      pan_confidence: 0.96,
      address_line_ocr: '88 Connaught Place',
      address_city_ocr: 'Delhi',
      address_state_ocr: 'Delhi',
      address_pin_ocr: '560001',
      address_status: 'Readable' as KycDocument['quality_status'],
      address_confidence: 0.91,
      possible_duplicate_flag: 'No' as const,
    },
  },
];

export const IntakeSandboxView: React.FC<IntakeSandboxViewProps> = ({
  actor,
  role,
  onCaseCreated,
  onBatchIngested,
}) => {
  const [form, setForm] = useState(PRESET_SCENARIOS[0].values);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `REQ-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
  );
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [csvText, setCsvText] = useState('');
  const [csvLoading, setCsvLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await kycApi.createApplication(
        {
          ...form,
          idempotency_key: idempotencyKey.trim() || undefined,
        },
        { actor, role },
      );
      setMessage({
        type: 'success',
        text: res.idempotent_replay
          ? `Idempotency check prevented duplicate creation: returned existing case ${res.application_id}.`
          : `Application ${res.application_id} ingested, identifiers masked server-side, and routed as ${res.status}.`,
      });
      onBatchIngested();
      if (!res.idempotent_replay) {
        setTimeout(() => onCaseCreated(res.application_id), 650);
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit application',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleCsvIngest = async () => {
    if (!csvText.trim()) return;
    setCsvLoading(true);
    setMessage(null);
    try {
      const res = await kycApi.ingestCsv(csvText, { actor, role });
      setMessage({
        type: 'success',
        text: `Ingested ${res.ingested} synthetic row(s) through the deterministic rules engine (${res.application_ids.slice(0, 4).join(', ')}${res.application_ids.length > 4 ? '...' : ''}).`,
      });
      setCsvText('');
      onBatchIngested();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'CSV batch ingestion failed',
      });
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Application Intake &amp; OCR Sandbox
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Submit fictional test applications to exercise server-side masking, idempotency protection, normalisation, and deterministic rules. Never enter real Aadhaar or PAN numbers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_SCENARIOS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setForm(preset.values);
                  setIdempotencyKey(
                    `REQ-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
                  );
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {message && (
          <div
            role="status"
            className={`mt-4 px-3.5 py-2.5 rounded-md text-xs font-medium border ${
              message.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-6 text-xs">
          {/* Customer Submitted Metadata */}
          <div>
            <h2 className="text-xs font-semibold text-slate-900 mb-3">
              1. Customer Submitted Application Form &amp; Idempotency Key
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Full Name (Fictional)</label>
                <input
                  type="text"
                  required
                  value={form.submitted_name}
                  onChange={(e) => setForm({ ...form, submitted_name: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">DOB (YYYY-MM-DD)</label>
                <input
                  type="text"
                  required
                  value={form.submitted_dob}
                  onChange={(e) => setForm({ ...form, submitted_dob: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Mobile Last 4</label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={form.mobile_last4}
                  onChange={(e) => setForm({ ...form, mobile_last4: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Channel</label>
                <select
                  value={form.channel}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      channel: e.target.value as 'Web Portal' | 'Mobile App' | 'Branch Assisted',
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
                >
                  <option value="Web Portal">Web Portal</option>
                  <option value="Mobile App">Mobile App</option>
                  <option value="Branch Assisted">Branch Assisted</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">
                  Idempotency Key (Retry Test)
                </label>
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {/* 3-Document Simulated OCR Inputs */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-4 border-t border-slate-200">
            {/* Aadhaar */}
            <div className="space-y-2.5">
              <div className="font-semibold text-slate-900">2. Identity Proof (Aadhaar OCR)</div>
              <div>
                <label className="block text-slate-600 mb-1">
                  Synthetic Number (Auto-masked on server)
                </label>
                <input
                  type="text"
                  value={form.aadhaar_number}
                  onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Extracted Name</label>
                  <input
                    type="text"
                    value={form.aadhaar_name_ocr}
                    onChange={(e) => setForm({ ...form, aadhaar_name_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Extracted DOB</label>
                  <input
                    type="text"
                    value={form.aadhaar_dob_ocr}
                    onChange={(e) => setForm({ ...form, aadhaar_dob_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Readability</label>
                  <select
                    value={form.aadhaar_status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        aadhaar_status: e.target.value as KycDocument['quality_status'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    <option value="Readable">Readable</option>
                    <option value="Blurred / low quality">Blurred / low quality</option>
                    <option value="Unreadable">Unreadable</option>
                    <option value="Missing">Missing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Confidence ({form.aadhaar_confidence.toFixed(2)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={form.aadhaar_confidence}
                    onChange={(e) =>
                      setForm({ ...form, aadhaar_confidence: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* PAN */}
            <div className="space-y-2.5">
              <div className="font-semibold text-slate-900">3. Tax ID (PAN OCR)</div>
              <div>
                <label className="block text-slate-600 mb-1">
                  Synthetic PAN (Auto-masked on server)
                </label>
                <input
                  type="text"
                  value={form.pan_number}
                  onChange={(e) => setForm({ ...form, pan_number: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Extracted Name</label>
                  <input
                    type="text"
                    value={form.pan_name_ocr}
                    onChange={(e) => setForm({ ...form, pan_name_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Extracted DOB</label>
                  <input
                    type="text"
                    value={form.pan_dob_ocr}
                    onChange={(e) => setForm({ ...form, pan_dob_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Readability</label>
                  <select
                    value={form.pan_status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        pan_status: e.target.value as KycDocument['quality_status'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    <option value="Readable">Readable</option>
                    <option value="Blurred / low quality">Blurred / low quality</option>
                    <option value="Unreadable">Unreadable</option>
                    <option value="Missing">Missing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Confidence ({form.pan_confidence.toFixed(2)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={form.pan_confidence}
                    onChange={(e) =>
                      setForm({ ...form, pan_confidence: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Address Proof */}
            <div className="space-y-2.5">
              <div className="font-semibold text-slate-900">4. Address Proof OCR</div>
              <div>
                <label className="block text-slate-600 mb-1">Street Line</label>
                <input
                  type="text"
                  value={form.address_line_ocr}
                  onChange={(e) => setForm({ ...form, address_line_ocr: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">City</label>
                  <input
                    type="text"
                    value={form.address_city_ocr}
                    onChange={(e) => setForm({ ...form, address_city_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">State</label>
                  <input
                    type="text"
                    value={form.address_state_ocr}
                    onChange={(e) => setForm({ ...form, address_state_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={form.address_pin_ocr}
                    onChange={(e) => setForm({ ...form, address_pin_ocr: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Readability</label>
                  <select
                    value={form.address_status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        address_status: e.target.value as KycDocument['quality_status'],
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-900"
                  >
                    <option value="Readable">Readable</option>
                    <option value="Blurred / low quality">Blurred / low quality</option>
                    <option value="Unreadable">Unreadable</option>
                    <option value="Missing">Missing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">
                    Confidence ({form.address_confidence.toFixed(2)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={form.address_confidence}
                    onChange={(e) =>
                      setForm({ ...form, address_confidence: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono text-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1.5 text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>
                Any 12-digit Aadhaar or 10-character PAN entered above is masked server-side before storage. Submit twice with the same Idempotency Key to verify duplicate replay protection.
              </span>
            </div>
            <button
              type="submit"
              disabled={submitting || role === 'Compliance Auditor'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Processing...' : 'Ingest & Run Deterministic Rules'}
            </button>
          </div>
        </form>
      </div>

      {/* Batch CSV Ingestion Panel */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-slate-500" />
              Batch Synthetic CSV Upload
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload a CSV matching the supplied <code className="font-mono">synthetic_kyc_applications.csv</code> schema to batch-evaluate records through <code className="font-mono">POST /api/kyc/batch/csv</code>.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            Choose CSV File
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
          </label>
        </div>

        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="Or paste synthetic CSV rows with header line here..."
          className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white"
        />

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!csvText.trim() || csvLoading || role === 'Compliance Auditor'}
            onClick={handleCsvIngest}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors disabled:opacity-40"
          >
            {csvLoading ? 'Ingesting Batch...' : 'Ingest CSV Batch'}
          </button>
        </div>
      </section>
    </div>
  );
};
