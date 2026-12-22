import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AUTHORIZED_ADMIN_EMAIL,
  AUTHORIZED_ADMIN_EMAILS,
  isBuiltInAdminEmail,
  isValidAdminEmailFormat,
  MAX_CO_ADMINS,
  MAX_TOTAL_ADMINS,
  normalizeAdminEmail,
  provisionEmailPasswordAccountAsAdmin,
  sendPasswordResetForEmail,
  setOrUpdateCurrentUserPassword,
} from '../lib/firebase';

function generateStrongPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  const arr = new Uint32Array(length);
  window.crypto.getRandomValues(arr);
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars[arr[i] % chars.length];
  }
  return result;
}

export const AdminTeamManager: React.FC = () => {
  const { bn, user, adminEmails, addAdminByEmail, removeAdminByEmail, showToast } = useApp();

  // Add Co-Admin (Email only / Google)
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  // Provision Admin Email & Password Account (without signing out current admin)
  const [credEmail, setCredEmail] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credName, setCredName] = useState('');
  const [credShowPass, setCredShowPass] = useState(false);
  const [credAlsoAuthorize, setCredAlsoAuthorize] = useState(true);
  const [credSubmitting, setCredSubmitting] = useState(false);
  const [credFeedback, setCredFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    resetEmail?: string;
  } | null>(null);
  const [credCopied, setCredCopied] = useState(false);

  // Set / Update Current Logged-In Admin Password
  const [selfPass, setSelfPass] = useState('');
  const [selfPassConfirm, setSelfPassConfirm] = useState('');
  const [selfShowPass, setSelfShowPass] = useState(false);
  const [selfSaving, setSelfSaving] = useState(false);
  const [selfFeedback, setSelfFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Per-row reset link state
  const [resettingEmail, setResettingEmail] = useState<string | null>(null);

  const currentUserEmail = normalizeAdminEmail(user?.email || '');
  const currentHasPassword = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  const filteredCoAdmins = adminEmails.filter(
    (item) => !isBuiltInAdminEmail(item.email)
  );
  const totalAdmins = AUTHORIZED_ADMIN_EMAILS.length + filteredCoAdmins.length;
  const isLimitReached = filteredCoAdmins.length >= MAX_CO_ADMINS;

  const normalizedCredEmail = normalizeAdminEmail(credEmail);
  const credIsBuiltIn = normalizedCredEmail ? isBuiltInAdminEmail(normalizedCredEmail) : false;

  const formatAuthErrorBn = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err || '');
    if (code === 'auth/operation-not-allowed') {
      return bn(
        'Firebase Console > Authentication > Sign-in method > Email/Password চালু করা নেই। এটি একবার চালু করে নিয়ে পুনরায় চেষ্টা করুন।',
        'Email/Password sign-in is disabled in Firebase Console > Authentication > Sign-in method. Enable it once and retry.'
      );
    }
    if (code === 'auth/email-already-in-use') {
      return bn(
        'এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট তৈরি আছে। নিচের বাটন থেকে পাসওয়ার্ড রিসেট লিংক পাঠাতে পারবেন।',
        'An account with this email already exists. Use the button below to send a password reset link.'
      );
    }
    if (code === 'auth/weak-password') {
      return bn(
        'পাসওয়ার্ডটি দুর্বল — কমপক্ষে ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।',
        'Password is too weak — use at least 6 characters.'
      );
    }
    if (code === 'auth/invalid-email') {
      return bn('সঠিক ইমেইল ঠিকানা দিন।', 'Please enter a valid email address.');
    }
    if (code === 'auth/requires-recent-login') {
      return bn(
        'নিরাপত্তার কারণে পাসওয়ার্ড পরিবর্তন করতে একবার সাইন-আউট করে আবার লগইন করুন (অথবা রিসেট লিংক পাঠান)।',
        'For security, please sign out and sign back in before updating your password (or send a reset link).'
      );
    }
    if (code === 'auth/too-many-requests') {
      return bn(
        'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        'Too many attempts. Please wait a moment and try again.'
      );
    }
    return msg || bn('কাজটি সম্পন্ন করা যায়নি।', 'Operation failed.');
  };

  const handleProvisionAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (credSubmitting) return;
    setCredFeedback(null);

    const cleanEmail = normalizeAdminEmail(credEmail);
    if (!isValidAdminEmailFormat(cleanEmail)) {
      setCredFeedback({
        type: 'error',
        text: bn('সঠিক ইমেইল ঠিকানা লিখুন।', 'Please enter a valid email address.'),
      });
      return;
    }
    if (credPassword.length < 6) {
      setCredFeedback({
        type: 'error',
        text: bn('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 'Password must be at least 6 characters.'),
      });
      return;
    }

    setCredSubmitting(true);
    try {
      const result = await provisionEmailPasswordAccountAsAdmin(cleanEmail, credPassword);

      let coAdminNote = '';
      if (
        credAlsoAuthorize &&
        !isBuiltInAdminEmail(cleanEmail) &&
        !adminEmails.some((a) => normalizeAdminEmail(a.email) === cleanEmail) &&
        !isLimitReached
      ) {
        const added = await addAdminByEmail(cleanEmail, credName);
        if (added) {
          coAdminNote = bn(
            ' এবং সহকারী অ্যাডমিন তালিকাতেও যুক্ত করা হয়েছে।',
            ' and added to the Co-Admin list.'
          );
        }
      }

      const verifyNote = result.verificationSent
        ? bn(
            ' ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে — ইনবক্স থেকে কনফার্ম করলেই এই ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করা যাবে।',
            ' A verification link has been sent — confirm it in the inbox to sign in with these credentials.'
          )
        : bn(
            ' লগইন করার সময় ইনবক্সে ভেরিফিকেশন লিংক পাঠিয়ে কনফার্ম করে নিন।',
            ' Verify the email from the inbox when signing in.'
          );

      setCredFeedback({
        type: 'success',
        text: bn(
          `${cleanEmail} অ্যাকাউন্টের ইমেইল ও পাসওয়ার্ড সফলভাবে যুক্ত হয়েছে${coAdminNote}${verifyNote}`,
          `Email & password account created for ${cleanEmail}${coAdminNote}${verifyNote}`
        ),
      });
      showToast(
        bn(`${cleanEmail} অ্যাকাউন্ট তৈরি হয়েছে!`, `Account created for ${cleanEmail}!`),
        'success'
      );
      setCredPassword('');
      setCredName('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      setCredFeedback({
        type: 'error',
        text: formatAuthErrorBn(err),
        resetEmail: code === 'auth/email-already-in-use' ? cleanEmail : undefined,
      });
      showToast(formatAuthErrorBn(err), 'error');
    } finally {
      setCredSubmitting(false);
    }
  };

  const handleSelfPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || selfSaving) return;
    setSelfFeedback(null);

    if (selfPass.length < 6) {
      setSelfFeedback({
        type: 'error',
        text: bn('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।', 'Password must be at least 6 characters.'),
      });
      return;
    }
    if (selfPass !== selfPassConfirm) {
      setSelfFeedback({
        type: 'error',
        text: bn('দুইটি পাসওয়ার্ড এক নয়। আবার চেক করুন।', 'Passwords do not match.'),
      });
      return;
    }

    setSelfSaving(true);
    try {
      const action = await setOrUpdateCurrentUserPassword(user, selfPass);
      setSelfPass('');
      setSelfPassConfirm('');
      const msg =
        action === 'linked'
          ? bn(
              `আপনার "${user.email}" অ্যাকাউন্টে পাসওয়ার্ড যুক্ত হয়েছে! এখন Google বা ইমেইল-পাসওয়ার্ড যেকোনোভাবেই লগইন করতে পারবেন।`,
              `Password linked to "${user.email}"! You can now sign in with Google or Email & Password.`
            )
          : bn(
              'আপনার অ্যাডমিন পাসওয়ার্ড সফলভাবে আপডেট হয়েছে!',
              'Your admin password has been updated!'
            );
      setSelfFeedback({ type: 'success', text: msg });
      showToast(msg, 'success');
    } catch (err: unknown) {
      const msg = formatAuthErrorBn(err);
      setSelfFeedback({ type: 'error', text: msg });
      showToast(msg, 'error');
    } finally {
      setSelfSaving(false);
    }
  };

  const handleSendResetLink = async (targetEmail: string) => {
    const clean = normalizeAdminEmail(targetEmail);
    if (!clean || resettingEmail) return;
    setResettingEmail(clean);
    try {
      await sendPasswordResetForEmail(clean);
      showToast(
        bn(
          `${clean} ঠিকানায় পাসওয়ার্ড সেট/রিসেট লিংক পাঠানো হয়েছে!`,
          `Password setup/reset link sent to ${clean}!`
        ),
        'success'
      );
    } catch (err: unknown) {
      showToast(formatAuthErrorBn(err), 'error');
    } finally {
      setResettingEmail(null);
    }
  };

  const handleCopyPassword = async () => {
    if (!credPassword) return;
    try {
      await navigator.clipboard.writeText(credPassword);
      setCredCopied(true);
      window.setTimeout(() => setCredCopied(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || submitting || isLimitReached) return;
    setSubmitting(true);
    try {
      const ok = await addAdminByEmail(emailInput, nameInput);
      if (ok) {
        setEmailInput('');
        setNameInput('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemove = async (targetEmail: string) => {
    if (removingEmail) return;
    setRemovingEmail(targetEmail);
    try {
      const ok = await removeAdminByEmail(targetEmail);
      if (ok) {
        setConfirmRemoveEmail(null);
      }
    } finally {
      setRemovingEmail(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Provision Admin Email & Password Account */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {bn('অ্যাডমিন ইমেইল ও পাসওয়ার্ড যুক্ত করুন', 'Add Admin Email & Password')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {bn(
                  'এখান থেকেই যেকোনো অনুমোদিত অ্যাডমিন ইমেইলের (যেমন jobexampro@muse.ai) জন্য Firebase লগইন পাসওয়ার্ড তৈরি করুন। আপনার বর্তমান সেশন লগআউট হবে না এবং পাসওয়ার্ড কখনোই ডাটাবেজে সংরক্ষিত হয় না।',
                  'Create a Firebase Email & Password login for any authorized admin email (e.g. jobexampro@muse.ai) without signing yourself out.'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCredEmail('jobexampro@muse.ai');
              setCredName('JobExamPro Admin');
              setCredFeedback(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-xs font-bold text-amber-300 whitespace-nowrap transition-colors"
          >
            {bn('jobexampro@muse.ai বসান', 'Fill jobexampro@muse.ai')}
          </button>
        </div>

        <form onSubmit={handleProvisionAccount} className="space-y-3.5 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="prov-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('ইমেইল ঠিকানা *', 'Email Address *')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prov-email"
                  type="email"
                  required
                  value={credEmail}
                  onChange={(e) => setCredEmail(e.target.value)}
                  placeholder="jobexampro@muse.ai"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-indigo-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="prov-pass" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *', 'New Password (min 6 chars) *')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prov-pass"
                  type={credShowPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={credPassword}
                  onChange={(e) => setCredPassword(e.target.value)}
                  placeholder={bn('শক্তিশালী পাসওয়ার্ড লিখুন', 'Enter a strong password')}
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-indigo-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setCredShowPass((prev) => !prev)}
                  aria-label={credShowPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white"
                >
                  {credShowPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="prov-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('নাম / পরিচয় (ঐচ্ছিক)', 'Display Name (Optional)')}
              </label>
              <input
                id="prov-name"
                type="text"
                maxLength={80}
                value={credName}
                onChange={(e) => setCredName(e.target.value)}
                placeholder={bn('যেমন: কো-অ্যাডমিন', 'e.g. Co-Admin')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-indigo-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const pw = generateStrongPassword(12);
                  setCredPassword(pw);
                  setCredShowPass(true);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{bn('শক্তিশালী পাসওয়ার্ড তৈরি করুন', 'Generate Password')}</span>
              </button>

              {credPassword && (
                <button
                  type="button"
                  onClick={handleCopyPassword}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#062317] hover:bg-[#10452f] border border-[#1e5c42] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  {credCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{credCopied ? bn('কপি হয়েছে', 'Copied') : bn('পাসওয়ার্ড কপি করুন', 'Copy')}</span>
                </button>
              )}
            </div>

            {credIsBuiltIn ? (
              <span className="text-xs font-semibold text-emerald-300">
                {bn('এই ইমেইলটি আগে থেকেই স্থায়ী অ্যাডমিন তালিকায় রয়েছে', 'Already a built-in authorized admin')}
              </span>
            ) : !isLimitReached ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={credAlsoAuthorize}
                  onChange={(e) => setCredAlsoAuthorize(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-500"
                />
                <span>
                  {bn('একই সাথে সহকারী অ্যাডমিন তালিকাতেও যুক্ত করুন', 'Also grant Co-Admin access')}
                </span>
              </label>
            ) : null}
          </div>

          {credFeedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed space-y-2 ${
                credFeedback.type === 'success'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-100'
                  : 'bg-amber-950/45 border-amber-500/40 text-amber-100'
              }`}
            >
              <p>{credFeedback.text}</p>
              {credFeedback.resetEmail && (
                <button
                  type="button"
                  disabled={resettingEmail === credFeedback.resetEmail}
                  onClick={() => handleSendResetLink(credFeedback.resetEmail!)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{bn('পাসওয়ার্ড রিসেট লিংক পাঠান', 'Send Password Reset Link')}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={credSubmitting || !credEmail.trim() || credPassword.length < 6}
            className="min-h-[44px] py-2.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            {credSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span>{bn('ইমেইল ও পাসওয়ার্ড যুক্ত করুন', 'Save Email & Password Account')}</span>
          </button>
        </form>
      </section>

      {/* 2. Link / Update Password for Currently Logged-In Admin */}
      {user?.email && (
        <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {currentHasPassword
                  ? bn('আমার অ্যাডমিন পাসওয়ার্ড পরিবর্তন করুন', 'Change My Admin Password')
                  : bn('আমার অ্যাকাউন্টে পাসওয়ার্ড যুক্ত করুন', 'Add Password to My Account')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {currentHasPassword
                  ? bn(
                      `বর্তমান অ্যাকাউন্ট: ${user.email} — নতুন পাসওয়ার্ড সেট করতে নিচের ফর্ম ব্যবহার করুন।`,
                      `Signed in as ${user.email} — update your sign-in password below.`
                    )
                  : bn(
                      `বর্তমান Google অ্যাকাউন্ট: ${user.email} — এখানে পাসওয়ার্ড যুক্ত করলে Google ছাড়াও ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।`,
                      `Signed in with Google as ${user.email} — link a password to also sign in with Email & Password.`
                    )}
              </p>
            </div>
          </div>

          <form onSubmit={handleSelfPasswordSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="self-pass" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('নতুন পাসওয়ার্ড *', 'New Password *')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="self-pass"
                  type={selfShowPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={selfPass}
                  onChange={(e) => setSelfPass(e.target.value)}
                  placeholder={bn('কমপক্ষে ৬ অক্ষর', 'At least 6 characters')}
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={() => setSelfShowPass((prev) => !prev)}
                  aria-label={selfShowPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white"
                >
                  {selfShowPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="self-pass-confirm" className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('পাসওয়ার্ড নিশ্চিত করুন *', 'Confirm Password *')}
              </label>
              <input
                id="self-pass-confirm"
                type={selfShowPass ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={selfPassConfirm}
                onChange={(e) => setSelfPassConfirm(e.target.value)}
                placeholder={bn('একই পাসওয়ার্ড আবার লিখুন', 'Re-enter password')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={selfSaving || selfPass.length < 6 || !selfPassConfirm}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-sm font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                {selfSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>
                  {currentHasPassword
                    ? bn('আপডেট করুন', 'Update Password')
                    : bn('পাসওয়ার্ড যুক্ত করুন', 'Link Password')}
                </span>
              </button>
            </div>
          </form>

          {selfFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs leading-relaxed ${
                selfFeedback.type === 'success'
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-100'
                  : 'bg-rose-950/45 border-rose-500/40 text-rose-100'
              }`}
            >
              {selfFeedback.text}
            </div>
          )}
        </section>
      )}

      {/* 3. Add Co-Admin Form (Google / Email Authorization) */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {bn('সহকারী অ্যাডমিন যুক্ত করুন', 'Add Co-Admin')}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {bn(
                  `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিন অনুমোদিত (${AUTHORIZED_ADMIN_EMAILS.length} জন স্থায়ী অ্যাডমিন + ${MAX_CO_ADMINS} জন সহকারী অ্যাডমিন)। শিক্ষার্থী লগইনের কোনো সীমা নেই।`,
                  `Maximum ${MAX_TOTAL_ADMINS} admins allowed (${AUTHORIZED_ADMIN_EMAILS.length} Built-in Admins + ${MAX_CO_ADMINS} Co-Admin). Student logins have no limit.`
                )}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold ${
              isLimitReached ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {bn(
              `অ্যাডমিন স্লট: ${totalAdmins}/${MAX_TOTAL_ADMINS} জন`,
              `Admin Slots: ${totalAdmins}/${MAX_TOTAL_ADMINS}`
            )}
          </span>
        </div>

        {isLimitReached ? (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-3 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              {bn(
                `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিনের কোটা পূর্ণ হয়েছে (${AUTHORIZED_ADMIN_EMAILS.join(', ')} + ${filteredCoAdmins[0]?.email || '১ জন সহকারী'})। নতুন কাউকে অ্যাডমিন বানাতে চাইলে নিচের তালিকা থেকে বর্তমান সহকারী অ্যাডমিনকে আগে সরান।`,
                `The maximum limit of ${MAX_TOTAL_ADMINS} admins has been reached. Remove the existing co-admin below before adding another.`
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('অ্যাডমিন ইমেইল ঠিকানা *', 'Admin Email Address *')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-emerald-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('নাম / পরিচয় (ঐচ্ছিক)', 'Display Name (Optional)')}
              </label>
              <input
                type="text"
                maxLength={80}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={bn('যেমন: সহকারী অ্যাডমিন', 'e.g. Co-Admin')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#062317] border border-[#1e5c42]/70 focus:border-emerald-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={submitting || !emailInput.trim() || isLimitReached}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{bn('অ্যাডমিন যুক্ত করুন', 'Add Admin')}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 4. Admin Team List */}
      <section className="bg-[#0b3624] border border-[#174a35]/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-300" />
            <h3 className="text-base font-extrabold text-white">
              {bn(
                `অনুমোদিত অ্যাডমিন তালিকা (${totalAdmins}/${MAX_TOTAL_ADMINS} জন)`,
                `Authorized Admin Team (${totalAdmins}/${MAX_TOTAL_ADMINS})`
              )}
            </h3>
          </div>
        </div>

        <div className="space-y-3">
          {/* Built-in Protected Admins */}
          {AUTHORIZED_ADMIN_EMAILS.map((builtInEmail, idx) => {
            const isOwnerRoot = builtInEmail === AUTHORIZED_ADMIN_EMAIL;
            const isSelfBuiltIn = currentUserEmail === normalizeAdminEmail(builtInEmail);
            const isSendingReset = resettingEmail === normalizeAdminEmail(builtInEmail);

            return (
              <div
                key={builtInEmail}
                className="bg-[#062317] border border-amber-500/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
                    {isOwnerRoot ? <Crown className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white truncate">
                        {builtInEmail}
                      </span>
                      <span className="text-[11px] font-bold text-amber-300">
                        {isOwnerRoot
                          ? bn(
                              `প্রধান অ্যাডমিন (${idx + 1}/${MAX_TOTAL_ADMINS})`,
                              `Primary Admin (${idx + 1}/${MAX_TOTAL_ADMINS})`
                            )
                          : bn(
                              `স্থায়ী অ্যাডমিন (${idx + 1}/${MAX_TOTAL_ADMINS})`,
                              `Built-in Admin (${idx + 1}/${MAX_TOTAL_ADMINS})`
                            )}
                      </span>
                      {isSelfBuiltIn && (
                        <span className="text-[11px] font-semibold text-emerald-300">
                          · {bn('আপনি', 'You')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {isOwnerRoot
                        ? bn(
                            'মূল মালিক অ্যাকাউন্ট — এটি স্থায়ীভাবে সুরক্ষিত এবং সরানো যাবে না।',
                            'Root owner account — permanently protected and cannot be removed.'
                          )
                        : bn(
                            'অনুমোদিত স্থায়ী অ্যাডমিন অ্যাকাউন্ট — ভেরিফাইড Google বা ইমেইল লগইন দিয়ে সরাসরি প্রবেশ করতে পারবেন।',
                            'Authorized built-in admin account — can sign in directly with verified Google or email login.'
                          )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSendingReset}
                  onClick={() => handleSendResetLink(builtInEmail)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                >
                  {isSendingReset ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{bn('রিসেট লিংক', 'Reset Link')}</span>
                </button>
              </div>
            );
          })}

          {/* Co-Admins */}
          {filteredCoAdmins.length === 0 ? (
            <div className="bg-[#062317]/60 border border-dashed border-[#1e5c42] rounded-xl p-6 text-center text-xs text-slate-400">
              {bn(
                `এখনো অতিরিক্ত সহকারী অ্যাডমিন (স্লট ${MAX_TOTAL_ADMINS}/${MAX_TOTAL_ADMINS}) যুক্ত করা হয়নি। উপরের ফর্ম থেকে আরও ১ জন সহকারী অ্যাডমিন যুক্ত করতে পারবেন।`,
                `No extra co-admin (slot ${MAX_TOTAL_ADMINS}/${MAX_TOTAL_ADMINS}) assigned yet. Use the form above to add 1 co-admin.`
              )}
            </div>
          ) : (
            filteredCoAdmins.map((admin) => {
              const isSelf = normalizeAdminEmail(admin.email) === currentUserEmail;
              const isConfirming = confirmRemoveEmail === admin.email;
              const isRemoving = removingEmail === admin.email;
              const isSendingReset = resettingEmail === normalizeAdminEmail(admin.email);

              return (
                <div
                  key={admin.email}
                  className="bg-[#062317] border border-[#1e5c42]/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white truncate">
                          {admin.displayName || admin.email}
                        </span>
                        <span className="text-[11px] font-bold text-indigo-300">
                          {bn(`সহকারী অ্যাডমিন (${MAX_TOTAL_ADMINS}/${MAX_TOTAL_ADMINS})`, `Co-Admin (${MAX_TOTAL_ADMINS}/${MAX_TOTAL_ADMINS})`)}
                        </span>
                        {isSelf && (
                          <span className="text-[11px] font-semibold text-emerald-300">
                            · {bn('আপনি', 'You')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-emerald-200/80 truncate mt-0.5">{admin.email}</p>
                      {admin.addedByEmail && (
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {bn(`যুক্ত করেছেন: ${admin.addedByEmail}`, `Added by: ${admin.addedByEmail}`)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      disabled={isSendingReset}
                      onClick={() => handleSendResetLink(admin.email)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0b3624] hover:bg-[#114c34] border border-[#1e5c42] text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 transition-colors"
                    >
                      {isSendingReset ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{bn('রিসেট লিংক', 'Reset Link')}</span>
                    </button>

                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => handleConfirmRemove(admin.email)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-50"
                        >
                          {isRemoving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>{bn('নিশ্চিত সরান', 'Confirm Remove')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => setConfirmRemoveEmail(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#10452f] text-slate-200 text-xs font-semibold hover:bg-[#15573c] whitespace-nowrap"
                        >
                          {bn('বাতিল', 'Cancel')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveEmail(admin.email)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{bn('অ্যাডমিন সরান', 'Remove')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
