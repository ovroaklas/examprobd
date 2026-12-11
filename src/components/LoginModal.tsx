import React, { useState } from 'react';
import { Loader2, ShieldCheck, UserCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MAX_TOTAL_ADMINS } from '../lib/firebase';

interface LoginModalProps {
  open: boolean;
  mode: 'user' | 'admin';
  onClose: () => void;
  onSwitchMode?: (mode: 'user' | 'admin') => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ open, mode, onClose, onSwitchMode }) => {
  const {
    bn,
    user,
    isAdmin,
    authErrorHint,
    clearAuthErrorHint,
    signInWithGoogle,
    signOutUser,
    navigate,
  } = useApp();
  const [signingIn, setSigningIn] = useState(false);

  if (!open) return null;

  const handleGoogleLogin = async (selectAccount = false) => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const forceSelect = mode === 'admin' ? selectAccount || Boolean(user && !isAdmin) : selectAccount;
      const signed = await signInWithGoogle(forceSelect, mode);
      if (signed) {
        onClose();
        if (mode === 'admin') {
          navigate('admin');
        } else {
          navigate('dashboard');
        }
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04150e]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#0b3624] border border-[#1e5c42]/70 rounded-2xl p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                mode === 'admin' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {mode === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {mode === 'admin'
                  ? bn('অ্যাডমিন Google লগইন', 'Admin Google Sign-In')
                  : bn('শিক্ষার্থী Google লগইন', 'Student Google Sign-In')}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'admin'
                  ? bn(`শুধুমাত্র অনুমোদিত অ্যাডমিনদের জন্য (সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন)`, `Authorized Admins only (Max ${MAX_TOTAL_ADMINS})`)
                  : bn('সকল শিক্ষার্থীর জন্য উন্মুক্ত — কোনো সংখ্যা সীমা নেই', 'Open for all students — unlimited users')}
              </p>
            </div>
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

        {mode === 'admin' ? (
          <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed">
            {bn(
              `অ্যাডমিন অ্যাক্সেস সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অনুমোদিত Google অ্যাকাউন্টের জন্য সংরক্ষিত (১ জন প্রধান + ১ জন সহকারী)। আপনি শিক্ষার্থী হলে অনুগ্রহ করে শিক্ষার্থী লগইন ব্যবহার করুন।`,
              `Admin access is strictly restricted to ${MAX_TOTAL_ADMINS} authorized Google accounts (1 Primary + 1 Co-Admin). If you are a student, please use Student Login.`
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-xs text-emerald-100 leading-relaxed">
            {bn(
              'যেকোনো সংখ্যক শিক্ষার্থী নিজস্ব Google অ্যাকাউন্ট দিয়ে বিনামূল্যে লগইন করে প্রোফাইল, বুকমার্ক এবং পরীক্ষার ফলাফল ক্লাউডে সংরক্ষণ করতে পারবেন।',
              'Any number of students can sign in with Google to sync bookmarks, progress, and exam scores to the cloud.'
            )}
          </div>
        )}

        {user && mode === 'admin' && !isAdmin && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
            {bn(
              `বর্তমানে "${user.email || 'শিক্ষার্থী'}" অ্যাকাউন্টে লগইন করা আছে, যেখানে অ্যাডমিন অ্যাক্সেস নেই। অনুগ্রহ করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট নির্বাচন করুন।`,
              `Currently signed in as "${user.email || 'Student'}", which does not have Admin privileges. Please select an authorized Admin Google account.`
            )}
          </div>
        )}

        {authErrorHint && (
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
            {authErrorHint}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={signingIn}
            onClick={() => handleGoogleLogin(false)}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm flex items-center justify-center gap-3 transition-colors"
          >
            {signingIn ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>
              {mode === 'admin'
                ? bn('Google দিয়ে অ্যাডমিন লগইন করুন', 'Continue with Google (Admin)')
                : bn('Google দিয়ে শিক্ষার্থী লগইন করুন', 'Continue with Google (Student)')}
            </span>
          </button>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => handleGoogleLogin(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#10452f] hover:bg-[#15573c] disabled:opacity-60 border border-[#1e5c42]/70 text-slate-200 font-semibold text-xs transition-colors"
          >
            {bn('অন্য Google অ্যাকাউন্ট বেছে নিন', 'Choose Another Google Account')}
          </button>

          {onSwitchMode && (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => {
                clearAuthErrorHint();
                onSwitchMode(mode === 'admin' ? 'user' : 'admin');
              }}
              className="w-full py-2 px-4 rounded-xl bg-[#062317] hover:bg-[#0d3b27] border border-[#1e5c42]/60 text-indigo-300 font-semibold text-xs transition-colors"
            >
              {mode === 'admin'
                ? bn('শিক্ষার্থী লগইনে যান (সীমাহীন)', 'Switch to Student Login (Unlimited)')
                : bn(`অ্যাডমিন লগইনে যান (সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন)`, `Switch to Admin Login (Max ${MAX_TOTAL_ADMINS})`)}
            </button>
          )}

          {user && (
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                await signOutUser();
                onClose();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold text-xs transition-colors"
            >
              {bn('বর্তমান অ্যাকাউন্ট থেকে সাইন-আউট করুন', 'Sign Out Current Account')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
