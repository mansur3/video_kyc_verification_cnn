export interface PainPointRow {
  activity: string;
  painPoint: string;
  businessConsequence: string;
  solutionControl: string;
}

export interface StakeholderRow {
  stakeholder: string;
  need: string;
  fdeDeliverable: string;
}

export interface ObjectiveTargetRow {
  objective: string;
  measurement: string;
  target: string;
}

export interface RoadmapPhase {
  phase: string;
  scope: string;
  effort: string;
  dependencies: string;
  keyRisks: string;
  exitCriteria: string;
  expectedValue: string;
}

export interface FdeQuestionItem {
  number: number;
  question: string;
  answer: string;
}

export interface ArchitectureLayer {
  id: string;
  name: string;
  technology: string;
  responsibility: string;
  productionEvolution: string;
  failureFallback: string;
}

export interface SecurityChecklistItem {
  category: string;
  control: string;
  mvpImplementation: string;
  productionRequirement: string;
}

export interface DeploymentTarget {
  id: 'docker' | 'cloudrun' | 'kubernetes' | 'cicd';
  title: string;
  subtitle: string;
  bestFor: string;
  filePath: string;
  highlights: string[];
  manifest: string;
  commands: string[];
}

export const CURRENT_STATE_PAIN_POINTS: PainPointRow[] = [
  {
    activity: 'Receive uploads',
    painPoint: 'Files may be missing, rotated, blurred, or unsupported',
    businessConsequence: 'Rework and longer onboarding time',
    solutionControl: 'Pre-OCR file validation + IMG-001 / DOC-001 instant recapture drafts',
  },
  {
    activity: 'Read documents',
    painPoint: 'Analysts manually inspect and type values across 3 documents',
    businessConsequence: 'High handling effort and transcription errors',
    solutionControl: 'Candidate extraction with per-field confidence and bounding box metadata',
  },
  {
    activity: 'Compare fields',
    painPoint: 'Names, dates of birth, and addresses checked manually by eye',
    businessConsequence: 'Inconsistent decisions and missed mismatches',
    solutionControl: 'Deterministic normalizer + MATCH-001, MATCH-002, and ADDR-001 checks',
  },
  {
    activity: 'Check completeness',
    painPoint: 'Required documents verified case by case in flat queues',
    businessConsequence: 'Applications wait in queues unnecessarily',
    solutionControl: 'Automated three-way triage and risk-prioritised queue ordering',
  },
  {
    activity: 'Escalate exceptions',
    painPoint: 'Reasons recorded inconsistently across spreadsheets or email',
    businessConsequence: 'Poor auditability and difficult workload prioritisation',
    solutionControl: 'Explicit versioned reason codes, evidence JSON, and ReviewTask routing',
  },
  {
    activity: 'Update onboarding system',
    painPoint: 'Data copied manually between document storage and core banking',
    businessConsequence: 'Duplicate effort and integration errors',
    solutionControl: 'Idempotent sandbox onboarding API handoff with retry dead-letter logging',
  },
];

export const STAKEHOLDER_MAP: StakeholderRow[] = [
  {
    stakeholder: 'KYC operations analyst',
    need: 'Clear extracted fields, mismatch evidence, and next action on one screen',
    fdeDeliverable: 'Side-by-side comparison workbench, inline audited field edits, and 1-click actions',
  },
  {
    stakeholder: 'KYC team lead',
    need: 'Queue visibility, SLA priority ranking, and workload metrics',
    fdeDeliverable: 'Live metrics view, risk-prioritised queue, and configurable thresholds',
  },
  {
    stakeholder: 'Compliance / risk',
    need: 'Traceable decisions, controlled access, and policy alignment',
    fdeDeliverable: 'Versioned deterministic rules, RBAC enforcement, and immutable AuditEvent ledger',
  },
  {
    stakeholder: 'Digital onboarding product owner',
    need: 'Faster, lower-friction onboarding and fewer drop-offs',
    fdeDeliverable: 'First-time-right tracking and plain-language applicant recapture guidance',
  },
  {
    stakeholder: 'IT / platform team',
    need: 'Secure, supportable APIs, retries, observability, and repeatable deployment',
    fdeDeliverable: 'Typed REST API contract, Docker Compose, Cloud Run, K8s manifests, and CI gate',
  },
  {
    stakeholder: 'Applicant / branch staff',
    need: 'Actionable instructions when a document is missing or blurred',
    fdeDeliverable: 'Deterministic recapture instructions naming exact missing/blurred documents',
  },
];

export const MVP_OBJECTIVES: ObjectiveTargetRow[] = [
  {
    objective: 'Reduce manual data entry',
    measurement: 'Share of required fields extracted and prefilled',
    target: '>= 90% on a controlled, readable sample',
  },
  {
    objective: 'Improve data quality',
    measurement: 'Field-level exact-match accuracy against labelled test values',
    target: '>= 95% on clean synthetic records',
  },
  {
    objective: 'Catch inconsistencies',
    measurement: 'Recall of seeded mismatch cases',
    target: '>= 95% on test cases',
  },
  {
    objective: 'Handle poor-quality files safely',
    measurement: 'Low-confidence cases routed to recapture/review',
    target: '100% below configured threshold routed',
  },
  {
    objective: 'Improve traceability',
    measurement: 'Every outcome has rule version, evidence, and timestamp',
    target: '100% of processed cases',
  },
  {
    objective: 'Avoid unsafe automation',
    measurement: 'No automatic final rejection or identity confirmation',
    target: 'Human approval required for final decision',
  },
];

export const FDE_PLAYBOOK_QUESTIONS: FdeQuestionItem[] = [
  {
    number: 11,
    question:
      'Which operational problem is costing the client the most: data entry, poor document quality, inconsistency detection, or queue management? What evidence would confirm it?',
    answer:
      'Time-motion studies across 1,000–3,000 daily applications typically reveal two compounding cost drivers: (a) poor document quality causing multi-day recapture loops (rework touches a case 2–3 times) and (b) manual re-keying of readable documents. To confirm empirically in Phase 0 Discovery, measure time-in-stage per case, touch-count per application, percentage of cases bounced back to customers for blurry/missing docs, and QA audit error rates on re-typed fields.',
  },
  {
    number: 12,
    question:
      'Would you begin with OCR, a rules engine, or workflow integration? Explain the sequence and why.',
    answer:
      'Begin with the deterministic rules engine and core API data model first (using structured/synthetic inputs), then connect the analyst exception UI, then add image-based OCR/CV extraction, and finally integrate downstream core banking APIs. Starting with OCR first creates unvalidated text with nowhere safe to route exceptions; starting with rules + auditability establishes measurable ground-truth accuracy and human-in-the-loop safety before introducing noisy real-world imagery.',
  },
  {
    number: 13,
    question: 'What happens if OCR extracts a wrong DOB with high confidence?',
    answer:
      'High-confidence OCR hallucination is why single-source extraction must never be trusted blindly. Cross-document triangulation (MATCH-002 comparing customer-submitted DOB against both Aadhaar DOB and PAN DOB) catches single-document OCR misreads immediately and routes the case as High Priority. For cases where an analyst spots an error even when checks agree, the console requires human confirmation and preserves raw OCR alongside audited corrections.',
  },
  {
    number: 14,
    question:
      'How will you distinguish a genuine mismatch from transliteration, initials, or formatting differences?',
    answer:
      'Never use raw exact string match as a standalone rejection rule. First normalise whitespace, honorifics (Mr/Mrs/Shri), punctuation, and case without overwriting raw OCR. Compute both raw Levenshtein and token-sort similarity, plus initial-expansion matching ("R. Das" vs "Rahul Das"). Minor formatting/initial variants trigger a transparent WARN note for quick analyst confirmation, while surname or multi-token divergence below the configured threshold routes to Manual Review with both values displayed side by side.',
  },
  {
    number: 15,
    question:
      'How do you prevent duplicate uploads or retries from creating duplicate customer records?',
    answer:
      'Enforce two independent layers: (1) Technical idempotency via an Idempotency-Key header stored in a unique database constraint so network retries or double-clicks return the original application_id safely, and (2) Business-level duplicate screening (DUP-001) comparing masked identifiers and normalised Name + DOB + Mobile last-4 across existing cases, creating an Investigation task rather than auto-rejecting legitimate family members or re-applications.',
  },
  {
    number: 16,
    question: 'What data must never appear in application logs or LLM prompts?',
    answer:
      'Raw 12-digit Aadhaar numbers, full unmasked PAN numbers, full mobile numbers, raw document images/PDFs, authentication tokens, and unredacted customer PII must never enter stdout logs, APM traces, or external general-purpose LLM prompts. Store raw encrypted blobs in isolated object storage referenced only by opaque object keys and SHA-256 file hashes, and enforce server-side masking before persistence or telemetry emission.',
  },
  {
    number: 17,
    question:
      'How will the analyst correct an extracted field, and how will that correction be audited?',
    answer:
      'In the Case Detail workbench, analysts edit any candidate field inline without mutating the original raw OCR value. Submitting a correction stores a separate corrected_value attribute, triggers deterministic re-evaluation under the current rule_version, and appends an immutable AuditEvent containing actor, actor_role, timestamp, correlation_id, and exact before/after field diffs.',
  },
  {
    number: 18,
    question:
      'Which metric demonstrates business value: processing time, analyst minutes per case, first-time-right rate, exception recall, or onboarding completion?',
    answer:
      'No single metric is sufficient; pair efficiency with safety. Analyst minutes per case and onboarding completion rate prove operational ROI to the business owner, while exception recall (>=95% on mismatches) and low-confidence routing rate (100%) prove compliance safety to Risk. Improving speed while dropping recall is a net negative in BFSI.',
  },
  {
    number: 19,
    question:
      'What is the safest fallback when a document cannot be read or an external verification API is unavailable?',
    answer:
      'Fail safe to human handling and durable retry queues—never silently pass or auto-reject. Unreadable documents immediately trigger IMG-001 with a plain-language applicant recapture request. If the downstream onboarding API returns 5xx/timeouts, persist the approved handoff payload in an idempotent retry/dead-letter queue with exponential backoff while preserving the analyst decision.',
  },
  {
    number: 20,
    question:
      'What would you need from compliance, operations, and IT before a production pilot?',
    answer:
      'From Compliance/Legal: signed sign-off on Indian KYC/DPDP data residency, masking/retention/deletion schedules, and written confirmation of human-in-the-loop accountability. From Operations: agreed exception priority SLAs, calibrated rule thresholds on a holdout sample, and shadow-mode analyst sign-off. From IT/Security: private VPC/KMS encryption keys, SSO/RBAC group mapping, API rate limits, disaster recovery runbooks, and vulnerability scan clearance.',
  },
];

export const DELIVERY_ROADMAP: RoadmapPhase[] = [
  {
    phase: 'Phase 0 · Discovery',
    scope: 'Shadow analysts, map as-is portal/DMS/core-banking flow, collect policy rules and baseline handling times.',
    effort: '1–2 weeks',
    dependencies: 'Access to KYC ops leads, compliance policy docs, sample volume logs',
    keyRisks: 'Unwritten exception rules held only as tribal knowledge by senior analysts',
    exitCriteria: 'Validated problem statement, baseline handling time, agreed KPIs & non-goals',
    expectedValue: 'Prevents automating low-value steps; aligns compliance early',
  },
  {
    phase: 'Phase 1 · Data Foundation',
    scope: 'Define canonical 6-entity schema, data dictionary, masking rules, and stratified dev/holdout labelled datasets.',
    effort: '1 week',
    dependencies: 'Approved synthetic test fixtures and compliance masking spec',
    keyRisks: 'Tuning thresholds on holdout data causing inflated accuracy estimates',
    exitCriteria: 'Reproducible schema, data dictionary, and locked holdout evaluation suite',
    expectedValue: 'Objective benchmark for every downstream rule and OCR change',
  },
  {
    phase: 'Phase 2 · Rules-First MVP (Delivered Here)',
    scope: 'Build REST API, normalizer, 8 configurable deterministic rules, reason codes, and audit ledger.',
    effort: '2 weeks',
    dependencies: 'Finalised rule taxonomy (DOC/IMG/OCR/MATCH/ADDR/DUP/PASS)',
    keyRisks: 'Overly strict fuzzy matching flagging valid Indian transliteration variants',
    exitCriteria: '100% low-confidence safety and >=95% seeded mismatch recall in CI gate',
    expectedValue: 'Immediate consistency and auditability across all exceptions',
  },
  {
    phase: 'Phase 3 · Analyst Console (Delivered Here)',
    scope: 'Priority exception queue, side-by-side evidence view, audited inline corrections, and recapture drafting.',
    effort: '2 weeks',
    dependencies: 'Phase 2 API contract + analyst usability walkthrough',
    keyRisks: 'Analysts forced to switch between legacy DMS and new console',
    exitCriteria: 'Analyst resolves clean and exception cases on one screen with full audit trail',
    expectedValue: '35–50% reduction in analyst minutes per application',
  },
  {
    phase: 'Phase 4 · OCR / Computer Vision Extension',
    scope: 'Add OpenCV image quality scoring (blur/glare/skew), PaddleOCR/Cloud OCR sandbox, and bounding-box overlays.',
    effort: '3–4 weeks',
    dependencies: 'Legally sourced fictional document corpus + labelled field ground truth',
    keyRisks: 'Regional language scripts, low-light mobile photos, multi-page PDF utility bills',
    exitCriteria: 'Field-level exact match >=95% on clean docs; calibrated confidence routing',
    expectedValue: 'Eliminates manual transcription for ~80–90% of readable uploads',
  },
  {
    phase: 'Phase 5 · Enterprise Hardening',
    scope: 'Enterprise SSO/OIDC RBAC, KMS envelope encryption, S3/GCS private buckets, idempotent core-banking retries, OTEL.',
    effort: '3–4 weeks',
    dependencies: 'IT security architecture review, VPC peering, core-banking sandbox credentials',
    keyRisks: 'Core banking API rate limits or un-idempotent downstream endpoints',
    exitCriteria: 'Security checklist passed, pen-test clean, failover/retry drills verified',
    expectedValue: 'Production readiness aligned to banking infosec standards',
  },
  {
    phase: 'Phase 6 · Shadow-Mode Pilot',
    scope: 'Run alongside live operations in shadow mode on 10–20% volume; compare rule recommendations vs human outcomes.',
    effort: '2–3 weeks',
    dependencies: 'Compliance sign-off, shadow data pipeline, weekly ops calibration review',
    keyRisks: 'Distribution shift between synthetic data and live branch scans',
    exitCriteria: 'Measured precision/recall report, calibrated thresholds, formal Go/No-Go',
    expectedValue: 'De-risked rollout with quantified ROI before scaling to 3,000 cases/day',
  },
];

export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'frontend',
    name: '1. Analyst Console & Intake UI',
    technology: 'React 19 · TypeScript · Tailwind CSS v4 · Recharts',
    responsibility:
      'Risk-prioritised case queue, side-by-side submitted vs extracted evidence comparison, inline audited field edits, recapture drafting, and evaluation dashboards.',
    productionEvolution:
      'Connects behind Bank SSO (OIDC/SAML) with role claims mapped from enterprise IdP (Okta / Azure AD).',
    failureFallback:
      'Graceful error banners and retry actions; zero client-side storage of raw identity documents.',
  },
  {
    id: 'api',
    name: '2. Orchestration & API Gateway',
    technology: 'Node.js / Express 4 · Zod Schema Validation (FastAPI blueprint compatible)',
    responsibility:
      'Enforces /api/kyc/* REST contracts, RBAC checks, idempotency keys, server-side identifier masking, and request correlation IDs.',
    productionEvolution:
      'Deploy behind API Gateway with mTLS, per-client rate limiting, and JWT verification.',
    failureFallback:
      'Strict 400/403 schema rejection; idempotent replay returns original case ID rather than duplicating records.',
  },
  {
    id: 'ocr',
    name: '3. Document OCR & Python Video KYC CNN/CV Engine',
    technology: 'Python 3.11 · PyTorch CNN · OpenCV · FastAPI · NumPy · SciPy',
    responsibility:
      'Validates document file integrity/OCR quality and runs multi-frame Video KYC verification: Laplacian blur checks, Face ROI alignment, active liveness (blink + head turn), PAD-CNN anti-spoofing, and Siamese CNN 32-D facial embedding matching.',
    productionEvolution:
      'Runs as an independently scalable Python FastAPI container (video-kyc-cv) on GPU/CPU nodes behind internal VPC service mesh.',
    failureFallback:
      'Blurry video, failed liveness, suspected spoofing, or low CNN similarity route strictly to recapture or human investigation—never auto-rejecting.',
  },
  {
    id: 'rules',
    name: '4. Normalisation & Deterministic Rules Engine',
    technology: 'Pure Deterministic TypeScript Rules · Levenshtein/Token-Sort · Postal Directory',
    responsibility:
      'Standardises names, dates, and addresses without mutating raw OCR. Evaluates DOC-001 through PASS-001 with versioned configurable thresholds.',
    productionEvolution:
      'Config stored in versioned PostgreSQL table with dual-control approval (maker-checker) for threshold changes.',
    failureFallback:
      'Deterministic code guarantees 100% reproducibility for any historical rule_version; no LLM override allowed.',
  },
  {
    id: 'data',
    name: '5. Relational Ledger & Encrypted Object Store',
    technology: 'PostgreSQL 16 (Metadata & Audit) · MinIO / S3 / GCS (Isolated Documents)',
    responsibility:
      'Stores KycApplication, KycDocument, ExtractedField, ValidationResult, ReviewTask, and immutable append-only AuditEvent rows separately from raw files.',
    productionEvolution:
      'Cloud SQL / RDS Multi-AZ with CMEK encryption at rest, automated encrypted backups, and retention lifecycle policies.',
    failureFallback:
      'Transactional writes ensure every analyst decision is atomically paired with its AuditEvent.',
  },
  {
    id: 'handoff',
    name: '6. Core Banking Handoff & Observability',
    technology: 'Idempotent Webhook / REST Client · OpenTelemetry Structured Logs',
    responsibility:
      'Dispatches human-approved, normalised records to the downstream onboarding API while emitting non-PII latency and exception metrics.',
    productionEvolution:
      'Outbox pattern + dead-letter retry queue with exponential backoff and PagerDuty alerting on SLA breaches.',
    failureFallback:
      'On 5xx/timeout, analyst approval is preserved and payload queues safely for automated retry without losing audit state.',
  },
];

export const SECURITY_CHECKLIST: SecurityChecklistItem[] = [
  {
    category: 'Synthetic Data Boundary',
    control: 'Strict non-PII sandbox operation',
    mvpImplementation:
      'Bootstrapped exclusively with 40 masked synthetic records; persistent synthetic-only notice in workspace.',
    productionRequirement:
      'Air-gapped UAT vs Prod environments; automated DLP scanner blocking real Aadhaar/PAN patterns in non-prod.',
  },
  {
    category: 'Identifier Masking',
    control: 'Mask Aadhaar & PAN in UI, storage, and logs',
    mvpImplementation:
      'Server-side maskAadhaar() and maskPan() scrub any 12-digit Aadhaar or full PAN on intake and edits.',
    productionRequirement:
      'UIDAI-compliant Aadhaar Data Vault tokenisation for any regulated storage; zero PII in APM/log aggregators.',
  },
  {
    category: 'Access Control (RBAC)',
    control: 'Least-privilege role separation',
    mvpImplementation:
      'Server enforces role checks: Compliance Auditors are read-only on cases; Analysts cannot alter rule thresholds.',
    productionRequirement:
      'OIDC/SAML SSO with MFA, maker-checker approval on policy changes, and short-lived scoped access tokens.',
  },
  {
    category: 'Document Separation & Encryption',
    control: 'Isolate raw files from application metadata',
    mvpImplementation:
      'Documents referenced by opaque object_key + SHA-256 hash; MIME/size validated strictly via Zod.',
    productionRequirement:
      'TLS 1.3 in transit, AES-256 KMS CMEK at rest, pre-signed short-TTL URLs, and malware scanning on upload.',
  },
  {
    category: 'Immutable Auditability',
    control: 'Every decision and edit traceable',
    mvpImplementation:
      'Every ingestion, evaluation, field correction, threshold update, and decision appends an AuditEvent with correlation_id.',
    productionRequirement:
      'WORM (Write-Once-Read-Many) audit log export to bank SIEM with 5–8 year statutory retention policy.',
  },
  {
    category: 'Responsible AI Guardrails',
    control: 'Deterministic decisions & human accountability',
    mvpImplementation:
      'Zero LLM calls on document fields; 100% deterministic rule evaluation; PASS-001 still requires analyst confirmation.',
    productionRequirement:
      'Model risk management (MRM) sign-off, bias/transliteration testing across regional Indian names, periodic holdout audits.',
  },
];

export const EXPLICIT_NON_GOALS: string[] = [
  'Does NOT connect to live UIDAI, NSDL/PAN, CKYC, credit bureau, or government verification gateways.',
  'Does NOT make a legally binding KYC, AML, sanctions, PEP, or fraud determination.',
  'Does NOT perform biometric face matching, liveness detection, or automated signature verification.',
  'Does NOT accept real customer Aadhaar/PAN numbers, live PII, or production identity scans.',
  'Does NOT replace the bank’s core banking or customer onboarding system of record.',
  'Does NOT automatically reject applicants or final-approve identities without authorised human review.',
];

export const DEPLOYMENT_TARGETS: DeploymentTarget[] = [
  {
    id: 'docker',
    title: 'Docker & Docker Compose',
    subtitle: 'Repeatable local development & stakeholder demo stack',
    bestFor: 'Local engineering, offline FDE client demos, and integration testing with PostgreSQL + S3 + OTEL.',
    filePath: '/docker-compose.yml & /Dockerfile',
    highlights: [
      'Multi-stage Node 22 Alpine image running under non-root kycuser (least privilege).',
      'Built-in /api/health readiness check with isolated internal Docker bridge network.',
      'Bundles PostgreSQL 16 (metadata/audit), MinIO (S3-compatible document store), and OpenTelemetry Collector.',
    ],
    commands: [
      'docker compose up --build -d',
      'curl -s http://localhost:3000/api/health | jq',
      'docker compose logs -f kyc-workbench',
    ],
    manifest: `# docker-compose.yml (excerpt — full file in repository root)
services:
  kyc-workbench:
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: production
      DATABASE_URL: postgresql://kyc_app:\${POSTGRES_PASSWORD}@postgres:5432/kyc_processing
      OBJECT_STORAGE_ENDPOINT: http://minio:9000
      OTEL_EXPORTER_OTLP_ENDPOINT: http://otel-collector:4318
      KYC_SYNTHETIC_ONLY: "true"
    depends_on:
      postgres: { condition: service_healthy }
      minio: { condition: service_healthy }

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: kyc_processing
      POSTGRES_USER: kyc_app
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"`,
  },
  {
    id: 'cloudrun',
    title: 'Google Cloud Run (Mumbai · asia-south1)',
    subtitle: 'Managed regional serverless container deployment for Indian BFSI data residency',
    bestFor: 'Rapid pilot & sandbox hosting with zero server patching, automatic scaling (1–20 instances), and Secret Manager.',
    filePath: '/deploy/cloudrun.yaml',
    highlights: [
      'Pinned to asia-south1 (Mumbai) to align with RBI / Indian financial data localisation expectations.',
      'Private VPC connector with private-ranges-only egress to Cloud SQL & encrypted GCS document buckets.',
      'Database credentials mounted strictly from Secret Manager; dedicated least-privilege IAM service account.',
    ],
    commands: [
      'gcloud builds submit --tag asia-south1-docker.pkg.dev/$PROJECT_ID/kyc-repo/verisight-kyc:v1.0.0',
      'gcloud run services replace deploy/cloudrun.yaml --region asia-south1',
      'gcloud run services describe verisight-kyc-service --region asia-south1',
    ],
    manifest: `# deploy/cloudrun.yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: verisight-kyc-service
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "1"
        autoscaling.knative.dev/maxScale: "20"
        run.googleapis.com/vpc-access-connector: projects/PROJECT_ID/locations/asia-south1/connectors/kyc-private-vpc
        run.googleapis.com/vpc-access-egress: private-ranges-only
    spec:
      serviceAccountName: kyc-runtime-sa@PROJECT_ID.iam.gserviceaccount.com
      containers:
        - image: asia-south1-docker.pkg.dev/PROJECT_ID/kyc-repo/verisight-kyc:IMAGE_TAG
          ports: [{ containerPort: 3000 }]
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef: { key: latest, name: kyc-cloudsql-url }
          livenessProbe:
            httpGet: { path: /api/health, port: 3000 }`,
  },
  {
    id: 'kubernetes',
    title: 'Enterprise Kubernetes (Private Bank VPC / On-Prem)',
    subtitle: 'Zero-trust cluster deployment with HPA & strict NetworkPolicy',
    bestFor: 'Banks operating private GKE / EKS / OpenShift clusters requiring zero-downtime rolling updates and egress isolation.',
    filePath: '/deploy/k8s-deployment.yaml',
    highlights: [
      'Zero-downtime RollingUpdate (maxUnavailable: 0) with 3–15 pod HorizontalPodAutoscaler at 70% CPU.',
      'Hardened pod securityContext (runAsNonRoot: true, allowPrivilegeEscalation: false, drop ALL capabilities).',
      'Zero-Trust NetworkPolicy restricting egress strictly to internal PostgreSQL (5432) and Object Store (9000).',
    ],
    commands: [
      'kubectl create namespace bfsi-kyc --dry-run=client -o yaml | kubectl apply -f -',
      'kubectl apply -f deploy/k8s-deployment.yaml',
      'kubectl -n bfsi-kyc rollout status deployment/verisight-kyc',
    ],
    manifest: `# deploy/k8s-deployment.yaml (excerpt)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: verisight-kyc
  namespace: bfsi-kyc
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  template:
    spec:
      securityContext: { runAsNonRoot: true, runAsUser: 1001 }
      containers:
        - name: kyc-workbench
          image: registry.internal.bank/kyc/verisight-kyc:1.0.0
          securityContext:
            allowPrivilegeEscalation: false
            capabilities: { drop: ["ALL"] }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: kyc-zero-trust-egress
  namespace: bfsi-kyc
spec:
  policyTypes: [Ingress, Egress]
  egress:
    - to: [{ podSelector: { matchLabels: { app: kyc-postgres } } }]
      ports: [{ protocol: TCP, port: 5432 }]`,
  },
  {
    id: 'cicd',
    title: 'GitHub Actions CI/CD + Rule Regression Gate',
    subtitle: 'Automated quality, deterministic rule recall, and container security gate',
    bestFor: 'Preventing rule regressions or vulnerable container images from reaching staging or production.',
    filePath: '/.github/workflows/ci-cd.yml',
    highlights: [
      'Runs TypeScript typecheck (tsc --noEmit) and production Vite bundle verification on every PR.',
      'Executes the 40-case synthetic evaluation suite and FAILS the build if exception recall < 95% or low-confidence safety < 100%.',
      'Scans the built container image with Trivy (fails on CRITICAL/HIGH CVEs) before Artifact Registry push.',
    ],
    commands: [
      'npm run lint && npm run build',
      'npx tsx -e "import { kycStore } from \'./src/server/kycStore.ts\'; console.log(kycStore.getEvaluationReport(\'all\').overall_exception_recall)"',
      'docker build -t verisight-kyc:local .',
    ],
    manifest: `# .github/workflows/ci-cd.yml (excerpt)
jobs:
  verify-and-evaluate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "22", cache: npm }
      - run: npm ci && npm run lint && npm run build
      - name: Deterministic Rule Evaluation Regression Gate (40 Synthetic Cases)
        run: |
          npx tsx -e "
            import { kycStore } from './src/server/kycStore.ts';
            const r = kycStore.getEvaluationReport('all');
            if (r.overall_exception_recall < 95 || r.low_confidence_safety_rate < 100) {
              process.exit(1);
            }
          "
  container-build-and-deploy:
    needs: verify-and-evaluate
    steps:
      - run: docker build -t verisight-kyc:\${GITHUB_SHA::8} .
      - uses: aquasecurity/trivy-action@master
        with: { severity: CRITICAL,HIGH, exit-code: "1" }`,
  },
];
