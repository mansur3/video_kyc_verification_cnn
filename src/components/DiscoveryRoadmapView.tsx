import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  CURRENT_STATE_PAIN_POINTS,
  DELIVERY_ROADMAP,
  FDE_PLAYBOOK_QUESTIONS,
  MVP_OBJECTIVES,
  STAKEHOLDER_MAP,
} from '../data/portfolioContent';

export const DiscoveryRoadmapView: React.FC = () => {
  const [openQuestion, setOpenQuestion] = useState<number>(11);

  return (
    <div className="space-y-6">
      {/* Executive One-Page Discovery Summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="pb-3 border-b border-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">
            One-Page FDE Discovery Summary &amp; Business Case
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Client Profile: Mid-sized Indian BFSI Bank · Volume: 1,000–3,000 new KYC applications/day across Web, Mobile, and Branch channels.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
          <div>
            <h2 className="font-semibold text-slate-900">Root Cause Bottleneck</h2>
            <p className="mt-1.5 text-slate-600 leading-relaxed">
              Operations analysts manually inspect three separate files per customer (Aadhaar, PAN, Address proof), re-type values into core banking, visually compare names/DOBs/PINs, and escalate exceptions inconsistently. Poor-quality uploads trigger multi-day recapture rework while clean applications wait in flat undifferentiated queues.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">FDE Solution Principle</h2>
            <p className="mt-1.5 text-slate-600 leading-relaxed">
              Start with deterministic validation, clear reason codes, and an evidence-first exception queue rather than an LLM doing everything. Every recommendation surfaces side-by-side source values and preserves mandatory human accountability for final onboarding decisions.
            </p>
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">Target Three-Way Workflow</h2>
            <ul className="mt-1.5 space-y-1 text-slate-600">
              <li>1. Ready for analyst confirmation (PASS-001)</li>
              <li>2. Request clearer / missing document (DOC / IMG / OCR)</li>
              <li>3. Manual investigation (Name / DOB / PIN / Duplicate)</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Current-State Pain Points -> Solution Controls */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            As-Is Workflow Pain Points &amp; Engineered Controls
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Current-State Activity</th>
                <th className="py-2.5 px-4">Operational Pain Point</th>
                <th className="py-2.5 px-4">Business Consequence</th>
                <th className="py-2.5 px-4">VeriSight KYC Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {CURRENT_STATE_PAIN_POINTS.map((row) => (
                <tr key={row.activity} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {row.activity}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{row.painPoint}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.businessConsequence}</td>
                  <td className="py-2.5 px-4 text-slate-900 font-medium">
                    {row.solutionControl}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Stakeholders & Measurable Prototype Targets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Stakeholder Alignment Matrix
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 px-4 whitespace-nowrap">Stakeholder</th>
                  <th className="py-2 px-4">Primary Need</th>
                  <th className="py-2 px-4">FDE Deliverable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {STAKEHOLDER_MAP.map((row) => (
                  <tr key={row.stakeholder}>
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {row.stakeholder}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{row.need}</td>
                    <td className="py-2.5 px-4 text-slate-700">{row.fdeDeliverable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              MVP Success Measures (Section 4)
            </h2>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {MVP_OBJECTIVES.map((obj) => (
              <div key={obj.objective} className="p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{obj.objective}</span>
                  <span className="font-mono text-[11px] font-medium text-blue-700 whitespace-nowrap">
                    {obj.target}
                  </span>
                </div>
                <div className="text-slate-500 mt-0.5">{obj.measurement}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Future Delivery Roadmap (Phase 0 to Phase 6) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Phased Enterprise Delivery Roadmap — Effort, Dependencies, Risks &amp; Business Value
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-4 whitespace-nowrap">Phase</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Effort</th>
                <th className="py-2.5 px-4">Scope &amp; Exit Criteria</th>
                <th className="py-2.5 px-4">Key Dependencies &amp; Risks</th>
                <th className="py-2.5 px-4">Expected Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 align-top">
              {DELIVERY_ROADMAP.map((item) => (
                <tr key={item.phase} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    {item.phase}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                    {item.effort}
                  </td>
                  <td className="py-3 px-4 text-slate-700 space-y-1">
                    <div>{item.scope}</div>
                    <div className="text-[11px] text-slate-500">
                      <strong className="text-slate-700">Exit:</strong> {item.exitCriteria}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 space-y-1">
                    <div>
                      <strong className="text-slate-700">Deps:</strong> {item.dependencies}
                    </div>
                    <div className="text-[11px] text-amber-800">
                      <strong>Risk:</strong> {item.keyRisks}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-emerald-800 font-medium">
                    {item.expectedValue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 18: 10 FDE Interview / Stakeholder Questions Answered */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            FDE Decision Playbook — Answering All 10 Stakeholder Questions (Section 18)
          </h2>
        </div>
        <div className="divide-y divide-slate-200">
          {FDE_PLAYBOOK_QUESTIONS.map((item) => {
            const isOpen = openQuestion === item.number;
            return (
              <div key={item.number}>
                <button
                  type="button"
                  onClick={() => setOpenQuestion(isOpen ? -1 : item.number)}
                  className="w-full px-4 py-3 text-left flex items-start justify-between gap-3 hover:bg-slate-50 transition-colors"
                >
                  <span className="text-xs font-medium text-slate-900">
                    <span className="font-mono text-blue-700 mr-2 tabular-nums">
                      Q{item.number}.
                    </span>
                    {item.question}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pl-12 text-xs text-slate-600 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
