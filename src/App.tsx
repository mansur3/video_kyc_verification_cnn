import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CloudCog,
  FilePlus2,
  Inbox,
  Layers,
  Menu,
  Plus,
  ScanFace,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  AnalystRole,
  KycApplication,
  OperationalMetrics,
} from './shared/kycTypes';
import { kycApi } from './lib/api';
import { CaseQueueView } from './components/CaseQueueView';
import { CaseDetailView } from './components/CaseDetailView';
import { IntakeSandboxView } from './components/IntakeSandboxView';
import { RulesAndAuditView } from './components/RulesAndAuditView';
import { EvaluationView } from './components/EvaluationView';
import { ArchitectureApiView } from './components/ArchitectureApiView';
import { DiscoveryRoadmapView } from './components/DiscoveryRoadmapView';
import { DeploymentSecurityView } from './components/DeploymentSecurityView';
import { VideoKycView } from './components/VideoKycView';

type NavSection =
  | 'queue'
  | 'intake'
  | 'video_kyc'
  | 'rules'
  | 'discovery'
  | 'architecture'
  | 'evaluation'
  | 'deployment';

const ROLE_ACTORS: Record<AnalystRole, string> = {
  'KYC Analyst': 'Priya Nair',
  'KYC Team Lead': 'Rohan Kulkarni',
  'Compliance Auditor': 'Meera Deshmukh',
};

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: NavSection; label: string; Icon: React.FC<{ className?: string }> }>;
}> = [
  {
    title: 'Operations Workbench',
    items: [
      { id: 'queue', label: 'Case Queue', Icon: Inbox },
      { id: 'intake', label: 'Intake & Sandbox', Icon: FilePlus2 },
      { id: 'video_kyc', label: 'Video KYC (CNN/CV)', Icon: ScanFace },
      { id: 'rules', label: 'Rules & Audit Trail', Icon: SlidersHorizontal },
    ],
  },
  {
    title: 'FDE Portfolio Case Study',
    items: [
      { id: 'discovery', label: 'Discovery & Roadmap', Icon: BookOpen },
      { id: 'architecture', label: 'Architecture & API', Icon: Layers },
      { id: 'evaluation', label: 'Evaluation Report', Icon: BarChart3 },
      { id: 'deployment', label: 'Deployment & Security', Icon: CloudCog },
    ],
  },
];

const BREADCRUMB_TITLES: Record<NavSection, string> = {
  queue: 'Operations / Case Queue',
  intake: 'Operations / Intake & Sandbox',
  video_kyc: 'Operations / Video KYC (Python CNN & CV)',
  rules: 'Operations / Rules & Audit Trail',
  discovery: 'Case Study / Discovery & Roadmap',
  architecture: 'Case Study / Architecture & API',
  evaluation: 'Case Study / Evaluation Report',
  deployment: 'Case Study / Deployment & Security',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('queue');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Active simulated RBAC identity (enforced on Express backend)
  const [role, setRole] = useState<AnalystRole>('KYC Team Lead');
  const actor = ROLE_ACTORS[role];

  // Queue state
  const [applications, setApplications] = useState<KycApplication[]>([]);
  const [metrics, setMetrics] = useState<OperationalMetrics | null>(null);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [ruleFilter, setRuleFilter] = useState('all');

  const fetchQueueAndMetrics = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const [appsRes, metricsRes] = await Promise.all([
        kycApi.listApplications({
          outcome: outcomeFilter,
          risk: riskFilter,
          rule_id: ruleFilter,
          search,
          limit: 100,
        }),
        kycApi.getMetrics(),
      ]);
      setApplications(appsRes.items);
      setMetrics(metricsRes);
    } finally {
      setLoadingQueue(false);
    }
  }, [outcomeFilter, riskFilter, ruleFilter, search]);

  useEffect(() => {
    fetchQueueAndMetrics();
  }, [fetchQueueAndMetrics]);

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    setSelectedCaseId(null);
    setMobileNavOpen(false);
  };

  const openCase = (id: string) => {
    setSelectedCaseId(id);
    setActiveSection('queue');
    setMobileNavOpen(false);
  };

  const breadcrumbText = selectedCaseId
    ? `Operations / Case Queue / ${selectedCaseId}`
    : BREADCRUMB_TITLES[activeSection];

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('queue')}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          VeriSight KYC
        </button>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden text-slate-500 hover:text-slate-900 p-1"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 mb-2 text-[11px] font-semibold text-slate-400">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ id, label, Icon }) => {
                const isActive = activeSection === id && !selectedCaseId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigateTo(id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet Compliance Notice in Sidebar Footer */}
      <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
        <div className="font-semibold text-slate-700">Synthetic Sandbox Only</div>
        <p className="mt-0.5">
          Fictional masked KYC data. Not production verification; human analyst approval required for final decisions.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Fixed Sidebar (252px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Role Selector + 1 Primary Action on Right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs font-medium text-slate-600 truncate">
              {breadcrumbText}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Active RBAC role"
              value={role}
              onChange={(e) => setRole(e.target.value as AnalystRole)}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-blue-600 whitespace-nowrap shrink-0"
            >
              <option value="KYC Team Lead">Role: Team Lead (Rohan)</option>
              <option value="KYC Analyst">Role: KYC Analyst (Priya)</option>
              <option value="Compliance Auditor">Role: Compliance (Read-Only)</option>
            </select>

            <button
              type="button"
              onClick={() => navigateTo('intake')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Application
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {selectedCaseId ? (
            <CaseDetailView
              applicationId={selectedCaseId}
              actor={actor}
              role={role}
              onBack={() => setSelectedCaseId(null)}
              onCaseMutated={fetchQueueAndMetrics}
            />
          ) : activeSection === 'queue' ? (
            <CaseQueueView
              applications={applications}
              metrics={metrics}
              loading={loadingQueue}
              search={search}
              outcomeFilter={outcomeFilter}
              riskFilter={riskFilter}
              ruleFilter={ruleFilter}
              onSearchChange={setSearch}
              onOutcomeChange={setOutcomeFilter}
              onRiskChange={setRiskFilter}
              onRuleChange={setRuleFilter}
              onSelectCase={openCase}
              onOpenNewIntake={() => navigateTo('intake')}
            />
          ) : activeSection === 'intake' ? (
            <IntakeSandboxView
              actor={actor}
              role={role}
              onCaseCreated={(id) => openCase(id)}
              onBatchIngested={fetchQueueAndMetrics}
            />
          ) : activeSection === 'video_kyc' ? (
            <VideoKycView
              applications={applications}
              actor={actor}
              role={role}
              onVerificationLogged={fetchQueueAndMetrics}
            />
          ) : activeSection === 'rules' ? (
            <RulesAndAuditView
              actor={actor}
              role={role}
              onConfigUpdated={fetchQueueAndMetrics}
            />
          ) : activeSection === 'discovery' ? (
            <DiscoveryRoadmapView />
          ) : activeSection === 'architecture' ? (
            <ArchitectureApiView />
          ) : activeSection === 'evaluation' ? (
            <EvaluationView onSelectCase={openCase} />
          ) : (
            <DeploymentSecurityView />
          )}
        </main>
      </div>
    </div>
  );
}
