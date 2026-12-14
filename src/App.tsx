import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import {
  apiFetch as sharedApiFetch,
  setSessionToken,
  getSessionToken,
  clearSessionToken,
} from './utils/apiFetch.ts';

// Phase 17: Route-level & modal-level code splitting to slash initial entry bundle size
const DiscoveryEngine = lazy(() =>
  import('./components/DiscoveryEngine.tsx').then((m) => ({ default: m.DiscoveryEngine }))
);
const LeadsView = lazy(() =>
  import('./components/LeadsView.tsx').then((m) => ({ default: m.LeadsView }))
);
const PipelineBoard = lazy(() =>
  import('./components/PipelineBoard.tsx').then((m) => ({ default: m.PipelineBoard }))
);
const AiSalesAgent = lazy(() =>
  import('./components/AiSalesAgent.tsx').then((m) => ({ default: m.AiSalesAgent }))
);
const OutreachCampaigns = lazy(() =>
  import('./components/OutreachCampaigns.tsx').then((m) => ({ default: m.OutreachCampaigns }))
);
const DedupeHub = lazy(() =>
  import('./components/DedupeHub.tsx').then((m) => ({ default: m.DedupeHub }))
);
const ConnectorsView = lazy(() =>
  import('./components/ConnectorsView.tsx').then((m) => ({ default: m.ConnectorsView }))
);
const TasksView = lazy(() =>
  import('./components/TasksView.tsx').then((m) => ({ default: m.TasksView }))
);
const OwnerControlCentre = lazy(() =>
  import('./components/OwnerControlCentre.tsx').then((m) => ({ default: m.OwnerControlCentre }))
);
const LeadDetailModal = lazy(() =>
  import('./components/LeadDetailModal.tsx').then((m) => ({ default: m.LeadDetailModal }))
);
const ImportModal = lazy(() =>
  import('./components/ImportModal.tsx').then((m) => ({ default: m.ImportModal }))
);
const ImportWorkspace = lazy(() =>
  import('./components/ImportWorkspace.tsx').then((m) => ({ default: m.ImportWorkspace }))
);
const CountryMatrixView = lazy(() =>
  import('./components/CountryMatrixView.tsx').then((m) => ({ default: m.CountryMatrixView }))
);
const PersonRelationshipDrawer = lazy(() =>
  import('./components/PersonRelationshipDrawer.tsx').then((m) => ({ default: m.PersonRelationshipDrawer }))
);
const ReminderCenterDrawer = lazy(() =>
  import('./components/ReminderCenterDrawer.tsx').then((m) => ({ default: m.ReminderCenterDrawer }))
);
const BiAnalyticsWorkspace = lazy(() =>
  import('./components/BiAnalyticsWorkspace.tsx').then((m) => ({ default: m.BiAnalyticsWorkspace }))
);
const WorkflowAutomationWorkspace = lazy(() =>
  import('./components/WorkflowAutomationWorkspace.tsx').then((m) => ({ default: m.WorkflowAutomationWorkspace }))
);
import {
  CanonicalLead,
  PipelineStage,
  LeadTask,
  OutreachCampaign,
  ConnectorStatus,
  AppSettings,
  AiAgentLaunchContext,
  OutreachLaunchContext,
} from './types.ts';

interface OwnerProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'owner';
}

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [leads, setLeads] = useState<CanonicalLead[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [tasks, setTasks] = useState<LeadTask[]>([]);
  const [campaigns, setCampaigns] = useState<OutreachCampaign[]>([]);
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    ownerName: 'Lead Intelligence Operator',
    ownerEmail: 'owner@pipeline.local',
    defaultCountry: 'GB',
    defaultCurrency: 'USD',
    userAgent: 'GlobalLeadPipeline/1.0',
    enableSafeWebsiteCrawl: true,
    outreachApprovalRequired: true,
    autoDedupeThreshold: 0.85,
    suppressionDomains: [],
  });

  // Theme Management (Balanced Red & Maroon Enterprise default: deep maroon sidebar + crisp neutral canvas + red banners)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('leed_theme_v3') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Sidebar collapse state
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('leed_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Owner Authentication & Storage Engine State
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'setup' | 'login' | 'change_password'>('login');
  const [storageEngine, setStorageEngine] = useState<'postgresql' | 'json_store'>('postgresql');
  const [isDbConnected, setIsDbConnected] = useState<boolean>(false);
  const [dbUnavailableError, setDbUnavailableError] = useState<string | null>(null);

  const [selectedLeadForDetail, setSelectedLeadForDetail] = useState<CanonicalLead | null>(null);
  const [selectedPersonIdForDrawer, setSelectedPersonIdForDrawer] = useState<string | null>(null);
  const [isReminderDrawerOpen, setIsReminderDrawerOpen] = useState<boolean>(false);
  const [reminderCount, setReminderCount] = useState<number>(0);
  const [discoveryInitialCountry, setDiscoveryInitialCountry] = useState<string | undefined>(undefined);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [aiLaunchContext, setAiLaunchContext] = useState<AiAgentLaunchContext | null>(null);
  const [outreachLaunchContext, setOutreachLaunchContext] = useState<OutreachLaunchContext | null>(null);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const openAiAgent = useCallback((ctx: AiAgentLaunchContext) => {
    setSelectedLeadForDetail(null);
    setSelectedPersonIdForDrawer(null);
    setIsReminderDrawerOpen(false);
    setAiLaunchContext({ ...ctx, nonce: Date.now() });
    setCurrentTab('ai-agent');
  }, []);

  const openOutreach = useCallback((ctx: OutreachLaunchContext) => {
    setSelectedLeadForDetail(null);
    setSelectedPersonIdForDrawer(null);
    setIsReminderDrawerOpen(false);
    setOutreachLaunchContext({ ...ctx, nonce: Date.now() });
    setCurrentTab('outreach');
  }, []);

  // Sync theme with HTML class and localStorage
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('leed_theme_v3', theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('leed_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return next;
    });
  };

  // Central authenticated API fetch helper
  const apiFetch = useCallback(async (url: string, options: RequestInit = {}): Promise<Response> => {
    const response = await sharedApiFetch(url, options);

    if (response.status === 401 && !url.includes('/api/auth/')) {
      clearSessionToken();
      setIsAuthenticated(false);
      setAuthModalMode('login');
      setAuthModalOpen(true);
    }

    return response;
  }, []);

  // Fetch initial system state & check owner authentication
  const checkAuthAndLoad = useCallback(async () => {
    try {
      setIsLoading(true);
      setDbUnavailableError(null);

      // 1. Fetch system & setup status
      const [setupRes, statusRes] = await Promise.all([
        fetch('/api/auth/setup-status', { credentials: 'include' }),
        fetch('/api/status', { credentials: 'include' }),
      ]);

      const setupData = await setupRes.json().catch(() => ({}));
      const statusData = await statusRes.json().catch(() => ({}));

      setStorageEngine(statusData.storageEngine || 'postgresql');
      setIsDbConnected(!!statusData.databaseConnected);
      setAiAvailable(statusData.aiEngineAvailable ?? true);

      if (setupRes.status === 503 || setupData.databaseConnected === false) {
        setDbUnavailableError(
          setupData.error ||
            'Database is configured but not connected. Verify DATABASE_URL and database status in your hosting environment.'
        );
        setAuthModalOpen(false);
        setIsLoading(false);
        return;
      }

      // If owner account is not yet initialized, show setup modal
      if (!setupData.initialized) {
        setAuthModalMode('setup');
        setAuthModalOpen(true);
        setIsLoading(false);
        return;
      }

      // 2. Check current session with HttpOnly Cookie and in-memory Bearer token
      const activeToken = getSessionToken();
      const authHeaders: Record<string, string> = {};
      if (activeToken) {
        authHeaders['Authorization'] = `Bearer ${activeToken}`;
      }

      const meRes = await fetch('/api/auth/me', {
        headers: authHeaders,
        credentials: 'include',
      });
      if (meRes.ok) {
        const meData = await meRes.json();
        setOwner(meData.owner);
        setIsAuthenticated(true);
        setAuthModalOpen(false);
        await fetchAllData();
      } else {
        clearSessionToken();
        setIsAuthenticated(false);
        setAuthModalMode('login');
        setAuthModalOpen(true);
      }
    } catch (err) {
      console.error('Failed to initialize application', err);
      setIsAuthenticated(false);
      setAuthModalMode('login');
      setAuthModalOpen(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch all domain data
  const fetchAllData = async () => {
    try {
      const [leadsRes, stagesRes, tasksRes, campsRes, connsRes, settRes, remRes] = await Promise.all([
        apiFetch('/api/leads'),
        apiFetch('/api/pipeline/stages'),
        apiFetch('/api/tasks'),
        apiFetch('/api/campaigns'),
        apiFetch('/api/connectors'),
        apiFetch('/api/settings'),
        apiFetch('/api/crm/reminders'),
      ]);

      if (leadsRes.ok) {
        const leadsData = await leadsRes.json();
        setLeads(leadsData.leads || []);
      }
      if (stagesRes.ok) {
        const stagesData = await stagesRes.json();
        setStages(stagesData || []);
      }
      if (tasksRes.ok) {
        const tasksData = await tasksRes.json();
        setTasks(tasksData || []);
      }
      if (campsRes.ok) {
        const campsData = await campsRes.json();
        setCampaigns(campsData || []);
      }
      if (connsRes.ok) {
        const connsData = await connsRes.json();
        setConnectors(connsData || []);
      }
      if (settRes.ok) {
        const settData = await settRes.json();
        setSettings(settData || settings);
      }
      if (remRes.ok) {
        const remData = await remRes.json();
        setReminderCount(typeof remData?.counts?.total === 'number' ? remData.counts.total : 0);
      }
    } catch (err) {
      console.error('Failed to load application records', err);
    }
  };

  useEffect(() => {
    checkAuthAndLoad();
  }, [checkAuthAndLoad]);

  // Sync selected lead when leads update
  useEffect(() => {
    if (selectedLeadForDetail) {
      const updated = leads.find((l) => l.id === selectedLeadForDetail.id);
      if (updated) setSelectedLeadForDetail(updated);
    }
  }, [leads]);

  // Auth Handlers
  const handleAuthSuccess = (ownerProfile: OwnerProfile, token?: string) => {
    if (token) {
      setSessionToken(token);
    }
    setOwner(ownerProfile);
    setIsAuthenticated(true);
    setAuthModalOpen(false);
    fetchAllData();
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Logout error:', err);
    }
    clearSessionToken();
    setOwner(null);
    setIsAuthenticated(false);
    setAuthModalMode('login');
    setAuthModalOpen(true);
  };

  const [isInitializingStages, setIsInitializingStages] = useState(false);
  const [initStageError, setInitStageError] = useState<string | null>(null);

  const handleInitializeStages = async () => {
    setIsInitializingStages(true);
    setInitStageError(null);
    try {
      const res = await apiFetch('/api/pipeline/stages/initialize', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to initialize default pipeline stages');
      }
      await fetchAllData();
    } catch (err: unknown) {
      setInitStageError(err instanceof Error ? err.message : 'Failed to initialize default pipeline stages');
    } finally {
      setIsInitializingStages(false);
    }
  };

  // Lead Actions
  const handleAddLeadToCrm = async (newLead: CanonicalLead) => {
    const res = await apiFetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newLead),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || 'Failed to create lead');
    }
    await fetchAllData();
  };

  const handleBatchAddLeads = async (newLeads: CanonicalLead[]) => {
    try {
      const res = await apiFetch('/api/leads/batch-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leads: newLeads }),
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateLead = async (lead: CanonicalLead) => {
    try {
      const res = await apiFetch(`/api/leads/${lead.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead),
      });
      if (res.ok) {
        const updated = await res.json();
        setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        if (selectedLeadForDetail?.id === updated.id) {
          setSelectedLeadForDetail(updated);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleLeadSynced = (updated: CanonicalLead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    if (selectedLeadForDetail?.id === updated.id) {
      setSelectedLeadForDetail(updated);
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    const res = await apiFetch(`/api/leads/${encodeURIComponent(leadId)}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete lead.');
    }
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    if (selectedLeadForDetail?.id === leadId) {
      setSelectedLeadForDetail(null);
    }
  };

  const handleBatchUpdateStage = async (leadIds: string[], stageId: string) => {
    for (const id of leadIds) {
      await apiFetch('/api/pipeline/move', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: id, stageId }),
      });
    }
    fetchAllData();
  };

  const handleBatchDelete = async (leadIds: string[]) => {
    if (!leadIds.length) return;
    const res = await apiFetch('/api/leads/batch-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leadIds }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to delete selected leads.');
    }
    const deletedSet = new Set(leadIds);
    setLeads((prev) => prev.filter((l) => !deletedSet.has(l.id)));
    if (selectedLeadForDetail && deletedSet.has(selectedLeadForDetail.id)) {
      setSelectedLeadForDetail(null);
    }
    fetchAllData();
  };

  const handleMoveStage = async (leadId: string, stageId: string, lostReason?: string) => {
    try {
      const res = await apiFetch('/api/pipeline/move', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId, stageId, lostReason }),
      });
      if (res.ok) {
        const updated = await res.json();
        setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddNote = async (leadId: string, content: string) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      if (res.ok) {
        const updated = await res.json();
        setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        if (selectedLeadForDetail?.id === updated.id) {
          setSelectedLeadForDetail(updated);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddActivity = async (leadId: string, activity: any) => {
    try {
      const res = await apiFetch(`/api/leads/${leadId}/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activity),
      });
      if (res.ok) {
        const updated = await res.json();
        setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        if (selectedLeadForDetail?.id === updated.id) {
          setSelectedLeadForDetail(updated);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleInspectUrl = async (url: string, leadId: string) => {
    const res = await apiFetch('/api/inspection/inspect-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, leadId }),
    });
    const data = await res.json();
    fetchAllData();
    return data;
  };

  // Task Actions
  const handleToggleTask = async (taskId: string, completed: boolean) => {
    try {
      const res = await apiFetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed, status: completed ? 'completed' : 'pending' }),
      });
      if (res.ok) {
        const data = await res.json();
        const { recurringFollowUpTask, ...updatedTask } = data;
        setTasks((prev) => {
          const next = prev.map((t) => (t.id === taskId ? { ...t, ...updatedTask } : t));
          return recurringFollowUpTask ? [recurringFollowUpTask, ...next] : next;
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateTask = async (taskId: string, updates: Partial<LeadTask>) => {
    try {
      const res = await apiFetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const data = await res.json();
        const { recurringFollowUpTask, ...updatedTask } = data;
        setTasks((prev) => {
          const next = prev.map((t) => (t.id === taskId ? { ...t, ...updatedTask } : t));
          return recurringFollowUpTask ? [recurringFollowUpTask, ...next] : next;
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateTask = async (task: Omit<LeadTask, 'id' | 'createdAt'>) => {
    try {
      const res = await apiFetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(task),
      });
      if (res.ok) {
        const created = await res.json();
        setTasks((prev) => [created, ...prev]);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      const res = await apiFetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      if (res.ok) {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateSettings = async (newSettings: Partial<AppSettings>) => {
    const res = await apiFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSettings),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload?.error || 'Failed to update settings');
    }
    setSettings(payload);
    const connsRes = await apiFetch('/api/connectors');
    if (connsRes.ok) {
      const connsData = await connsRes.json();
      setConnectors(connsData || []);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await apiFetch('/api/export/csv');
      if (!res.ok) {
        console.error('CSV export failed with HTTP status:', res.status);
        return;
      }
      const csvBlob = await res.blob();
      const url = URL.createObjectURL(csvBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `leed_leads_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export CSV:', err);
    }
  };

  // Badges calculation (memoized to avoid O(N) scans on unrelated renders)
  const pendingTasksCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks]
  );
  const pendingApprovalsCount = useMemo(
    () =>
      campaigns.reduce(
        (acc, c) => acc + (c.messages?.filter((m) => m.status === 'pending_approval').length || 0),
        0
      ),
    [campaigns]
  );

  return (
    <div className={`min-h-screen flex ${theme === 'dark' ? 'dark' : ''} bg-[#F6F3F3] dark:bg-[#240202] text-[#240202] dark:text-[#FAF4F4] font-sans selection:bg-[#B30303] selection:text-white`}>
      {/* Desktop & Collapsible Sidebar */}
      <div className="hidden lg:flex shrink-0">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebar}
          leadsCount={leads.length}
          pendingTasksCount={pendingTasksCount}
          pendingApprovalsCount={pendingApprovalsCount}
          ownerName={owner?.fullName || 'Maha'}
          ownerEmail={owner?.email || 'mahasubramanyam0@gmail.com'}
          isDbConnected={isDbConnected}
          onLogout={handleLogout}
        />
      </div>

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#240202]/80 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-50 flex w-60">
            <Sidebar
              currentTab={currentTab}
              onSelectTab={(tab) => {
                setCurrentTab(tab);
                setMobileMenuOpen(false);
              }}
              collapsed={false}
              onToggleCollapsed={() => setMobileMenuOpen(false)}
              leadsCount={leads.length}
              pendingTasksCount={pendingTasksCount}
              pendingApprovalsCount={pendingApprovalsCount}
              ownerName={owner?.fullName || 'Maha'}
              ownerEmail={owner?.email || 'mahasubramanyam0@gmail.com'}
              isDbConnected={isDbConnected}
              onLogout={handleLogout}
            />
          </div>
        </div>
      )}

      {/* Main Application Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {/* Top Navigation Bar */}
        <TopBar
          currentTab={currentTab}
          theme={theme}
          onToggleTheme={toggleTheme}
          isDbConnected={isDbConnected}
          onOpenImport={() => setIsImportModalOpen(true)}
          onExportCsv={handleExportCsv}
          onOpenPasswordChange={() => {
            setAuthModalMode('change_password');
            setAuthModalOpen(true);
          }}
          onMobileMenuToggle={() => setMobileMenuOpen(true)}
          leads={leads}
          onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
          reminderCount={reminderCount}
          onOpenReminders={() => setIsReminderDrawerOpen(true)}
        />

        {/* Dynamic Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[360px] space-y-3">
              <div className="w-7 h-7 border-2 border-[#CE0404] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-medium text-slate-600 dark:text-[#E6D2D2]">
                Loading workspace...
              </span>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="flex flex-col items-center justify-center min-h-[300px] space-y-2.5">
                  <div className="w-6 h-6 border-2 border-[#CE0404] border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm font-medium text-slate-600 dark:text-[#E6D2D2]">Loading view...</span>
                </div>
              }
            >
              {currentTab === 'dashboard' && (
                <DashboardView
                  leads={leads}
                  stages={stages}
                  tasks={tasks}
                  connectors={connectors}
                  onNavigateTab={setCurrentTab}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onOpenImport={() => setIsImportModalOpen(true)}
                  onOpenPersonProfile={(personId) => setSelectedPersonIdForDrawer(personId)}
                  onOpenReminderCenter={() => setIsReminderDrawerOpen(true)}
                  onOpenAiAgent={openAiAgent}
                />
              )}

              {currentTab === 'discovery' && (
                <DiscoveryEngine
                  onAddLeadToCrm={handleAddLeadToCrm}
                  onBatchAddLeads={handleBatchAddLeads}
                  onInspectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onRefreshLeads={fetchAllData}
                  initialCountry={discoveryInitialCountry}
                />
              )}

              {currentTab === 'leads' && (
                <LeadsView
                  leads={leads}
                  stages={stages}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onCreateLead={handleAddLeadToCrm}
                  onUpdateLeadStage={handleMoveStage}
                  onDeleteLead={handleDeleteLead}
                  onBatchUpdateStage={handleBatchUpdateStage}
                  onBatchDelete={handleBatchDelete}
                />
              )}

              {currentTab === 'import' && (
                <ImportWorkspace
                  existingLeads={leads}
                  onImportComplete={() => fetchAllData()}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onOpenPersonProfile={(personId) => setSelectedPersonIdForDrawer(personId)}
                />
              )}

              {currentTab === 'pipeline' && (
                <PipelineBoard
                  stages={stages}
                  leads={leads}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onMoveLeadStage={handleMoveStage}
                  onInitializeStages={handleInitializeStages}
                  isInitializingStages={isInitializingStages}
                  initStageError={initStageError}
                />
              )}

              {currentTab === 'ai-agent' && (
                <AiSalesAgent
                  leads={leads}
                  selectedLeadId={selectedLeadForDetail?.id}
                  launchContext={aiLaunchContext}
                  onLeadSelect={(id) => {
                    const found = leads.find((l) => l.id === id);
                    if (found) setSelectedLeadForDetail(found);
                  }}
                  onAddActivityToLead={handleAddActivity}
                  onDataMutated={fetchAllData}
                />
              )}

              {currentTab === 'outreach' && (
                <OutreachCampaigns
                  campaigns={campaigns}
                  leads={leads}
                  launchContext={outreachLaunchContext}
                  onRefreshCampaigns={fetchAllData}
                  onSelectLead={(leadId) => {
                    const found = leads.find((l) => l.id === leadId);
                    if (found) setSelectedLeadForDetail(found);
                  }}
                  onOpenAiAgent={(leadId, personId) =>
                    openAiAgent({ tab: 'drafting', leadId, personId })
                  }
                />
              )}

              {currentTab === 'dedupe' && (
                <DedupeHub
                  onRefreshLeads={fetchAllData}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                />
              )}

              {currentTab === 'bi-analytics' && (
                <BiAnalyticsWorkspace
                  leads={leads}
                  stages={stages}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onOpenPersonProfile={(personId) => setSelectedPersonIdForDrawer(personId)}
                  onNavigateToWorkflows={() => setCurrentTab('workflows')}
                />
              )}

              {currentTab === 'workflows' && (
                <WorkflowAutomationWorkspace
                  leads={leads}
                  stages={stages}
                  onDataMutated={fetchAllData}
                />
              )}

              {currentTab === 'connectors' && (
                <ConnectorsView
                  connectors={connectors}
                  settings={settings}
                  onUpdateSettings={handleUpdateSettings}
                  onRefreshConnectors={fetchAllData}
                  onOpenMatrix={() => setCurrentTab('country-matrix')}
                />
              )}

              {currentTab === 'tasks' && (
                <TasksView
                  tasks={tasks}
                  leads={leads}
                  onToggleTask={handleToggleTask}
                  onCreateTask={handleCreateTask}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onSelectLead={(lead) => setSelectedLeadForDetail(lead)}
                  onOpenPersonProfile={(personId) => setSelectedPersonIdForDrawer(personId)}
                  onOpenReminderCenter={() => setIsReminderDrawerOpen(true)}
                  onOpenAiAgent={openAiAgent}
                />
              )}

              {currentTab === 'country-matrix' && (
                <CountryMatrixView
                  onNavigateToDiscovery={(countryCode) => {
                    setDiscoveryInitialCountry(countryCode);
                    setCurrentTab('discovery');
                  }}
                />
              )}

              {currentTab === 'control-centre' && (
                <OwnerControlCentre
                  owner={owner}
                  settings={settings}
                  connectors={connectors}
                  onUpdateSettings={handleUpdateSettings}
                  onRefreshConnectors={fetchAllData}
                  onLogout={handleLogout}
                  apiFetch={apiFetch}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {/* Lazy-Loaded Deep Inspection & Relationship Drawers / Modals */}
      <Suspense fallback={null}>
        {selectedLeadForDetail && (
          <LeadDetailModal
            lead={selectedLeadForDetail}
            stages={stages}
            onClose={() => setSelectedLeadForDetail(null)}
            onUpdateLead={handleUpdateLead}
            onLeadVerified={handleLeadSynced}
            onAddNote={handleAddNote}
            onAddActivity={handleAddActivity}
            onInspectUrl={handleInspectUrl}
            onOpenPersonProfile={(personId) => setSelectedPersonIdForDrawer(personId)}
            onOpenAiAgent={openAiAgent}
            onOpenOutreach={openOutreach}
            onRefreshData={fetchAllData}
          />
        )}

        {/* Unified Person Relationship Profile Drawer (Phase 13) */}
        {selectedPersonIdForDrawer && (
          <PersonRelationshipDrawer
            personId={selectedPersonIdForDrawer}
            onClose={() => setSelectedPersonIdForDrawer(null)}
            onOpenCompany={(leadId) => {
              const found = leads.find((l) => l.id === leadId);
              if (found) {
                setSelectedPersonIdForDrawer(null);
                setSelectedLeadForDetail(found);
              }
            }}
            onOpenAiAgent={openAiAgent}
            onOpenOutreach={openOutreach}
            onDataMutated={fetchAllData}
          />
        )}

        {/* In-App Reminder Centre Drawer (Phase 13) */}
        {isReminderDrawerOpen && (
          <ReminderCenterDrawer
            onClose={() => setIsReminderDrawerOpen(false)}
            onOpenCompany={(leadId) => {
              const found = leads.find((l) => l.id === leadId);
              if (found) {
                setIsReminderDrawerOpen(false);
                setSelectedLeadForDetail(found);
              }
            }}
            onOpenPerson={(personId) => {
              setIsReminderDrawerOpen(false);
              setSelectedPersonIdForDrawer(personId);
            }}
            onNavigateTasks={() => {
              setIsReminderDrawerOpen(false);
              setCurrentTab('tasks');
            }}
            onOpenAiAgent={openAiAgent}
          />
        )}

        {/* CSV Import Modal */}
        {isImportModalOpen && (
          <ImportModal
            onClose={() => setIsImportModalOpen(false)}
            onImportComplete={() => fetchAllData()}
            existingLeads={leads}
          />
        )}
      </Suspense>

      {/* Database Connection Unavailable Recovery Overlay */}
      {dbUnavailableError && !isAuthenticated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#240202]/80 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#440303] border border-[#DFCECE] dark:border-[#8C2828] rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#440303] via-[#690303] to-[#910303] px-6 py-5 text-white text-center">
              <h2 className="text-xl font-extrabold tracking-tight">Database Not Connected</h2>
              <p className="text-xs text-[#FAF0F0] mt-1">
                LEED could not reach its configured PostgreSQL database.
              </p>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs font-medium text-[#910303] dark:text-[#FFE0DF] bg-[#FFF1F1] dark:bg-[#2A0303] border border-[#E52825] rounded-lg p-3">
                {dbUnavailableError}
              </p>
              <button
                type="button"
                onClick={() => checkAuthAndLoad()}
                className="w-full py-2.5 px-4 bg-[#B30303] hover:bg-[#910303] text-white text-sm font-bold rounded-lg shadow-sm transition-colors"
              >
                Retry Database Connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner Setup / Login / Change Password Modal */}
      <AuthModal
        isOpen={authModalOpen && !dbUnavailableError}
        mode={authModalMode}
        onClose={isAuthenticated ? () => setAuthModalOpen(false) : undefined}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
