import React from 'react';
import { ArrowRight, CalendarCheck, Dumbbell, LineChart, Target } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase.ts';
import { BrandEmblem } from './AppShell.tsx';

interface SignInViewProps {
  onSignedIn?: () => void;
}

export function SignInView({ onSignedIn }: SignInViewProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [imgFailed, setImgFailed] = React.useState(false);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSignedIn?.();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.replace(/^Firebase:\s*/i, '')
          : 'Sign-in could not be completed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen lifeos-canvas text-slate-900 dark:text-slate-100 flex">
      <div className="grid w-full lg:grid-cols-12 items-stretch min-h-screen">
        {/* Left editorial column */}
        <div className="relative hidden lg:flex lg:col-span-6 overflow-hidden bg-[#07090f]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/signin_dawn_architecture_1798524803080.jpg"
              alt="Quiet architectural courtyard opening to morning dawn light"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover object-center opacity-55"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-cyan-950 via-[#07090f] to-fuchsia-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090f] via-[#0c1022]/60 to-[#07090f]/45" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_15%,rgba(34,211,238,0.22),transparent_55%),radial-gradient(ellipse_at_85%_85%,rgba(236,72,153,0.2),transparent_55%)]" />
          <div className="relative z-10 mt-auto p-12 max-w-xl text-white">
            <div className="inline-flex items-center gap-2.5">
              <BrandEmblem className="h-8 w-8" />
              <span className="font-display text-sm font-extrabold tracking-[0.12em] uppercase bg-gradient-to-r from-cyan-300 via-indigo-300 to-pink-400 bg-clip-text text-transparent">
                LEVEL UP
              </span>
            </div>
            <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-balance">
              Don&apos;t just plan your year. Track the person you&apos;re becoming throughout it.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              One private command center for daily tasks, habits, workouts, goals, reminders, reflections, and honest weekly and monthly reviews.
            </p>
          </div>
        </div>

        {/* Right sign-in panel */}
        <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-6 lg:px-16">
          <div className="w-full max-w-md mx-auto lifeos-card-cyan p-8 sm:p-10">
            <div className="flex items-center gap-2.5">
              <BrandEmblem className="h-7 w-7" />
              <span className="font-display text-sm font-extrabold tracking-[0.08em] lifeos-text-gradient">
                LEVEL UP
              </span>
            </div>
            <h1 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Your daily command center for consistency and clarity.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Sign in with Google to save every task, habit streak, gym session, and journal entry securely to your personal database across devices.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-4 border-y border-slate-200/80 py-5 dark:border-cyan-400/15">
              <div className="flex items-start gap-2.5">
                <CalendarCheck className="h-4 w-4 mt-0.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tasks &amp; Habits</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Purpose &amp; streaks</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Dumbbell className="h-4 w-4 mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Gym Tracker</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Splits, sets &amp; PRs</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <LineChart className="h-4 w-4 mt-0.5 shrink-0 text-pink-600 dark:text-pink-400" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Real Analytics</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Weekly &amp; yearly</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Target className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Goals &amp; Journal</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Reflection &amp; focus</div>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="mt-7 flex w-full items-center justify-center gap-2.5 rounded-xl lifeos-btn-primary px-5 py-3 text-sm font-semibold disabled:opacity-60"
            >
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Default timezone: Asia/Kolkata · Full 2027 planning and historical tracking.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
