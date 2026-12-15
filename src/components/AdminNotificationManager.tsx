import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Radio,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NotificationActionRoute, NotificationCategory } from '../types';

export const AdminNotificationManager: React.FC = () => {
  const {
    bn,
    segments,
    allNotifications,
    sendNotification,
    toggleNotificationActive,
    deleteNotification,
  } = useApp();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('announcement');
  const [targetSegmentId, setTargetSegmentId] = useState('all');
  const [actionRoute, setActionRoute] = useState<NotificationActionRoute>('live_exams');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const presets: Array<{
    label: string;
    title: string;
    message: string;
    category: NotificationCategory;
    actionRoute: NotificationActionRoute;
  }> = [
    {
      label: bn('লাইভ এক্সাম অ্যালার্ট', 'Live Exam Alert'),
      title: 'নতুন লাইভ মডেল টেস্ট শুরু হয়েছে!',
      message: 'এখনই লাইভ এক্সাম সেকশনে প্রবেশ করে মডেল টেস্টে অংশগ্রহণ করুন এবং লিডারবোর্ডে আপনার অবস্থান দেখুন।',
      category: 'exam',
      actionRoute: 'live_exams',
    },
    {
      label: bn('নতুন প্রশ্নব্যাংক', 'New Question Bank'),
      title: 'নতুন প্রশ্ন ও সমাধান যুক্ত করা হয়েছে',
      message: 'সাম্প্রতিক প্রশ্ন ও বিগত বছরের প্রশ্নব্যাংকে নতুন প্রশ্নপত্র যোগ করা হয়েছে। এখনই অনুশীলন শুরু করুন।',
      category: 'question',
      actionRoute: 'latest_questions',
    },
    {
      label: bn('অ্যাপ আপডেট', 'App Update'),
      title: 'JOB EXAM PRO নতুন আপডেট পাওয়া যাচ্ছে',
      message: 'আরও ভালো অভিজ্ঞতা ও নতুন ফিচারের জন্য হেডারের APK বাটন থেকে অ্যাপের নতুন ভার্সনটি ডাউনলোড করুন।',
      category: 'update',
      actionRoute: 'home',
    },
    {
      label: bn('নতুন জব সার্কুলার', 'New Job Circular'),
      title: 'নতুন সরকারি/ব্যাংক নিয়োগ বিজ্ঞপ্তি প্রকাশিত হয়েছে!',
      message: 'বিস্তারিত যোগ্যতা, পদসংখ্যা, আবেদনের শেষ তারিখ ও অফিসিয়াল আবেদন লিংক দেখতে জব সার্কুলার পেজ ভিজিট করুন।',
      category: 'announcement',
      actionRoute: 'job_circulars',
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim() || sending) return;
    setSending(true);
    try {
      const ok = await sendNotification({
        title: title.trim(),
        message: message.trim(),
        category,
        targetSegmentId,
        actionRoute,
      });
      if (ok) {
        setTitle('');
        setMessage('');
      }
    } finally {
      setSending(false);
    }
  };

  const handleToggle = async (id: string, nextActive: boolean) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await toggleNotificationActive(id, nextActive);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const ok = await deleteNotification(id);
      if (ok) setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const getSegmentLabel = (segId: string) => {
    if (!segId || segId === 'all') return bn('সকল ইউজার', 'All Users');
    const found = segments.find((s) => s.id === segId);
    return found ? bn(found.nameBn, found.nameEn) : segId;
  };

  const getCategoryMeta = (cat: NotificationCategory) => {
    switch (cat) {
      case 'exam':
        return {
          label: bn('লাইভ এক্সাম', 'Live Exam'),
          cls: 'bg-rose-500/20 border-rose-500/40 text-rose-200',
          icon: <Radio className="w-3.5 h-3.5" />,
        };
      case 'question':
        return {
          label: bn('নতুন প্রশ্ন', 'Questions'),
          cls: 'bg-indigo-500/20 border-indigo-500/40 text-indigo-200',
          icon: <BookOpen className="w-3.5 h-3.5" />,
        };
      case 'update':
        return {
          label: bn('অ্যাপ আপডেট', 'App Update'),
          cls: 'bg-amber-500/20 border-amber-500/40 text-amber-200',
          icon: <Smartphone className="w-3.5 h-3.5" />,
        };
      default:
        return {
          label: bn('ঘোষণা', 'Announcement'),
          cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200',
          icon: <Megaphone className="w-3.5 h-3.5" />,
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* Compose Broadcast Notification */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {bn('সব ইউজারকে নোটিফিকেশন পাঠান', 'Send Notification to Users')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {bn(
                  'এখান থেকে নোটিফিকেশন পাঠালে তাৎক্ষণিকভাবে সব ইউজারের হেডার বেল আইকনে (🔔) চলে যাবে এবং যারা অ্যালার্ট চালু রেখেছে তাদের ডিভাইসেও নোটিফিকেশন পপআপ দেখাবে।',
                  'Notifications sent here appear instantly in every user’s header bell inbox and trigger device alerts for users who enabled notifications.'
                )}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-bold">
            {bn(`মোট পাঠানো: ${allNotifications.length} টি`, `Total Sent: ${allNotifications.length}`)}
          </span>
        </div>

        {/* Quick Templates */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            {bn('কুইক টেমপ্লেট:', 'Quick Templates:')}
          </span>
          {presets.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setTitle(p.title);
                setMessage(p.message);
                setCategory(p.category);
                setActionRoute(p.actionRoute);
              }}
              className="px-3 py-1.5 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42]/70 text-xs font-semibold text-slate-200 transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {bn('নোটিফিকেশন শিরোনাম *', 'Notification Title *')}
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={bn('যেমন: ৪৭তম বিসিএস স্পেশাল লাইভ এক্সাম শুরু!', 'e.g. New BCS Live Model Test Started!')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {bn('বিস্তারিত বার্তা *', 'Message *')}
            </label>
            <textarea
              required
              rows={3}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={bn(
                'পরীক্ষার্থীদের উদ্দেশ্যে আপনার বার্তা লিখুন...',
                'Write your announcement or instructions for students...'
              )}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('ধরন (Category)', 'Category')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                <option value="announcement">{bn('গুরুত্বপূর্ণ ঘোষণা', 'Announcement')}</option>
                <option value="exam">{bn('লাইভ এক্সাম', 'Live Exam')}</option>
                <option value="question">{bn('নতুন প্রশ্নব্যাংক', 'New Questions')}</option>
                <option value="update">{bn('অ্যাপ আপডেট', 'App Update')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('টার্গেট বিভাগ', 'Target Segment')}
              </label>
              <select
                value={targetSegmentId}
                onChange={(e) => setTargetSegmentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                <option value="all">{bn('সকল ইউজার (All)', 'All Users')}</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bn(s.nameBn, s.nameEn)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('ক্লিক করলে কোথায় যাবে', 'Click Destination')}
              </label>
              <select
                value={actionRoute}
                onChange={(e) => setActionRoute(e.target.value as NotificationActionRoute)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                <option value="live_exams">{bn('লাইভ এক্সাম পেজ', 'Live Exams')}</option>
                <option value="job_circulars">{bn('জব সার্কুলার পেজ', 'Job Circulars')}</option>
                <option value="latest_questions">{bn('সাম্প্রতিক প্রশ্ন', 'Latest Questions')}</option>
                <option value="previous_year">{bn('বিগত প্রশ্ন', 'Previous Year')}</option>
                <option value="segments">{bn('সকল পরীক্ষা', 'All Segments')}</option>
                <option value="exam">{bn('এক্সাম মোড', 'Exam Mode')}</option>
                <option value="reading">{bn('রিডিং মোড', 'Reading Mode')}</option>
                <option value="leaderboard">{bn('লিডারবোর্ড', 'Leaderboard')}</option>
                <option value="home">{bn('হোম পেজ', 'Home')}</option>
                <option value="">{bn('শুধু বার্তা (লিংক নেই)', 'Message Only (No Link)')}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={sending || !title.trim() || !message.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-extrabold flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sending ? bn('পাঠানো হচ্ছে...', 'Sending...') : bn('নোটিফিকেশন পাঠান', 'Send Notification')}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Sent Notifications History */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-base font-extrabold text-white">
            {bn('পাঠানো নোটিফিকেশন তালিকা', 'Sent Notifications History')}
          </h3>
          <span className="text-xs text-slate-400">
            {bn('সক্রিয় নোটিফিকেশনগুলো সব ইউজার দেখতে পাবেন', 'Active notifications are visible to all users')}
          </span>
        </div>

        {allNotifications.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#062317] border border-[#174a35]/60 text-center space-y-2">
            <BellOff className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-bold text-slate-300">
              {bn('এখনো কোনো নোটিফিকেশন পাঠানো হয়নি', 'No notifications sent yet')}
            </div>
            <p className="text-xs text-slate-400">
              {bn('উপরের ফর্ম থেকে প্রথম নোটিফিকেশনটি পাঠান।', 'Use the form above to send your first broadcast.')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {allNotifications.map((item) => {
              const cat = getCategoryMeta(item.category);
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-xl border transition-colors space-y-2 ${
                    item.active
                      ? 'bg-[#062317] border-[#1e5c42]/80'
                      : 'bg-[#062317]/60 border-[#174a35]/50 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ${cat.cls}`}>
                          {cat.icon}
                          <span>{cat.label}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-[#0b3624] border border-[#1e5c42]/60 text-[11px] font-semibold text-slate-300">
                          {getSegmentLabel(item.targetSegmentId)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                            item.active
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-700/60 text-slate-300'
                          }`}
                        >
                          {item.active ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{bn('সক্রিয়', 'Active')}</span>
                            </>
                          ) : (
                            <span>{bn('বন্ধ', 'Paused')}</span>
                          )}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-white">{item.title}</div>
                      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{item.message}</p>
                      <div className="text-[11px] text-slate-400">
                        {new Date(item.createdAt).toLocaleString(bn('bn-BD', 'en-US'))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggle(item.id, !item.active)}
                        className="px-3 py-1.5 rounded-xl bg-[#0b3624] hover:bg-[#10452f] border border-[#1e5c42]/70 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {item.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{item.active ? bn('লুকান', 'Pause') : bn('চালু করুন', 'Activate')}</span>
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item.id)}
                            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {isBusy ? '...' : bn('নিশ্চিত মুছুন', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#0b3624] text-slate-300 text-xs font-semibold"
                          >
                            {bn('না', 'No')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={bn('মুছে ফেলুন', 'Delete notification')}
                          className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
