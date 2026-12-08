import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Code2,
  Cpu,
  FileWarning,
  Play,
  ScanFace,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AnalystRole,
  KycApplication,
  VideoKycFrameTensor,
  VideoKycHistoryEntry,
  VideoKycVerificationResult,
} from '../shared/kycTypes';
import { kycApi } from '../lib/api';

interface VideoKycViewProps {
  applications: KycApplication[];
  actor: string;
  role: AnalystRole;
  onVerificationLogged: () => void;
}

type ScenarioId = 'genuine' | 'spoof_replay' | 'blurred' | 'mismatch';

interface CapturedFramePreview {
  step_label: string;
  dataUrl: string;
  tensor: VideoKycFrameTensor;
}

const TENSOR_SIZE = 48;

function extractTensorFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  stepLabel: string,
): VideoKycFrameTensor {
  const off = document.createElement('canvas');
  off.width = TENSOR_SIZE;
  off.height = TENSOR_SIZE;
  const ctx = off.getContext('2d');
  if (!ctx) {
    return { step_label: stepLabel, width: TENSOR_SIZE, height: TENSOR_SIZE, rgb: [] };
  }
  ctx.drawImage(sourceCanvas, 0, 0, TENSOR_SIZE, TENSOR_SIZE);
  const { data } = ctx.getImageData(0, 0, TENSOR_SIZE, TENSOR_SIZE);
  const rgb: number[] = new Array(TENSOR_SIZE * TENSOR_SIZE * 3);
  let j = 0;
  for (let i = 0; i < data.length; i += 4) {
    rgb[j++] = data[i];
    rgb[j++] = data[i + 1];
    rgb[j++] = data[i + 2];
  }
  return {
    step_label: stepLabel,
    width: TENSOR_SIZE,
    height: TENSOR_SIZE,
    rgb,
  };
}

/**
 * Renders deterministic synthetic portrait canvases with realistic lighting, skin tones,
 * facial landmarks, blink animation, head shift, blur, or LCD Moire spoof artifacts
 * so the Python CNN + Computer Vision engine analyzes genuine pixel matrices.
 */
function renderSyntheticPortrait(opts: {
  stepLabel: string;
  shiftX?: number;
  blink?: boolean;
  blurPx?: number;
  dimFactor?: number;
  addMoireGrid?: boolean;
  desaturate?: boolean;
  persona?: 'applicant_a' | 'applicant_b';
  isIdCard?: boolean;
}): CapturedFramePreview {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  const isB = opts.persona === 'applicant_b';
  const shiftX = opts.shiftX ?? 0;

  if (opts.blurPx && opts.blurPx > 0) {
    ctx.filter = `blur(${opts.blurPx}px)`;
  }

  // Background
  ctx.fillStyle = opts.isIdCard
    ? '#DCE7F3'
    : isB
      ? '#CBD5E1'
      : '#E2E8F0';
  ctx.fillRect(0, 0, 160, 160);

  // Subtle room depth gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 160, 160);
  bgGrad.addColorStop(0, isB ? 'rgba(30,41,59,0.18)' : 'rgba(51,65,85,0.08)');
  bgGrad.addColorStop(1, 'rgba(15,23,42,0.16)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 160, 160);

  const cx = 80 + shiftX;
  const cy = 78;

  // Shoulders / clothing
  ctx.fillStyle = isB ? '#7C2D12' : '#1E3A5F';
  ctx.beginPath();
  ctx.ellipse(cx, 152, 54, 34, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Neck
  ctx.fillStyle = isB ? '#8D5524' : '#C68642';
  ctx.fillRect(cx - 12, 112, 24, 20);

  // Head oval with natural skin shading
  const skinGrad = ctx.createRadialGradient(cx - 10, cy - 12, 8, cx, cy, 48);
  if (isB) {
    skinGrad.addColorStop(0, '#A66A38');
    skinGrad.addColorStop(1, '#6E3F19');
  } else {
    skinGrad.addColorStop(0, '#E2A97A');
    skinGrad.addColorStop(1, '#BA7B4A');
  }
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, isB ? 34 : 38, isB ? 45 : 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair crown
  ctx.fillStyle = isB ? '#475569' : '#1E293B';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 28, isB ? 35 : 39, isB ? 24 : 21, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = isB ? '#334155' : '#1E293B';
  ctx.lineWidth = isB ? 4 : 3;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 13);
  ctx.lineTo(cx - 7, cy - 15);
  ctx.moveTo(cx + 7, cy - 15);
  ctx.lineTo(cx + 22, cy - 13);
  ctx.stroke();

  // Eyes (open vs blink closed)
  if (opts.blink) {
    ctx.strokeStyle = '#3B2314';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 5);
    ctx.lineTo(cx - 8, cy - 5);
    ctx.moveTo(cx + 8, cy - 5);
    ctx.lineTo(cx + 20, cy - 5);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx - 14, cy - 5, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 14, cy - 5, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx - 14 + shiftX * 0.1, cy - 5, 3, 0, Math.PI * 2);
    ctx.arc(cx + 14 + shiftX * 0.1, cy - 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glasses on persona B to create strong structural CNN divergence
  if (isB) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - 25, cy - 12, 20, 14);
    ctx.strokeRect(cx + 5, cy - 12, 20, 14);
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 5);
    ctx.lineTo(cx + 5, cy - 5);
    ctx.stroke();
  }

  // Nose bridge & nostrils
  ctx.strokeStyle = isB ? '#522C10' : '#8C5229';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx - 3, cy + 10);
  ctx.lineTo(cx + 4, cy + 10);
  ctx.stroke();

  // Mouth / beard cue
  if (isB) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 31, 22, 13, 0, 0, Math.PI);
    ctx.fill();
  }
  ctx.strokeStyle = '#7F2D2D';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy + 19, 11, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.filter = 'none';

  // Low-light dim overlay
  if (opts.dimFactor && opts.dimFactor < 1) {
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - opts.dimFactor})`;
    ctx.fillRect(0, 0, 160, 160);
  }

  // Screen/print Moire pixel grid & monochrome artifact for Spoof Replay scenario
  if (opts.desaturate) {
    const img = ctx.getImageData(0, 0, 160, 160);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = g;
    }
    ctx.putImageData(img, 0, 0);
  }

  if (opts.addMoireGrid) {
    for (let y = 0; y < 160; y += 3) {
      for (let x = 0; x < 160; x += 3) {
        ctx.fillStyle = (x + y) % 6 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.42)';
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  return {
    step_label: opts.stepLabel,
    dataUrl: canvas.toDataURL('image/jpeg', 0.9),
    tensor: extractTensorFromCanvas(canvas, opts.stepLabel),
  };
}

function buildScenarioSequence(scenario: ScenarioId): {
  frames: CapturedFramePreview[];
  reference: CapturedFramePreview;
} {
  if (scenario === 'genuine') {
    return {
      frames: [
        renderSyntheticPortrait({ stepLabel: '1. Neutral Look', shiftX: 0, blink: false }),
        renderSyntheticPortrait({ stepLabel: '2. Blink Check', shiftX: 1, blink: true }),
        renderSyntheticPortrait({ stepLabel: '3. Turn Left', shiftX: -12, blink: false }),
        renderSyntheticPortrait({ stepLabel: '4. Turn Right', shiftX: 11, blink: false }),
      ],
      reference: renderSyntheticPortrait({
        stepLabel: 'Reference ID Portrait',
        shiftX: 0,
        blink: false,
        isIdCard: true,
      }),
    };
  }
  if (scenario === 'spoof_replay') {
    const frozen = renderSyntheticPortrait({
      stepLabel: '1. Screen Replay',
      shiftX: 0,
      blink: false,
      addMoireGrid: true,
      desaturate: true,
    });
    return {
      frames: [
        { ...frozen, step_label: '1. Neutral (Frozen)', tensor: { ...frozen.tensor, step_label: '1. Neutral (Frozen)' } },
        { ...frozen, step_label: '2. Blink (No Response)', tensor: { ...frozen.tensor, step_label: '2. Blink (No Response)' } },
        { ...frozen, step_label: '3. Turn Left (Static)', tensor: { ...frozen.tensor, step_label: '3. Turn Left (Static)' } },
        { ...frozen, step_label: '4. Turn Right (Static)', tensor: { ...frozen.tensor, step_label: '4. Turn Right (Static)' } },
      ],
      reference: renderSyntheticPortrait({
        stepLabel: 'Reference ID Portrait',
        shiftX: 0,
        isIdCard: true,
      }),
    };
  }
  if (scenario === 'blurred') {
    return {
      frames: [
        renderSyntheticPortrait({ stepLabel: '1. Neutral (Blurred)', shiftX: 0, blurPx: 9, dimFactor: 0.4 }),
        renderSyntheticPortrait({ stepLabel: '2. Blink (Blurred)', shiftX: 2, blink: true, blurPx: 9, dimFactor: 0.38 }),
        renderSyntheticPortrait({ stepLabel: '3. Turn Left (Blurred)', shiftX: -10, blurPx: 9, dimFactor: 0.4 }),
        renderSyntheticPortrait({ stepLabel: '4. Turn Right (Blurred)', shiftX: 10, blurPx: 9, dimFactor: 0.4 }),
      ],
      reference: renderSyntheticPortrait({
        stepLabel: 'Reference ID Portrait',
        shiftX: 0,
        isIdCard: true,
      }),
    };
  }
  // Identity Mismatch (Applicant A on Video vs Applicant B on Reference ID)
  return {
    frames: [
      renderSyntheticPortrait({ stepLabel: '1. Neutral Look', shiftX: 0, persona: 'applicant_a' }),
      renderSyntheticPortrait({ stepLabel: '2. Blink Check', shiftX: 1, blink: true, persona: 'applicant_a' }),
      renderSyntheticPortrait({ stepLabel: '3. Turn Left', shiftX: -11, persona: 'applicant_a' }),
      renderSyntheticPortrait({ stepLabel: '4. Turn Right', shiftX: 10, persona: 'applicant_a' }),
    ],
    reference: renderSyntheticPortrait({
      stepLabel: 'Reference ID (Different Person)',
      shiftX: 0,
      persona: 'applicant_b',
      isIdCard: true,
    }),
  };
}

const PYTHON_SNIPPET = `# python_cv_service/cnn_models.py & cv_pipeline.py
# Stack: FastAPI · OpenCV (cv2) · PyTorch (torch.nn) · NumPy · SciPy

class SiameseFaceEmbeddingCNN(nn.Module):
    def __init__(self, embedding_dim: int = 32):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, padding=1), nn.BatchNorm2d(16), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(16, 32, kernel_size=3, padding=1), nn.BatchNorm2d(32), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 64, kernel_size=3, padding=1), nn.BatchNorm2d(64), nn.ReLU(),
            nn.AdaptiveAvgPool2d((2, 2)),
        )
        self.projection = nn.Linear(64 * 4, embedding_dim)

    def forward(self, x):
        return F.normalize(self.projection(self.features(x).flatten(1)), p=2, dim=1)

# Pipeline executed per Video KYC session:
# 1. Laplacian variance blur + exposure + glare quality gate (VKYC-IMG-001)
# 2. Face ROI alignment via OpenCV HaarCascade / YCbCr chrominance detector (VKYC-FACE-001)
# 3. Temporal Active Liveness: inter-frame MAD + eye-band blink delta + centroid shift (VKYC-LIVE-001)
# 4. PAD-CNN Anti-Spoofing: high-frequency Moire grid & chromaticity texture score (VKYC-PAD-001)
# 5. Siamese CNN 32-D embedding cosine similarity vs Reference ID portrait (VKYC-MATCH-001)`;

export const VideoKycView: React.FC<VideoKycViewProps> = ({
  applications,
  actor,
  role,
  onVerificationLogged,
}) => {
  const [selectedAppId, setSelectedAppId] = useState<string>(
    applications[0]?.application_id || 'KYC20260008',
  );
  const [inputMode, setInputMode] = useState<'synthetic' | 'webcam_upload'>('synthetic');
  const [scenario, setScenario] = useState<ScenarioId>('genuine');

  const [frames, setFrames] = useState<CapturedFramePreview[]>([]);
  const [referenceFrame, setReferenceFrame] = useState<CapturedFramePreview | null>(null);

  const [matchThreshold, setMatchThreshold] = useState(0.84);
  const [padThreshold, setPadThreshold] = useState(0.62);

  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<VideoKycVerificationResult | null>(null);
  const [history, setHistory] = useState<VideoKycHistoryEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPythonCode, setShowPythonCode] = useState(false);

  // Webcam state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (applications.length > 0 && !applications.some((a) => a.application_id === selectedAppId)) {
      const clean = applications.find((a) => a.application_id === 'KYC20260008');
      setSelectedAppId(clean ? clean.application_id : applications[0].application_id);
    }
  }, [applications, selectedAppId]);

  const loadHistory = async () => {
    try {
      const res = await kycApi.getVideoKycHistory();
      setHistory(res.items);
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Generate synthetic sequence when switching scenario in synthetic mode
  useEffect(() => {
    if (inputMode === 'synthetic') {
      const seq = buildScenarioSequence(scenario);
      setFrames(seq.frames);
      setReferenceFrame(seq.reference);
      setResult(null);
      setErrorMsg(null);
    }
  }, [inputMode, scenario]);

  // Release camera tracks on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 320 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera unavailable (${err.message}). You can upload image files or use Synthetic Scenarios instead.`
          : 'Camera unavailable in this browser context.',
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const captureFromWebcam = (stepLabel: string, asReference = false) => {
    const video = videoRef.current;
    if (!video || !cameraActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    const side = Math.min(video.videoWidth || 160, video.videoHeight || 160);
    const sx = ((video.videoWidth || 160) - side) / 2;
    const sy = ((video.videoHeight || 160) - side) / 2;
    ctx.drawImage(video, sx, sy, side, side, 0, 0, 160, 160);
    const preview: CapturedFramePreview = {
      step_label: stepLabel,
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      tensor: extractTensorFromCanvas(canvas, stepLabel),
    };
    if (asReference) {
      setReferenceFrame(preview);
    } else {
      setFrames((prev) => [...prev.slice(0, 3), preview]);
    }
  };

  const handleImageFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'live' | 'reference',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 160;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 160, 160);
      URL.revokeObjectURL(imgUrl);

      const label =
        target === 'reference'
          ? `Uploaded ID (${file.name.slice(0, 18)})`
          : `Uploaded Frame ${frames.length + 1}`;
      const preview: CapturedFramePreview = {
        step_label: label,
        dataUrl: canvas.toDataURL('image/jpeg', 0.9),
        tensor: extractTensorFromCanvas(canvas, label),
      };
      if (target === 'reference') {
        setReferenceFrame(preview);
      } else {
        setFrames((prev) => [...prev.slice(0, 3), preview]);
      }
    };
    img.src = imgUrl;
    e.target.value = '';
  };

  const runVerification = async () => {
    if (frames.length === 0 || !referenceFrame) {
      setErrorMsg('Capture or load at least 1 live Video KYC frame and 1 Reference ID portrait.');
      return;
    }
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await kycApi.verifyVideoKyc(
        {
          application_id: selectedAppId,
          frames: frames.map((f) => f.tensor),
          reference_id_frame: referenceFrame.tensor,
          thresholds: {
            face_match_threshold: matchThreshold,
            anti_spoof_threshold: padThreshold,
          },
        },
        { actor, role },
      );
      if (
        !res ||
        !res.face_match_cnn ||
        !res.anti_spoof_pad_cnn ||
        !res.liveness ||
        !Array.isArray(res.frames)
      ) {
        throw new Error(
          'Incomplete Video KYC response received from backend. Please retry.',
        );
      }
      setResult(res);
      await loadHistory();
      onVerificationLogged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Python CV verification failed');
    } finally {
      setRunning(false);
    }
  };

  const embeddingChartData =
    result?.face_match_cnn?.live_embedding_preview?.map((v, idx) => ({
      dim: `D${idx + 1}`,
      live: Number(v.toFixed(3)),
      reference: Number(
        (result?.face_match_cnn?.reference_embedding_preview?.[idx] ?? 0).toFixed(3),
      ),
    })) ?? [];

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">
              Video KYC Verification — Python CNN &amp; Computer Vision Engine
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
              Executes a live Python 3.11 Computer Vision &amp; Convolutional Neural Network pipeline (Laplacian sharpness, Face ROI alignment, multi-frame Active Liveness, PAD-CNN anti-spoofing, and Siamese CNN 32-D facial embedding comparison) with full audit logging and mandatory human-in-the-loop review.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Target KYC application"
              value={selectedAppId}
              onChange={(e) => setSelectedAppId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono text-slate-800 focus:outline-none focus:border-blue-600"
            >
              {applications.slice(0, 40).map((app) => (
                <option key={app.application_id} value={app.application_id}>
                  {app.application_id} · {app.submitted_name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowPythonCode((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showPythonCode ? 'Hide Python Architecture' : 'Inspect Python CNN Code'}
            </button>
          </div>
        </div>

        {/* Mode Switch & Scenario Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setInputMode('synthetic');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'synthetic'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Synthetic Video KYC Scenarios
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('webcam_upload');
                setFrames([]);
                setResult(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'webcam_upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Webcam &amp; Image Upload
            </button>
          </div>

          {inputMode === 'synthetic' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'genuine', label: '1. Genuine Live Applicant' },
                  { id: 'spoof_replay', label: '2. Static Screen Spoof' },
                  { id: 'blurred', label: '3. Blurred / Low-Light' },
                  { id: 'mismatch', label: '4. Face-to-ID Mismatch' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScenario(s.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    scenario === s.id
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Webcam / Manual File Upload Controls */}
        {inputMode === 'webcam_upload' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
            <div className="lg:col-span-5 border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Browser Camera Capture
                </span>
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    Stop Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Enable Webcam
                  </button>
                )}
              </div>

              <div className="aspect-square max-h-56 w-full bg-slate-900 rounded-md overflow-hidden flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="text-center px-4 text-xs text-slate-400">
                    <ScanFace className="w-8 h-8 mx-auto mb-2 text-slate-500" />
                    Enable webcam or upload frames on the right. Frames are processed locally by Python 3.11 and never stored.
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                  {cameraError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  disabled={!cameraActive}
                  onClick={() => captureFromWebcam('1. Neutral Look')}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium text-slate-700"
                >
                  Capture Neutral
                </button>
                <button
                  type="button"
                  disabled={!cameraActive}
                  onClick={() => captureFromWebcam('2. Blink / Motion')}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium text-slate-700"
                >
                  Capture Blink
                </button>
                <button
                  type="button"
                  disabled={!cameraActive}
                  onClick={() => captureFromWebcam('3. Head Turn')}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium text-slate-700"
                >
                  Capture Turn
                </button>
                <button
                  type="button"
                  disabled={!cameraActive}
                  onClick={() => captureFromWebcam('Reference ID Portrait', true)}
                  className="px-2.5 py-1.5 bg-white border border-blue-300 rounded hover:bg-blue-50 disabled:opacity-40 font-medium text-blue-700"
                >
                  Capture ID Photo
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 border border-slate-200 rounded-md p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">
                Or Upload Image Files Directly (JPEG / PNG)
              </div>
              <p className="text-slate-500">
                Upload 1–4 sequential selfie/video frames and 1 Reference ID portrait image. The browser converts each image into a 48×48 RGB pixel tensor for the Python CNN engine.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer font-medium text-slate-700">
                  <Upload className="w-3.5 h-3.5" />
                  Add Live Video Frame ({frames.length}/4)
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageFileUpload(e, 'live')}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-blue-300 rounded-md hover:bg-blue-50 cursor-pointer font-medium text-blue-700">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Reference ID Portrait
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageFileUpload(e, 'reference')}
                    className="hidden"
                  />
                </label>

                {frames.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFrames([])}
                    className="text-slate-500 hover:text-red-700 underline"
                  >
                    Clear Frames
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Frame Filmstrip + Reference ID + Face Bounding Box Overlays */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-800">
              Captured Sequence ({frames.length} live frame{frames.length === 1 ? '' : 's'}) &amp; Reference ID Portrait
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              Tensor: {TENSOR_SIZE}×{TENSOR_SIZE}×3 RGB · Bounding boxes returned by Python CV
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {frames.map((frame, idx) => {
              const report = result?.frames?.[idx];
              const bbox = report?.face?.detected ? report.face.bbox : null;
              return (
                <div
                  key={`${frame.step_label}-${idx}`}
                  className="border border-slate-200 rounded-md overflow-hidden bg-slate-50"
                >
                  <div className="relative aspect-square bg-slate-200">
                    <img
                      src={frame.dataUrl}
                      alt={frame.step_label}
                      className="w-full h-full object-cover"
                    />
                    {bbox && (
                      <div
                        style={{
                          left: `${bbox.x * 100}%`,
                          top: `${bbox.y * 100}%`,
                          width: `${bbox.w * 100}%`,
                          height: `${bbox.h * 100}%`,
                        }}
                        className="absolute border-2 border-emerald-500 pointer-events-none"
                      />
                    )}
                  </div>
                  <div className="p-2 text-[11px] space-y-0.5">
                    <div className="font-medium text-slate-900 truncate">{frame.step_label}</div>
                    {report ? (
                      <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                        Sharp {report.quality.laplacian_sharpness} · MAD{' '}
                        {report.motion_delta_from_prev.toFixed(3)}
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-400">Ready for Python CV</div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Reference ID Portrait Card */}
            <div className="border border-blue-200 rounded-md overflow-hidden bg-blue-50/30">
              <div className="relative aspect-square bg-slate-200 flex items-center justify-center">
                {referenceFrame ? (
                  <img
                    src={referenceFrame.dataUrl}
                    alt="Reference ID Portrait"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400 px-3 text-center">
                    No Reference ID uploaded yet
                  </span>
                )}
              </div>
              <div className="p-2 text-[11px] space-y-0.5">
                <div className="font-semibold text-blue-900 truncate">
                  {referenceFrame?.step_label || 'Reference ID Portrait'}
                </div>
                <div className="font-mono text-[10px] text-blue-700 tabular-nums">
                  {result?.face_match_cnn
                    ? `Cosine Sim: ${result.face_match_cnn.cosine_similarity.toFixed(3)}`
                    : 'Siamese CNN Anchor'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Threshold Sliders & Run CTA */}
        <div className="pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1 max-w-xl">
            <div>
              <div className="flex justify-between text-slate-700 mb-1">
                <span>CNN Face Match Threshold</span>
                <span className="font-mono font-semibold tabular-nums">
                  {matchThreshold.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={0.96}
                step={0.01}
                value={matchThreshold}
                onChange={(e) => setMatchThreshold(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-700 mb-1">
                <span>PAD-CNN Anti-Spoof Threshold</span>
                <span className="font-mono font-semibold tabular-nums">
                  {padThreshold.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={0.9}
                step={0.01}
                value={padThreshold}
                onChange={(e) => setPadThreshold(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={running || frames.length === 0 || !referenceFrame}
            onClick={runVerification}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? 'Running Python CNN & CV...' : 'Run Python Video KYC Verification'}
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Collapsible Python CNN Code Architecture Preview */}
      {showPythonCode && (
        <section className="bg-slate-900 border border-slate-800 rounded-lg p-4 text-slate-100">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-xs">
            <span className="font-mono text-slate-300">
              python_cv_service/ (app.py · cnn_models.py · cv_pipeline.py · requirements.txt · Dockerfile)
            </span>
            <span className="font-mono text-slate-400">Python 3.11 + PyTorch + OpenCV + FastAPI</span>
          </div>
          <pre className="text-[11px] font-mono leading-relaxed text-slate-200 overflow-x-auto">
            {PYTHON_SNIPPET}
          </pre>
        </section>
      )}

      {/* Live Python CNN & Computer Vision Results */}
      {result && result.face_match_cnn && result.anti_spoof_pad_cnn && result.liveness && (
        <div className="space-y-6">
          {/* Verdict Summary Strip */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <div className="text-xs text-slate-500">
                  Python Video KYC Result · Linked Case{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {result.application_id}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  {result.workflow_outcome === 'ready_for_analyst_confirmation' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  ) : result.workflow_outcome === 'request_recapture' ? (
                    <FileWarning className="w-5 h-5 text-amber-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                  <h2
                    className={`text-base font-semibold ${
                      result.workflow_outcome === 'ready_for_analyst_confirmation'
                        ? 'text-emerald-800'
                        : result.workflow_outcome === 'request_recapture'
                          ? 'text-amber-800'
                          : 'text-red-800'
                    }`}
                  >
                    {result.recommended_action}
                  </h2>
                </div>
              </div>

              <div className="text-right text-xs text-slate-500 font-mono tabular-nums space-y-0.5">
                <div>
                  Python {result.runtime.python_version} · {result.execution_time_ms} ms
                </div>
                <div className="text-[11px] text-slate-400">
                  {result.runtime.engine_mode}
                  {result.audit_event_id ? ` · Audit ${result.audit_event_id}` : ''}
                </div>
              </div>
            </div>

            {/* 4 Key Computer Vision & CNN Metrics */}
            <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="py-2 lg:pr-4">
                <div className="text-xs text-slate-500">Siamese CNN Face Match</div>
                <div
                  className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                    result.face_match_cnn.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {(result.face_match_cnn.cosine_similarity * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Cosine {result.face_match_cnn.cosine_similarity.toFixed(3)} · L2{' '}
                  {result.face_match_cnn.l2_distance.toFixed(3)}
                </div>
              </div>

              <div className="py-2 lg:px-4">
                <div className="text-xs text-slate-500">PAD-CNN Genuine Score</div>
                <div
                  className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                    result.anti_spoof_pad_cnn.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {(result.anti_spoof_pad_cnn.genuine_probability * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Moire {result.anti_spoof_pad_cnn.moire_artifact_index.toFixed(2)} · Chroma{' '}
                  {result.anti_spoof_pad_cnn.chromaticity_score.toFixed(2)}
                </div>
              </div>

              <div className="py-2 lg:px-4">
                <div className="text-xs text-slate-500">Active Liveness</div>
                <div
                  className={`mt-1 text-2xl font-semibold ${
                    result.liveness.passed ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {result.liveness.passed ? 'Verified' : 'Failed'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Blink Δ {result.liveness.blink_eye_contrast_delta.toFixed(3)} · Shift{' '}
                  {result.liveness.head_turn_centroid_shift.toFixed(3)}
                </div>
              </div>

              <div className="py-2 lg:pl-4">
                <div className="text-xs text-slate-500">Primary Rule &amp; Risk</div>
                <div className="mt-1 text-xl font-semibold font-mono text-slate-900">
                  {result.primary_rule}
                </div>
                <div className="text-[11px] text-slate-500">
                  {result.risk_level} Priority · Human confirmation mandatory
                </div>
              </div>
            </div>
          </section>

          {/* 2-Column Deep Telemetry: Embedding Vector Chart + Deterministic VKYC Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-slate-500" />
                  Siamese CNN Facial Embedding Alignment (D1–D16)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Normalized 2D Conv-ReLU-MaxPool spatial pyramid features comparing the live applicant face crop against the Reference ID portrait.
              </p>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={embeddingChartData}
                    margin={{ top: 6, right: 8, left: -18, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="dim" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: '11px',
                        borderRadius: '6px',
                        border: '1px solid #E2E8F0',
                      }}
                    />
                    <Bar dataKey="live" name="Live Video CNN" fill="#1D4ED8" radius={[2, 2, 0, 0]} />
                    <Bar
                      dataKey="reference"
                      name="Reference ID CNN"
                      fill="#16A34A"
                      radius={[2, 2, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Deterministic Video KYC Policy Rules
                </h3>
                <span className="text-xs text-slate-500">5 checks evaluated</span>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {result.rules.map((r) => (
                  <div key={r.rule_id} className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">
                          {r.rule_id}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-medium text-slate-800">{r.name}</span>
                      </div>
                      <span
                        className={`font-mono font-semibold ${
                          r.outcome === 'PASS' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {r.outcome}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 leading-relaxed">{r.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Recent Video KYC Audit History */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Video KYC CNN/CV Sessions (Biometric Pixels Not Stored)
          </h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {history.length} run{history.length === 1 ? '' : 's'}
          </span>
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Run a Video KYC verification above to see live Python CNN/CV session summaries and audit records here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 px-4">Session</th>
                  <th className="py-2 px-4">Application</th>
                  <th className="py-2 px-4">Primary Rule</th>
                  <th className="py-2 px-4 text-right">CNN Similarity</th>
                  <th className="py-2 px-4 text-right">PAD Genuine</th>
                  <th className="py-2 px-4">Liveness</th>
                  <th className="py-2 px-4 text-right">Python Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                {history.map((h) => (
                  <tr key={h.session_id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 text-slate-900">{h.session_id}</td>
                    <td className="py-2 px-4 text-blue-700">{h.application_id}</td>
                    <td className="py-2 px-4 text-slate-800">{h.primary_rule}</td>
                    <td className="py-2 px-4 text-right text-slate-900">
                      {(h.cosine_similarity * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-4 text-right text-slate-900">
                      {(h.pad_genuine_probability * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-4 font-sans">
                      <span
                        className={
                          h.liveness_passed
                            ? 'text-emerald-700 font-medium'
                            : 'text-red-700 font-medium'
                        }
                      >
                        {h.liveness_passed ? 'Verified' : 'Failed'}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right text-slate-600">
                      {h.execution_time_ms} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
