# Security Specification — JOB EXAM PRO

## 1. Data Invariants
1. **Admin Authority**: Only the bootstrapped verified admins (`aklashossain1@gmail.com`, `jobexampro@muse.ai` with `email_verified == true`), a user with a document in `/admins/{uid}` (also verified), or a user listed in `/admin_emails/{email}` (also verified) can create, update, or delete `/segments`, `/questions`, `/exams`, or `/settings`.
2. **Public vs. Draft Content**: Unauthenticated visitors and students can only read `enabled == true` segments, `publicationStatus == 'published'` questions, and `status in ['live', 'practice', 'upcoming']` exams. Drafts and archived exams are restricted to admin.
3. **PII & Profile Isolation**: `/users/{userId}` can only be read (`get`) by `userId == request.auth.uid` or admin. Listing `/users` is restricted strictly to admin. Users cannot self-assign `role` other than `'Student'` and cannot elevate privileges on update.
4. **Private Activity History**: `/attempts/{attemptId}` requires `resource.data.uid == request.auth.uid` on both `get` and `list` (unless admin). `submittedAt` must equal `request.time`.
5. **Leaderboard Integrity**: `/leaderboards/{entryId}` allows verified users to create entries only for their own `uid` with valid numeric bounds (`marksObtained >= 0 && marksObtained <= totalMarks`, `correctCount + wrongCount + unansweredCount == totalQuestions`, `submittedAt == request.time`) and referencing a valid exam. Students cannot overwrite or delete existing leaderboard entries.
6. **Temporal & ID Hardening**: Every single-document path variable uses `isValidId(id)` (`size <= 128 && matches('^[a-zA-Z0-9_\\-]+$')`). All timestamps (`createdAt`, `updatedAt`, `submittedAt`) are validated against `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: User with `email: "aklashossain1@gmail.com"` and `email_verified: false` tries to create `/questions/q-spoof`.
2. **Student Privilege Escalation on Create**: Student creates `/users/{uid}` with `role: "Admin"`.
3. **Student Privilege Escalation on Update**: Student updates `/users/{uid}` changing `role` or `uid` or `createdAt`.
4. **Shadow Field Injection (Ghost Field)**: Admin or user submits extra field `isVerified: true` on `/questions/{id}` or `/leaderboards/{id}`.
5. **PII Cross-User Read**: Student A calls `get(/users/studentB)` or `list(/users)`.
6. **Private Attempt Scraping**: Student A calls `list(/attempts)` without filtering `uid == request.auth.uid`, or tries `get(/attempts/studentB_att)`.
7. **Forged Leaderboard UID**: Student A creates `/leaderboards/lb-fake` with `uid: "studentB"`.
8. **Score Tampering / Negative Marks**: Student creates `/leaderboards/lb-cheat` with `marksObtained: 9999` exceeding `totalMarks: 100`.
9. **Client-Forged Timestamp**: User creates `/attempts/att-1` with `submittedAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **ID Poisoning**: Attacker writes to `/leaderboards/invalid$id*with*badchars` or a 500-char doc ID.
11. **Non-Admin Question Modification**: Verified student tries to `update` or `delete` `/questions/q-bcs-1` or `/exams/exam-bcs-live-1`.
12. **Draft Question Leak**: Unauthenticated user tries to `get` or `list` a question where `publicationStatus == "draft"`.
13. **Unauthorized Job Circular Write / Inactive Circular Read**: Non-admin tries to create/update/delete `/job_circulars/{circularId}`, inject an unsafe non-HTTP URL into `applyUrl`, or list/get inactive (`active == false`) circulars.
14. **Unauthorized Job Sync Source Modification / SSRF URL**: Non-admin tries to create/update/delete `/job_sync_sources/{sourceId}` or inject an invalid non-HTTP(S) URL.
