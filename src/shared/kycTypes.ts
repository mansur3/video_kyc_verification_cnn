export type WorkflowOutcome =
  | 'ready_for_analyst_confirmation'
  | 'request_document'
  | 'manual_investigation';

export type RiskLevel = 'Low' | 'Medium' | 'High';

export type ReviewStatus =
  | 'pending_review'
  | 'approved_next_step'
  | 'recapture_requested'
  | 'escalated_investigation';

export type AnalystRole = 'KYC Analyst' | 'KYC Team Lead' | 'Compliance Auditor';

export type RuleId =
  | 'DOC-001'
  | 'IMG-001'
  | 'OCR-001'
  | 'MATCH-001'
  | 'MATCH-002'
  | 'ADDR-001'
  | 'DUP-001'
  | 'PASS-001';

export type RuleOutcome = 'PASS' | 'FAIL' | 'WARN';

export type RuleSeverity = 'info' | 'medium' | 'high';

export type DocumentType = 'Aadhaar' | 'PAN' | 'Address proof';

export interface KycDocument {
  document_id: string;
  application_id: string;
  document_type: DocumentType;
  object_key: string;
  file_hash: string;
  quality_status: 'Readable' | 'Blurred / low quality' | 'Unreadable' | 'Missing';
  ocr_confidence: number | null;
  uploaded_at: string;
  file_size_bytes: number;
  mime_type: string;
  page_count: number;
}

export interface ExtractedField {
  field_id: string;
  document_id: string;
  document_type: DocumentType;
  field_name:
    | 'aadhaar_number_masked'
    | 'aadhaar_name'
    | 'aadhaar_dob'
    | 'pan_number_masked'
    | 'pan_name'
    | 'pan_dob'
    | 'address_line'
    | 'address_city'
    | 'address_state'
    | 'address_pin';
  raw_value: string;
  normalised_value: string;
  corrected_value?: string;
  confidence: number | null;
  page: number;
  bounding_box: { x: number; y: number; w: number; h: number };
}

export interface ValidationResult {
  validation_id: string;
  application_id: string;
  rule_id: RuleId;
  rule_name: string;
  outcome: RuleOutcome;
  severity: RuleSeverity;
  recommended_action: string;
  summary: string;
  evidence_json: Record<string, unknown>;
  rule_version: string;
  created_at: string;
}

export interface ReviewTask {
  task_id: string;
  application_id: string;
  assigned_to: string;
  priority: 'Low' | 'Medium' | 'High';
  status: 'open' | 'resolved' | 'escalated';
  reviewer_action: ReviewStatus | null;
  reviewer_notes: string;
  updated_at: string;
}

export interface AuditEvent {
  event_id: string;
  actor: string;
  actor_role: string;
  action: string;
  entity_id: string;
  timestamp: string;
  correlation_id: string;
  before_after_reference: Record<string, unknown>;
}

export interface OnboardingDispatchLog {
  dispatch_id: string;
  application_id: string;
  idempotency_key: string;
  attempts: number;
  status: 'delivered' | 'queued_retry' | 'failed_fallback';
  endpoint: string;
  http_status: number;
  latency_ms: number;
  timestamp: string;
  message: string;
}

export interface KycApplication {
  application_id: string;
  application_date: string;
  submitted_name: string;
  submitted_dob: string;
  mobile_last4: string;
  channel: 'Web Portal' | 'Mobile App' | 'Branch Assisted';
  created_at: string;
  workflow_outcome: WorkflowOutcome;
  recommended_next_action: string;
  primary_reason_code: RuleId;
  reason_codes: RuleId[];
  risk_level: RiskLevel;
  review_status: ReviewStatus;
  possible_duplicate_flag: 'No' | 'Possible duplicate';
  expected_review_outcome?: string;
  synthetic_risk_label?: RiskLevel;
  processing_latency_ms: number;
  rule_version: string;
  idempotency_key?: string;
  dataset_split: 'dev' | 'holdout' | 'user_submitted';
  applicant_recapture_draft?: string;
  onboarding_dispatch?: OnboardingDispatchLog;
}

export interface KycApplicationDetail {
  application: KycApplication;
  documents: KycDocument[];
  extracted_fields: ExtractedField[];
  validations: ValidationResult[];
  review_task: ReviewTask;
  audit_events: AuditEvent[];
}

export interface RuleConfig {
  rule_version: string;
  ocr_confidence_threshold: number;
  name_similarity_threshold: number;
  enable_cross_case_duplicate_scan: boolean;
  strict_pin_city_validation: boolean;
  simulate_onboarding_api_failure: boolean;
  updated_at: string;
  updated_by: string;
}

export interface OperationalMetrics {
  total_applications: number;
  by_outcome: {
    ready_for_analyst_confirmation: number;
    request_document: number;
    manual_investigation: number;
  };
  by_risk: {
    Low: number;
    Medium: number;
    High: number;
  };
  by_review_status: {
    pending_review: number;
    approved_next_step: number;
    recapture_requested: number;
    escalated_investigation: number;
  };
  exception_counts_by_rule: Array<{
    rule_id: RuleId;
    label: string;
    count: number;
  }>;
  avg_processing_latency_ms: number;
  p95_processing_latency_ms: number;
  auto_prefill_field_rate: number;
  first_time_right_rate: number;
  low_confidence_routed_rate: number;
  audit_coverage_rate: number;
  rule_version: string;
}

export interface RuleEvaluationMetric {
  rule_id: RuleId;
  scenario_label: string;
  expected_positive: number;
  predicted_positive: number;
  true_positive: number;
  false_positive: number;
  false_negative: number;
  precision: number;
  recall: number;
  f1: number;
}

export interface EvaluationCaseRow {
  application_id: string;
  dataset_split: 'dev' | 'holdout';
  customer_name: string;
  expected_label: string;
  expected_rule: RuleId;
  expected_outcome: WorkflowOutcome;
  actual_rule: RuleId;
  actual_outcome: WorkflowOutcome;
  actual_reason_codes: RuleId[];
  matched_exact: boolean;
  matched_workflow: boolean;
  failure_note: string | null;
}

export interface EvaluationReport {
  split: 'all' | 'dev' | 'holdout';
  rule_version: string;
  total_evaluated: number;
  workflow_accuracy: number;
  exact_rule_accuracy: number;
  overall_exception_recall: number;
  overall_exception_precision: number;
  overall_f1: number;
  low_confidence_safety_rate: number;
  field_exact_match: Array<{
    field: string;
    total: number;
    matched: number;
    rate: number;
  }>;
  confidence_calibration: Array<{
    bucket: string;
    total: number;
    flagged_for_review: number;
    avg_confidence: number;
  }>;
  by_rule: RuleEvaluationMetric[];
  cases: EvaluationCaseRow[];
}

export interface DataDictionaryEntry {
  field_or_prefix: string;
  description: string;
  data_type: string;
}

export interface VideoKycFrameTensor {
  step_label: string;
  width: number;
  height: number;
  rgb: number[];
}

export interface VideoKycVerifyPayload {
  application_id: string;
  frames: VideoKycFrameTensor[];
  reference_id_frame: VideoKycFrameTensor;
  thresholds?: {
    face_match_threshold?: number;
    anti_spoof_threshold?: number;
    min_motion_delta?: number;
  };
}

export interface VideoKycFrameReport {
  frame_index: number;
  step_label: string;
  quality: {
    laplacian_sharpness: number;
    exposure_mean: number;
    contrast_std: number;
    glare_ratio: number;
    quality_status: 'good' | 'blurry' | 'low_light' | 'glare_or_overexposed';
    passed: boolean;
  };
  face: {
    detected: boolean;
    face_count: number;
    detector: string;
    bbox: { x: number; y: number; w: number; h: number };
    centroid: { x: number; y: number };
  };
  motion_delta_from_prev: number;
  eye_region_contrast: number;
  pad_cnn: {
    genuine_probability: number;
    spoof_risk_score: number;
    moire_artifact_index: number;
    chromaticity_score: number;
    verdict: string;
  } | null;
}

export interface VideoKycRuleOutcome {
  rule_id: string;
  name: string;
  outcome: 'PASS' | 'FAIL';
  severity: 'info' | 'medium' | 'high';
  detail: string;
}

export interface VideoKycVerificationResult {
  application_id: string;
  workflow_outcome:
    | 'ready_for_analyst_confirmation'
    | 'request_recapture'
    | 'manual_investigation';
  recommended_action: string;
  primary_rule: string;
  failed_rules: string[];
  risk_level: RiskLevel;
  execution_time_ms: number;
  runtime: {
    python_version: string;
    opencv_available: boolean;
    pytorch_available: boolean;
    engine_mode: string;
  };
  liveness: {
    passed: boolean;
    max_frame_motion_mad: number;
    head_turn_centroid_shift: number;
    blink_eye_contrast_delta: number;
    blink_detected: boolean;
    head_movement_detected: boolean;
    static_replay_suspected: boolean;
  };
  anti_spoof_pad_cnn: {
    passed: boolean;
    genuine_probability: number;
    spoof_risk_score: number;
    moire_artifact_index: number;
    chromaticity_score: number;
    threshold: number;
  };
  face_match_cnn: {
    passed: boolean;
    cosine_similarity: number;
    l2_distance: number;
    threshold: number;
    live_embedding_preview: number[];
    reference_embedding_preview: number[];
    cnn_telemetry: {
      architecture?: string;
      runtime_backend?: string;
      embedding_dim?: number;
      conv1_filter_activations?: number[];
    };
  };
  frames: VideoKycFrameReport[];
  rules: VideoKycRuleOutcome[];
  audit_event_id?: string;
}

export interface VideoKycHistoryEntry {
  session_id: string;
  application_id: string;
  timestamp: string;
  actor: string;
  workflow_outcome: VideoKycVerificationResult['workflow_outcome'];
  primary_rule: string;
  risk_level: RiskLevel;
  cosine_similarity: number;
  pad_genuine_probability: number;
  liveness_passed: boolean;
  execution_time_ms: number;
  engine_mode: string;
}

