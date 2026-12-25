import React from 'react';
import { WifiOff, Database } from 'lucide-react';
import { useOnlineStatus } from '../utils/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xl border border-amber-400 backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="w-6 h-6 rounded-lg bg-amber-500/80 flex items-center justify-center shrink-0">
        <WifiOff className="w-3.5 h-3.5 text-white animate-pulse" />
      </div>
      <div>
        <div className="font-bold flex items-center gap-1.5">
          <span>Mode Offline (APK / PWA)</span>
          <span className="w-2 h-2 rounded-full bg-amber-200 animate-ping"></span>
        </div>
        <p className="text-[11px] text-amber-100 font-normal">
          Data tersimpan di penyimpanan lokal perangkat Anda.
        </p>
      </div>
    </div>
  );
};
