import type {
  AnalystRole,
  AuditEvent,
  DataDictionaryEntry,
  DocumentType,
  EvaluationReport,
  ExtractedField,
  KycApplication,
  KycApplicationDetail,
  KycDocument,
  OperationalMetrics,
  ReviewStatus,
  RuleConfig,
  VideoKycHistoryEntry,
  VideoKycVerificationResult,
  VideoKycVerifyPayload,
} from '../shared/kycTypes';

export interface ActorHeaders {
  actor: string;
  role: AnalystRole;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  ctx?: ActorHeaders,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (ctx) {
    headers.set('x-kyc-actor', ctx.actor);
    headers.set('x-kyc-role', ctx.role);
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text.trim().length > 0 && contentType.includes('application/json')) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  } else if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed with HTTP ${res.status}`;
    throw new Error(msg);
  }

  if (data === null) {
    throw new Error(
      `API returned an unexpected non-JSON response (HTTP ${res.status}). Please retry.`,
    );
  }

  return data as T;
}

export const kycApi = {
  listApplications(params: {
    outcome?: string;
    risk?: string;
    rule_id?: string;
    review_status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') {
        sp.set(k, String(v));
      }
    });
    return requestJson<{
      items: KycApplication[];
      total: number;
      page: number;
      limit: number;
    }>(`/api/kyc/applications?${sp.toString()}`);
  },

  getApplication(id: string) {
    return requestJson<KycApplicationDetail>(`/api/kyc/applications/${encodeURIComponent(id)}`);
  },

  createApplication(payload: Record<string, unknown>, ctx: ActorHeaders) {
    return requestJson<{
      application_id: string;
      status: string;
      idempotent_replay: boolean;
      detail: KycApplicationDetail;
    }>(
      '/api/kyc/applications',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      ctx,
    );
  },

  registerDocument(
    id: string,
    payload: {
      document_type: DocumentType;
      filename: string;
      mime_type: 'application/pdf' | 'image/jpeg' | 'image/png';
      file_size_bytes: number;
      quality_status: KycDocument['quality_status'];
      ocr_confidence: number;
    },
    ctx: ActorHeaders,
  ) {
    return requestJson<{
      document_id: string;
      file_status: string;
      document: KycDocument;
      detail: KycApplicationDetail;
    }>(
      `/api/kyc/applications/${encodeURIComponent(id)}/documents`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      ctx,
    );
  },

  reprocessApplication(id: string, ctx: ActorHeaders) {
    return requestJson<{
      job_id: string;
      processing_status: string;
      detail: KycApplicationDetail;
    }>(
      `/api/kyc/applications/${encodeURIComponent(id)}/process`,
      { method: 'POST' },
      ctx,
    );
  },

  submitReview(
    id: string,
    payload: {
      action: Exclude<ReviewStatus, 'pending_review'>;
      reviewer_notes: string;
      field_corrections?: Array<{
        field_name: ExtractedField['field_name'];
        corrected_value: string;
      }>;
    },
    ctx: ActorHeaders,
  ) {
    return requestJson<{
      review_status: ReviewStatus;
      audit_event_id: string;
      detail: KycApplicationDetail;
    }>(
      `/api/kyc/applications/${encodeURIComponent(id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      ctx,
    );
  },

  getMetrics() {
    return requestJson<OperationalMetrics>('/api/kyc/metrics');
  },

  getEvaluation(split: 'all' | 'dev' | 'holdout' = 'all') {
    return requestJson<EvaluationReport>(`/api/kyc/evaluation?split=${split}`);
  },

  getRuleConfig() {
    return requestJson<RuleConfig>('/api/kyc/rules');
  },

  updateRuleConfig(payload: Partial<RuleConfig>, ctx: ActorHeaders) {
    return requestJson<RuleConfig>(
      '/api/kyc/rules',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      ctx,
    );
  },

  ingestCsv(csvContent: string, ctx: ActorHeaders) {
    return requestJson<{ ingested: number; application_ids: string[] }>(
      '/api/kyc/batch/csv',
      {
        method: 'POST',
        body: JSON.stringify({ csv_content: csvContent }),
      },
      ctx,
    );
  },

  getAuditLog(limit = 100) {
    return requestJson<{ items: AuditEvent[] }>(`/api/kyc/audit?limit=${limit}`);
  },

  getDataDictionary() {
    return requestJson<{ items: DataDictionaryEntry[] }>('/api/kyc/dictionary');
  },

  verifyVideoKyc(payload: VideoKycVerifyPayload, ctx: ActorHeaders) {
    return requestJson<VideoKycVerificationResult>(
      '/api/kyc/video-kyc/verify',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      ctx,
    );
  },

  getVideoKycHistory(applicationId?: string) {
    const qs = applicationId
      ? `?application_id=${encodeURIComponent(applicationId)}`
      : '';
    return requestJson<{ items: VideoKycHistoryEntry[] }>(
      `/api/kyc/video-kyc/history${qs}`,
    );
  },
};
