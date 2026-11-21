/**
 * Phase 0 Security Test Specification for JOB EXAM PRO Firestore Rules.
 * Covers the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '01. Unverified Admin Email Spoof',
    auth: { uid: 'spoof-uid', email: 'aklashossain1@gmail.com', email_verified: false },
    operation: 'create',
    path: 'questions/q-spoof',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Student Privilege Escalation on Create',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'create',
    path: 'users/student-1',
    payload: { uid: 'student-1', role: 'Admin', displayName: 'Attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Student Privilege Escalation on Update',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'update',
    path: 'users/student-1',
    payload: { role: 'Admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Shadow Field Injection (Ghost Field)',
    auth: { uid: 'admin-1', email: 'aklashossain1@gmail.com', email_verified: true },
    operation: 'create',
    path: 'questions/q-shadow',
    payload: { id: 'q-shadow', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. PII Cross-User Read',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'get',
    path: 'users/student-2',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Private Attempt Scraping',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'list',
    path: 'attempts',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Forged Leaderboard UID',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboards/lb-fake',
    payload: { id: 'lb-fake', uid: 'student-2', examId: 'exam-bcs-live-1', marksObtained: 5, totalMarks: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Score Tampering Exceeding Total Marks',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboards/lb-cheat',
    payload: { id: 'lb-cheat', uid: 'student-1', examId: 'exam-bcs-live-1', marksObtained: 9999, totalMarks: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. Client-Forged Timestamp',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'create',
    path: 'attempts/att-forged',
    payload: { id: 'att-forged', uid: 'student-1', submittedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. ID Poisoning',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboards/invalid$id*bad',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Non-Admin Question Modification',
    auth: { uid: 'student-1', email: 'student1@example.com', email_verified: true },
    operation: 'delete',
    path: 'questions/q-bcs-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Draft Question Leak',
    auth: null,
    operation: 'get',
    path: 'questions/q-draft-1',
    expected: 'PERMISSION_DENIED',
  },
];
