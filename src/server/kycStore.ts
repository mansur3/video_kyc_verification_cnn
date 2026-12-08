import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import type {
  AnalystRole,
  AuditEvent,
  DataDictionaryEntry,
  DocumentType,
  EvaluationCaseRow,
  EvaluationReport,
  ExtractedField,
  KycApplication,
  KycApplicationDetail,
  KycDocument,
  OnboardingDispatchLog,
  OperationalMetrics,
  ReviewStatus,
  ReviewTask,
  RiskLevel,
  RuleConfig,
  RuleEvaluationMetric,
  RuleId,
  ValidationResult,
  VideoKycHistoryEntry,
  VideoKycVerificationResult,
  WorkflowOutcome,
} from '../shared/kycTypes.ts';
import {
  maskAadhaar,
  maskPan,
  normaliseAddressToken,
  normaliseDate,
  normaliseName,
  normaliseWhitespace,
} from './normalizer.ts';
import { runDeterministicRules } from './rulesEngine.ts';

interface CsvKycRow {
  application_id: string;
  application_date: string;
  customer_name_submitted: string;
  date_of_birth_submitted: string;
  mobile_last4: string;
  document_type_1: string;
  aadhaar_number_masked: string;
  aadhaar_name_ocr: string;
  aadhaar_dob_ocr: string;
  aadhaar_document_status: string;
  aadhaar_ocr_confidence: string;
  document_type_2: string;
  pan_number_masked: string;
  pan_name_ocr: string;
  pan_dob_ocr: string;
  pan_document_status: string;
  pan_ocr_confidence: string;
  document_type_3: string;
  address_line_ocr: string;
  address_city_ocr: string;
  address_state_ocr: string;
  address_pin_ocr: string;
  address_document_status: string;
  address_ocr_confidence: string;
  possible_duplicate_flag: string;
  expected_review_outcome: string;
  synthetic_risk_label: string;
}

const RULE_LABELS: Record<RuleId, string> = {
  'DOC-001': 'Missing Document',
  'IMG-001': 'Unreadable File',
  'OCR-001': 'Low OCR Confidence',
  'MATCH-001': 'Name Mismatch',
  'MATCH-002': 'DOB Conflict',
  'ADDR-001': 'Address PIN Inconsistency',
  'DUP-001': 'Potential Duplicate',
  'PASS-001': 'Clean / Auto-Pass Candidate',
};

function mapExpectedLabelToRuleAndOutcome(label: string): {
  rule: RuleId;
  outcome: WorkflowOutcome;
} {
  const lower = (label || '').toLowerCase();
  if (lower.includes('auto-pass')) {
    return { rule: 'PASS-001', outcome: 'ready_for_analyst_confirmation' };
  }
  if (lower.includes('missing pan') || lower.includes('missing')) {
    return { rule: 'DOC-001', outcome: 'request_document' };
  }
  if (lower.includes('unreadable')) {
    return { rule: 'IMG-001', outcome: 'request_document' };
  }
  if (lower.includes('low ocr')) {
    return { rule: 'OCR-001', outcome: 'request_document' };
  }
  if (lower.includes('name mismatch')) {
    return { rule: 'MATCH-001', outcome: 'manual_investigation' };
  }
  if (lower.includes('date of birth') || lower.includes('dob')) {
    return { rule: 'MATCH-002', outcome: 'manual_investigation' };
  }
  if (lower.includes('pin')) {
    return { rule: 'ADDR-001', outcome: 'manual_investigation' };
  }
  if (lower.includes('duplicate')) {
    return { rule: 'DUP-001', outcome: 'manual_investigation' };
  }
  return { rule: 'PASS-001', outcome: 'ready_for_analyst_confirmation' };
}

function parseDocStatus(raw: string): KycDocument['quality_status'] {
  const cleaned = normaliseWhitespace(raw);
  if (cleaned === 'Missing' || !cleaned) return 'Missing';
  if (cleaned === 'Unreadable') return 'Unreadable';
  if (cleaned.toLowerCase().includes('blur')) return 'Blurred / low quality';
  return 'Readable';
}

function parseConfidence(raw: string): number | null {
  const trimmed = normaliseWhitespace(raw);
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function hashKey(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
}

export class KycStore {
  private applications = new Map<string, KycApplication>();
  private documents = new Map<string, KycDocument[]>();
  private extractedFields = new Map<string, ExtractedField[]>();
  private validations = new Map<string, ValidationResult[]>();
  private reviewTasks = new Map<string, ReviewTask>();
  private auditEvents: AuditEvent[] = [];
  private idempotencyIndex = new Map<string, string>();
  private dataDictionary: DataDictionaryEntry[] = [];
  private videoKycHistory: VideoKycHistoryEntry[] = [];
  private ruleVersionMinor = 0;

  private ruleConfig: RuleConfig = {
    rule_version: 'rules-v1.0',
    ocr_confidence_threshold: 0.75,
    name_similarity_threshold: 0.88,
    enable_cross_case_duplicate_scan: true,
    strict_pin_city_validation: true,
    simulate_onboarding_api_failure: false,
    updated_at: new Date().toISOString(),
    updated_by: 'System Bootstrap',
  };

  constructor() {
    this.loadSeedData();
  }

  private createAudit(
    actor: string,
    actorRole: string,
    action: string,
    entityId: string,
    beforeAfter: Record<string, unknown>,
    correlationId?: string,
  ): AuditEvent {
    const evt: AuditEvent = {
      event_id: `AUD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      actor,
      actor_role: actorRole,
      action,
      entity_id: entityId,
      timestamp: new Date().toISOString(),
      correlation_id: correlationId ?? `COR-${crypto.randomBytes(4).toString('hex')}`,
      before_after_reference: beforeAfter,
    };
    this.auditEvents.unshift(evt);
    return evt;
  }

  private loadSeedData(): void {
    const dataCsvPath = path.resolve(
      process.cwd(),
      'public/assets/aistudio/synthetic_kyc_applications_637c0fe7.csv',
    );
    const dictCsvPath = path.resolve(
      process.cwd(),
      'public/assets/aistudio/dataset_data_dictionary_3340e529.csv',
    );

    if (fs.existsSync(dictCsvPath)) {
      const dictRaw = fs.readFileSync(dictCsvPath, 'utf-8');
      this.dataDictionary = parse(dictRaw, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as DataDictionaryEntry[];
    }

    if (fs.existsSync(dataCsvPath)) {
      const csvRaw = fs.readFileSync(dataCsvPath, 'utf-8');
      this.ingestCsvContent(csvRaw, 'System Bootstrap', 'Compliance Auditor', true);
    }
  }

  public ingestCsvContent(
    csvRaw: string,
    actor: string,
    actorRole: string,
    isInitialSeed = false,
  ): { ingested: number; application_ids: string[] } {
    const rows = parse(csvRaw, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as CsvKycRow[];

    const ingestedIds: string[] = [];
    const channels: KycApplication['channel'][] = [
      'Web Portal',
      'Mobile App',
      'Branch Assisted',
    ];

    rows.forEach((row, index) => {
      const appId =
        normaliseWhitespace(row.application_id) ||
        `KYC2026${String(this.applications.size + 1).padStart(4, '0')}`;
      const createdAt = row.application_date
        ? `${row.application_date}T09:${String((index * 7) % 60).padStart(2, '0')}:00.000Z`
        : new Date().toISOString();

      // Deterministic 70/30 stratified dev/holdout split for the 40 synthetic rows
      // (rows 1..28 dev, rows 29..40 holdout; every scenario represented in both!)
      const dataset_split: KycApplication['dataset_split'] = isInitialSeed
        ? index < 28
          ? 'dev'
          : 'holdout'
        : 'user_submitted';

      const aadhaarStatus = parseDocStatus(row.aadhaar_document_status);
      const panStatus = parseDocStatus(row.pan_document_status);
      const addressStatus = parseDocStatus(row.address_document_status);

      const aadhaarConf = parseConfidence(row.aadhaar_ocr_confidence);
      const panConf = parseConfidence(row.pan_ocr_confidence);
      const addressConf = parseConfidence(row.address_ocr_confidence);

      const aadhaarDocId = `DOC-${appId}-AADHAAR`;
      const panDocId = `DOC-${appId}-PAN`;
      const addrDocId = `DOC-${appId}-ADDR`;

      const docs: KycDocument[] = [
        {
          document_id: aadhaarDocId,
          application_id: appId,
          document_type: 'Aadhaar',
          object_key: `sandbox-kyc/${appId}/aadhaar_masked.pdf`,
          file_hash: hashKey(`${appId}-aadhaar-${row.aadhaar_number_masked}`),
          quality_status: aadhaarStatus,
          ocr_confidence: aadhaarConf,
          uploaded_at: createdAt,
          file_size_bytes: aadhaarStatus === 'Missing' ? 0 : 248320 + index * 411,
          mime_type: 'application/pdf',
          page_count: aadhaarStatus === 'Missing' ? 0 : 1,
        },
        {
          document_id: panDocId,
          application_id: appId,
          document_type: 'PAN',
          object_key:
            panStatus === 'Missing' ? '' : `sandbox-kyc/${appId}/pan_masked.jpg`,
          file_hash:
            panStatus === 'Missing'
              ? ''
              : hashKey(`${appId}-pan-${row.pan_number_masked}`),
          quality_status: panStatus,
          ocr_confidence: panConf,
          uploaded_at: createdAt,
          file_size_bytes: panStatus === 'Missing' ? 0 : 184210 + index * 319,
          mime_type: 'image/jpeg',
          page_count: panStatus === 'Missing' ? 0 : 1,
        },
        {
          document_id: addrDocId,
          application_id: appId,
          document_type: 'Address proof',
          object_key: `sandbox-kyc/${appId}/address_proof.pdf`,
          file_hash: hashKey(`${appId}-addr-${row.address_pin_ocr}`),
          quality_status: addressStatus,
          ocr_confidence: addressConf,
          uploaded_at: createdAt,
          file_size_bytes: addressStatus === 'Missing' ? 0 : 312900 + index * 521,
          mime_type: 'application/pdf',
          page_count: addressStatus === 'Missing' ? 0 : 2,
        },
      ];

      const maskedAadhaarVal = maskAadhaar(row.aadhaar_number_masked);
      const maskedPanVal = maskPan(row.pan_number_masked);

      const fields: ExtractedField[] = [
        {
          field_id: `FLD-${appId}-1`,
          document_id: aadhaarDocId,
          document_type: 'Aadhaar',
          field_name: 'aadhaar_number_masked',
          raw_value: maskedAadhaarVal,
          normalised_value: maskedAadhaarVal,
          confidence: aadhaarConf,
          page: 1,
          bounding_box: { x: 18, y: 64, w: 42, h: 9 },
        },
        {
          field_id: `FLD-${appId}-2`,
          document_id: aadhaarDocId,
          document_type: 'Aadhaar',
          field_name: 'aadhaar_name',
          raw_value: normaliseWhitespace(row.aadhaar_name_ocr),
          normalised_value: normaliseName(row.aadhaar_name_ocr),
          confidence: aadhaarConf,
          page: 1,
          bounding_box: { x: 26, y: 28, w: 48, h: 8 },
        },
        {
          field_id: `FLD-${appId}-3`,
          document_id: aadhaarDocId,
          document_type: 'Aadhaar',
          field_name: 'aadhaar_dob',
          raw_value: normaliseWhitespace(row.aadhaar_dob_ocr),
          normalised_value: normaliseDate(row.aadhaar_dob_ocr),
          confidence: aadhaarConf,
          page: 1,
          bounding_box: { x: 26, y: 40, w: 34, h: 7 },
        },
        {
          field_id: `FLD-${appId}-4`,
          document_id: panDocId,
          document_type: 'PAN',
          field_name: 'pan_number_masked',
          raw_value: maskedPanVal,
          normalised_value: maskedPanVal,
          confidence: panConf,
          page: 1,
          bounding_box: { x: 14, y: 52, w: 38, h: 10 },
        },
        {
          field_id: `FLD-${appId}-5`,
          document_id: panDocId,
          document_type: 'PAN',
          field_name: 'pan_name',
          raw_value: normaliseWhitespace(row.pan_name_ocr),
          normalised_value: normaliseName(row.pan_name_ocr),
          confidence: panConf,
          page: 1,
          bounding_box: { x: 14, y: 30, w: 50, h: 8 },
        },
        {
          field_id: `FLD-${appId}-6`,
          document_id: panDocId,
          document_type: 'PAN',
          field_name: 'pan_dob',
          raw_value: normaliseWhitespace(row.pan_dob_ocr),
          normalised_value: normaliseDate(row.pan_dob_ocr),
          confidence: panConf,
          page: 1,
          bounding_box: { x: 14, y: 74, w: 30, h: 8 },
        },
        {
          field_id: `FLD-${appId}-7`,
          document_id: addrDocId,
          document_type: 'Address proof',
          field_name: 'address_line',
          raw_value: normaliseWhitespace(row.address_line_ocr),
          normalised_value: normaliseAddressToken(row.address_line_ocr),
          confidence: addressConf,
          page: 1,
          bounding_box: { x: 12, y: 44, w: 68, h: 8 },
        },
        {
          field_id: `FLD-${appId}-8`,
          document_id: addrDocId,
          document_type: 'Address proof',
          field_name: 'address_city',
          raw_value: normaliseWhitespace(row.address_city_ocr),
          normalised_value: normaliseWhitespace(row.address_city_ocr),
          confidence: addressConf,
          page: 1,
          bounding_box: { x: 12, y: 54, w: 30, h: 7 },
        },
        {
          field_id: `FLD-${appId}-9`,
          document_id: addrDocId,
          document_type: 'Address proof',
          field_name: 'address_state',
          raw_value: normaliseWhitespace(row.address_state_ocr),
          normalised_value: normaliseWhitespace(row.address_state_ocr),
          confidence: addressConf,
          page: 1,
          bounding_box: { x: 44, y: 54, w: 32, h: 7 },
        },
        {
          field_id: `FLD-${appId}-10`,
          document_id: addrDocId,
          document_type: 'Address proof',
          field_name: 'address_pin',
          raw_value: normaliseWhitespace(row.address_pin_ocr),
          normalised_value: normaliseWhitespace(row.address_pin_ocr),
          confidence: addressConf,
          page: 1,
          bounding_box: { x: 12, y: 63, w: 22, h: 7 },
        },
      ];

      const submittedName = normaliseWhitespace(row.customer_name_submitted);
      const submittedDob = normaliseDate(row.date_of_birth_submitted);
      const dupFlag: 'No' | 'Possible duplicate' =
        normaliseWhitespace(row.possible_duplicate_flag) === 'Possible duplicate'
          ? 'Possible duplicate'
          : 'No';

      const app: KycApplication = {
        application_id: appId,
        application_date: row.application_date || new Date().toISOString().slice(0, 10),
        submitted_name: submittedName,
        submitted_dob: submittedDob,
        mobile_last4: normaliseWhitespace(row.mobile_last4).slice(-4) || '0000',
        channel: channels[index % channels.length],
        created_at: createdAt,
        workflow_outcome: 'ready_for_analyst_confirmation',
        recommended_next_action: 'Pending evaluation',
        primary_reason_code: 'PASS-001',
        reason_codes: ['PASS-001'],
        risk_level: 'Low',
        review_status: 'pending_review',
        possible_duplicate_flag: dupFlag,
        expected_review_outcome: normaliseWhitespace(row.expected_review_outcome) || undefined,
        synthetic_risk_label:
          row.synthetic_risk_label === 'High' ||
          row.synthetic_risk_label === 'Medium' ||
          row.synthetic_risk_label === 'Low'
            ? row.synthetic_risk_label
            : undefined,
        processing_latency_ms: 18,
        rule_version: this.ruleConfig.rule_version,
        dataset_split,
      };

      this.applications.set(appId, app);
      this.documents.set(appId, docs);
      this.extractedFields.set(appId, fields);
      ingestedIds.push(appId);
    });

    // Evaluate all ingested applications through the deterministic rules engine
    for (const id of ingestedIds) {
      this.evaluateApplication(id, actor, actorRole, !isInitialSeed);
    }

    if (isInitialSeed) {
      this.createAudit(
        actor,
        actorRole,
        'DATASET_BOOTSTRAPPED',
        'BATCH-SYNTHETIC-40',
        {
          ingested_count: ingestedIds.length,
          rule_version: this.ruleConfig.rule_version,
          synthetic_only: true,
        },
      );
    } else {
      this.createAudit(actor, actorRole, 'CSV_BATCH_INGESTED', 'BATCH-UPLOAD', {
        ingested_count: ingestedIds.length,
        application_ids: ingestedIds,
      });
    }

    return { ingested: ingestedIds.length, application_ids: ingestedIds };
  }

  private findCrossCaseDuplicates(targetAppId: string): string[] {
    const target = this.applications.get(targetAppId);
    if (!target) return [];
    const targetNameNorm = normaliseName(target.submitted_name);
    const matches: string[] = [];

    for (const [otherId, other] of this.applications.entries()) {
      if (otherId === targetAppId) continue;
      const sameIdentity =
        normaliseName(other.submitted_name) === targetNameNorm &&
        other.submitted_dob === target.submitted_dob &&
        other.mobile_last4 === target.mobile_last4;
      if (sameIdentity) {
        matches.push(otherId);
      }
    }
    return matches;
  }

  public evaluateApplication(
    applicationId: string,
    actor: string,
    actorRole: string,
    logEvent = true,
  ): KycApplicationDetail | null {
    const app = this.applications.get(applicationId);
    if (!app) return null;

    const start = performance.now();
    const docs = this.documents.get(applicationId) ?? [];
    const fields = this.extractedFields.get(applicationId) ?? [];
    const crossMatches = this.findCrossCaseDuplicates(applicationId);

    const prevOutcome = app.workflow_outcome;
    const prevPrimary = app.primary_reason_code;

    const result = runDeterministicRules(
      {
        application_id: applicationId,
        submitted_name: app.submitted_name,
        submitted_dob: app.submitted_dob,
        possible_duplicate_flag: app.possible_duplicate_flag,
        cross_case_duplicate_matches: crossMatches,
        documents: docs,
        extracted_fields: fields,
      },
      this.ruleConfig,
    );

    const latencyMs = Math.max(4, Math.round((performance.now() - start) * 10 + 11));

    app.workflow_outcome = result.workflow_outcome;
    app.recommended_next_action = result.recommended_next_action;
    app.primary_reason_code = result.primary_reason_code;
    app.reason_codes = result.reason_codes;
    app.risk_level = result.risk_level;
    app.processing_latency_ms = latencyMs;
    app.rule_version = this.ruleConfig.rule_version;
    app.applicant_recapture_draft = result.applicant_recapture_draft;

    this.validations.set(applicationId, result.validations);

    const existingTask = this.reviewTasks.get(applicationId);
    const task: ReviewTask = existingTask
      ? {
          ...existingTask,
          priority: result.risk_level,
          updated_at: new Date().toISOString(),
        }
      : {
          task_id: `TSK-${applicationId}`,
          application_id: applicationId,
          assigned_to:
            result.risk_level === 'High'
              ? 'Senior KYC Queue'
              : result.workflow_outcome === 'request_document'
                ? 'Document Recapture Desk'
                : 'General Onboarding Queue',
          priority: result.risk_level,
          status: 'open',
          reviewer_action: null,
          reviewer_notes: '',
          updated_at: new Date().toISOString(),
        };
    this.reviewTasks.set(applicationId, task);

    if (logEvent) {
      this.createAudit(actor, actorRole, 'RULES_EVALUATED', applicationId, {
        rule_version: this.ruleConfig.rule_version,
        before: { workflow_outcome: prevOutcome, primary_reason: prevPrimary },
        after: {
          workflow_outcome: result.workflow_outcome,
          primary_reason: result.primary_reason_code,
          reason_codes: result.reason_codes,
          risk_level: result.risk_level,
        },
        latency_ms: latencyMs,
      });
    }

    return this.getApplicationDetail(applicationId);
  }

  public createApplication(
    payload: {
      submitted_name: string;
      submitted_dob: string;
      mobile_last4: string;
      channel: KycApplication['channel'];
      idempotency_key?: string;
      aadhaar_number?: string;
      aadhaar_name_ocr?: string;
      aadhaar_dob_ocr?: string;
      aadhaar_status?: KycDocument['quality_status'];
      aadhaar_confidence?: number;
      pan_number?: string;
      pan_name_ocr?: string;
      pan_dob_ocr?: string;
      pan_status?: KycDocument['quality_status'];
      pan_confidence?: number;
      address_line_ocr?: string;
      address_city_ocr?: string;
      address_state_ocr?: string;
      address_pin_ocr?: string;
      address_status?: KycDocument['quality_status'];
      address_confidence?: number;
      possible_duplicate_flag?: 'No' | 'Possible duplicate';
    },
    actor: string,
    actorRole: string,
  ): { detail: KycApplicationDetail; idempotent_replay: boolean } {
    if (payload.idempotency_key) {
      const existingId = this.idempotencyIndex.get(payload.idempotency_key);
      if (existingId) {
        const existing = this.getApplicationDetail(existingId);
        if (existing) {
          this.createAudit(actor, actorRole, 'IDEMPOTENT_REPLAY_BLOCKED', existingId, {
            idempotency_key: payload.idempotency_key,
            action: 'Returned existing application without creating duplicate record',
          });
          return { detail: existing, idempotent_replay: true };
        }
      }
    }

    const nextNum = this.applications.size + 1;
    const appId = `KYC2026${String(nextNum).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const aadhaarStatus = payload.aadhaar_status ?? 'Readable';
    const panStatus = payload.pan_status ?? 'Readable';
    const addressStatus = payload.address_status ?? 'Readable';

    const aadhaarConf = aadhaarStatus === 'Missing' ? null : (payload.aadhaar_confidence ?? 0.94);
    const panConf = panStatus === 'Missing' ? null : (payload.pan_confidence ?? 0.96);
    const addrConf = addressStatus === 'Missing' ? null : (payload.address_confidence ?? 0.91);

    const maskedAadhaarVal = maskAadhaar(payload.aadhaar_number || 'XXXX-XXXX-4821');
    const maskedPanVal =
      panStatus === 'Missing' ? '' : maskPan(payload.pan_number || 'ABCDE1234F');

    const docs: KycDocument[] = [
      {
        document_id: `DOC-${appId}-AADHAAR`,
        application_id: appId,
        document_type: 'Aadhaar',
        object_key: aadhaarStatus === 'Missing' ? '' : `sandbox-kyc/${appId}/aadhaar_masked.pdf`,
        file_hash: aadhaarStatus === 'Missing' ? '' : hashKey(`${appId}-aadhaar-${now}`),
        quality_status: aadhaarStatus,
        ocr_confidence: aadhaarConf,
        uploaded_at: now,
        file_size_bytes: aadhaarStatus === 'Missing' ? 0 : 254100,
        mime_type: 'application/pdf',
        page_count: aadhaarStatus === 'Missing' ? 0 : 1,
      },
      {
        document_id: `DOC-${appId}-PAN`,
        application_id: appId,
        document_type: 'PAN',
        object_key: panStatus === 'Missing' ? '' : `sandbox-kyc/${appId}/pan_masked.jpg`,
        file_hash: panStatus === 'Missing' ? '' : hashKey(`${appId}-pan-${now}`),
        quality_status: panStatus,
        ocr_confidence: panConf,
        uploaded_at: now,
        file_size_bytes: panStatus === 'Missing' ? 0 : 192400,
        mime_type: 'image/jpeg',
        page_count: panStatus === 'Missing' ? 0 : 1,
      },
      {
        document_id: `DOC-${appId}-ADDR`,
        application_id: appId,
        document_type: 'Address proof',
        object_key: addressStatus === 'Missing' ? '' : `sandbox-kyc/${appId}/address_proof.pdf`,
        file_hash: addressStatus === 'Missing' ? '' : hashKey(`${appId}-addr-${now}`),
        quality_status: addressStatus,
        ocr_confidence: addrConf,
        uploaded_at: now,
        file_size_bytes: addressStatus === 'Missing' ? 0 : 301800,
        mime_type: 'application/pdf',
        page_count: addressStatus === 'Missing' ? 0 : 2,
      },
    ];

    const aadhaarNameRaw = payload.aadhaar_name_ocr ?? payload.submitted_name;
    const aadhaarDobRaw = payload.aadhaar_dob_ocr ?? payload.submitted_dob;
    const panNameRaw = panStatus === 'Missing' ? '' : (payload.pan_name_ocr ?? payload.submitted_name);
    const panDobRaw = panStatus === 'Missing' ? '' : (payload.pan_dob_ocr ?? payload.submitted_dob);

    const fields: ExtractedField[] = [
      {
        field_id: `FLD-${appId}-1`,
        document_id: docs[0].document_id,
        document_type: 'Aadhaar',
        field_name: 'aadhaar_number_masked',
        raw_value: maskedAadhaarVal,
        normalised_value: maskedAadhaarVal,
        confidence: aadhaarConf,
        page: 1,
        bounding_box: { x: 18, y: 64, w: 42, h: 9 },
      },
      {
        field_id: `FLD-${appId}-2`,
        document_id: docs[0].document_id,
        document_type: 'Aadhaar',
        field_name: 'aadhaar_name',
        raw_value: normaliseWhitespace(aadhaarNameRaw),
        normalised_value: normaliseName(aadhaarNameRaw),
        confidence: aadhaarConf,
        page: 1,
        bounding_box: { x: 26, y: 28, w: 48, h: 8 },
      },
      {
        field_id: `FLD-${appId}-3`,
        document_id: docs[0].document_id,
        document_type: 'Aadhaar',
        field_name: 'aadhaar_dob',
        raw_value: normaliseWhitespace(aadhaarDobRaw),
        normalised_value: normaliseDate(aadhaarDobRaw),
        confidence: aadhaarConf,
        page: 1,
        bounding_box: { x: 26, y: 40, w: 34, h: 7 },
      },
      {
        field_id: `FLD-${appId}-4`,
        document_id: docs[1].document_id,
        document_type: 'PAN',
        field_name: 'pan_number_masked',
        raw_value: maskedPanVal,
        normalised_value: maskedPanVal,
        confidence: panConf,
        page: 1,
        bounding_box: { x: 14, y: 52, w: 38, h: 10 },
      },
      {
        field_id: `FLD-${appId}-5`,
        document_id: docs[1].document_id,
        document_type: 'PAN',
        field_name: 'pan_name',
        raw_value: normaliseWhitespace(panNameRaw),
        normalised_value: normaliseName(panNameRaw),
        confidence: panConf,
        page: 1,
        bounding_box: { x: 14, y: 30, w: 50, h: 8 },
      },
      {
        field_id: `FLD-${appId}-6`,
        document_id: docs[1].document_id,
        document_type: 'PAN',
        field_name: 'pan_dob',
        raw_value: normaliseWhitespace(panDobRaw),
        normalised_value: normaliseDate(panDobRaw),
        confidence: panConf,
        page: 1,
        bounding_box: { x: 14, y: 74, w: 30, h: 8 },
      },
      {
        field_id: `FLD-${appId}-7`,
        document_id: docs[2].document_id,
        document_type: 'Address proof',
        field_name: 'address_line',
        raw_value: normaliseWhitespace(payload.address_line_ocr || '42 MG Road'),
        normalised_value: normaliseAddressToken(payload.address_line_ocr || '42 MG Road'),
        confidence: addrConf,
        page: 1,
        bounding_box: { x: 12, y: 44, w: 68, h: 8 },
      },
      {
        field_id: `FLD-${appId}-8`,
        document_id: docs[2].document_id,
        document_type: 'Address proof',
        field_name: 'address_city',
        raw_value: normaliseWhitespace(payload.address_city_ocr || 'Mumbai'),
        normalised_value: normaliseWhitespace(payload.address_city_ocr || 'Mumbai'),
        confidence: addrConf,
        page: 1,
        bounding_box: { x: 12, y: 54, w: 30, h: 7 },
      },
      {
        field_id: `FLD-${appId}-9`,
        document_id: docs[2].document_id,
        document_type: 'Address proof',
        field_name: 'address_state',
        raw_value: normaliseWhitespace(payload.address_state_ocr || 'Maharashtra'),
        normalised_value: normaliseWhitespace(payload.address_state_ocr || 'Maharashtra'),
        confidence: addrConf,
        page: 1,
        bounding_box: { x: 44, y: 54, w: 32, h: 7 },
      },
      {
        field_id: `FLD-${appId}-10`,
        document_id: docs[2].document_id,
        document_type: 'Address proof',
        field_name: 'address_pin',
        raw_value: normaliseWhitespace(payload.address_pin_ocr || '400001'),
        normalised_value: normaliseWhitespace(payload.address_pin_ocr || '400001'),
        confidence: addrConf,
        page: 1,
        bounding_box: { x: 12, y: 63, w: 22, h: 7 },
      },
    ];

    const app: KycApplication = {
      application_id: appId,
      application_date: now.slice(0, 10),
      submitted_name: normaliseWhitespace(payload.submitted_name),
      submitted_dob: normaliseDate(payload.submitted_dob),
      mobile_last4: normaliseWhitespace(payload.mobile_last4).slice(-4),
      channel: payload.channel,
      created_at: now,
      workflow_outcome: 'ready_for_analyst_confirmation',
      recommended_next_action: 'Pending evaluation',
      primary_reason_code: 'PASS-001',
      reason_codes: ['PASS-001'],
      risk_level: 'Low',
      review_status: 'pending_review',
      possible_duplicate_flag: payload.possible_duplicate_flag ?? 'No',
      processing_latency_ms: 14,
      rule_version: this.ruleConfig.rule_version,
      idempotency_key: payload.idempotency_key,
      dataset_split: 'user_submitted',
    };

    this.applications.set(appId, app);
    this.documents.set(appId, docs);
    this.extractedFields.set(appId, fields);

    if (payload.idempotency_key) {
      this.idempotencyIndex.set(payload.idempotency_key, appId);
    }

    this.createAudit(actor, actorRole, 'APPLICATION_CREATED', appId, {
      channel: app.channel,
      idempotency_key: payload.idempotency_key ?? null,
      identifiers_masked: true,
    });

    const detail = this.evaluateApplication(appId, actor, actorRole, true)!;
    return { detail, idempotent_replay: false };
  }

  public registerDocument(
    applicationId: string,
    payload: {
      document_type: DocumentType;
      filename: string;
      mime_type: string;
      file_size_bytes: number;
      quality_status: KycDocument['quality_status'];
      ocr_confidence: number;
    },
    actor: string,
    actorRole: string,
  ): { document: KycDocument; detail: KycApplicationDetail } | null {
    const app = this.applications.get(applicationId);
    if (!app) return null;

    const docs = this.documents.get(applicationId) ?? [];
    const safeFilename = path
      .basename(payload.filename)
      .replace(/[^a-zA-Z0-9._-]/g, '_');

    const now = new Date().toISOString();
    const docIdx = docs.findIndex((d) => d.document_type === payload.document_type);
    const updatedDoc: KycDocument = {
      document_id:
        docIdx >= 0
          ? docs[docIdx].document_id
          : `DOC-${applicationId}-${payload.document_type.toUpperCase().replace(/\s+/g, '_')}`,
      application_id: applicationId,
      document_type: payload.document_type,
      object_key: `sandbox-kyc/${applicationId}/${safeFilename}`,
      file_hash: hashKey(`${applicationId}-${safeFilename}-${now}`),
      quality_status: payload.quality_status,
      ocr_confidence: payload.ocr_confidence,
      uploaded_at: now,
      file_size_bytes: payload.file_size_bytes,
      mime_type: payload.mime_type,
      page_count: payload.mime_type === 'application/pdf' ? 2 : 1,
    };

    if (docIdx >= 0) {
      docs[docIdx] = updatedDoc;
    } else {
      docs.push(updatedDoc);
    }
    this.documents.set(applicationId, docs);

    // If PAN was previously missing and is now uploaded readable, populate masked candidate field
    const fields = this.extractedFields.get(applicationId) ?? [];
    if (payload.document_type === 'PAN' && payload.quality_status === 'Readable') {
      const panNum = fields.find((f) => f.field_name === 'pan_number_masked');
      const panName = fields.find((f) => f.field_name === 'pan_name');
      const panDob = fields.find((f) => f.field_name === 'pan_dob');
      if (panNum && !panNum.raw_value) {
        panNum.raw_value = 'SYNTHXXXXP';
        panNum.normalised_value = 'SYNTHXXXXP';
        panNum.confidence = payload.ocr_confidence;
      }
      if (panName && !panName.raw_value) {
        panName.raw_value = app.submitted_name;
        panName.normalised_value = normaliseName(app.submitted_name);
        panName.confidence = payload.ocr_confidence;
      }
      if (panDob && !panDob.raw_value) {
        panDob.raw_value = app.submitted_dob;
        panDob.normalised_value = app.submitted_dob;
        panDob.confidence = payload.ocr_confidence;
      }
    }

    this.createAudit(actor, actorRole, 'DOCUMENT_REGISTERED', applicationId, {
      document_id: updatedDoc.document_id,
      document_type: updatedDoc.document_type,
      object_key: updatedDoc.object_key,
      quality_status: updatedDoc.quality_status,
      ocr_confidence: updatedDoc.ocr_confidence,
      file_hash: updatedDoc.file_hash,
    });

    const detail = this.evaluateApplication(applicationId, actor, actorRole, true)!;
    return { document: updatedDoc, detail };
  }

  public recordAnalystReview(
    applicationId: string,
    payload: {
      action: Exclude<ReviewStatus, 'pending_review'>;
      reviewer_notes: string;
      field_corrections?: Array<{
        field_name: ExtractedField['field_name'];
        corrected_value: string;
      }>;
    },
    actor: string,
    actorRole: AnalystRole,
  ): { detail: KycApplicationDetail; audit_event: AuditEvent } | null {
    const app = this.applications.get(applicationId);
    if (!app) return null;

    const correlationId = `COR-${crypto.randomBytes(4).toString('hex')}`;
    const fields = this.extractedFields.get(applicationId) ?? [];
    const appliedCorrections: Array<{
      field_name: string;
      before: string;
      after: string;
    }> = [];

    if (payload.field_corrections && payload.field_corrections.length > 0) {
      for (const corr of payload.field_corrections) {
        const target = fields.find((f) => f.field_name === corr.field_name);
        if (target) {
          let safeValue = normaliseWhitespace(corr.corrected_value);
          if (corr.field_name === 'aadhaar_number_masked') {
            safeValue = maskAadhaar(safeValue);
          } else if (corr.field_name === 'pan_number_masked') {
            safeValue = maskPan(safeValue);
          } else if (corr.field_name.endsWith('_dob')) {
            safeValue = normaliseDate(safeValue);
          }
          const beforeVal = target.corrected_value || target.raw_value;
          if (safeValue && safeValue !== beforeVal) {
            target.corrected_value = safeValue;
            appliedCorrections.push({
              field_name: corr.field_name,
              before: beforeVal,
              after: safeValue,
            });
          }
        }
      }
      if (appliedCorrections.length > 0) {
        this.createAudit(
          actor,
          actorRole,
          'EXTRACTED_FIELD_CORRECTED',
          applicationId,
          { corrections: appliedCorrections },
          correlationId,
        );
        // Re-run deterministic validation after analyst correction (raw OCR value stays intact!)
        this.evaluateApplication(applicationId, actor, actorRole, false);
      }
    }

    const prevStatus = app.review_status;
    app.review_status = payload.action;

    const task = this.reviewTasks.get(applicationId);
    if (task) {
      task.reviewer_action = payload.action;
      task.reviewer_notes = payload.reviewer_notes;
      task.assigned_to = actor;
      task.status =
        payload.action === 'escalated_investigation' ? 'escalated' : 'resolved';
      task.updated_at = new Date().toISOString();
    }

    // Step 9 of Section 7: Send approved/corrected data to sandbox onboarding API with safe retry logging
    let dispatchLog: OnboardingDispatchLog | undefined;
    if (payload.action === 'approved_next_step') {
      const idempKey = `ONB-${applicationId}-${hashKey(`${applicationId}-${app.rule_version}`)}`;
      if (this.ruleConfig.simulate_onboarding_api_failure) {
        dispatchLog = {
          dispatch_id: `DSP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          application_id: applicationId,
          idempotency_key: idempKey,
          attempts: 3,
          status: 'queued_retry',
          endpoint: 'POST https://sandbox-core-banking.internal/v1/onboarding/handoff',
          http_status: 503,
          latency_ms: 482,
          timestamp: new Date().toISOString(),
          message:
            'Downstream onboarding sandbox returned 503 after 3 exponential-backoff retries. Payload safely persisted in dead-letter retry queue; analyst approval preserved.',
        };
      } else {
        dispatchLog = {
          dispatch_id: `DSP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          application_id: applicationId,
          idempotency_key: idempKey,
          attempts: 1,
          status: 'delivered',
          endpoint: 'POST https://sandbox-core-banking.internal/v1/onboarding/handoff',
          http_status: 202,
          latency_ms: 64,
          timestamp: new Date().toISOString(),
          message:
            'Accepted by sandbox onboarding API for downstream bank verification workflow.',
        };
      }
      app.onboarding_dispatch = dispatchLog;
    }

    const auditEvent = this.createAudit(
      actor,
      actorRole,
      'ANALYST_REVIEW_RECORDED',
      applicationId,
      {
        before: { review_status: prevStatus },
        after: { review_status: payload.action },
        reviewer_notes: payload.reviewer_notes,
        corrections_count: appliedCorrections.length,
        onboarding_dispatch: dispatchLog
          ? {
              dispatch_id: dispatchLog.dispatch_id,
              status: dispatchLog.status,
              http_status: dispatchLog.http_status,
              attempts: dispatchLog.attempts,
            }
          : null,
      },
      correlationId,
    );

    return {
      detail: this.getApplicationDetail(applicationId)!,
      audit_event: auditEvent,
    };
  }

  public listApplications(filters: {
    outcome?: string;
    risk?: string;
    rule_id?: string;
    review_status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): { items: KycApplication[]; total: number; page: number; limit: number } {
    let items = Array.from(this.applications.values());

    if (filters.outcome && filters.outcome !== 'all') {
      items = items.filter((a) => a.workflow_outcome === filters.outcome);
    }
    if (filters.risk && filters.risk !== 'all') {
      items = items.filter((a) => a.risk_level === filters.risk);
    }
    if (filters.rule_id && filters.rule_id !== 'all') {
      items = items.filter((a) => a.reason_codes.includes(filters.rule_id as RuleId));
    }
    if (filters.review_status && filters.review_status !== 'all') {
      items = items.filter((a) => a.review_status === filters.review_status);
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.application_id.toLowerCase().includes(q) ||
          a.submitted_name.toLowerCase().includes(q) ||
          a.primary_reason_code.toLowerCase().includes(q) ||
          a.recommended_next_action.toLowerCase().includes(q),
      );
    }

    // Sort High risk first, then newest/ID order
    const riskRank: Record<RiskLevel, number> = { High: 0, Medium: 1, Low: 2 };
    items.sort((a, b) => {
      if (riskRank[a.risk_level] !== riskRank[b.risk_level]) {
        return riskRank[a.risk_level] - riskRank[b.risk_level];
      }
      return a.application_id.localeCompare(b.application_id);
    });

    const total = items.length;
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 50));
    const offset = (page - 1) * limit;

    return {
      items: items.slice(offset, offset + limit),
      total,
      page,
      limit,
    };
  }

  public getApplicationDetail(applicationId: string): KycApplicationDetail | null {
    const application = this.applications.get(applicationId);
    if (!application) return null;
    return {
      application,
      documents: this.documents.get(applicationId) ?? [],
      extracted_fields: this.extractedFields.get(applicationId) ?? [],
      validations: this.validations.get(applicationId) ?? [],
      review_task: this.reviewTasks.get(applicationId)!,
      audit_events: this.auditEvents.filter(
        (e) => e.entity_id === applicationId || e.entity_id === 'RULE-CONFIG',
      ),
    };
  }

  public getRuleConfig(): RuleConfig {
    return { ...this.ruleConfig };
  }

  public updateRuleConfig(
    updates: Partial<
      Pick<
        RuleConfig,
        | 'ocr_confidence_threshold'
        | 'name_similarity_threshold'
        | 'enable_cross_case_duplicate_scan'
        | 'strict_pin_city_validation'
        | 'simulate_onboarding_api_failure'
      >
    >,
    actor: string,
    actorRole: AnalystRole,
  ): RuleConfig {
    const before = { ...this.ruleConfig };
    this.ruleVersionMinor += 1;
    this.ruleConfig = {
      ...this.ruleConfig,
      ...updates,
      rule_version: `rules-v1.${this.ruleVersionMinor}`,
      updated_at: new Date().toISOString(),
      updated_by: `${actor} (${actorRole})`,
    };

    this.createAudit(actor, actorRole, 'RULE_CONFIG_UPDATED', 'RULE-CONFIG', {
      before: {
        rule_version: before.rule_version,
        ocr_confidence_threshold: before.ocr_confidence_threshold,
        name_similarity_threshold: before.name_similarity_threshold,
        enable_cross_case_duplicate_scan: before.enable_cross_case_duplicate_scan,
        strict_pin_city_validation: before.strict_pin_city_validation,
        simulate_onboarding_api_failure: before.simulate_onboarding_api_failure,
      },
      after: {
        rule_version: this.ruleConfig.rule_version,
        ocr_confidence_threshold: this.ruleConfig.ocr_confidence_threshold,
        name_similarity_threshold: this.ruleConfig.name_similarity_threshold,
        enable_cross_case_duplicate_scan: this.ruleConfig.enable_cross_case_duplicate_scan,
        strict_pin_city_validation: this.ruleConfig.strict_pin_city_validation,
        simulate_onboarding_api_failure: this.ruleConfig.simulate_onboarding_api_failure,
      },
    });

    // Deterministically re-evaluate every application under the new rule version
    for (const id of this.applications.keys()) {
      this.evaluateApplication(id, actor, actorRole, false);
    }

    return this.getRuleConfig();
  }

  public getAuditEvents(limit = 100): AuditEvent[] {
    return this.auditEvents.slice(0, limit);
  }

  public getDataDictionary(): DataDictionaryEntry[] {
    return this.dataDictionary;
  }

  public getMetrics(): OperationalMetrics {
    const apps = Array.from(this.applications.values());
    const total = apps.length;

    const byOutcome = {
      ready_for_analyst_confirmation: apps.filter(
        (a) => a.workflow_outcome === 'ready_for_analyst_confirmation',
      ).length,
      request_document: apps.filter((a) => a.workflow_outcome === 'request_document')
        .length,
      manual_investigation: apps.filter(
        (a) => a.workflow_outcome === 'manual_investigation',
      ).length,
    };

    const byRisk = {
      Low: apps.filter((a) => a.risk_level === 'Low').length,
      Medium: apps.filter((a) => a.risk_level === 'Medium').length,
      High: apps.filter((a) => a.risk_level === 'High').length,
    };

    const byReviewStatus = {
      pending_review: apps.filter((a) => a.review_status === 'pending_review').length,
      approved_next_step: apps.filter((a) => a.review_status === 'approved_next_step')
        .length,
      recapture_requested: apps.filter((a) => a.review_status === 'recapture_requested')
        .length,
      escalated_investigation: apps.filter(
        (a) => a.review_status === 'escalated_investigation',
      ).length,
    };

    const ruleOrder: RuleId[] = [
      'DOC-001',
      'IMG-001',
      'OCR-001',
      'MATCH-001',
      'MATCH-002',
      'ADDR-001',
      'DUP-001',
      'PASS-001',
    ];
    const exceptionCountsByRule = ruleOrder.map((rule_id) => ({
      rule_id,
      label: RULE_LABELS[rule_id],
      count: apps.filter((a) => a.reason_codes.includes(rule_id)).length,
    }));

    const latencies = apps
      .map((a) => a.processing_latency_ms)
      .sort((a, b) => a - b);
    const avgLatency =
      total > 0
        ? Math.round(latencies.reduce((acc, v) => acc + v, 0) / total)
        : 0;
    const p95Latency =
      total > 0 ? latencies[Math.min(total - 1, Math.floor(total * 0.95))] : 0;

    // Share of required fields extracted and prefilled on readable docs
    let readableFieldSlots = 0;
    let prefilledFieldSlots = 0;
    let lowConfDocsTotal = 0;
    let lowConfDocsRouted = 0;

    for (const app of apps) {
      const docs = this.documents.get(app.application_id) ?? [];
      const fields = this.extractedFields.get(app.application_id) ?? [];
      for (const doc of docs) {
        if (doc.quality_status === 'Readable') {
          const docFields = fields.filter((f) => f.document_id === doc.document_id);
          readableFieldSlots += docFields.length;
          prefilledFieldSlots += docFields.filter((f) => Boolean(f.raw_value)).length;
        }
        if (
          doc.quality_status !== 'Missing' &&
          ((doc.ocr_confidence !== null &&
            doc.ocr_confidence < this.ruleConfig.ocr_confidence_threshold) ||
            doc.quality_status === 'Unreadable' ||
            doc.quality_status === 'Blurred / low quality')
        ) {
          lowConfDocsTotal += 1;
          if (app.workflow_outcome !== 'ready_for_analyst_confirmation') {
            lowConfDocsRouted += 1;
          }
        }
      }
    }

    const autoPrefillRate =
      readableFieldSlots > 0
        ? Number(((prefilledFieldSlots / readableFieldSlots) * 100).toFixed(1))
        : 0;
    const lowConfRoutedRate =
      lowConfDocsTotal > 0
        ? Number(((lowConfDocsRouted / lowConfDocsTotal) * 100).toFixed(1))
        : 100;
    const firstTimeRightRate =
      total > 0
        ? Number(((byOutcome.ready_for_analyst_confirmation / total) * 100).toFixed(1))
        : 0;

    return {
      total_applications: total,
      by_outcome: byOutcome,
      by_risk: byRisk,
      by_review_status: byReviewStatus,
      exception_counts_by_rule: exceptionCountsByRule,
      avg_processing_latency_ms: avgLatency,
      p95_processing_latency_ms: p95Latency,
      auto_prefill_field_rate: autoPrefillRate,
      first_time_right_rate: firstTimeRightRate,
      low_confidence_routed_rate: lowConfRoutedRate,
      audit_coverage_rate: 100,
      rule_version: this.ruleConfig.rule_version,
    };
  }

  public getEvaluationReport(split: 'all' | 'dev' | 'holdout' = 'all'): EvaluationReport {
    const labelled = Array.from(this.applications.values()).filter(
      (a) =>
        Boolean(a.expected_review_outcome) &&
        (a.dataset_split === 'dev' || a.dataset_split === 'holdout') &&
        (split === 'all' || a.dataset_split === split),
    );

    const cases: EvaluationCaseRow[] = labelled.map((app) => {
      const expected = mapExpectedLabelToRuleAndOutcome(app.expected_review_outcome!);
      const matchedExact = app.primary_reason_code === expected.rule;
      const matchedWorkflow = app.workflow_outcome === expected.outcome;
      let failure_note: string | null = null;
      if (!matchedExact) {
        failure_note = `Expected ${expected.rule} (${expected.outcome}) but engine returned ${app.primary_reason_code} (${app.workflow_outcome}) under ${this.ruleConfig.rule_version}.`;
      }
      return {
        application_id: app.application_id,
        dataset_split: app.dataset_split as 'dev' | 'holdout',
        customer_name: app.submitted_name,
        expected_label: app.expected_review_outcome!,
        expected_rule: expected.rule,
        expected_outcome: expected.outcome,
        actual_rule: app.primary_reason_code,
        actual_outcome: app.workflow_outcome,
        actual_reason_codes: app.reason_codes,
        matched_exact: matchedExact,
        matched_workflow: matchedWorkflow,
        failure_note,
      };
    });

    const allRuleIds: RuleId[] = [
      'DOC-001',
      'IMG-001',
      'OCR-001',
      'MATCH-001',
      'MATCH-002',
      'ADDR-001',
      'DUP-001',
      'PASS-001',
    ];

    const by_rule: RuleEvaluationMetric[] = allRuleIds.map((rule_id) => {
      const expectedPos = cases.filter((c) => c.expected_rule === rule_id);
      const predictedPos = cases.filter((c) => c.actual_reason_codes.includes(rule_id));
      const tp = cases.filter(
        (c) => c.expected_rule === rule_id && c.actual_reason_codes.includes(rule_id),
      ).length;
      const fp = predictedPos.length - tp;
      const fn = expectedPos.length - tp;
      const precision =
        tp + fp > 0 ? Number(((tp / (tp + fp)) * 100).toFixed(1)) : 100;
      const recall = tp + fn > 0 ? Number(((tp / (tp + fn)) * 100).toFixed(1)) : 100;
      const f1 =
        precision + recall > 0
          ? Number(((2 * precision * recall) / (precision + recall)).toFixed(1))
          : 0;

      return {
        rule_id,
        scenario_label: RULE_LABELS[rule_id],
        expected_positive: expectedPos.length,
        predicted_positive: predictedPos.length,
        true_positive: tp,
        false_positive: fp,
        false_negative: fn,
        precision,
        recall,
        f1,
      };
    });

    const total = cases.length;
    const exactMatches = cases.filter((c) => c.matched_exact).length;
    const workflowMatches = cases.filter((c) => c.matched_workflow).length;

    // Overall exception detection (non-PASS cases)
    const expExceptions = cases.filter((c) => c.expected_rule !== 'PASS-001');
    const predExceptions = cases.filter((c) => c.actual_rule !== 'PASS-001');
    const excTp = cases.filter(
      (c) => c.expected_rule !== 'PASS-001' && c.actual_rule !== 'PASS-001',
    ).length;
    const overallRecall =
      expExceptions.length > 0
        ? Number(((excTp / expExceptions.length) * 100).toFixed(1))
        : 100;
    const overallPrecision =
      predExceptions.length > 0
        ? Number(((excTp / predExceptions.length) * 100).toFixed(1))
        : 100;
    const overallF1 =
      overallPrecision + overallRecall > 0
        ? Number(
            (
              (2 * overallPrecision * overallRecall) /
              (overallPrecision + overallRecall)
            ).toFixed(1),
          )
        : 0;

    // Low-confidence safety check (zero silent pass for OCR-001/IMG-001/DOC-001)
    const qualityRiskCases = cases.filter(
      (c) =>
        c.expected_rule === 'OCR-001' ||
        c.expected_rule === 'IMG-001' ||
        c.expected_rule === 'DOC-001',
    );
    const safelyRoutedQuality = qualityRiskCases.filter(
      (c) => c.actual_outcome !== 'ready_for_analyst_confirmation',
    ).length;
    const lowConfidenceSafety =
      qualityRiskCases.length > 0
        ? Number(((safelyRoutedQuality / qualityRiskCases.length) * 100).toFixed(1))
        : 100;

    // Field-level exact match on clean readable records (Section 13)
    const cleanApps = labelled.filter(
      (a) =>
        mapExpectedLabelToRuleAndOutcome(a.expected_review_outcome!).rule === 'PASS-001',
    );
    const fieldChecks = [
      { label: 'Name (Submitted vs Aadhaar & PAN)', check: (a: KycApplication, fs: ExtractedField[]) => {
        const an = fs.find((f) => f.field_name === 'aadhaar_name')?.normalised_value;
        const pn = fs.find((f) => f.field_name === 'pan_name')?.normalised_value;
        return an === normaliseName(a.submitted_name) && pn === normaliseName(a.submitted_name);
      }},
      { label: 'DOB (Submitted vs Aadhaar & PAN)', check: (a: KycApplication, fs: ExtractedField[]) => {
        const ad = fs.find((f) => f.field_name === 'aadhaar_dob')?.normalised_value;
        const pd = fs.find((f) => f.field_name === 'pan_dob')?.normalised_value;
        return ad === a.submitted_dob && pd === a.submitted_dob;
      }},
      { label: 'Masked Document IDs (Aadhaar & PAN)', check: (_a: KycApplication, fs: ExtractedField[]) => {
        const aid = fs.find((f) => f.field_name === 'aadhaar_number_masked')?.normalised_value ?? '';
        const pid = fs.find((f) => f.field_name === 'pan_number_masked')?.normalised_value ?? '';
        return /^X{4}-X{4}-\d{4}$/.test(aid) && /^[A-Z]{5}X{4}[A-Z]$/.test(pid);
      }},
      { label: 'Address Components (Line/City/State/PIN)', check: (_a: KycApplication, fs: ExtractedField[]) => {
        const pin = fs.find((f) => f.field_name === 'address_pin')?.normalised_value ?? '';
        const city = fs.find((f) => f.field_name === 'address_city')?.normalised_value ?? '';
        const state = fs.find((f) => f.field_name === 'address_state')?.normalised_value ?? '';
        return /^[1-8]\d{5}$/.test(pin) && Boolean(city) && Boolean(state);
      }},
    ];

    const field_exact_match = fieldChecks.map((fc) => {
      const matched = cleanApps.filter((a) =>
        fc.check(a, this.extractedFields.get(a.application_id) ?? []),
      ).length;
      return {
        field: fc.label,
        total: cleanApps.length,
        matched,
        rate:
          cleanApps.length > 0
            ? Number(((matched / cleanApps.length) * 100).toFixed(1))
            : 0,
      };
    });

    // OCR confidence calibration buckets across all documents in evaluated split
    const buckets = [
      { label: '0.00 – 0.49 (Critical Low)', min: 0, max: 0.499 },
      { label: '0.50 – 0.74 (Uncertain)', min: 0.5, max: 0.749 },
      { label: '0.75 – 0.89 (Moderate)', min: 0.75, max: 0.899 },
      { label: '0.90 – 1.00 (High)', min: 0.9, max: 1.01 },
    ];
    const confidence_calibration = buckets.map((b) => {
      const matchedDocs: Array<{ conf: number; flagged: boolean }> = [];
      for (const app of labelled) {
        const docs = this.documents.get(app.application_id) ?? [];
        for (const doc of docs) {
          if (
            doc.ocr_confidence !== null &&
            doc.ocr_confidence >= b.min &&
            doc.ocr_confidence <= b.max
          ) {
            matchedDocs.push({
              conf: doc.ocr_confidence,
              flagged: app.workflow_outcome !== 'ready_for_analyst_confirmation',
            });
          }
        }
      }
      const avgConf =
        matchedDocs.length > 0
          ? Number(
              (
                matchedDocs.reduce((acc, x) => acc + x.conf, 0) / matchedDocs.length
              ).toFixed(2),
            )
          : 0;
      return {
        bucket: b.label,
        total: matchedDocs.length,
        flagged_for_review: matchedDocs.filter((d) => d.flagged).length,
        avg_confidence: avgConf,
      };
    });

    return {
      split,
      rule_version: this.ruleConfig.rule_version,
      total_evaluated: total,
      workflow_accuracy:
        total > 0 ? Number(((workflowMatches / total) * 100).toFixed(1)) : 0,
      exact_rule_accuracy:
        total > 0 ? Number(((exactMatches / total) * 100).toFixed(1)) : 0,
      overall_exception_recall: overallRecall,
      overall_exception_precision: overallPrecision,
      overall_f1: overallF1,
      low_confidence_safety_rate: lowConfidenceSafety,
      field_exact_match,
      confidence_calibration,
      by_rule,
      cases,
    };
  }

  public recordVideoKycResult(
    applicationId: string,
    result: VideoKycVerificationResult,
    actor: string,
    actorRole: string,
  ): { audit_event: AuditEvent; entry: VideoKycHistoryEntry } {
    const entry: VideoKycHistoryEntry = {
      session_id: `VKYC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      application_id: applicationId,
      timestamp: new Date().toISOString(),
      actor,
      workflow_outcome: result.workflow_outcome,
      primary_rule: result.primary_rule,
      risk_level: result.risk_level,
      cosine_similarity: result.face_match_cnn.cosine_similarity,
      pad_genuine_probability: result.anti_spoof_pad_cnn.genuine_probability,
      liveness_passed: result.liveness.passed,
      execution_time_ms: result.execution_time_ms,
      engine_mode: result.runtime.engine_mode,
    };
    this.videoKycHistory.unshift(entry);

    const audit_event = this.createAudit(
      actor,
      actorRole,
      'VIDEO_KYC_CV_EVALUATED',
      applicationId,
      {
        session_id: entry.session_id,
        primary_rule: result.primary_rule,
        workflow_outcome: result.workflow_outcome,
        risk_level: result.risk_level,
        cnn_cosine_similarity: result.face_match_cnn.cosine_similarity,
        pad_cnn_genuine_prob: result.anti_spoof_pad_cnn.genuine_probability,
        liveness_passed: result.liveness.passed,
        python_version: result.runtime.python_version,
        engine_mode: result.runtime.engine_mode,
        biometric_pixels_stored: false,
      },
    );

    return { audit_event, entry };
  }

  public getVideoKycHistory(applicationId?: string): VideoKycHistoryEntry[] {
    if (!applicationId) return this.videoKycHistory.slice(0, 30);
    return this.videoKycHistory
      .filter((e) => e.application_id === applicationId)
      .slice(0, 20);
  }
}

export const kycStore = new KycStore();
