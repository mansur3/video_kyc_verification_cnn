import crypto from 'node:crypto';
import type {
  ExtractedField,
  KycDocument,
  RiskLevel,
  RuleConfig,
  RuleId,
  ValidationResult,
  WorkflowOutcome,
} from '../shared/kycTypes.ts';
import {
  compareNames,
  normaliseDate,
  normaliseWhitespace,
  validateIndianAddress,
} from './normalizer.ts';

export interface EvaluationInput {
  application_id: string;
  submitted_name: string;
  submitted_dob: string;
  possible_duplicate_flag: 'No' | 'Possible duplicate';
  cross_case_duplicate_matches: string[];
  documents: KycDocument[];
  extracted_fields: ExtractedField[];
}

export interface EngineOutput {
  validations: ValidationResult[];
  workflow_outcome: WorkflowOutcome;
  recommended_next_action: string;
  primary_reason_code: RuleId;
  reason_codes: RuleId[];
  risk_level: RiskLevel;
  applicant_recapture_draft?: string;
}

function getFieldValue(
  fields: ExtractedField[],
  name: ExtractedField['field_name'],
): { raw: string; effective: string; confidence: number | null; corrected: boolean } {
  const f = fields.find((x) => x.field_name === name);
  if (!f) return { raw: '', effective: '', confidence: null, corrected: false };
  const effective = f.corrected_value?.trim() ? f.corrected_value.trim() : f.raw_value;
  return {
    raw: f.raw_value,
    effective,
    confidence: f.confidence,
    corrected: Boolean(f.corrected_value?.trim()),
  };
}

/**
 * Deterministic KYC Rules Engine (Section 8 of the FDE Case Brief).
 * Never auto-rejects an applicant and never makes an unreviewable final KYC approval.
 */
export function runDeterministicRules(
  input: EvaluationInput,
  config: RuleConfig,
): EngineOutput {
  const now = new Date().toISOString();
  const validations: ValidationResult[] = [];
  const makeId = (ruleId: RuleId) =>
    `VAL-${input.application_id}-${ruleId}-${crypto.randomBytes(2).toString('hex')}`;

  const aadhaarDoc = input.documents.find((d) => d.document_type === 'Aadhaar');
  const panDoc = input.documents.find((d) => d.document_type === 'PAN');
  const addressDoc = input.documents.find((d) => d.document_type === 'Address proof');

  // -------------------------------------------------------------------------
  // 1. DOC-001: Required document presence check
  // -------------------------------------------------------------------------
  const missingDocs: string[] = [];
  for (const requiredType of ['Aadhaar', 'PAN', 'Address proof'] as const) {
    const doc = input.documents.find((d) => d.document_type === requiredType);
    if (!doc || doc.quality_status === 'Missing') {
      missingDocs.push(requiredType);
    }
  }
  const panNumberField = getFieldValue(input.extracted_fields, 'pan_number_masked');
  if (panDoc && panDoc.quality_status !== 'Missing' && !panNumberField.effective) {
    if (!missingDocs.includes('PAN')) missingDocs.push('PAN');
  }

  validations.push({
    validation_id: makeId('DOC-001'),
    application_id: input.application_id,
    rule_id: 'DOC-001',
    rule_name: 'Required Document Presence',
    outcome: missingDocs.length > 0 ? 'FAIL' : 'PASS',
    severity: missingDocs.length > 0 ? 'medium' : 'info',
    recommended_action:
      missingDocs.length > 0 ? 'Request missing document' : 'Proceed to readability check',
    summary:
      missingDocs.length > 0
        ? `Required document(s) missing: ${missingDocs.join(', ')}.`
        : 'All 3 mandatory documents (Aadhaar, PAN, Address proof) are present.',
    evidence_json: {
      required_documents: ['Aadhaar', 'PAN', 'Address proof'],
      missing_documents: missingDocs,
      document_statuses: input.documents.map((d) => ({
        type: d.document_type,
        status: d.quality_status,
      })),
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 2. IMG-001: Corrupt / unreadable image check
  // -------------------------------------------------------------------------
  const unreadableDocs = input.documents.filter((d) => d.quality_status === 'Unreadable');
  validations.push({
    validation_id: makeId('IMG-001'),
    application_id: input.application_id,
    rule_id: 'IMG-001',
    rule_name: 'Document Readability & Integrity',
    outcome: unreadableDocs.length > 0 ? 'FAIL' : 'PASS',
    severity: unreadableDocs.length > 0 ? 'medium' : 'info',
    recommended_action:
      unreadableDocs.length > 0 ? 'Request recapture' : 'Proceed to OCR confidence check',
    summary:
      unreadableDocs.length > 0
        ? `Unreadable file detected for ${unreadableDocs.map((d) => d.document_type).join(', ')}. OCR output cannot be trusted.`
        : 'All uploaded documents passed basic file corruption and readability checks.',
    evidence_json: {
      unreadable_documents: unreadableDocs.map((d) => ({
        type: d.document_type,
        status: d.quality_status,
        ocr_confidence: d.ocr_confidence,
      })),
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 3. OCR-001: Critical field / document OCR confidence threshold
  // -------------------------------------------------------------------------
  const lowConfDocs = input.documents.filter(
    (d) =>
      d.quality_status !== 'Missing' &&
      d.quality_status !== 'Unreadable' &&
      (d.quality_status === 'Blurred / low quality' ||
        (d.ocr_confidence !== null && d.ocr_confidence < config.ocr_confidence_threshold)),
  );
  validations.push({
    validation_id: makeId('OCR-001'),
    application_id: input.application_id,
    rule_id: 'OCR-001',
    rule_name: 'OCR Confidence Threshold',
    outcome: lowConfDocs.length > 0 ? 'FAIL' : 'PASS',
    severity: lowConfDocs.length > 0 ? 'medium' : 'info',
    recommended_action:
      lowConfDocs.length > 0
        ? 'Human review or recapture'
        : 'Proceed to cross-document comparison',
    summary:
      lowConfDocs.length > 0
        ? `${lowConfDocs
            .map((d) => `${d.document_type} (${d.ocr_confidence ?? 'N/A'} < ${config.ocr_confidence_threshold})`)
            .join(', ')} fell below configured OCR threshold.`
        : `All readable documents meet or exceed OCR confidence threshold (${config.ocr_confidence_threshold.toFixed(2)}).`,
    evidence_json: {
      threshold: config.ocr_confidence_threshold,
      flagged_documents: lowConfDocs.map((d) => ({
        type: d.document_type,
        quality_status: d.quality_status,
        ocr_confidence: d.ocr_confidence,
      })),
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 4. MATCH-001: Name consistency across submitted form, Aadhaar, and PAN
  // -------------------------------------------------------------------------
  const aadhaarName = getFieldValue(input.extracted_fields, 'aadhaar_name');
  const panName = getFieldValue(input.extracted_fields, 'pan_name');

  const comparisons: Array<{
    pair: string;
    left: string;
    right: string;
    score: number;
    variantKind: string;
  }> = [];

  if (aadhaarDoc && aadhaarDoc.quality_status !== 'Missing' && aadhaarName.effective) {
    const cmp = compareNames(input.submitted_name, aadhaarName.effective);
    comparisons.push({
      pair: 'Submitted vs Aadhaar',
      left: input.submitted_name,
      right: aadhaarName.effective,
      score: cmp.score,
      variantKind: cmp.variantKind,
    });
  }
  if (panDoc && panDoc.quality_status !== 'Missing' && panName.effective) {
    const cmp = compareNames(input.submitted_name, panName.effective);
    comparisons.push({
      pair: 'Submitted vs PAN',
      left: input.submitted_name,
      right: panName.effective,
      score: cmp.score,
      variantKind: cmp.variantKind,
    });
  }
  if (
    aadhaarDoc &&
    panDoc &&
    aadhaarDoc.quality_status !== 'Missing' &&
    panDoc.quality_status !== 'Missing' &&
    aadhaarName.effective &&
    panName.effective
  ) {
    const cmp = compareNames(aadhaarName.effective, panName.effective);
    comparisons.push({
      pair: 'Aadhaar vs PAN',
      left: aadhaarName.effective,
      right: panName.effective,
      score: cmp.score,
      variantKind: cmp.variantKind,
    });
  }

  const failedNameComparisons = comparisons.filter(
    (c) => c.score < config.name_similarity_threshold,
  );
  const variantOnlyWarnings = comparisons.filter(
    (c) =>
      c.score >= config.name_similarity_threshold &&
      c.variantKind === 'formatting_or_initial',
  );

  validations.push({
    validation_id: makeId('MATCH-001'),
    application_id: input.application_id,
    rule_id: 'MATCH-001',
    rule_name: 'Cross-Document Name Consistency',
    outcome:
      failedNameComparisons.length > 0
        ? 'FAIL'
        : variantOnlyWarnings.length > 0
          ? 'WARN'
          : 'PASS',
    severity: failedNameComparisons.length > 0 ? 'medium' : 'info',
    recommended_action:
      failedNameComparisons.length > 0 ? 'Manual review' : 'Name consistent across available docs',
    summary:
      failedNameComparisons.length > 0
        ? `Name discrepancy detected (${failedNameComparisons
            .map((c) => `${c.pair}: "${c.left}" vs "${c.right}" [${(c.score * 100).toFixed(0)}%]`)
            .join('; ')}). Threshold: ${(config.name_similarity_threshold * 100).toFixed(0)}%.`
        : variantOnlyWarnings.length > 0
          ? 'Minor formatting or initial variant detected; within safe similarity threshold.'
          : 'Customer name matches across submitted form and extracted identity documents.',
    evidence_json: {
      threshold: config.name_similarity_threshold,
      comparisons,
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 5. MATCH-002: Date of Birth consistency (High-priority identity conflict)
  // -------------------------------------------------------------------------
  const submittedDobNorm = normaliseDate(input.submitted_dob);
  const aadhaarDob = getFieldValue(input.extracted_fields, 'aadhaar_dob');
  const panDob = getFieldValue(input.extracted_fields, 'pan_dob');
  const aadhaarDobNorm = normaliseDate(aadhaarDob.effective);
  const panDobNorm = normaliseDate(panDob.effective);

  const dobConflicts: Array<{ source: string; expected: string; extracted: string }> = [];
  if (aadhaarDoc && aadhaarDoc.quality_status !== 'Missing' && aadhaarDobNorm) {
    if (aadhaarDobNorm !== submittedDobNorm) {
      dobConflicts.push({
        source: 'Aadhaar OCR',
        expected: submittedDobNorm,
        extracted: aadhaarDobNorm,
      });
    }
  }
  if (panDoc && panDoc.quality_status !== 'Missing' && panDobNorm) {
    if (panDobNorm !== submittedDobNorm) {
      dobConflicts.push({
        source: 'PAN OCR',
        expected: submittedDobNorm,
        extracted: panDobNorm,
      });
    }
  }

  validations.push({
    validation_id: makeId('MATCH-002'),
    application_id: input.application_id,
    rule_id: 'MATCH-002',
    rule_name: 'Date of Birth Consistency',
    outcome: dobConflicts.length > 0 ? 'FAIL' : 'PASS',
    severity: dobConflicts.length > 0 ? 'high' : 'info',
    recommended_action:
      dobConflicts.length > 0 ? 'Manual review (High Priority)' : 'DOB consistent',
    summary:
      dobConflicts.length > 0
        ? `Critical DOB conflict: Submitted ${submittedDobNorm} differs from ${dobConflicts
            .map((c) => `${c.source} (${c.extracted})`)
            .join(', ')}.`
        : `Date of birth (${submittedDobNorm}) is consistent across submitted form and identity documents.`,
    evidence_json: {
      submitted_dob: submittedDobNorm,
      aadhaar_dob: aadhaarDobNorm || null,
      pan_dob: panDobNorm || null,
      conflicts: dobConflicts,
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 6. ADDR-001: Address PIN / City / State validation
  // -------------------------------------------------------------------------
  const addrCity = getFieldValue(input.extracted_fields, 'address_city');
  const addrState = getFieldValue(input.extracted_fields, 'address_state');
  const addrPin = getFieldValue(input.extracted_fields, 'address_pin');

  let addrOutcome: 'PASS' | 'FAIL' = 'PASS';
  let addrSummary = 'Address PIN, city, and state combination is consistent.';
  let addrEvidence: Record<string, unknown> = {
    city: addrCity.effective,
    state: addrState.effective,
    pin: addrPin.effective,
  };

  if (addressDoc && addressDoc.quality_status === 'Readable') {
    const check = validateIndianAddress(
      addrCity.effective,
      addrState.effective,
      addrPin.effective,
      config.strict_pin_city_validation,
    );
    addrOutcome = check.valid ? 'PASS' : 'FAIL';
    addrSummary = check.reason;
    addrEvidence = {
      city: normaliseWhitespace(addrCity.effective),
      state: normaliseWhitespace(addrState.effective),
      pin: normaliseWhitespace(addrPin.effective),
      pin_format_valid: check.pinFormatValid,
      city_state_consistent: check.cityStateConsistent,
      pin_prefix_consistent: check.pinPrefixConsistent,
      expected_prefixes: check.expectedPrefixes,
    };
  } else {
    addrSummary = 'Address consistency deferred because address proof is missing or unreadable.';
  }

  validations.push({
    validation_id: makeId('ADDR-001'),
    application_id: input.application_id,
    rule_id: 'ADDR-001',
    rule_name: 'Address PIN / City / State Validation',
    outcome: addrOutcome,
    severity: addrOutcome === 'FAIL' ? 'medium' : 'info',
    recommended_action: addrOutcome === 'FAIL' ? 'Manual review' : 'Address format validated',
    summary: addrSummary,
    evidence_json: addrEvidence,
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 7. DUP-001: Duplicate application screening
  // -------------------------------------------------------------------------
  const isFlaggedDuplicate = input.possible_duplicate_flag === 'Possible duplicate';
  const crossMatches = config.enable_cross_case_duplicate_scan
    ? input.cross_case_duplicate_matches
    : [];
  const dupTriggered = isFlaggedDuplicate || crossMatches.length > 0;

  validations.push({
    validation_id: makeId('DUP-001'),
    application_id: input.application_id,
    rule_id: 'DUP-001',
    rule_name: 'Duplicate Application Screening',
    outcome: dupTriggered ? 'FAIL' : 'PASS',
    severity: dupTriggered ? 'high' : 'info',
    recommended_action: dupTriggered
      ? 'Investigate duplicate (do not auto-reject)'
      : 'No duplicate indicator detected',
    summary: dupTriggered
      ? `Potential duplicate candidate identified (${
          isFlaggedDuplicate ? 'screening indicator flagged' : ''
        }${isFlaggedDuplicate && crossMatches.length > 0 ? '; ' : ''}${
          crossMatches.length > 0 ? `matched against ${crossMatches.join(', ')}` : ''
        }). Routed for human investigation.`
      : 'No duplicate screening match found against active onboarding applications.',
    evidence_json: {
      screening_flag: input.possible_duplicate_flag,
      cross_case_matches: crossMatches,
      cross_case_scan_enabled: config.enable_cross_case_duplicate_scan,
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  // -------------------------------------------------------------------------
  // 8. PASS-001 & Workflow Routing (Deterministic Priority Order)
  // -------------------------------------------------------------------------
  const failedRules = validations.filter((v) => v.outcome === 'FAIL');
  const allPassed = failedRules.length === 0;

  validations.push({
    validation_id: makeId('PASS-001'),
    application_id: input.application_id,
    rule_id: 'PASS-001',
    rule_name: 'All Deterministic Checks Consistent',
    outcome: allPassed ? 'PASS' : 'FAIL',
    severity: 'info',
    recommended_action: allPassed
      ? 'Ready for analyst confirmation'
      : 'Resolve upstream exception rules first',
    summary: allPassed
      ? 'All required documents are present, readable, above confidence threshold, and cross-document consistent. Ready for analyst confirmation (not final KYC approval).'
      : `${failedRules.length} exception rule(s) triggered: ${failedRules.map((r) => r.rule_id).join(', ')}.`,
    evidence_json: {
      failed_rule_ids: failedRules.map((r) => r.rule_id),
      auto_final_approval_prohibited: true,
    },
    rule_version: config.rule_version,
    created_at: now,
  });

  if (allPassed) {
    return {
      validations,
      workflow_outcome: 'ready_for_analyst_confirmation',
      recommended_next_action: 'Ready for analyst confirmation',
      primary_reason_code: 'PASS-001',
      reason_codes: ['PASS-001'],
      risk_level: 'Low',
    };
  }

  // Deterministic priority ranking for primary reason & workflow routing
  const priorityOrder: RuleId[] = [
    'DUP-001',
    'MATCH-002',
    'DOC-001',
    'IMG-001',
    'OCR-001',
    'MATCH-001',
    'ADDR-001',
  ];

  const failedIds = failedRules.map((r) => r.rule_id);
  const primaryReason =
    priorityOrder.find((id) => failedIds.includes(id)) ?? failedIds[0];

  const hasHighRisk =
    failedIds.includes('DUP-001') || failedIds.includes('MATCH-002');
  const risk_level: RiskLevel = hasHighRisk ? 'High' : 'Medium';

  // Three explicit workflow outcomes from Section 3 Problem Statement:
  // (1) ready_for_analyst_confirmation
  // (2) request_document (clearer / missing document)
  // (3) manual_investigation (mismatches, PIN conflicts, duplicates)
  let workflow_outcome: WorkflowOutcome = 'manual_investigation';
  let recommended_next_action = 'Manual investigation required';

  if (
    !hasHighRisk &&
    !failedIds.includes('MATCH-001') &&
    !failedIds.includes('ADDR-001') &&
    (failedIds.includes('DOC-001') ||
      failedIds.includes('IMG-001') ||
      failedIds.includes('OCR-001'))
  ) {
    workflow_outcome = 'request_document';
    if (primaryReason === 'DOC-001') {
      recommended_next_action = `Request missing document (${missingDocs.join(', ')})`;
    } else if (primaryReason === 'IMG-001') {
      recommended_next_action = `Request recapture (${unreadableDocs.map((d) => d.document_type).join(', ')})`;
    } else {
      recommended_next_action = `Request clearer upload or review (${lowConfDocs.map((d) => d.document_type).join(', ')})`;
    }
  } else {
    workflow_outcome = 'manual_investigation';
    switch (primaryReason) {
      case 'DUP-001':
        recommended_next_action = 'Investigate potential duplicate application';
        break;
      case 'MATCH-002':
        recommended_next_action = 'Manual investigation: Date of birth conflict';
        break;
      case 'MATCH-001':
        recommended_next_action = 'Manual review: Name mismatch across documents';
        break;
      case 'ADDR-001':
        recommended_next_action = 'Manual review: Address PIN / city inconsistency';
        break;
      default:
        recommended_next_action = 'Manual review required';
    }
  }

  // Deterministic plain-language applicant recapture guidance (no LLM hallucination risk)
  let applicant_recapture_draft: string | undefined;
  if (
    failedIds.includes('DOC-001') ||
    failedIds.includes('IMG-001') ||
    failedIds.includes('OCR-001')
  ) {
    const bulletItems: string[] = [];
    if (missingDocs.length > 0) {
      bulletItems.push(
        `- Upload a clear copy of your missing document(s): ${missingDocs.join(', ')}.`,
      );
    }
    if (unreadableDocs.length > 0) {
      bulletItems.push(
        `- Re-upload your ${unreadableDocs.map((d) => d.document_type).join(', ')} — the submitted file could not be read clearly. Ensure all four corners are visible on a flat, well-lit surface without glare.`,
      );
    }
    if (lowConfDocs.length > 0) {
      bulletItems.push(
        `- Re-capture your ${lowConfDocs.map((d) => d.document_type).join(', ')} in sharper focus so text and dates are clearly legible.`,
      );
    }
    applicant_recapture_draft = [
      `Dear ${input.submitted_name},`,
      '',
      `Thank you for submitting onboarding application ${input.application_id}. Before our KYC team can complete verification, please provide the following update(s):`,
      ...bulletItems,
      '',
      'Please upload the updated file through the secure onboarding portal or visit your nearest branch. Do not reply with identity documents via email.',
    ].join('\n');
  }

  return {
    validations,
    workflow_outcome,
    recommended_next_action,
    primary_reason_code: primaryReason,
    reason_codes: failedIds,
    risk_level,
    applicant_recapture_draft,
  };
}
