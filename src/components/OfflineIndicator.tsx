import React from 'react';
import { WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const { bn } = useApp();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600/95 border border-amber-400/50 px-3 py-2 text-xs font-bold text-white shadow-xl">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{bn('অফলাইন মোড — সংরক্ষিত প্রশ্নব্যাংক সক্রিয় রয়েছে', 'Offline Mode — Cached question bank active')}</span>
    </div>
  );
};
