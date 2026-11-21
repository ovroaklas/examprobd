import React from 'react';
import { ShieldCheck, UserCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AUTHORIZED_ADMIN_EMAIL } from '../lib/firebase';

interface LoginModalProps {
  open: boolean;
  mode: 'user' | 'admin';
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ open, mode, onClose }) => {
  const { bn, user, isAdmin, authErrorHint, signInWithGoogle, signOutUser, navigate } = useApp();

  if (!open) return null;

  const handleGoogleLogin = async (selectAccount = false) => {
    const signed = await signInWithGoogle(selectAccount);
    if (signed) {
      if (mode === 'admin') {
        if (signed.email?.toLowerCase() === AUTHORIZED_ADMIN_EMAIL.toLowerCase()) {
          onClose();
          navigate('admin');
        }
      } else {
        onClose();
        navigate('dashboard');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#0f1b33] border border-slate-700/60 rounded-2xl p-6 shadow-2xl space-y-5">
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
                  ? bn('প্রশ্নপত্র ও পরীক্ষা পরিচালনার জন্য অনুমোদিত লগইন', 'Authorized login for Admin Control Panel')
                  : bn('প্রোফাইল, সংরক্ষিত প্রশ্ন ও পরীক্ষার ইতিহাস সিংক করুন', 'Sync profile, bookmarks & exam activity')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg bg-[#091122] border border-slate-700/60 text-slate-300 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'admin' && (
          <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed">
            {bn(
              `অ্যাডমিন কন্ট্রোল প্যানেল ব্যবহার করতে অনুমোদিত Google অ্যাকাউন্ট (${AUTHORIZED_ADMIN_EMAIL}) দিয়ে সাইন-ইন করুন।`,
              `Sign in with the authorized admin Google account (${AUTHORIZED_ADMIN_EMAIL}) to manage and publish exams.`
            )}
          </div>
        )}

        {user && mode === 'admin' && !isAdmin && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
            {bn(
              `বর্তমানে ${user.email} দিয়ে লগইন করা আছে। অ্যাডমিন অ্যাক্সেসের জন্য ${AUTHORIZED_ADMIN_EMAIL} অ্যাকাউন্ট নির্বাচন করুন।`,
              `Currently signed in as ${user.email}. Switch to ${AUTHORIZED_ADMIN_EMAIL} for Admin access.`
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
            onClick={() => handleGoogleLogin(false)}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm flex items-center justify-center gap-3 transition-colors"
          >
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
            <span>
              {mode === 'admin'
                ? bn('Google দিয়ে অ্যাডমিন লগইন করুন', 'Continue with Google (Admin)')
                : bn('Google দিয়ে সাইন-ইন করুন', 'Continue with Google')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGoogleLogin(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#132240] hover:bg-[#182a4f] border border-slate-700/60 text-slate-200 font-semibold text-xs transition-colors"
          >
            {bn('অন্য Google অ্যাকাউন্ট বেছে নিন', 'Choose Another Google Account')}
          </button>

          {user && (
            <button
              type="button"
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
