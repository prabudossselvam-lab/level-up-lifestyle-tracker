import React from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = React.useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg lg:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>You&apos;re offline. Changes won&apos;t save until you reconnect.</span>
    </div>
  );
}
