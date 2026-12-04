import React from 'react';
import { WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const { bn } = useApp();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-label={bn('অফলাইন', 'Offline')}
      title={bn('অফলাইন', 'Offline')}
      className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center justify-center w-9 h-9 rounded-full bg-amber-600/95 border border-amber-400/50 text-white shadow-xl"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
    </div>
  );
};
