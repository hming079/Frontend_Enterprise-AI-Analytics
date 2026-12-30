import {
  LayoutDashboard, Brain, BookOpen, BookMarked, FileText,
  Users, Database, GitBranch, ScrollText,
  ChevronLeft, ChevronRight, LogOut, Settings, Shield, Pin, History
} from 'lucide-react';
import Brand from './Brand';
import type { UserRole } from '../lib/api';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  section: string;
  roles: UserRole[];
}

const navItems: NavItem[] = [
  // WORKSPACE — all roles
  { id: 'dashboard', label: 'Overview Dashboard', icon: LayoutDashboard, section: 'WORKSPACE', roles: ['user', 'manager', 'admin'] },
  { id: 'query', label: 'AI Data Query', icon: Brain, section: 'WORKSPACE', roles: ['user', 'manager', 'admin'] },
  { id: 'knowledge', label: 'Knowledge Assistant', icon: BookOpen, section: 'WORKSPACE', roles: ['user', 'manager', 'admin'] },

  { id: 'saved', label: 'Saved Analytics', icon: Pin, section: 'WORKSPACE', roles: ['user', 'manager', 'admin'] },
  { id: 'history', label: 'Query History', icon: History, section: 'WORKSPACE', roles: ['user', 'manager', 'admin'] },

  // KNOWLEDGE MANAGEMENT — manager + admin
  { id: 'kb-manage', label: 'Knowledge Base', icon: BookMarked, section: 'KNOWLEDGE MANAGEMENT', roles: ['manager', 'admin'] },
  { id: 'glossary', label: 'Business Glossary', icon: FileText, section: 'KNOWLEDGE MANAGEMENT', roles: ['manager', 'admin'] },

  // ADMINISTRATION — admin only
  { id: 'admin', label: 'System Administration', icon: Shield, section: 'ADMINISTRATION', roles: ['admin'] },
  { id: 'users', label: 'Users & Roles', icon: Users, section: 'ADMINISTRATION', roles: ['admin'] },
  { id: 'data-sources', label: 'Data Sources', icon: Database, section: 'ADMINISTRATION', roles: ['admin'] },
  { id: 'schema', label: 'Schema & Metadata', icon: GitBranch, section: 'ADMINISTRATION', roles: ['admin'] },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText, section: 'ADMINISTRATION', roles: ['admin'] },
];

const sectionOrder = ['WORKSPACE', 'KNOWLEDGE MANAGEMENT', 'ADMINISTRATION'];

const sectionLabels: Record<string, string> = {
  'WORKSPACE': 'Workspace',
  'KNOWLEDGE MANAGEMENT': 'Knowledge Management',
  'ADMINISTRATION': 'Administration',
};

const roleLabels: Record<UserRole, string> = {
  admin: 'System Administrator',
  manager: 'Business Manager',
  user: 'Business User',
};

const roleDotColor: Record<UserRole, string> = {
  admin: 'bg-red-500',
  manager: 'bg-sky-500',
  user: 'bg-primary-500',
};

const roleTagColor: Record<UserRole, string> = {
  admin: 'bg-red-50 text-red-700',
  manager: 'bg-sky-50 text-sky-700',
  user: 'bg-primary-50 text-primary-700',
};

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  collapsed: boolean;
  /** Whether the drawer is shown on small screens. */
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  userRole: UserRole;
  /** Pages whose right was taken from the role are not listed. */
  canAccess: (page: string) => boolean;
  userName: string;
  onLogout: () => void;
}

export default function Sidebar({
  currentPage, onNavigate, collapsed: collapsedOnDesktop, mobileOpen, onToggleCollapse,
  userRole, canAccess, userName, onLogout,
}: SidebarProps) {
  const collapsed = collapsedOnDesktop && !mobileOpen;
  const visibleItems = navItems.filter(i => i.roles.includes(userRole) && canAccess(i.id));

  const grouped = sectionOrder.reduce<Record<string, NavItem[]>>((acc, s) => {
    const items = visibleItems.filter(i => i.section === s);
    if (items.length) acc[s] = items;
    return acc;
  }, {});

  const initials = userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <aside
      className={`flex flex-col bg-white border-r border-slate-200 flex-shrink-0 h-dvh sticky top-0 transition-all duration-200 ease-in-out max-lg:fixed max-lg:left-0 max-lg:z-40 ${mobileOpen ? '' : 'max-lg:-translate-x-full max-lg:invisible'}`}
      style={{ width: collapsed ? 64 : 240 }}
    >
      {/* Logo */}
      <div className={`flex items-center h-14 border-b border-slate-200 flex-shrink-0 ${collapsed ? 'px-1.5 gap-0.5' : 'px-4 gap-2'}`}>
        <div className="flex-1 min-w-0">
          <Brand markOnly={collapsed} />
        </div>
        <button aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggleCollapse}
          className="max-lg:hidden flex-shrink-0 p-1 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-600"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Main" className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
        {sectionOrder.map(section => {
          const items = grouped[section];
          if (!items) return null;
          return (
            <div key={section} className="mb-3">
              {!collapsed && (
                <div className="px-2 mb-1 text-xs font-600 text-slate-500 uppercase tracking-widest select-none">
                  {sectionLabels[section]}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map(item => {
                  const Icon = item.icon;
                  const active = currentPage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onNavigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`
                        w-full flex items-center gap-2.5 px-2 py-2 rounded-lg text-left text-sm
                        transition-colors duration-100
                        ${active
                          ? 'bg-primary-50 text-primary-700 font-500'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }
                        ${collapsed ? 'justify-center' : ''}
                      `}
                    >
                      <Icon
                        size={15}
                        className={`flex-shrink-0 ${active ? 'text-primary-600' : 'text-slate-500'}`}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate leading-none">{item.label}</span>
                          {active && (
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500 flex-shrink-0" />
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Settings — admin only, subtle */}
      {userRole === 'admin' && !collapsed && (
        <div className="px-2 py-1.5 border-t border-slate-100">
          <button
            onClick={() => onNavigate('settings')}
            className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs transition-colors ${currentPage === 'settings'
              ? 'bg-slate-100 text-slate-900 font-500'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-600'
              }`}
          >
            <Settings size={13} className="flex-shrink-0" />
            <span>System Settings</span>
          </button>
        </div>
      )}
      {userRole === 'admin' && collapsed && (
        <div className="px-2 py-1.5 border-t border-slate-100">
          <button aria-label="System Settings"
            onClick={() => onNavigate('settings')}
            title="System Settings"
            className="w-full flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-600"
          >
            <Settings size={13} />
          </button>
        </div>
      )}

      {/* User profile */}
      <div className="border-t border-slate-200 p-2 flex-shrink-0">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg group">
            <button onClick={() => onNavigate('profile')} title="My profile" aria-current={currentPage === 'profile' ? 'page' : undefined} className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-lg hover:bg-slate-50">
            <span className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-700 text-primary-700">{initials}</span>
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-xs font-500 text-slate-900 truncate leading-tight">{userName}</span>
              <span className="flex items-center gap-1 mt-0.5">
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${roleDotColor[userRole]}`} />
                <span className={`text-xs font-500 ${roleTagColor[userRole]}`}>
                  {roleLabels[userRole]}
                </span>
              </span>
            </span>
            </button>
            <button aria-label="Sign out"
              onClick={onLogout}
              title="Sign out"
              className="p-1 rounded-md text-slate-500 hover:text-slate-600 hover:bg-slate-100 transition-opacity"
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          <button aria-label="Sign out"
            onClick={onLogout}
            title="Sign out"
            className="w-full flex items-center justify-center p-2 rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-600"
          >
            <LogOut size={14} />
          </button>
        )}
      </div>
    </aside>
  );
}
