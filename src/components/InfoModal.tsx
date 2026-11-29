import React, { useEffect, useState } from 'react';
import { HelpCircle, Info, Mail, Save, User as UserIcon, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type InfoModalType = 'about' | 'contact' | 'help' | 'account' | null;

interface InfoModalProps {
  type: InfoModalType;
  onClose: () => void;
  onOpenLogin: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ type, onClose, onOpenLogin }) => {
  const { bn, siteSettings, profile, segments, updateProfile, user } = useApp();
  const [name, setName] = useState(profile.name);
  const [targetSegmentId, setTargetSegmentId] = useState(profile.targetSegmentId);

  useEffect(() => {
    setName(profile.name);
    setTargetSegmentId(profile.targetSegmentId);
  }, [profile.name, profile.targetSegmentId, type]);

  if (!type) return null;

  const title =
    type === 'about'
      ? bn('ওয়েবসাইট সম্পর্কে', 'About Platform')
      : type === 'contact'
        ? bn('যোগাযোগ', 'Contact Us')
        : type === 'help'
          ? bn('সহায়তা কেন্দ্র', 'Help Center')
          : bn('প্রোফাইল ও অ্যাকাউন্ট সেটিংস', 'Profile & Account Settings');

  const Icon =
    type === 'about' ? Info : type === 'contact' ? Mail : type === 'help' ? HelpCircle : UserIcon;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#0b3624] border border-[#1e5c42]/70 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
              <Icon className="w-4 h-4" />
            </div>
            <h2 className="text-lg font-extrabold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg bg-[#062317] border border-[#1e5c42]/60 text-slate-300 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {type === 'about' && (
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>{bn(siteSettings.aboutBn, siteSettings.aboutEn)}</p>
            <p className="text-xs text-slate-400">
              {bn(siteSettings.taglineBn, siteSettings.taglineEn)}
            </p>
          </div>
        )}

        {type === 'contact' && (
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>
              {bn(
                'যেকোনো প্রশ্ন, পরামর্শ বা কারিগরি সহায়তার জন্য নিচের ইমেইলে যোগাযোগ করুন:',
                'For questions, suggestions, or technical support, reach out via email:'
              )}
            </p>
            <div className="p-3 rounded-xl bg-[#062317] border border-[#174a35] font-mono text-xs text-indigo-300">
              {siteSettings.contactEmail}
            </div>
          </div>
        )}

        {type === 'help' && (
          <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <p>{bn(siteSettings.helpBn, siteSettings.helpEn)}</p>
            <ul className="list-disc pl-5 text-xs text-slate-400 space-y-1.5">
              <li>
                {bn(
                  'রিডিং মোডে ব্যাখ্যাসহ প্রশ্ন পড়ুন এবং গুরুত্বপূর্ণ প্রশ্ন বুকমার্ক করুন।',
                  'Study questions with detailed explanations in Reading Mode and bookmark key items.'
                )}
              </li>
              <li>
                {bn(
                  'এক্সাম মোডে নির্দিষ্ট সময়ের মধ্যে পরীক্ষা দিয়ে নেগেটিভ মার্কিংসহ মেধাতালিকায় যুক্ত হোন।',
                  'Take timed model tests in Exam Mode with negative marking and compete on the Global Leaderboard.'
                )}
              </li>
            </ul>
          </div>
        )}

        {type === 'account' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateProfile(name, targetSegmentId);
              onClose();
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('আপনার নাম', 'Your Name')}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {bn('লক্ষ্যভিত্তিক পরীক্ষার বিভাগ', 'Target Exam Segment')}
              </label>
              <select
                value={targetSegmentId}
                onChange={(e) => setTargetSegmentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-sm text-white"
              >
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bn(s.nameBn, s.nameEn)}
                  </option>
                ))}
              </select>
            </div>

            {!user && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLogin();
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-200 text-xs font-bold"
              >
                {bn('ক্লাউডে সেভ করতে Google দিয়ে সাইন-ইন করুন', 'Sign in with Google to Sync')}
              </button>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{bn('পরিবর্তন সংরক্ষণ করুন', 'Save Settings')}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
