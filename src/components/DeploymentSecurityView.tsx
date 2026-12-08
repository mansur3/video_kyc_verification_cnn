import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  DEPLOYMENT_TARGETS,
  EXPLICIT_NON_GOALS,
  SECURITY_CHECKLIST,
  type DeploymentTarget,
} from '../data/portfolioContent';

const PROMOTION_STAGES = [
  {
    stage: '01. Local Dev / Demo',
    runtime: 'Docker Compose',
    data: '40 synthetic rows + MinIO + PostgreSQL 16',
    gate: 'Local unit checks + /api/health probe',
  },
  {
    stage: '02. CI Regression Gate',
    runtime: 'GitHub Actions',
    data: 'Locked 40-case synthetic suite',
    gate: 'tsc --noEmit + >=95% recall + 100% low-conf safety + Trivy CVE scan',
  },
  {
    stage: '03. Regional Sandbox',
    runtime: 'Cloud Run (asia-south1)',
    data: 'Synthetic UAT + VPC Cloud SQL + GCS',
    gate: 'Security review, RBAC verification, and analyst usability sign-off',
  },
  {
    stage: '04. Bank Production Pilot',
    runtime: 'Private Kubernetes + HPA',
    data: 'Shadow-mode live traffic (10–20%)',
    gate: 'Compliance sign-off, WORM SIEM audit export, Go/No-Go calibration',
  },
];

export const DeploymentSecurityView: React.FC = () => {
  const [activeTargetId, setActiveTargetId] =
    useState<DeploymentTarget['id']>('docker');
  const [copiedManifest, setCopiedManifest] = useState(false);

  const activeTarget =
    DEPLOYMENT_TARGETS.find((t) => t.id === activeTargetId) ?? DEPLOYMENT_TARGETS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeTarget.manifest);
      setCopiedManifest(true);
      setTimeout(() => setCopiedManifest(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Environment Promotion Pipeline */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="pb-4 border-b border-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">
            End-to-End Enterprise Deployment Approach &amp; Security Controls
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete deployment topology from repeatable local Docker Compose through CI/CD rule regression gating, Mumbai regional Cloud Run sandbox, and Zero-Trust private bank Kubernetes clusters. All manifests exist directly in this repository.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200 border border-slate-200 rounded-md">
          {PROMOTION_STAGES.map((s) => (
            <div key={s.stage} className="p-3.5 text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">{s.stage}</div>
              <div className="font-mono text-[11px] text-blue-700">{s.runtime}</div>
              <div className="text-slate-600">{s.data}</div>
              <div className="pt-1 text-[11px] text-slate-500">
                <strong className="text-slate-700">Gate:</strong> {s.gate}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Deployment Target Selector & Manifest Viewer */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {DEPLOYMENT_TARGETS.map((target) => (
              <button
                key={target.id}
                type="button"
                onClick={() => {
                  setActiveTargetId(target.id);
                  setCopiedManifest(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTargetId === target.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {target.id === 'docker'
                  ? 'Docker Compose'
                  : target.id === 'cloudrun'
                    ? 'Google Cloud Run'
                    : target.id === 'kubernetes'
                      ? 'Kubernetes + HPA'
                      : 'GitHub Actions CI/CD'}
              </button>
            ))}
          </div>

          <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
            Repo file: {activeTarget.filePath}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Rationale & Commands */}
          <div className="lg:col-span-5 p-5 space-y-4 text-xs">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {activeTarget.title}
              </h2>
              <p className="text-slate-500 mt-0.5">{activeTarget.subtitle}</p>
            </div>

            <div>
              <div className="font-semibold text-slate-900">Best Suited For</div>
              <p className="text-slate-600 mt-1 leading-relaxed">{activeTarget.bestFor}</p>
            </div>

            <div>
              <div className="font-semibold text-slate-900 mb-1.5">
                Key Architectural &amp; Security Controls
              </div>
              <ul className="space-y-1.5 text-slate-600">
                {activeTarget.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <div className="font-semibold text-slate-900 inline-flex items-center gap-1.5 mb-2">
                <Terminal className="w-3.5 h-3.5 text-slate-500" />
                Deployment Commands
              </div>
              <div className="space-y-1.5">
                {activeTarget.commands.map((cmd) => (
                  <div
                    key={cmd}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800 overflow-x-auto"
                  >
                    $ {cmd}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Syntax-Formatted Manifest Viewer */}
          <div className="lg:col-span-7 bg-slate-900 text-slate-100 p-4 flex flex-col">
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-800 text-xs">
              <span className="font-mono text-slate-400">{activeTarget.filePath}</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                {copiedManifest ? 'Copied' : 'Copy Manifest'}
              </button>
            </div>
            <pre className="text-[11px] font-mono leading-relaxed text-slate-200 overflow-auto max-h-[420px]">
              {activeTarget.manifest}
            </pre>
          </div>
        </div>
      </section>

      {/* Section 14 Security, Privacy & Responsible AI Checklist */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Security, Privacy &amp; Responsible AI Checklist (Section 14)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Domain</th>
                <th className="py-2.5 px-4">Control Requirement</th>
                <th className="py-2.5 px-4">Implemented in This Prototype</th>
                <th className="py-2.5 px-4">Required Before Production Pilot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 align-top">
              {SECURITY_CHECKLIST.map((item) => (
                <tr key={item.category} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    {item.category}
                  </td>
                  <td className="py-2.5 px-4 text-slate-800">{item.control}</td>
                  <td className="py-2.5 px-4 text-emerald-800">{item.mvpImplementation}</td>
                  <td className="py-2.5 px-4 text-slate-600">{item.productionRequirement}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Explicit Statement of What the Prototype Must NOT Do */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Explicit Statement of Scope Boundaries — What This Prototype Must Not Do
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-slate-700">
          {EXPLICIT_NON_GOALS.map((item) => (
            <div
              key={item}
              className="p-3 bg-slate-50 border border-slate-200 rounded-md leading-relaxed"
            >
              {item}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
