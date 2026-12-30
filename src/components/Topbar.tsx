import { Menu } from 'lucide-react';

export default function Topbar({ onOpenMenu, title, subtitle }: { onOpenMenu: () => void; title: string; subtitle?: string }) {
  return (
    <header className="h-14 bg-white border-b border-slate-200 flex items-center px-4 md:px-6 gap-4 flex-shrink-0">
      <button onClick={onOpenMenu} aria-label="Open menu" className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-600">
        <Menu size={18} />
      </button>
      <div className="flex-1 min-w-0 flex items-baseline gap-3">
        <h1 className="text-base font-600 text-slate-900 truncate">{title}</h1>
        {subtitle && <span className="text-sm text-slate-500 truncate hidden md:block">{subtitle}</span>}
      </div>
    </header>
  );
}
