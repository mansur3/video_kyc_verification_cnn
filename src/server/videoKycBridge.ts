import { execFile } from 'node:child_process';
import path from 'node:path';
import type {
  VideoKycVerifyPayload,
  VideoKycVerificationResult,
} from '../shared/kycTypes.ts';

const WORKER_SCRIPT = path.resolve(process.cwd(), 'python_cv_service/cli_worker.py');

function runLocalPythonWorker(
  payload: VideoKycVerifyPayload,
): Promise<VideoKycVerificationResult> {
  return new Promise<VideoKycVerificationResult>((resolve, reject) => {
    const child = execFile(
      'python3',
      [WORKER_SCRIPT],
      {
        cwd: process.cwd(),
        timeout: 15_000,
        maxBuffer: 4 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(
            new Error(
              stderr?.trim() || err.message || 'Python Video KYC worker execution failed',
            ),
          );
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as VideoKycVerificationResult;
          resolve(parsed);
        } catch {
          reject(new Error('Invalid JSON response returned from Python CV worker.'));
        }
      },
    );

    if (child.stdin) {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    }
  });
}

function isUsableExternalCvService(rawUrl: string | undefined): URL | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL('/v1/video-kyc/verify', trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const selfPort = String(process.env.PORT || 3000);
    const isSelfLoopback =
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      (parsed.port === selfPort || trimmed.includes('mock-vkyc'));
    if (isSelfLoopback) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Invokes the Python CNN & Computer Vision Video KYC verification engine.
 * - If VIDEO_KYC_CV_URL points to a live standalone FastAPI CV container
 *   (e.g. http://video-kyc-cv:8000 in Docker Compose / Kubernetes), forwards over HTTP.
 * - Otherwise (or if the remote FastAPI container is unreachable), seamlessly runs
 *   the local Python 3.11 CNN/CV engine via execFile (never shell: true).
 */
export async function executePythonVideoKyc(
  payload: VideoKycVerifyPayload,
): Promise<VideoKycVerificationResult> {
  const remoteUrl = isUsableExternalCvService(process.env.VIDEO_KYC_CV_URL);
  if (remoteUrl) {
    try {
      const res = await fetch(remoteUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = (await res.json()) as VideoKycVerificationResult;
        if (data && data.face_match_cnn && data.anti_spoof_pad_cnn && data.liveness) {
          return data;
        }
      }
    } catch {
      // Fall back to local Python 3.11 CNN/CV worker below
    }
  }

  return runLocalPythonWorker(payload);
}
