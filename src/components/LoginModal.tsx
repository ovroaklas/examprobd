import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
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
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshEmailVerification,
    sendPasswordReset,
    signOutUser,
    navigate,
  } = useApp();

  const [signingIn, setSigningIn] = useState(false);
  const [authMethod, setAuthMethod] = useState<'google' | 'email'>('google');
  const [emailAction, setEmailAction] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  if (!open) return null;

  const needsEmailVerification = Boolean(user && !user.emailVerified);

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

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn || !email.trim() || !password) return;
    setSigningIn(true);
    try {
      const result =
        emailAction === 'signup'
          ? await registerWithEmail(email, password, mode)
          : await signInWithEmail(email, password, mode);
      if (result.user && !result.needsVerification) {
        onClose();
        setPassword('');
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

  const handleCheckVerification = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const ok = await refreshEmailVerification(mode);
      if (ok) {
        onClose();
        setPassword('');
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

  const handleResendVerification = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await resendVerificationEmail();
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordReset = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await sendPasswordReset(email);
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
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#0b3624] border border-[#1e5c42]/70 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                mode === 'admin' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {mode === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {mode === 'admin'
                  ? bn('অ্যাডমিন লগইন', 'Admin Sign-In')
                  : bn('শিক্ষার্থী লগইন', 'Student Sign-In')}
              </h2>
              <p className="text-xs text-slate-400">
                {mode === 'admin'
                  ? bn(
                      `শুধুমাত্র অনুমোদিত অ্যাডমিনদের জন্য (সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন)`,
                      `Authorized Admins only (Max ${MAX_TOTAL_ADMINS})`
                    )
                  : bn('সকল শিক্ষার্থীর জন্য উন্মুক্ত — কোনো সংখ্যা সীমা নেই', 'Open for all students — unlimited users')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-lg bg-[#062317] border border-[#1e5c42]/60 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Verification Required View */}
        {needsEmailVerification ? (
          <div className="space-y-3.5">
            <div className="p-4 rounded-xl bg-amber-950/45 border border-amber-500/40 text-xs text-amber-100 leading-relaxed space-y-1.5">
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <Mail className="w-4 h-4 shrink-0" />
                <span>{bn('ইমেইল ভেরিফিকেশন বাকি আছে', 'Email Verification Pending')}</span>
              </div>
              <p>
                {bn(
                  `"${user?.email}" ঠিকানায় পাঠানো ভেরিফিকেশন লিংকে ক্লিক করে নিশ্চিত করুন, তারপর নিচের বাটনে চাপ দিন।`,
                  `Open the verification link sent to "${user?.email}", then tap the button below.`
                )}
              </p>
            </div>

            {authErrorHint && (
              <div className="p-3 rounded-xl bg-[#062317] border border-[#1e5c42]/70 text-xs text-slate-200 leading-relaxed">
                {authErrorHint}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleCheckVerification}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{bn('আমি ভেরিফাই করেছি — প্রবেশ করুন', "I've Verified — Continue")}</span>
            </button>

            <button
              type="button"
              disabled={signingIn}
              onClick={handleResendVerification}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#10452f] hover:bg-[#15573c] disabled:opacity-60 border border-[#1e5c42]/70 text-emerald-100 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{bn('ভেরিফিকেশন ইমেইল আবার পাঠান', 'Resend Verification Email')}</span>
            </button>

            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                await signOutUser();
                clearAuthErrorHint();
              }}
              className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold text-xs transition-colors"
            >
              {bn('সাইন-আউট করে অন্য অ্যাকাউন্ট ব্যবহার করুন', 'Sign Out & Use Another Account')}
            </button>
          </div>
        ) : (
          <>
            {mode === 'admin' ? (
              <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed">
                {bn(
                  'অনুমোদিত অ্যাডমিনরা Google অ্যাকাউন্ট অথবা ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।',
                  'Authorized admins can sign in using Google or Email & Password.'
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-xs text-emerald-100 leading-relaxed">
                {bn(
                  'যেকোনো সংখ্যক শিক্ষার্থী লগইন করে প্রোফাইল, বুকমার্ক এবং পরীক্ষার ফলাফল ক্লাউডে সংরক্ষণ করতে পারবেন।',
                  'Students can sign in to sync bookmarks, progress, and exam scores to the cloud.'
                )}
              </div>
            )}

            {user && mode === 'admin' && !isAdmin && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
                {bn(
                  `বর্তমানে "${user.email || 'শিক্ষার্থী'}" অ্যাকাউন্টে লগইন করা আছে, যেখানে অ্যাডমিন অ্যাক্সেস নেই। অনুগ্রহ করে অনুমোদিত অ্যাডমিন অ্যাকাউন্ট ব্যবহার করুন।`,
                  `Currently signed in as "${user.email || 'Student'}", which does not have Admin privileges. Please use an authorized Admin account.`
                )}
              </div>
            )}

            {authErrorHint && (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 leading-relaxed">
                {authErrorHint}
              </div>
            )}

            {/* Auth Method Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#062317] border border-[#1e5c42]/60">
              <button
                type="button"
                onClick={() => {
                  clearAuthErrorHint();
                  setAuthMethod('google');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  authMethod === 'google'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {bn('Google লগইন', 'Google Sign-In')}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAuthErrorHint();
                  setAuthMethod('email');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  authMethod === 'email'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {bn('ইমেইল ও পাসওয়ার্ড', 'Email & Password')}
              </button>
            </div>

            {authMethod === 'google' ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => handleGoogleLogin(false)}
                  className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm flex items-center justify-center gap-3 transition-colors"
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
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-[#10452f] hover:bg-[#15573c] disabled:opacity-60 border border-[#1e5c42]/70 text-slate-200 font-semibold text-xs transition-colors"
                >
                  {bn('অন্য Google অ্যাকাউন্ট বেছে নিন', 'Choose Another Google Account')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthErrorHint();
                      setEmailAction('signin');
                    }}
                    className={`flex-1 min-h-[38px] rounded-lg border font-bold whitespace-nowrap transition-colors ${
                      emailAction === 'signin'
                        ? 'bg-[#10452f] border-emerald-400/70 text-emerald-200'
                        : 'bg-[#062317] border-[#1e5c42]/50 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {bn('সাইন-ইন', 'Sign In')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthErrorHint();
                      setEmailAction('signup');
                    }}
                    className={`flex-1 min-h-[38px] rounded-lg border font-bold whitespace-nowrap transition-colors ${
                      emailAction === 'signup'
                        ? 'bg-[#10452f] border-emerald-400/70 text-emerald-200'
                        : 'bg-[#062317] border-[#1e5c42]/50 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {bn('নতুন অ্যাকাউন্ট', 'Create Account')}
                  </button>
                </div>

                <div>
                  <label htmlFor="login-email-input" className="block text-xs font-semibold text-slate-300 mb-1">
                    {bn('ইমেইল ঠিকানা', 'Email Address')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={mode === 'admin' ? 'jobexampro@muse.ai' : 'you@example.com'}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-emerald-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password-input" className="block text-xs font-semibold text-slate-300 mb-1">
                    {bn('পাসওয়ার্ড', 'Password')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={emailAction === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={bn('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড', 'At least 6 characters')}
                      className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-emerald-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn || !email.trim() || password.length < 6}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {emailAction === 'signup'
                      ? mode === 'admin'
                        ? bn('অ্যাডমিন অ্যাকাউন্ট তৈরি ও ভেরিফাই করুন', 'Create & Verify Admin Account')
                        : bn('নতুন অ্যাকাউন্ট তৈরি করুন', 'Create Account')
                      : mode === 'admin'
                        ? bn('ইমেইল দিয়ে অ্যাডমিন লগইন', 'Sign In as Admin')
                        : bn('ইমেইল দিয়ে লগইন করুন', 'Sign In with Email')}
                  </span>
                </button>

                {emailAction === 'signin' && (
                  <button
                    type="button"
                    disabled={signingIn || !email.trim()}
                    onClick={handlePasswordReset}
                    className="w-full py-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200 disabled:opacity-50 transition-colors"
                  >
                    {bn('পাসওয়ার্ড ভুলে গেছেন? রিসেট লিংক পাঠান', 'Forgot password? Send reset link')}
                  </button>
                )}
              </form>
            )}

            <div className="space-y-2 pt-1">
              {onSwitchMode && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => {
                    clearAuthErrorHint();
                    onSwitchMode(mode === 'admin' ? 'user' : 'admin');
                  }}
                  className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-[#062317] hover:bg-[#0d3b27] border border-[#1e5c42]/60 text-indigo-300 font-semibold text-xs transition-colors"
                >
                  {mode === 'admin'
                    ? bn('শিক্ষার্থী লগইনে যান (সীমাহীন)', 'Switch to Student Login (Unlimited)')
                    : bn(
                        `অ্যাডমিন লগইনে যান (সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন)`,
                        `Switch to Admin Login (Max ${MAX_TOTAL_ADMINS})`
                      )}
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
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold text-xs transition-colors"
                >
                  {bn('বর্তমান অ্যাকাউন্ট থেকে সাইন-আউট করুন', 'Sign Out Current Account')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
