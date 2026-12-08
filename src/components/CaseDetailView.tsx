import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  FileWarning,
  RefreshCw,
  Send,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type {
  AnalystRole,
  DocumentType,
  ExtractedField,
  KycApplicationDetail,
  ReviewStatus,
} from '../shared/kycTypes';
import { kycApi } from '../lib/api';
import { formatReviewStatus, formatWorkflowOutcome } from './CaseQueueView';

interface CaseDetailViewProps {
  applicationId: string;
  actor: string;
  role: AnalystRole;
  onBack: () => void;
  onCaseMutated: () => void;
}

export const CaseDetailView: React.FC<CaseDetailViewProps> = ({
  applicationId,
  actor,
  role,
  onBack,
  onCaseMutated,
}) => {
  const [detail, setDetail] = useState<KycApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Inline audited field corrections
  const [editingField, setEditingField] = useState<ExtractedField['field_name'] | null>(
    null,
  );
  const [draftEdits, setDraftEdits] = useState<
    Partial<Record<ExtractedField['field_name'], string>>
  >({});

  // Analyst decision state
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedRecapture, setCopiedRecapture] = useState(false);

  // Quick sandbox document re-upload / replacement
  const [reuploadType, setReuploadType] = useState<DocumentType>('PAN');
  const [reuploadQuality, setReuploadQuality] = useState<
    'Readable' | 'Blurred / low quality' | 'Unreadable'
  >('Readable');
  const [reuploadConf, setReuploadConf] = useState(0.95);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await kycApi.getApplication(applicationId);
      setDetail(data);
      setReviewerNotes(data.review_task?.reviewer_notes || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load application detail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
    setDraftEdits({});
    setEditingField(null);
    setBanner(null);
  }, [applicationId]);

  const handleDecision = async (action: Exclude<ReviewStatus, 'pending_review'>) => {
    if (!detail) return;
    const notes =
      reviewerNotes.trim() ||
      (action === 'approved_next_step'
        ? 'Verified submitted fields against extracted identity and address evidence.'
        : action === 'recapture_requested'
          ? 'Requested clearer or missing supporting document from applicant.'
          : 'Escalated to senior investigation team due to identity/duplicate exception.');

    const field_corrections = Object.entries(draftEdits)
      .filter(([, val]) => Boolean(val && val.trim()))
      .map(([field_name, corrected_value]) => ({
        field_name: field_name as ExtractedField['field_name'],
        corrected_value: corrected_value!.trim(),
      }));

    setSubmitting(true);
    setBanner(null);
    try {
      const res = await kycApi.submitReview(
        detail.application.application_id,
        { action, reviewer_notes: notes, field_corrections },
        { actor, role },
      );
      setDetail(res.detail);
      setDraftEdits({});
      setEditingField(null);
      onCaseMutated();
      setBanner({
        type: 'success',
        text: `Decision recorded (${formatReviewStatus(res.review_status)}) · Audit Event ${res.audit_event_id}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not record analyst decision',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReprocess = async () => {
    if (!detail) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await kycApi.reprocessApplication(detail.application.application_id, {
        actor,
        role,
      });
      setDetail(res.detail);
      onCaseMutated();
      setBanner({
        type: 'success',
        text: `Re-evaluated under ${res.detail.application.rule_version} (Job ${res.job_id}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Re-evaluation failed',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSandboxDocUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setUploadingDoc(true);
    setBanner(null);
    try {
      const res = await kycApi.registerDocument(
        detail.application.application_id,
        {
          document_type: reuploadType,
          filename: `${reuploadType.toLowerCase().replace(/\s+/g, '_')}_recapture.pdf`,
          mime_type: 'application/pdf',
          file_size_bytes: 218400,
          quality_status: reuploadQuality,
          ocr_confidence: reuploadConf,
        },
        { actor, role },
      );
      setDetail(res.detail);
      onCaseMutated();
      setBanner({
        type: 'success',
        text: `Registered ${reuploadType} (${reuploadQuality}, conf ${reuploadConf.toFixed(2)}) and re-ran deterministic rules.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Document registration failed',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const copyRecaptureMessage = async () => {
    if (!detail?.application.applicant_recapture_draft) return;
    try {
      await navigator.clipboard.writeText(detail.application.applicant_recapture_draft);
      setCopiedRecapture(true);
      setTimeout(() => setCopiedRecapture(false), 1800);
    } catch {
      // Ignore clipboard permission errors in sandboxed iframes
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="h-5 w-48 bg-slate-100 rounded animate-pulse" />
        <div className="h-32 w-full bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <p className="text-sm font-semibold text-red-700">{error || 'Case not found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Case Queue
        </button>
      </div>
    );
  }

  const { application, documents, extracted_fields, validations, audit_events } = detail;
  const outcomeMeta = formatWorkflowOutcome(application.workflow_outcome);
  const OutcomeIcon = outcomeMeta.Icon;

  const getField = (name: ExtractedField['field_name']) =>
    extracted_fields.find((f) => f.field_name === name);

  const comparisonRows: Array<{
    label: string;
    submitted: string;
    fieldName: ExtractedField['field_name'];
    documentLabel: string;
  }> = [
    {
      label: 'Customer Name (Aadhaar)',
      submitted: application.submitted_name,
      fieldName: 'aadhaar_name',
      documentLabel: 'Aadhaar OCR',
    },
    {
      label: 'Customer Name (PAN)',
      submitted: application.submitted_name,
      fieldName: 'pan_name',
      documentLabel: 'PAN OCR',
    },
    {
      label: 'Date of Birth (Aadhaar)',
      submitted: application.submitted_dob,
      fieldName: 'aadhaar_dob',
      documentLabel: 'Aadhaar OCR',
    },
    {
      label: 'Date of Birth (PAN)',
      submitted: application.submitted_dob,
      fieldName: 'pan_dob',
      documentLabel: 'PAN OCR',
    },
    {
      label: 'Masked Aadhaar Number',
      submitted: '—',
      fieldName: 'aadhaar_number_masked',
      documentLabel: 'Aadhaar OCR',
    },
    {
      label: 'Masked PAN Number',
      submitted: '—',
      fieldName: 'pan_number_masked',
      documentLabel: 'PAN OCR',
    },
    {
      label: 'Address Street Line',
      submitted: '—',
      fieldName: 'address_line',
      documentLabel: 'Address Proof',
    },
    {
      label: 'Address City',
      submitted: '—',
      fieldName: 'address_city',
      documentLabel: 'Address Proof',
    },
    {
      label: 'Address State',
      submitted: '—',
      fieldName: 'address_state',
      documentLabel: 'Address Proof',
    },
    {
      label: 'Address PIN Code',
      submitted: '—',
      fieldName: 'address_pin',
      documentLabel: 'Address Proof',
    },
  ];

  const pendingCorrectionsCount = Object.values(draftEdits).filter((v) =>
    Boolean(v && v.trim()),
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Action & Summary Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Case Queue
            </button>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
                {application.application_id}
              </h1>
              <span className="text-base font-medium text-slate-700">
                {application.submitted_name}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Submitted {application.application_date}</span>
              <span aria-hidden="true">·</span>
              <span>Channel: {application.channel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">DOB {application.submitted_dob}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Mobile ••{application.mobile_last4}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{application.rule_version}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReprocess}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-run Rules
            </button>
          </div>
        </div>

        {/* Summary Outcome Row */}
        <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Recommended Workflow Outcome</div>
            <div className={`mt-1 inline-flex items-center gap-1.5 font-semibold ${outcomeMeta.textClass}`}>
              <OutcomeIcon className="w-4 h-4 shrink-0" />
              {outcomeMeta.label}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Primary Reason &amp; Priority</div>
            <div className="mt-1 font-mono font-medium text-slate-900">
              {application.primary_reason_code}
              <span className="font-sans text-slate-400 mx-1.5">·</span>
              <span
                className={
                  application.risk_level === 'High'
                    ? 'font-sans text-red-700 font-semibold'
                    : application.risk_level === 'Medium'
                      ? 'font-sans text-amber-700 font-medium'
                      : 'font-sans text-emerald-700 font-medium'
                }
              >
                {application.risk_level} Priority
              </span>
            </div>
          </div>
          <div>
            <div className="text-slate-500">Recommended Next Action</div>
            <div className="mt-1 font-medium text-slate-900">
              {application.recommended_next_action}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Analyst Review Status</div>
            <div className="mt-1 font-medium text-slate-900">
              {formatReviewStatus(application.review_status)}
            </div>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            className={`mt-4 px-3.5 py-2.5 rounded-md text-xs font-medium border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace: Evidence & Rules (left) + Analyst Actions & Audit (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-6">
          {/* Document Inventory Strip */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Supporting Document Integrity &amp; OCR Quality
              </h2>
              <span className="text-xs text-slate-500">
                3 required document classes
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs">
              {documents.map((doc) => {
                const statusColor =
                  doc.quality_status === 'Readable'
                    ? 'text-emerald-700'
                    : doc.quality_status === 'Missing' || doc.quality_status === 'Unreadable'
                      ? 'text-red-700'
                      : 'text-amber-700';

                return (
                  <div key={doc.document_id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{doc.document_type}</span>
                      <span className={`font-medium ${statusColor}`}>
                        {doc.quality_status}
                      </span>
                    </div>
                    <div className="text-slate-500 font-mono text-[11px] truncate">
                      {doc.object_key || 'No file uploaded'}
                    </div>
                    <div className="pt-1 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                      <span>
                        OCR Confidence:{' '}
                        <strong className="font-mono text-slate-900">
                          {doc.ocr_confidence !== null ? doc.ocr_confidence.toFixed(2) : 'N/A'}
                        </strong>
                      </span>
                      <span className="font-mono text-slate-400">
                        {doc.file_hash ? `#${doc.file_hash.slice(0, 8)}` : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Side-by-Side Evidence Comparison & Audited Inline Field Editor */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Submitted vs. Extracted Field Evidence
                </h2>
                <p className="text-xs text-slate-500">
                  Raw OCR values are preserved immutably. Inline corrections are logged with before/after diffs when you submit a review action.
                </p>
              </div>
              {pendingCorrectionsCount > 0 && (
                <span className="text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
                  {pendingCorrectionsCount} pending correction{pendingCorrectionsCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                    <th className="py-2 px-4">Field</th>
                    <th className="py-2 px-4">Customer Submitted</th>
                    <th className="py-2 px-4">Raw OCR Value</th>
                    <th className="py-2 px-4">Normalised / Corrected</th>
                    <th className="py-2 px-4 text-right">OCR Conf.</th>
                    <th className="py-2 px-4 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {comparisonRows.map((row) => {
                    const field = getField(row.fieldName);
                    const rawVal = field?.raw_value || '';
                    const activeValue =
                      draftEdits[row.fieldName] ??
                      field?.corrected_value ??
                      field?.raw_value ??
                      '';
                    const isMismatch =
                      row.submitted !== '—' &&
                      activeValue !== '' &&
                      activeValue.trim().toLowerCase() !== row.submitted.trim().toLowerCase();
                    const isEditing = editingField === row.fieldName;

                    return (
                      <tr
                        key={row.fieldName}
                        className={isMismatch ? 'bg-red-50/40' : 'hover:bg-slate-50/60'}
                      >
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 font-mono tabular-nums">
                          {row.submitted}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                          {rawVal ? (
                            <span className={isMismatch ? 'text-red-700 font-semibold' : ''}>
                              {rawVal}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Missing</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={draftEdits[row.fieldName] ?? activeValue}
                                onChange={(e) =>
                                  setDraftEdits((prev) => ({
                                    ...prev,
                                    [row.fieldName]: e.target.value,
                                  }))
                                }
                                className="px-2 py-1 text-xs border border-blue-600 rounded bg-white text-slate-900 w-40 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setEditingField(null)}
                                className="text-xs font-sans font-medium text-blue-700 hover:underline"
                              >
                                Done
                              </button>
                            </div>
                          ) : (
                            <div>
                              <span>{field?.normalised_value || '—'}</span>
                              {(draftEdits[row.fieldName] || field?.corrected_value) && (
                                <span className="block text-[11px] text-blue-700 font-medium">
                                  Corrected → {draftEdits[row.fieldName] || field?.corrected_value}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {field?.confidence !== null && field?.confidence !== undefined ? (
                            <span
                              className={
                                field.confidence < 0.75
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-700'
                              }
                            >
                              {field.confidence.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={role === 'Compliance Auditor'}
                            onClick={() =>
                              setEditingField(isEditing ? null : row.fieldName)
                            }
                            aria-label={`Correct ${row.label}`}
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-700 disabled:opacity-40"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Deterministic Rule Outcomes & Structured Evidence */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Deterministic Rule Evaluations ({validations.length})
              </h2>
              <span className="font-mono text-xs text-slate-500">
                {application.rule_version} · {application.processing_latency_ms} ms
              </span>
            </div>
            <div className="divide-y divide-slate-200">
              {validations.map((val) => {
                const outcomeText =
                  val.outcome === 'FAIL'
                    ? 'text-red-700 font-semibold'
                    : val.outcome === 'WARN'
                      ? 'text-amber-700 font-semibold'
                      : 'text-emerald-700 font-medium';

                return (
                  <div key={val.validation_id} className="p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {val.rule_id}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-800">{val.rule_name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500">{val.recommended_action}</span>
                        <span className={`font-mono ${outcomeText}`}>{val.outcome}</span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-slate-600 leading-relaxed">{val.summary}</p>
                    {val.outcome !== 'PASS' && (
                      <pre className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-[11px] font-mono text-slate-700 overflow-x-auto">
                        {JSON.stringify(val.evidence_json, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Human-in-the-Loop Action Console, Recapture Draft & Audit Trail */}
        <div className="xl:col-span-4 space-y-6">
          {/* Analyst Decision Panel */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Human-in-the-Loop Analyst Decision
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Acting as <strong className="text-slate-800">{actor}</strong> ({role}). Rules never auto-reject or final-approve identities.
              </p>
            </div>

            {role === 'Compliance Auditor' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800">
                Compliance Auditor role is read-only for operational review decisions. Switch role in the top bar to test Analyst actions.
              </div>
            )}

            <div>
              <label
                htmlFor="reviewer-notes"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Reviewer Rationale &amp; Evidence Notes
              </label>
              <textarea
                id="reviewer-notes"
                rows={3}
                value={reviewerNotes}
                onChange={(e) => setReviewerNotes(e.target.value)}
                disabled={role === 'Compliance Auditor'}
                placeholder="Document verification check, mismatch finding, or recapture reason..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 disabled:bg-slate-50"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={submitting || role === 'Compliance Auditor'}
                onClick={() => handleDecision('approved_next_step')}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve for Next Step (Sandbox Handoff)
              </button>

              <button
                type="button"
                disabled={submitting || role === 'Compliance Auditor'}
                onClick={() => handleDecision('recapture_requested')}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-50 rounded-md transition-colors disabled:opacity-50"
              >
                <FileWarning className="w-3.5 h-3.5" />
                Request Clearer / Missing Document
              </button>

              <button
                type="button"
                disabled={submitting || role === 'Compliance Auditor'}
                onClick={() => handleDecision('escalated_investigation')}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-md transition-colors disabled:opacity-50"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Escalate for Manual Investigation
              </button>
            </div>

            {/* Sandbox Onboarding API Dispatch Trace */}
            {application.onboarding_dispatch && (
              <div className="pt-3 border-t border-slate-200 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5 text-blue-700" />
                    Onboarding API Handoff
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      application.onboarding_dispatch.status === 'delivered'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    HTTP {application.onboarding_dispatch.http_status}
                  </span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  {application.onboarding_dispatch.message}
                </p>
                <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                  Key: {application.onboarding_dispatch.idempotency_key} · Attempts:{' '}
                  {application.onboarding_dispatch.attempts} ·{' '}
                  {application.onboarding_dispatch.latency_ms} ms
                </div>
              </div>
            )}
          </section>

          {/* Deterministic Applicant Recapture Letter (when DOC/IMG/OCR triggered) */}
          {application.applicant_recapture_draft && (
            <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Applicant Recapture Guidance
                </h2>
                <button
                  type="button"
                  onClick={copyRecaptureMessage}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  {copiedRecapture ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-3 leading-relaxed">
                {application.applicant_recapture_draft}
              </pre>
            </section>
          )}

          {/* Simulate Document Replacement / Recapture Upload */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Simulate Document Recapture Upload
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Test <code className="font-mono">POST /api/kyc/applications/:id/documents</code> to resolve missing or blurred files.
              </p>
            </div>
            <form onSubmit={handleSandboxDocUpload} className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Document</label>
                  <select
                    value={reuploadType}
                    onChange={(e) => setReuploadType(e.target.value as DocumentType)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                  >
                    <option value="Aadhaar">Aadhaar</option>
                    <option value="PAN">PAN</option>
                    <option value="Address proof">Address proof</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Scan Quality</label>
                  <select
                    value={reuploadQuality}
                    onChange={(e) =>
                      setReuploadQuality(
                        e.target.value as 'Readable' | 'Blurred / low quality' | 'Unreadable',
                      )
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                  >
                    <option value="Readable">Readable</option>
                    <option value="Blurred / low quality">Blurred / low quality</option>
                    <option value="Unreadable">Unreadable</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Simulated OCR Confidence</span>
                  <span className="font-mono tabular-nums">{reuploadConf.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={0.99}
                  step={0.01}
                  value={reuploadConf}
                  onChange={(e) => setReuploadConf(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
              <button
                type="submit"
                disabled={uploadingDoc || role === 'Compliance Auditor'}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploadingDoc ? 'Registering...' : 'Register Sandbox File & Re-evaluate'}
              </button>
            </form>
          </section>

          {/* Immutable Case Audit Trail */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Case Audit Trail
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {audit_events.length} event{audit_events.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="divide-y divide-slate-200 max-h-96 overflow-y-auto">
              {audit_events.length === 0 ? (
                <div className="p-4 text-xs text-slate-500">
                  No case-specific mutations recorded yet.
                </div>
              ) : (
                audit_events.map((evt) => (
                  <div key={evt.event_id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-slate-900">
                        {evt.action}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {evt.timestamp.slice(11, 19)}Z
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {evt.actor} ({evt.actor_role}) ·{' '}
                      <span className="font-mono">{evt.correlation_id}</span>
                    </div>
                    <pre className="mt-1 p-2 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono text-slate-600 overflow-x-auto">
                      {JSON.stringify(evt.before_after_reference, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
