import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { kycStore } from './src/server/kycStore.ts';
import { executePythonVideoKyc } from './src/server/videoKycBridge.ts';
import type { AnalystRole } from './src/shared/kycTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_ROLES = ['KYC Analyst', 'KYC Team Lead', 'Compliance Auditor'] as const;

function getActorContext(req: express.Request): { actor: string; role: AnalystRole } {
  const rawActor = String(req.header('x-kyc-actor') || 'Priya Nair').trim();
  const rawRole = String(req.header('x-kyc-role') || 'KYC Analyst').trim();
  const actor = rawActor.replace(/[^\w\s.-]/g, '').slice(0, 64) || 'Priya Nair';
  const role: AnalystRole = (ALLOWED_ROLES as readonly string[]).includes(rawRole)
    ? (rawRole as AnalystRole)
    : 'KYC Analyst';
  return { actor, role };
}

const createApplicationSchema = z.object({
  submitted_name: z.string().trim().min(2).max(120),
  submitted_dob: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'DOB must be YYYY-MM-DD'),
  mobile_last4: z.string().trim().regex(/^\d{4}$/, 'Provide last 4 digits only'),
  channel: z.enum(['Web Portal', 'Mobile App', 'Branch Assisted']).default('Web Portal'),
  idempotency_key: z.string().trim().min(4).max(120).optional(),
  aadhaar_number: z.string().trim().max(30).optional(),
  aadhaar_name_ocr: z.string().trim().max(120).optional(),
  aadhaar_dob_ocr: z.string().trim().max(20).optional(),
  aadhaar_status: z
    .enum(['Readable', 'Blurred / low quality', 'Unreadable', 'Missing'])
    .optional(),
  aadhaar_confidence: z.number().min(0).max(1).optional(),
  pan_number: z.string().trim().max(20).optional(),
  pan_name_ocr: z.string().trim().max(120).optional(),
  pan_dob_ocr: z.string().trim().max(20).optional(),
  pan_status: z
    .enum(['Readable', 'Blurred / low quality', 'Unreadable', 'Missing'])
    .optional(),
  pan_confidence: z.number().min(0).max(1).optional(),
  address_line_ocr: z.string().trim().max(200).optional(),
  address_city_ocr: z.string().trim().max(80).optional(),
  address_state_ocr: z.string().trim().max(80).optional(),
  address_pin_ocr: z.string().trim().max(12).optional(),
  address_status: z
    .enum(['Readable', 'Blurred / low quality', 'Unreadable', 'Missing'])
    .optional(),
  address_confidence: z.number().min(0).max(1).optional(),
  possible_duplicate_flag: z.enum(['No', 'Possible duplicate']).optional(),
});

const registerDocumentSchema = z.object({
  document_type: z.enum(['Aadhaar', 'PAN', 'Address proof']),
  filename: z.string().trim().min(3).max(160),
  mime_type: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  file_size_bytes: z.number().int().min(1024).max(10 * 1024 * 1024),
  quality_status: z.enum(['Readable', 'Blurred / low quality', 'Unreadable', 'Missing']),
  ocr_confidence: z.number().min(0).max(1),
});

const reviewActionSchema = z.object({
  action: z.enum([
    'approved_next_step',
    'recapture_requested',
    'escalated_investigation',
  ]),
  reviewer_notes: z.string().trim().min(3).max(1000),
  field_corrections: z
    .array(
      z.object({
        field_name: z.enum([
          'aadhaar_number_masked',
          'aadhaar_name',
          'aadhaar_dob',
          'pan_number_masked',
          'pan_name',
          'pan_dob',
          'address_line',
          'address_city',
          'address_state',
          'address_pin',
        ]),
        corrected_value: z.string().trim().min(1).max(200),
      }),
    )
    .optional(),
});

const ruleConfigSchema = z.object({
  ocr_confidence_threshold: z.number().min(0.3).max(0.99).optional(),
  name_similarity_threshold: z.number().min(0.5).max(1.0).optional(),
  enable_cross_case_duplicate_scan: z.boolean().optional(),
  strict_pin_city_validation: z.boolean().optional(),
  simulate_onboarding_api_failure: z.boolean().optional(),
});

const csvBatchSchema = z.object({
  csv_content: z.string().min(40).max(500_000),
});

const frameTensorSchema = z.object({
  step_label: z.string().trim().min(1).max(64),
  width: z.number().int().min(16).max(96),
  height: z.number().int().min(16).max(96),
  rgb: z.array(z.number().int().min(0).max(255)).min(768).max(96 * 96 * 3),
});

const videoKycVerifySchema = z.object({
  application_id: z.string().trim().min(2).max(64),
  frames: z.array(frameTensorSchema).min(1).max(6),
  reference_id_frame: frameTensorSchema,
  thresholds: z
    .object({
      face_match_threshold: z.number().min(0.5).max(0.99).optional(),
      anti_spoof_threshold: z.number().min(0.3).max(0.95).optional(),
      min_motion_delta: z.number().min(0.002).max(0.2).optional(),
    })
    .optional(),
});

function parseCliArgs(): { port: number; host: string } {
  let port = Number(process.env.PORT) || 3000;
  let host = '0.0.0.0';
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--port' || arg === '-p') && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) port = parsed;
      i++;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) port = parsed;
    } else if (arg === '--host' && args[i + 1]) {
      host = args[i + 1];
      i++;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }
  return { port, host };
}

async function startServer() {
  const app = express();
  const { port: PORT, host: HOST } = parseCliArgs();

  app.use(express.json({ limit: '4mb' }));

  // Minimal security headers compatible with iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // -------------------------------------------------------------------------
  // Health & Readiness Probes (for Docker / Cloud Run / Kubernetes)
  // -------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'verisight-kyc-api',
      rule_version: kycStore.getRuleConfig().rule_version,
      synthetic_only_mode: true,
      timestamp: new Date().toISOString(),
    });
  });

  // -------------------------------------------------------------------------
  // Section 12 API Contract: KYC Applications & Document Processing
  // -------------------------------------------------------------------------

  // POST /api/kyc/applications — Create application and submit metadata
  app.post('/api/kyc/applications', (req, res) => {
    const { actor, role } = getActorContext(req);
    if (role === 'Compliance Auditor') {
      res.status(403).json({
        error: 'Compliance Auditor role is read-only for application creation.',
      });
      return;
    }

    const parsed = createApplicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid application payload',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const headerIdemp = req.header('idempotency-key')?.trim();
    const result = kycStore.createApplication(
      {
        ...parsed.data,
        idempotency_key: parsed.data.idempotency_key || headerIdemp || undefined,
      },
      actor,
      role,
    );

    res.status(result.idempotent_replay ? 200 : 201).json({
      application_id: result.detail.application.application_id,
      status: result.detail.application.workflow_outcome,
      idempotent_replay: result.idempotent_replay,
      detail: result.detail,
    });
  });

  // POST /api/kyc/applications/:id/documents — Upload/register sandbox file
  app.post('/api/kyc/applications/:id/documents', (req, res) => {
    const { actor, role } = getActorContext(req);
    if (role === 'Compliance Auditor') {
      res.status(403).json({
        error: 'Compliance Auditor role cannot upload or mutate documents.',
      });
      return;
    }

    const parsed = registerDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Document validation failed (allowed: PDF/JPEG/PNG up to 10 MB)',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = kycStore.registerDocument(req.params.id, parsed.data, actor, role);
    if (!result) {
      res.status(404).json({ error: 'Application not found' });
      return;
    }

    res.status(201).json({
      document_id: result.document.document_id,
      file_status: result.document.quality_status,
      document: result.document,
      detail: result.detail,
    });
  });

  // POST /api/kyc/applications/:id/process — Start extraction and deterministic validation
  app.post('/api/kyc/applications/:id/process', (req, res) => {
    const { actor, role } = getActorContext(req);
    const detail = kycStore.evaluateApplication(req.params.id, actor, role, true);
    if (!detail) {
      res.status(404).json({ error: 'Application not found' });
      return;
    }

    res.json({
      job_id: `JOB-${detail.application.application_id}-${Date.now()}`,
      processing_status: 'completed',
      rule_version: detail.application.rule_version,
      workflow_outcome: detail.application.workflow_outcome,
      reason_codes: detail.application.reason_codes,
      detail,
    });
  });

  // GET /api/kyc/applications — List & filter applications
  app.get('/api/kyc/applications', (req, res) => {
    const outcome = typeof req.query.outcome === 'string' ? req.query.outcome : undefined;
    const risk = typeof req.query.risk === 'string' ? req.query.risk : undefined;
    const rule_id = typeof req.query.rule_id === 'string' ? req.query.rule_id : undefined;
    const review_status =
      typeof req.query.review_status === 'string' ? req.query.review_status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 50;

    const result = kycStore.listApplications({
      outcome,
      risk,
      rule_id,
      review_status,
      search,
      page,
      limit,
    });
    res.json(result);
  });

  // GET /api/kyc/applications/:id — Get extracted fields, documents, validations, audit trail
  app.get('/api/kyc/applications/:id', (req, res) => {
    const detail = kycStore.getApplicationDetail(req.params.id);
    if (!detail) {
      res.status(404).json({ error: 'Application not found' });
      return;
    }
    res.json(detail);
  });

  // POST /api/kyc/applications/:id/review — Record human analyst action & audited field edits
  app.post('/api/kyc/applications/:id/review', (req, res) => {
    const { actor, role } = getActorContext(req);
    if (role === 'Compliance Auditor') {
      res.status(403).json({
        error:
          'Compliance Auditor role is read-only for operational review decisions. Switch to KYC Analyst or KYC Team Lead.',
      });
      return;
    }

    const parsed = reviewActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid review action payload',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const result = kycStore.recordAnalystReview(
      req.params.id,
      parsed.data,
      actor,
      role,
    );
    if (!result) {
      res.status(404).json({ error: 'Application not found' });
      return;
    }

    res.json({
      review_status: result.detail.application.review_status,
      audit_event_id: result.audit_event.event_id,
      detail: result.detail,
    });
  });

  // GET /api/kyc/metrics — Operational metrics
  app.get('/api/kyc/metrics', (_req, res) => {
    res.json(kycStore.getMetrics());
  });

  // GET /api/kyc/evaluation — Live Expected-vs-Actual report (all / dev / holdout)
  app.get('/api/kyc/evaluation', (req, res) => {
    const rawSplit = typeof req.query.split === 'string' ? req.query.split : 'all';
    const split: 'all' | 'dev' | 'holdout' =
      rawSplit === 'dev' || rawSplit === 'holdout' ? rawSplit : 'all';
    res.json(kycStore.getEvaluationReport(split));
  });

  // GET /api/kyc/rules & PUT /api/kyc/rules — Configurable thresholds (Team Lead / Compliance)
  app.get('/api/kyc/rules', (_req, res) => {
    res.json(kycStore.getRuleConfig());
  });

  app.put('/api/kyc/rules', (req, res) => {
    const { actor, role } = getActorContext(req);
    if (role === 'KYC Analyst') {
      res.status(403).json({
        error:
          'RBAC enforced: Only KYC Team Lead or Compliance Auditor can modify deterministic rule thresholds.',
      });
      return;
    }

    const parsed = ruleConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid rule configuration',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = kycStore.updateRuleConfig(parsed.data, actor, role);
    res.json(updated);
  });

  // POST /api/kyc/batch/csv — Ingest custom synthetic CSV batch
  app.post('/api/kyc/batch/csv', (req, res) => {
    const { actor, role } = getActorContext(req);
    if (role === 'Compliance Auditor') {
      res.status(403).json({
        error: 'Compliance Auditor role cannot ingest new application batches.',
      });
      return;
    }

    const parsed = csvBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'CSV content is empty or malformed.' });
      return;
    }

    try {
      const outcome = kycStore.ingestCsvContent(parsed.data.csv_content, actor, role, false);
      res.status(201).json(outcome);
    } catch {
      res.status(400).json({
        error: 'Unable to parse CSV content. Verify column headers match the data dictionary.',
      });
    }
  });

  // GET /api/kyc/audit — Global immutable audit log
  app.get('/api/kyc/audit', (req, res) => {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
    res.json({ items: kycStore.getAuditEvents(limit) });
  });

  // GET /api/kyc/dictionary — Supplied data dictionary
  app.get('/api/kyc/dictionary', (_req, res) => {
    res.json({ items: kycStore.getDataDictionary() });
  });

  // POST /api/kyc/video-kyc/verify — Run Python CNN & Computer Vision Video KYC pipeline
  app.post('/api/kyc/video-kyc/verify', async (req, res) => {
    const { actor, role } = getActorContext(req);
    const parsed = videoKycVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid Video KYC frame payload',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const result = await executePythonVideoKyc(parsed.data);
      const recorded = kycStore.recordVideoKycResult(
        parsed.data.application_id,
        result,
        actor,
        role,
      );
      res.json({
        ...result,
        audit_event_id: recorded.audit_event.event_id,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Python Video KYC engine failed to process frames.',
      });
    }
  });

  // GET /api/kyc/video-kyc/history — Recent Video KYC CNN/CV sessions
  app.get('/api/kyc/video-kyc/history', (req, res) => {
    const appId =
      typeof req.query.application_id === 'string'
        ? req.query.application_id
        : undefined;
    res.json({ items: kycStore.getVideoKycHistory(appId) });
  });

  // Ensure unmatched /api/* routes always return JSON 404 instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (dev) / Static Assets (prod)
  // -------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
        },
        appType: 'spa',
      }),
    );

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[verisight-kyc] Server listening on http://${HOST}:${PORT}`);
  });
}

startServer();
