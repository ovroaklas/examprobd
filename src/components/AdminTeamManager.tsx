import React, { useState } from 'react';
import {
  AlertTriangle,
  Crown,
  Loader2,
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AUTHORIZED_ADMIN_EMAIL,
  MAX_CO_ADMINS,
  MAX_TOTAL_ADMINS,
  normalizeAdminEmail,
} from '../lib/firebase';

export const AdminTeamManager: React.FC = () => {
  const { bn, user, adminEmails, addAdminByEmail, removeAdminByEmail } = useApp();

  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  const currentUserEmail = normalizeAdminEmail(user?.email || '');

  const filteredCoAdmins = adminEmails.filter(
    (item) => normalizeAdminEmail(item.email) !== AUTHORIZED_ADMIN_EMAIL
  );
  const totalAdmins = 1 + filteredCoAdmins.length;
  const isLimitReached = filteredCoAdmins.length >= MAX_CO_ADMINS;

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
      {/* Add Co-Admin Form (Strictly capped at 2 total admins: 1 Primary + 1 Co-Admin) */}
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
                  `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিন অনুমোদিত (১ জন প্রধান অ্যাডমিন + ১ জন সহকারী অ্যাডমিন)। শিক্ষার্থী লগইনের কোনো সীমা নেই।`,
                  `Maximum ${MAX_TOTAL_ADMINS} admins allowed (1 Primary Admin + 1 Co-Admin). Student logins have no limit.`
                )}
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-xl text-xs font-bold border ${
              isLimitReached
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-200'
                : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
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
                `সর্বোচ্চ ${MAX_TOTAL_ADMINS} জন অ্যাডমিনের কোটা পূর্ণ হয়েছে (${AUTHORIZED_ADMIN_EMAIL} + ${filteredCoAdmins[0]?.email || '১ জন সহকারী'})। নতুন কাউকে অ্যাডমিন বানাতে চাইলে নিচের তালিকা থেকে বর্তমান সহকারী অ্যাডমিনকে আগে সরান।`,
                `The maximum limit of ${MAX_TOTAL_ADMINS} admins has been reached. Remove the existing co-admin below before adding another.`
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-5">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {bn('Google ইমেইল ঠিকানা *', 'Google Email Address *')}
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
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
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

      {/* Admin Team List */}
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
          {/* Primary Owner (Immutable) */}
          <div className="bg-[#062317] border border-amber-500/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white truncate">
                    {AUTHORIZED_ADMIN_EMAIL}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                    {bn('প্রধান অ্যাডমিন (১/২)', 'Primary Admin (1/2)')}
                  </span>
                  {currentUserEmail === AUTHORIZED_ADMIN_EMAIL && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/20 text-emerald-300">
                      {bn('আপনি', 'You')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {bn('মূল মালিক অ্যাকাউন্ট — এটি স্থায়ীভাবে সুরক্ষিত এবং সরানো যাবে না।', 'Root owner account — permanently protected and cannot be removed.')}
                </p>
              </div>
            </div>
          </div>

          {/* Co-Admins */}
          {filteredCoAdmins.length === 0 ? (
            <div className="bg-[#062317]/60 border border-dashed border-[#1e5c42] rounded-xl p-6 text-center text-xs text-slate-400">
              {bn(
                'এখনো দ্বিতীয় অ্যাডমিন (স্লট ২/২) যুক্ত করা হয়নি। উপরের ফর্ম থেকে ১ জন সহকারী অ্যাডমিন যুক্ত করতে পারবেন।',
                'No second admin (slot 2/2) assigned yet. Use the form above to add 1 co-admin.'
              )}
            </div>
          ) : (
            filteredCoAdmins.map((admin) => {
              const isSelf = normalizeAdminEmail(admin.email) === currentUserEmail;
              const isConfirming = confirmRemoveEmail === admin.email;
              const isRemoving = removingEmail === admin.email;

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
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/35">
                          {bn('সহকারী অ্যাডমিন (২/২)', 'Co-Admin (2/2)')}
                        </span>
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/20 text-emerald-300">
                            {bn('আপনি', 'You')}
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

                  <div className="flex items-center gap-2 shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={() => handleConfirmRemove(admin.email)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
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
                          className="px-3 py-1.5 rounded-lg bg-[#10452f] text-slate-200 text-xs font-semibold hover:bg-[#15573c]"
                        >
                          {bn('বাতিল', 'Cancel')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveEmail(admin.email)}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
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
