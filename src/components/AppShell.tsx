import React from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarRange,
  CheckSquare,
  Dumbbell,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Target,
  X,
} from 'lucide-react';
import type { NavSection } from '../shared/types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { OfflineIndicator } from './OfflineIndicator.tsx';

export function BrandEmblem({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `brand-emblem-${uid}`;
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="52%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <polygon
        points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5"
        stroke={`url(#${gradId})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
        fill={`url(#${gradId})`}
        fillOpacity="0.1"
      />
      <path
        d="M11 22.5 L16 17.5 L19.5 20.5 L25.5 13"
        stroke={`url(#${gradId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.5 13 H25.5 V17"
        stroke={`url(#${gradId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface AppShellProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickAddTask: () => void;
  onSignOut: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  displayName: string;
  email: string;
  pendingTodayCount?: number;
  habitsRemainingToday?: number;
  dueReminderBanner?: { id: number; title: string; message: string } | null;
  onDismissBanner?: () => void;
  onSnoozeBanner?: () => void;
  onDoneBanner?: () => void;
  children: React.ReactNode;
}

interface NavGroup {
  heading: string;
  items: Array<{ id: NavSection; label: string; icon: React.FC<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Daily',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'planner', label: 'Daily Planner', icon: Sparkles },
      { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
      { id: 'habits', label: 'Habits', icon: Flame },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
    ],
  },
  {
    heading: 'Growth',
    items: [
      { id: 'fitness', label: 'Fitness', icon: Dumbbell },
      { id: 'goals', label: 'Goals', icon: Target },
      { id: 'journal', label: 'Journal', icon: BookOpen },
    ],
  },
  {
    heading: 'Insights',
    items: [
      { id: 'weekly', label: 'Weekly Progress', icon: BarChart3 },
      { id: 'monthly', label: 'Monthly Progress', icon: CalendarRange },
      { id: 'year-review', label: 'Year in Review', icon: Award },
    ],
  },
  {
    heading: 'Preferences',
    items: [{ id: 'settings', label: 'Settings', icon: Settings }],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function AppShell({
  active,
  onNavigate,
  onQuickAddTask,
  onSignOut,
  isDark,
  onToggleTheme,
  displayName,
  email,
  pendingTodayCount = 0,
  habitsRemainingToday = 0,
  dueReminderBanner,
  onDismissBanner,
  onSnoozeBanner,
  onDoneBanner,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const currentLabel = ALL_NAV_ITEMS.find((i) => i.id === active)?.label ?? 'Dashboard';
  const initials = (displayName || email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleNav = (id: NavSection) => {
    onNavigate(id);
    setDrawerOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  React.useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const getCountForItem = (id: NavSection): number => {
    if (id === 'tasks') return pendingTodayCount;
    if (id === 'habits') return habitsRemainingToday;
    return 0;
  };

  const renderSidebarNav = (mobile = false) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.heading}>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            {group.heading}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              const count = getCountForItem(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex w-full items-center justify-between gap-2 rounded-xl px-3 ${
                    mobile ? 'py-2.5' : 'py-2'
                  } text-sm font-medium transition-all whitespace-nowrap border ${
                    isActive
                      ? 'border-cyan-500/35 bg-gradient-to-r from-cyan-500/12 via-indigo-500/12 to-pink-500/10 text-cyan-700 dark:border-cyan-400/40 dark:from-cyan-500/18 dark:via-indigo-500/15 dark:to-pink-500/14 dark:text-cyan-200 dark:shadow-[0_0_18px_-8px_rgba(34,211,238,0.55)]'
                      : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive
                          ? 'text-cyan-600 dark:text-cyan-300'
                          : 'text-slate-400 group-hover:text-cyan-600 dark:text-slate-500 dark:group-hover:text-cyan-300'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {count > 0 && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive
                          ? 'text-cyan-700 dark:text-cyan-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen lifeos-canvas text-slate-900 dark:text-slate-100 flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg lifeos-btn-primary focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r lifeos-chrome">
        <div className="flex h-16 items-center px-5 border-b border-slate-200/70 dark:border-cyan-400/12">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-2.5 whitespace-nowrap group"
          >
            <BrandEmblem className="h-7 w-7 shrink-0 transition-transform group-hover:scale-105" />
            <span className="font-display text-[15px] font-extrabold tracking-tight lifeos-text-gradient">
              LEVEL UP
            </span>
          </button>
        </div>

        <nav className="flex flex-1 flex-col min-h-0" aria-label="Main navigation">
          {renderSidebarNav(false)}
        </nav>

        <div className="border-t border-slate-200/70 px-4 py-3.5 dark:border-cyan-400/12">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-gradient-to-br from-cyan-500/15 to-pink-500/15 font-display text-xs font-bold text-cyan-700 dark:border-cyan-400/35 dark:text-cyan-200">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {displayName || 'Personal Account'}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-pink-300 shrink-0 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span>Quick add task</span>
            <kbd className="font-mono text-[10px] rounded border border-slate-200 px-1.5 py-0.5 text-slate-500 dark:border-cyan-400/25 dark:text-cyan-300/80">
              N
            </kbd>
          </div>
          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="animate-modal-backdrop fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="animate-modal-surface relative z-10 flex w-[284px] max-w-[84vw] flex-col lifeos-chrome shadow-2xl border-r">
            <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200/70 dark:border-cyan-400/15">
              <div className="flex items-center gap-2">
                <BrandEmblem className="h-6 w-6 shrink-0" />
                <span className="font-display text-sm font-extrabold tracking-tight lifeos-text-gradient">
                  LEVEL UP
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarNav(true)}
            <div className="border-t border-slate-200/70 p-4 dark:border-cyan-400/15 flex items-center justify-between gap-2 pb-safe">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {displayName || 'Account'}
                </div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{email}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onSignOut();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-cyan-400/25 dark:text-slate-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex flex-1 flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 lg:h-16 items-center justify-between gap-4 border-b lifeos-chrome px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg p-2 -ml-1.5 text-slate-600 hover:bg-slate-100 dark:text-cyan-300 dark:hover:bg-white/[0.06]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-mono text-xs text-slate-400 dark:text-cyan-400/70 whitespace-nowrap">
                2027
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="rounded-xl border border-slate-200/90 bg-white/80 p-2 text-slate-600 transition-colors hover:border-cyan-400/50 hover:text-cyan-600 dark:border-cyan-400/25 dark:bg-[#0e121f]/85 dark:text-cyan-300 dark:hover:border-cyan-400/55 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onQuickAddTask}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl lifeos-btn-primary px-3.5 py-2 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Add Task</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </header>

        {dueReminderBanner && (
          <div className="animate-page-enter border-b border-pink-500/30 bg-pink-50/95 px-4 py-2.5 sm:px-6 lg:px-8 dark:border-pink-500/35 dark:bg-pink-950/45 backdrop-blur-md">
            <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <span className="font-semibold text-pink-900 dark:text-pink-200">
                  Reminder: {dueReminderBanner.title}
                </span>
                {dueReminderBanner.message && (
                  <span className="ml-2 text-pink-800/80 dark:text-pink-300/85">
                    {dueReminderBanner.message}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onSnoozeBanner}
                  className="rounded-lg border border-pink-300 bg-white px-2.5 py-1 text-xs font-medium text-pink-700 hover:bg-pink-50 dark:border-pink-500/40 dark:bg-[#0e121f] dark:text-pink-200"
                >
                  Snooze 15m
                </button>
                <button
                  type="button"
                  onClick={onDoneBanner}
                  className="rounded-lg lifeos-btn-primary px-2.5 py-1 text-xs font-semibold"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={onDismissBanner}
                  className="rounded-lg px-2 py-1 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

        <main id="main-content" className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-7 lg:pb-12">
          <div key={active} className="animate-page-enter mx-auto max-w-7xl">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t lifeos-chrome px-2 pt-1.5 pb-safe lg:hidden"
        aria-label="Mobile quick navigation"
      >
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          aria-current={active === 'dashboard' ? 'page' : undefined}
          className={`flex flex-1 flex-col items-center justify-center py-1 text-[10px] font-medium transition-colors ${
            active === 'dashboard'
              ? 'text-cyan-600 dark:text-cyan-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <LayoutDashboard className="h-[18px] w-[18px] mb-0.5" />
          <span>Today</span>
        </button>

        <button
          type="button"
          onClick={() => handleNav('tasks')}
          aria-current={active === 'tasks' ? 'page' : undefined}
          className={`flex flex-1 flex-col items-center justify-center py-1 text-[10px] font-medium transition-colors ${
            active === 'tasks'
              ? 'text-cyan-600 dark:text-cyan-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CheckSquare className="h-[18px] w-[18px] mb-0.5" />
          <span>Tasks</span>
        </button>

        <button
          type="button"
          onClick={onQuickAddTask}
          aria-label="Quick add task"
          className="mx-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full lifeos-btn-primary"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => handleNav('habits')}
          aria-current={active === 'habits' ? 'page' : undefined}
          className={`flex flex-1 flex-col items-center justify-center py-1 text-[10px] font-medium transition-colors ${
            active === 'habits'
              ? 'text-pink-600 dark:text-pink-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Flame className="h-[18px] w-[18px] mb-0.5" />
          <span>Habits</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open more navigation"
          className="flex flex-1 flex-col items-center justify-center py-1 text-[10px] font-medium text-slate-500 dark:text-slate-400"
        >
          <Menu className="h-[18px] w-[18px] mb-0.5" />
          <span>More</span>
        </button>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
