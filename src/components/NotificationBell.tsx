import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  CheckCheck,
  ChevronRight,
  Megaphone,
  Radio,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppNotification, NotificationCategory } from '../types';

export const NotificationBell: React.FC = () => {
  const {
    bn,
    segments,
    notifications,
    readNotificationIds,
    unreadNotificationCount,
    browserNotifEnabled,
    toggleBrowserNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    navigate,
    registerBackHandler,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    return registerBackHandler('header-notifications', () => {
      setOpen(false);
      return true;
    });
  }, [open, registerBackHandler]);

  const readSet = new Set(readNotificationIds);
  const supportsBrowserNotif = typeof window !== 'undefined' && 'Notification' in window;
  const permissionDenied = supportsBrowserNotif && Notification.permission === 'denied';

  const formatRelativeTime = (iso: string) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return bn('এইমাত্র', 'Just now');
    if (mins < 60) return bn(`${mins} মি. আগে`, `${mins}m ago`);
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return bn(`${hrs} ঘণ্টা আগে`, `${hrs}h ago`);
    const days = Math.floor(hrs / 24);
    if (days < 7) return bn(`${days} দিন আগে`, `${days}d ago`);
    return new Date(iso).toLocaleDateString(bn('bn-BD', 'en-US'));
  };

  const getCategoryIcon = (cat: NotificationCategory) => {
    switch (cat) {
      case 'exam':
        return <Radio className="w-4 h-4 text-rose-300" />;
      case 'question':
        return <BookOpen className="w-4 h-4 text-indigo-300" />;
      case 'update':
        return <Smartphone className="w-4 h-4 text-amber-300" />;
      default:
        return <Megaphone className="w-4 h-4 text-emerald-300" />;
    }
  };

  const getSegmentName = (segId: string) => {
    if (!segId || segId === 'all') return bn('সকল বিভাগ', 'All');
    const found = segments.find((s) => s.id === segId);
    return found ? bn(found.nameBn, found.nameEn) : segId;
  };

  const handleOpenItem = (item: AppNotification) => {
    markNotificationRead(item.id);
    if (item.actionRoute) {
      setOpen(false);
      if (item.targetSegmentId && item.targetSegmentId !== 'all' && item.actionRoute === 'segments') {
        navigate('segment_detail', item.targetSegmentId);
      } else {
        navigate(item.actionRoute);
      }
    }
  };

  const handleToggleAlert = async () => {
    if (togglingPush) return;
    setTogglingPush(true);
    try {
      await toggleBrowserNotifications(!browserNotifEnabled);
    } finally {
      setTogglingPush(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={bn('নোটিফিকেশন', 'Notifications')}
        title={bn('নোটিফিকেশন ও ঘোষণা', 'Notifications & Alerts')}
        onClick={() => setOpen((v) => !v)}
        className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
          open
            ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
            : 'bg-[#082b1c] hover:bg-[#10452f] border-[#1e5c42]/80 text-slate-200 hover:text-white'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadNotificationCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center border border-[#062317] tabular-nums">
            {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[66px] sm:top-11 sm:w-[360px] max-h-[78vh] flex flex-col bg-[#0b3624] border border-[#1e5c42]/85 rounded-2xl shadow-2xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#174a35]/80 flex items-center justify-between gap-2 bg-[#082b1c]">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-300" />
              <span className="text-sm font-extrabold text-white">{bn('নোটিফিকেশন', 'Notifications')}</span>
              {unreadNotificationCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 text-rose-200 text-[10px] font-bold">
                  {bn(`${unreadNotificationCount} নতুন`, `${unreadNotificationCount} new`)}
                </span>
              )}
            </div>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{bn('সব পড়া হয়েছে', 'Mark all read')}</span>
              </button>
            )}
          </div>

          {/* Device / Browser Alert Toggle */}
          {supportsBrowserNotif && (
            <div className="px-4 py-2.5 bg-[#062317]/90 border-b border-[#174a35]/70 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-200">
                  {bn('ডিভাইস পপআপ অ্যালার্ট', 'Device Popup Alerts')}
                </div>
                <div className="text-[10px] text-slate-400">
                  {permissionDenied
                    ? bn('ব্রাউজার সেটিংস থেকে ব্লক করা আছে', 'Blocked in browser settings')
                    : browserNotifEnabled
                      ? bn('নতুন পরীক্ষা/নোটিশ এলে অ্যালার্ট পাবেন', 'You will get instant alerts')
                      : bn('নতুন নোটিশ এলে সাথে সাথে জানুন', 'Get alerted on new exams & updates')}
                </div>
              </div>
              <button
                type="button"
                disabled={togglingPush || permissionDenied}
                onClick={handleToggleAlert}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50 ${
                  browserNotifEnabled
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {browserNotifEnabled ? (
                  <>
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{bn('চালু আছে', 'On')}</span>
                  </>
                ) : (
                  <>
                    <BellOff className="w-3.5 h-3.5" />
                    <span>{bn('চালু করুন', 'Enable')}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Notification List */}
          <div className="overflow-y-auto divide-y divide-[#174a35]/60">
            {notifications.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Bell className="w-7 h-7 text-slate-500 mx-auto" />
                <div className="text-xs font-bold text-slate-300">
                  {bn('এখনো কোনো নোটিফিকেশন নেই', 'No notifications yet')}
                </div>
                <p className="text-[11px] text-slate-400">
                  {bn('নতুন লাইভ এক্সাম বা ঘোষণা এলে এখানে দেখতে পাবেন।', 'Live exam alerts and announcements will appear here.')}
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const isRead = readSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-start gap-3 ${
                      isRead ? 'bg-[#0b3624] hover:bg-[#10452f]/70' : 'bg-[#0d412b] hover:bg-[#125237]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-xl bg-[#062317] border border-[#1e5c42]/70 flex items-center justify-center shrink-0 mt-0.5">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">{item.title}</span>
                        {!isRead && <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">{item.message}</p>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 pt-0.5">
                        <span>
                          {getSegmentName(item.targetSegmentId)} • {formatRelativeTime(item.createdAt)}
                        </span>
                        {item.actionRoute && (
                          <span className="text-amber-300 font-bold inline-flex items-center gap-0.5">
                            <span>{bn('দেখুন', 'Open')}</span>
                            <ChevronRight className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
