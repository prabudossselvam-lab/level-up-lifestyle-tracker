import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight lifeos-text-gradient inline-block">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

interface EmptyStateProps {
  icon: React.FC<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'px-4 py-7' : 'px-6 py-14'
      }`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-50 text-cyan-600 dark:border-cyan-400/25 dark:bg-cyan-500/10 dark:text-cyan-300">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg lifeos-btn-primary px-4 py-2 text-xs font-semibold"
        >
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}

export function getChartTheme(isDark: boolean) {
  return {
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(100, 116, 139, 0.18)',
    tick: isDark ? '#94a3b8' : '#64748b',
    tooltip: {
      backgroundColor: isDark ? 'rgba(12, 16, 30, 0.96)' : '#ffffff',
      border: isDark ? '1px solid rgba(34, 211, 238, 0.35)' : '1px solid #cbd5e1',
      borderRadius: '12px',
      color: isDark ? '#f1f5f9' : '#0f172a',
      fontSize: '12px',
      boxShadow: isDark
        ? '0 12px 30px -6px rgba(0, 0, 0, 0.7), 0 0 20px -8px rgba(34, 211, 238, 0.35)'
        : '0 10px 25px -5px rgba(15, 23, 42, 0.1)',
    },
    cursor: isDark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(99, 102, 241, 0.05)',
  };
}
