import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, Lock } from 'lucide-react';
import { aiUsageData, type UserRole } from './data/mock';
import { clearToken, getCurrentUser, getStoredToken, storeToken, type CurrentUser, type LoginResponse } from './lib/api';

// Layout
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';

// Auth
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

// Business User pages
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AIQueryPage = lazy(() => import('./pages/AIQueryPage'));
const KnowledgePage = lazy(() => import('./pages/KnowledgePage'));
const QueryHistoryPage = lazy(() => import('./pages/QueryHistoryPage'));
const SavedChartsPage = lazy(() => import('./pages/SavedChartsPage'));

// Admin pages
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const DataSources = lazy(() => import('./pages/admin/DataSources'));
const SchemaMetadata = lazy(() => import('./pages/admin/SchemaMetadata'));
const KnowledgeBase = lazy(() => import('./pages/admin/KnowledgeBase'));
const BusinessGlossary = lazy(() => import('./pages/admin/BusinessGlossary'));
const AIUsage = lazy(() => import('./pages/admin/AIUsage'));
const SystemSettings = lazy(() => import('./pages/admin/SystemSettings'));

type AuthPage = 'login' | 'register' | 'forgot';

interface PageConfig {
  title: string;
  subtitle?: string;
  showActions?: boolean;
}

const pageConfigs: Record<string, PageConfig> = {
  dashboard: { title: 'Overview Dashboard', subtitle: 'Retail Analytics', showActions: true },
  query: { title: 'AI Data Query', subtitle: 'Ask questions about your business data' },
  knowledge: { title: 'Knowledge Assistant', subtitle: 'Enterprise RAG' },
  saved: { title: 'Saved Analytics', subtitle: 'Pinned Charts' },
  'kb-manage': { title: 'Knowledge Base', subtitle: 'Document Management' },
  glossary: { title: 'Business Glossary', subtitle: 'AI Semantic Term Definitions' },
  admin: { title: 'System Administration', subtitle: 'Platform Overview' },
  users: { title: 'Users & Roles', subtitle: 'RBAC Management' },
  'data-sources': { title: 'Data Sources', subtitle: 'Database Connections' },
  schema: { title: 'Schema & Metadata', subtitle: 'AI Semantic Configuration' },
  'kb-admin': { title: 'Knowledge Base', subtitle: 'Document Indexing & RAG' },
  audit: { title: 'Audit Logs', subtitle: 'Query & Activity History' },
  'ai-usage': { title: 'AI Usage Monitoring', subtitle: 'Token & Cost Tracking' },
  stats: { title: 'System Statistics', subtitle: 'Platform Metrics' },
  settings: { title: 'System Settings', subtitle: 'Platform Configuration' },
};

function AccessDenied() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-20">
      <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mb-4">
        <Lock size={28} className="text-red-600" />
      </div>
      <h3 className="text-lg font-700 text-slate-900 mb-2">Access Restricted</h3>
      <p className="text-sm text-slate-500 text-center max-w-xs">You do not have permission to access this section. Contact your administrator for access.</p>
    </div>
  );
}

function SharedDashboardsPage() {
  return (
    <div className="p-4 md:p-6">
      <h2 className="text-xl font-700 text-slate-900 mb-2">Shared Dashboards</h2>
      <p className="text-sm text-slate-500 mb-6">Dashboards shared with your team.</p>
      <div className="flex flex-col items-center justify-center py-16 text-center bg-white rounded-xl border border-slate-200">
        <BarChart3 size={36} className="text-slate-400 mb-4" />
        <p className="text-sm text-slate-500">No shared dashboards yet. Pin charts to share with your team.</p>
      </div>
    </div>
  );
}

function StatsPage() {
  const totalAiTokens = aiUsageData.reduce((total, day) => total + day.tokens, 0);
  const totalLlmCost = aiUsageData.reduce((total, day) => total + day.cost, 0);

  return (
    <div className="p-4 md:p-6">
      <h2 className="text-xl font-700 text-slate-900 mb-2">System Statistics</h2>
      <p className="text-sm text-slate-500 mb-6">Platform-wide performance metrics and analytics.</p>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Queries (All Time)', value: '48,290' },
          { label: 'Documents Indexed', value: '4 / 6' },
          { label: 'Schema Tables Mapped', value: '12' },
          { label: 'Active Integrations', value: '3' },
          { label: 'Avg SQL Accuracy', value: '94.8%' },
          { label: 'Total Users Created', value: '128' },
          { label: 'AI Tokens Used (7 Days)', value: `${(totalAiTokens / 1000000).toFixed(2)}M` },
          { label: 'LLM Cost (7 Days)', value: `$${totalLlmCost.toFixed(2)}` },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-2xl font-700 text-slate-900">{s.value}</div>
            <div className="text-xs text-slate-500 mt-1">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredToken()));
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [authPage, setAuthPage] = useState<AuthPage>('login');
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [userRole, setUserRole] = useState<UserRole>('user');
  const [userName, setUserName] = useState('User');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const applyUser = (user: CurrentUser) => {
    const role: UserRole = user.role === 'ADMIN' ? 'admin' : user.role === 'MANAGER' ? 'manager' : 'user';
    setCurrentUser(user);
    setUserRole(role);
    setUserName(user.full_name || user.username);
    setIsAuthenticated(true);
    // Admin lands on their system dashboard; others on business dashboard
    setCurrentPage(role === 'admin' ? 'admin' : 'dashboard');
  };

  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (token) {
      getCurrentUser(token)
        .then(user => { if (active) applyUser(user); })
        .catch(() => { clearToken(); })
        .finally(() => { if (active) setAuthChecking(false); });
    }
    const onUnauthorized = () => {
      setCurrentUser(null);
      setIsAuthenticated(false);
      setAuthPage('login');
      setAuthChecking(false);
    };
    window.addEventListener('auth:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('auth:unauthorized', onUnauthorized);
    };
  }, []);

  const handleLogin = async (loginResult: LoginResponse) => {
    storeToken(loginResult.access_token);
    try {
      applyUser(await getCurrentUser(loginResult.access_token));
    } catch (error) {
      clearToken();
      throw error;
    }
  };

  const handleLogout = () => {
    clearToken();
    setCurrentUser(null);
    setIsAuthenticated(false);
    setAuthPage('login');
  };

  const handleNavigate = (page: string) => {
    setCurrentPage(page);
    setMobileNavOpen(false);
  };

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  // Unauthenticated
  if (!isAuthenticated) {
    if (authChecking) return <div className="min-h-dvh flex items-center justify-center text-sm text-slate-500">Checking session...</div>;
    if (authPage === 'register') return <RegisterPage onBack={() => setAuthPage('login')} />;
    if (authPage === 'forgot') return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center p-8">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-2xl font-700 text-slate-900 mb-2">Forgot password</h1>
          <p className="text-sm text-slate-500 mb-6">Enter your email to receive a password reset link.</p>
          <input aria-label="Email" type="email" placeholder="you@company.com" className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-primary-500/40" />
          <button className="w-full py-2.5 bg-primary-600 text-white text-sm font-500 rounded-lg hover:bg-primary-700 mb-3">Send email</button>
          <button onClick={() => setAuthPage('login')} className="inline-flex items-center gap-1.5 text-xs text-primary-600 hover:text-primary-700"><ArrowLeft size={13} />Back to sign in</button>
        </div>
      </div>
    );
    return <LoginPage onLogin={handleLogin} onNavigate={(p) => setAuthPage(p)} />;
  }

  // Access control
  const adminOnlyPages = ['admin', 'users', 'data-sources', 'schema', 'kb-admin', 'audit', 'ai-usage', 'stats', 'settings'];
  const managerPlusPages = ['kb-manage', 'glossary'];

  const canAccess = (page: string) => {
    if (!currentUser) return false;
    if (adminOnlyPages.includes(page) && !currentUser.is_admin) return false;
    if (managerPlusPages.includes(page) && currentUser.security_level < 2) return false;
    return true;
  };

  const pageConfig = pageConfigs[currentPage] || { title: currentPage };

  const renderPage = () => {
    if (!canAccess(currentPage)) return <AccessDenied />;

    switch (currentPage) {
      // Workspace
      case 'dashboard': return <DashboardPage userName={userName} userRole={userRole} onNavigate={handleNavigate} />;
      case 'query': return <AIQueryPage />;
      case 'knowledge': return <KnowledgePage />;
      // Business tools
      case 'saved': return <SavedChartsPage />;
      case 'kb-manage': return <KnowledgeBase user={currentUser} />;
      case 'glossary': return <BusinessGlossary />;
      // Admin
      case 'admin': return <AdminDashboard />;
      case 'users': return <UserManagement />;
      case 'data-sources': return <DataSources />;
      case 'schema': return <SchemaMetadata />;
      case 'kb-admin': return <KnowledgeBase user={currentUser} />;
      case 'audit': return <QueryHistoryPage />;
      case 'ai-usage': return <AIUsage />;
      case 'stats': return <StatsPage />;
      case 'settings': return <SystemSettings />;
      default: return <DashboardPage userName={userName} userRole={userRole} onNavigate={handleNavigate} />;
    }
  };

  // Query and Knowledge pages need full-height flex layout (input pinned at bottom)
  const isFullHeight = ['knowledge', 'query'].includes(currentPage);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-white focus:rounded-lg focus:shadow-lg text-sm font-600 text-primary-700">
        Skip to main content
      </a>
      {mobileNavOpen && <div aria-hidden="true" onClick={() => setMobileNavOpen(false)} className="lg:hidden fixed inset-0 z-30 bg-slate-900/50" />}
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onToggleCollapse={() => setSidebarCollapsed(c => !c)}
        userRole={userRole}
        userName={userName}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Topbar
          onOpenMenu={() => setMobileNavOpen(true)}
          title={pageConfig.title}
          subtitle={pageConfig.subtitle}
          showActions={pageConfig.showActions}
        />

        <main id="main" tabIndex={-1} className={`flex-1 ${isFullHeight ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
          <Suspense fallback={<p role="status" className="p-6 text-sm text-slate-500">Loading...</p>}>
          {isFullHeight ? (
            <div className="flex-1 overflow-hidden">
              {renderPage()}
            </div>
          ) : (
            renderPage()
          )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
