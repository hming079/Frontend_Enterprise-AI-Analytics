import { lazy, Suspense, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { clearToken, getCurrentUser, getStoredToken, storeToken, type CurrentUser, type LoginResponse, type UserRole } from './lib/api';

// Layout
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import ErrorBoundary from './components/ErrorBoundary';
import { BRAND_SHORT } from './components/Brand';

// Auth
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

// Business User pages
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AIQueryPage = lazy(() => import('./pages/AIQueryPage'));
const KnowledgePage = lazy(() => import('./pages/KnowledgePage'));
const QueryHistoryPage = lazy(() => import('./pages/QueryHistoryPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SavedChartsPage = lazy(() => import('./pages/SavedChartsPage'));

// Admin pages
const AuditLogsPage = lazy(() => import('./pages/admin/AuditLogsPage'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const DataSources = lazy(() => import('./pages/admin/DataSources'));
const SchemaMetadata = lazy(() => import('./pages/admin/SchemaMetadata'));
const KnowledgeBase = lazy(() => import('./pages/admin/KnowledgeBase'));
const BusinessGlossary = lazy(() => import('./pages/admin/BusinessGlossary'));
const SystemSettings = lazy(() => import('./pages/admin/SystemSettings'));

type AuthPage = 'login' | 'register' | 'forgot';

interface PageConfig {
  title: string;
  subtitle?: string;
}

const pageConfigs: Record<string, PageConfig> = {
  dashboard: { title: 'Overview Dashboard', subtitle: 'Retail Analytics' },
  query: { title: 'AI Data Query', subtitle: 'Ask questions about your business data' },
  knowledge: { title: 'Knowledge Assistant', subtitle: 'Enterprise RAG' },
  saved: { title: 'Saved Analytics', subtitle: 'Pinned Charts' },
  history: { title: 'Query History', subtitle: 'Your Questions' },
  'kb-manage': { title: 'Knowledge Base', subtitle: 'Document Management' },
  glossary: { title: 'Business Glossary', subtitle: 'AI Semantic Term Definitions' },
  admin: { title: 'System Administration', subtitle: 'Platform Overview' },
  users: { title: 'Users & Roles', subtitle: 'RBAC Management' },
  'data-sources': { title: 'Data Sources', subtitle: 'Database Connections' },
  schema: { title: 'Schema & Metadata', subtitle: 'AI Semantic Configuration' },
  'kb-admin': { title: 'Knowledge Base', subtitle: 'Document Indexing & RAG' },
  audit: { title: 'Audit Logs', subtitle: 'Activity, Tokens & Cost' },
  profile: { title: 'My Profile', subtitle: 'Account & Password' },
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
    setCurrentPage(role === 'admin' ? 'admin' : user.features.includes('dashboard') ? 'dashboard' : user.features.includes('text_to_sql') ? 'query' : 'knowledge');
  };

  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (token) {
      getCurrentUser(token)
        .then(user => { if (active) applyUser(user); })
        // An invalid session was already cleared; when the server is down, the next reload may still use it.
        .catch(() => undefined)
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

  const handleLogin = async (loginResult: LoginResponse, remember: boolean) => {
    storeToken(loginResult.access_token, remember);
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

  // A question carried over from the other question page, placed in the input there.
  const [carriedQuestion, setCarriedQuestion] = useState('');
  const handleNavigate = (page: string, question = '') => {
    setCurrentPage(page);
    setCarriedQuestion(question);
    setMobileNavOpen(false);
  };

  useEffect(() => {
    const title = isAuthenticated ? pageConfigs[currentPage]?.title : 'Sign in';
    document.title = [title, BRAND_SHORT].filter(Boolean).join(' | ');
  }, [isAuthenticated, currentPage]);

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
    if (authPage === 'forgot') return <ForgotPasswordPage onBack={() => setAuthPage('login')} />;
    return <LoginPage onLogin={handleLogin} onNavigate={(p) => setAuthPage(p)} />;
  }

  // Access control
  const adminOnlyPages = ['admin', 'users', 'data-sources', 'schema', 'kb-admin', 'audit', 'settings'];
  const managerPlusPages = ['kb-manage'];

  const canAccess = (page: string) => {
    if (!currentUser) return false;
    if (adminOnlyPages.includes(page) && !currentUser.is_admin) return false;
    if (managerPlusPages.includes(page) && currentUser.security_level < 2) return false;
    if (page === 'glossary' && !currentUser.is_admin && !currentUser.permissions.includes('glossary.manage')) return false;
    if (page === 'knowledge' && !currentUser.is_admin && !currentUser.permissions.includes('rag.query')) return false;
    if (['dashboard', 'saved'].includes(page)) return currentUser.features.includes('dashboard');
    if (['query', 'history'].includes(page)) return currentUser.features.includes('text_to_sql');
    return true;
  };
  const canPinGlobally = currentUser!.features.includes('dashboard_global_pin');
  const canExport = currentUser!.features.includes('dashboard_export');

  const pageConfig = pageConfigs[currentPage] || { title: currentPage };

  const renderPage = () => {
    if (!canAccess(currentPage)) return <AccessDenied />;

    switch (currentPage) {
      // Workspace
      case 'dashboard': return <DashboardPage userName={userName} canExport={canExport} onNavigate={handleNavigate} />;
      case 'query': return <AIQueryPage canPinGlobally={canPinGlobally} initialQuestion={carriedQuestion} onSwitch={q => handleNavigate('knowledge', q)} />;
      case 'knowledge': return <KnowledgePage initialQuestion={carriedQuestion} onSwitch={q => handleNavigate('query', q)} />;
      // Business tools
      case 'saved': return <SavedChartsPage canExport={canExport} onNavigate={handleNavigate} />;
      case 'history': return <QueryHistoryPage canPinGlobally={canPinGlobally} />;
      case 'kb-manage': return <KnowledgeBase user={currentUser} />;
      case 'glossary': return <BusinessGlossary />;
      case 'profile': return <ProfilePage user={currentUser!} onUpdated={user => { setCurrentUser(user); setUserName(user.full_name); }} />;
      // Admin
      case 'admin': return <AdminDashboard onNavigate={handleNavigate} />;
      case 'users': return <UserManagement currentUserId={currentUser!.user_id} />;
      case 'data-sources': return <DataSources />;
      case 'schema': return <SchemaMetadata />;
      case 'kb-admin': return <KnowledgeBase user={currentUser} />;
      case 'audit': return <AuditLogsPage />;
      case 'settings': return <SystemSettings />;
      default: return <DashboardPage userName={userName} canExport={canExport} onNavigate={handleNavigate} />;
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
        canAccess={canAccess}
        userName={userName}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Topbar
          onOpenMenu={() => setMobileNavOpen(true)}
          title={pageConfig.title}
          subtitle={pageConfig.subtitle}
        />

        <main id="main" tabIndex={-1} className={`flex-1 ${isFullHeight ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
          <ErrorBoundary key={currentPage}>
            <Suspense fallback={<p role="status" className="p-6 text-sm text-slate-500">Loading...</p>}>
              {isFullHeight ? <div className="flex-1 overflow-hidden">{renderPage()}</div> : renderPage()}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
