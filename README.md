# VeriSight KYC — Intelligent KYC Document Processing (FDE Portfolio Case Study)

> **Important Compliance Notice**: This prototype operates **exclusively on synthetic, masked, fictional KYC records**. It is **not** a production KYC, AML, UIDAI, PAN, or fraud verification system and never performs automated final identity approval or applicant rejection. Human analyst approval is mandatory for every final decision.

## 1. Executive Summary
A mid-sized bank onboarding 1,000–3,000 customers daily across web, mobile, and branch channels faces slow manual data entry, inconsistent cross-document checks, and poor auditability. **VeriSight KYC** delivers a rules-first, human-in-the-loop document processing workflow:
- Ingests structured application metadata and supporting documents (Aadhaar, PAN, Address proof).
- Normalises names, dates, and address tokens without destroying raw OCR values.
- Executes 8 versioned, configurable deterministic rules (`DOC-001`, `IMG-001`, `OCR-001`, `MATCH-001`, `MATCH-002`, `ADDR-001`, `DUP-001`, `PASS-001`).
- Routes every case to one of three explicit workflow outcomes: **Ready for analyst confirmation**, **Request clearer/missing document**, or **Manual investigation**.
- Captures immutable `AuditEvent` records with correlation IDs and before/after diffs for every evaluation, field correction, threshold change, and reviewer decision.

## 2. Architecture
- **Frontend Console**: React 19 + TypeScript + Tailwind CSS v4 + Recharts.
- **Backend API**: Express 4 + Zod runtime validation + deterministic normalizer and rules engine (`server.ts`, `src/server/*`).
- **Python Video KYC CNN & Computer Vision Service (`/python_cv_service/`)**: Python 3.11 + PyTorch (`SiameseFaceEmbeddingCNN`, `AntiSpoofPADCNN`) + OpenCV (`cv2`) + FastAPI (`app.py`) + NumPy/SciPy for frame quality (Laplacian sharpness), Face ROI alignment, active liveness (blink/head turn), anti-spoofing, and 32-D CNN facial embedding similarity (`POST /api/kyc/video-kyc/verify`).
- **Core Data Model**: `KycApplication`, `KycDocument`, `ExtractedField`, `ValidationResult`, `ReviewTask`, `AuditEvent`.
- **API Contract**:
  - `POST /api/kyc/applications` (with idempotency key protection)
  - `POST /api/kyc/applications/:id/documents` (file type/size/quality validation)
  - `POST /api/kyc/applications/:id/process`
  - `GET /api/kyc/applications` & `GET /api/kyc/applications/:id`
  - `POST /api/kyc/applications/:id/review` (with audited field corrections & sandbox onboarding handoff)
  - `GET /api/kyc/metrics` & `GET /api/kyc/evaluation?split=all|dev|holdout`
  - `GET /api/kyc/rules` & `PUT /api/kyc/rules` (RBAC-protected threshold updates)

## 3. Running Locally
```bash
npm install
npm run dev
# Opens full-stack workbench + API on http://localhost:3000
```

## 4. Verification & Evaluation Gate
```bash
npm run lint
npm run build
# Run deterministic evaluation check on all 40 synthetic rows:
curl http://localhost:3000/api/kyc/evaluation?split=all
```

## 5. Deployment Approaches Included
1. **Docker Compose (`/docker-compose.yml`)**: Local/demo enterprise stack with PostgreSQL 16, MinIO S3-compatible document store, and OpenTelemetry Collector.
2. **Google Cloud Run (`/deploy/cloudrun.yaml`)**: Managed regional deployment (`asia-south1` Mumbai for Indian data residency) with private VPC connector, Secret Manager bindings, and health probes.
3. **Kubernetes (`/deploy/k8s-deployment.yaml`)**: Bank-hosted private cluster deployment with non-root security context, HPA (`3–15` replicas), and Zero-Trust `NetworkPolicy`.
4. **CI/CD Pipeline (`/.github/workflows/ci-cd.yml`)**: Automated typecheck, 40-case deterministic rule regression gate (enforcing >=95% exception recall and 100% low-confidence safety), container build, and Trivy vulnerability scan.

## 6. Explicit Limitations & Non-Goals
- Uses structured tabular synthetic CSV data rather than raw scanned PII images (an OCR/CV ingestion extension is specified for Phase 4 of the roadmap).
- Does **not** integrate with live UIDAI, NSDL/PAN, CKYC, sanctions, or credit bureau APIs.
- Does **not** perform biometric face matching, liveness detection, or automated adverse decisions.
