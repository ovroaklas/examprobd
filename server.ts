import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { preprocessPdfTextForAi, stripLeadingQuestionNumber } from './src/utils/textPreprocessor.ts';
import { sanitizeTitleOrSource, stripExternalPlatformText } from './src/utils/platformSanitizer.ts';
import {
  fetchCircularDetail,
  fetchExternalPdfSafe,
  getDhakaClock,
  JobCircularSyncService,
  validateSafeExternalUrl,
  type SyncSourceDescriptor,
} from './src/server/jobCircularSync.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';
const AUTHORIZED_ADMIN_EMAILS = new Set([
  'aklashossain1@gmail.com',
  'jobexampro@muse.ai',
]);

let cachedFirebaseConfig: { projectId: string; firestoreDatabaseId: string } | null = null;
function getFirebaseAppletConfig(): { projectId: string; firestoreDatabaseId: string } {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
    cachedFirebaseConfig = {
      projectId: String(parsed.projectId || '').trim(),
      firestoreDatabaseId:
        String(parsed.firestoreDatabaseId || 'ai-studio-5b7f95ec-cf52-4329-8f45-445ac7c235e5').trim() ||
        'ai-studio-5b7f95ec-cf52-4329-8f45-445ac7c235e5',
    };
  } catch {
    cachedFirebaseConfig = { projectId: '', firestoreDatabaseId: '(default)' };
  }
  return cachedFirebaseConfig;
}

let cachedCerts: { keys: Record<string, string>; expiresAt: number } = { keys: {}, expiresAt: 0 };
async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.keys).length > 0) {
    return cachedCerts.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase auth certificates');
  }
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const keys = (await resp.json()) as Record<string, string>;
  cachedCerts = { keys, expiresAt: now + maxAgeMs };
  return keys;
}

async function isFirestoreCoAdminByToken(
  token: string,
  projectId: string,
  databaseId: string,
  emailLower: string,
  uid: string
): Promise<boolean> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  if (emailLower) {
    try {
      const resp = await fetch(`${baseUrl}/admin_emails/${encodeURIComponent(emailLower)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) return true;
    } catch {
      // ignore network probe errors and check uid doc next
    }
  }

  try {
    const resp = await fetch(`${baseUrl}/admins/${encodeURIComponent(uid)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) return true;
  } catch {
    // ignore
  }

  return false;
}

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<{ uid: string; email: string }> {
  const match = String(authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new Error('Missing Authorization Bearer token');
  }
  const token = match[1].trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  const { projectId, firestoreDatabaseId } = getFirebaseAppletConfig();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured');
  }
  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing certificate');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!sigValid) {
    throw new Error('Invalid token signature');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec
  ) {
    throw new Error('Expired or invalid Firebase token claims');
  }
  const emailLower = String(payload.email || '').trim().toLowerCase();
  if (!payload.email_verified || !emailLower) {
    throw new Error('Admin privileges required');
  }
  if (!AUTHORIZED_ADMIN_EMAILS.has(emailLower)) {
    const isCoAdmin = await isFirestoreCoAdminByToken(
      token,
      projectId,
      firestoreDatabaseId,
      emailLower,
      payload.sub
    );
    if (!isCoAdmin) {
      throw new Error('Admin privileges required');
    }
  }
  return { uid: payload.sub, email: String(payload.email) };
}

interface BatchQuestionInput {
  id: string;
  question: string;
  options?: { A?: string; B?: string; C?: string; D?: string };
  correctAnswer?: string;
  examName?: string;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '25mb' }));

  // Serve local pdfjs-dist CMaps, standard fonts, and WASM decoders (no external CDN dependency)
  app.use('/pdfjs/cmaps', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/cmaps')));
  app.use('/pdfjs/standard_fonts', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/standard_fonts')));
  app.use('/pdfjs/wasm', express.static(path.resolve(__dirname, 'node_modules/pdfjs-dist/wasm')));

  function setNoStoreHeaders(res: express.Response) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  }

  let cachedVersionInfo: { mtimeMs: number; buildId: string; builtAt: string } | null = null;
  app.get('/api/app-version', (_req, res) => {
    setNoStoreHeaders(res);
    if (!isProd) {
      res.json({ buildId: 'dev', builtAt: new Date().toISOString() });
      return;
    }
    try {
      const distDir = path.resolve(__dirname, 'dist');
      const versionFile = path.join(distDir, 'version.json');
      if (fs.existsSync(versionFile)) {
        const stat = fs.statSync(versionFile);
        if (!cachedVersionInfo || cachedVersionInfo.mtimeMs !== stat.mtimeMs) {
          const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as {
            buildId?: string;
            builtAt?: string;
          };
          cachedVersionInfo = {
            mtimeMs: stat.mtimeMs,
            buildId: String(parsed.buildId || stat.mtimeMs),
            builtAt: String(parsed.builtAt || new Date(stat.mtimeMs).toISOString()),
          };
        }
        res.json({ buildId: cachedVersionInfo.buildId, builtAt: cachedVersionInfo.builtAt });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        const stat = fs.statSync(indexFile);
        res.json({ buildId: String(Math.floor(stat.mtimeMs)), builtAt: new Date(stat.mtimeMs).toISOString() });
        return;
      }
    } catch {
      // ignore version read errors
    }
    res.json({ buildId: 'unknown', builtAt: new Date().toISOString() });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'job-exam-pro', hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const pkg = String(process.env.ANDROID_PACKAGE_NAME || 'studio.ai.job_exam_pro_1.twa').trim();
    const rawFingerprints = String(process.env.ANDROID_SHA256_FINGERPRINTS || '').trim();
    const fingerprints = rawFingerprints
      ? rawFingerprints
          .split(/[\s,]+/)
          .map((fp) => fp.trim().toUpperCase())
          .filter((fp) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(fp))
      : [];

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (fingerprints.length > 0) {
      res.json([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: pkg,
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]);
      return;
    }

    const staticAssetLinks = path.resolve(
      __dirname,
      isProd ? 'dist/.well-known/assetlinks.json' : 'public/.well-known/assetlinks.json'
    );
    if (fs.existsSync(staticAssetLinks)) {
      res.sendFile(staticAssetLinks);
      return;
    }

    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: [],
        },
      },
    ]);
  });

  const downloadsDir = path.resolve(__dirname, 'downloads');
  const getApkFilePath = () => path.join(downloadsDir, 'job-exam-pro.apk');
  const getApkMetaPath = () => path.join(downloadsDir, 'apk-meta.json');

  interface LocalApkMeta {
    revision: string;
    version: string;
    sizeBytes: number;
    sha256: string;
    filename: string;
    updatedAt: string;
  }

  function readLocalApkMeta(): LocalApkMeta | null {
    try {
      const metaPath = getApkMetaPath();
      if (!fs.existsSync(metaPath)) return null;
      const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<LocalApkMeta>;
      if (!parsed || typeof parsed.revision !== 'string') return null;
      return {
        revision: parsed.revision,
        version: String(parsed.version || ''),
        sizeBytes: Number(parsed.sizeBytes) || 0,
        sha256: String(parsed.sha256 || ''),
        filename: String(parsed.filename || 'JOB-EXAM-PRO.apk'),
        updatedAt: String(parsed.updatedAt || ''),
      };
    } catch {
      return null;
    }
  }

  function writeLocalApkMeta(meta: LocalApkMeta) {
    fs.mkdirSync(downloadsDir, { recursive: true });
    const tmpMeta = `${getApkMetaPath()}.tmp-${Date.now()}`;
    fs.writeFileSync(tmpMeta, JSON.stringify(meta, null, 2), 'utf8');
    fs.renameSync(tmpMeta, getApkMetaPath());
  }

  function parseFirestoreStringField(
    fields: Record<string, Record<string, unknown>> | undefined,
    key: string
  ): string {
    const val = fields?.[key]?.stringValue;
    return typeof val === 'string' ? val : '';
  }

  function parseFirestoreNumberField(
    fields: Record<string, Record<string, unknown>> | undefined,
    key: string
  ): number {
    const entry = fields?.[key];
    if (!entry) return 0;
    if (typeof entry.integerValue === 'string' || typeof entry.integerValue === 'number') {
      return Number(entry.integerValue) || 0;
    }
    if (typeof entry.doubleValue === 'number') {
      return entry.doubleValue || 0;
    }
    return 0;
  }

  let hydratingApkPromise: Promise<boolean> | null = null;
  let lastMissingCloudCheckAt = 0;

  async function ensureApkFromFirestoreIfNeeded(requestedRevision?: string): Promise<boolean> {
    const apkPath = getApkFilePath();
    const cleanReqRev =
      typeof requestedRevision === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(requestedRevision)
        ? requestedRevision
        : '';
    const localExists = fs.existsSync(apkPath) && fs.statSync(apkPath).size >= 1024;
    const localMeta = localExists ? readLocalApkMeta() : null;

    if (localExists && (!cleanReqRev || localMeta?.revision === cleanReqRev)) {
      return true;
    }

    const now = Date.now();
    if (!cleanReqRev && !localExists && now - lastMissingCloudCheckAt < 30_000) {
      return false;
    }

    if (hydratingApkPromise) {
      return hydratingApkPromise;
    }

    hydratingApkPromise = (async () => {
      try {
        const { projectId, firestoreDatabaseId } = getFirebaseAppletConfig();
        if (!projectId) return localExists;

        const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;

        const pkgResp = await fetch(`${baseUrl}/apk_packages/current`);
        if (!pkgResp.ok) {
          lastMissingCloudCheckAt = Date.now();
          return localExists;
        }

        const pkgDoc = (await pkgResp.json()) as {
          fields?: Record<string, Record<string, unknown>>;
        };
        const fields = pkgDoc.fields;
        const remoteRev = parseFirestoreStringField(fields, 'revision');
        const remoteSha = parseFirestoreStringField(fields, 'sha256');
        const remoteVersion = parseFirestoreStringField(fields, 'version');
        const remoteFilename = parseFirestoreStringField(fields, 'filename') || 'JOB-EXAM-PRO.apk';
        const chunkCount = parseFirestoreNumberField(fields, 'chunkCount');

        if (
          !/^[a-zA-Z0-9_-]{1,64}$/.test(remoteRev) ||
          !/^[a-f0-9]{64}$/.test(remoteSha) ||
          chunkCount < 1 ||
          chunkCount > 40
        ) {
          lastMissingCloudCheckAt = Date.now();
          return localExists;
        }

        if (localExists && localMeta?.revision === remoteRev && localMeta?.sha256 === remoteSha) {
          return true;
        }

        const chunkBuffers: Buffer[] = new Array(chunkCount);
        const concurrency = 4;
        for (let i = 0; i < chunkCount; i += concurrency) {
          const batchIndices = Array.from(
            { length: Math.min(concurrency, chunkCount - i) },
            (_, offset) => i + offset
          );
          await Promise.all(
            batchIndices.map(async (idx) => {
              const chunkId = `${remoteRev}_chunk_${idx}`;
              const cResp = await fetch(`${baseUrl}/apk_chunks/${encodeURIComponent(chunkId)}`);
              if (!cResp.ok) {
                throw new Error(`Failed to fetch APK chunk ${idx} (${cResp.status})`);
              }
              const cDoc = (await cResp.json()) as {
                fields?: Record<string, Record<string, unknown>>;
              };
              const b64 = parseFirestoreStringField(cDoc.fields, 'data');
              if (!b64) {
                throw new Error(`Empty APK chunk ${idx}`);
              }
              chunkBuffers[idx] = Buffer.from(b64, 'base64');
            })
          );
        }

        const fullBuf = Buffer.concat(chunkBuffers);
        if (
          fullBuf.length < 1024 ||
          fullBuf[0] !== 0x50 ||
          fullBuf[1] !== 0x4b ||
          fullBuf[2] !== 0x03 ||
          fullBuf[3] !== 0x04
        ) {
          throw new Error('Invalid APK signature from cloud chunks');
        }

        const actualSha = crypto.createHash('sha256').update(fullBuf).digest('hex');
        if (actualSha !== remoteSha) {
          throw new Error('APK integrity checksum mismatch');
        }

        fs.mkdirSync(downloadsDir, { recursive: true });
        const tmpPath = `${apkPath}.tmp-${Date.now()}`;
        fs.writeFileSync(tmpPath, fullBuf);
        fs.renameSync(tmpPath, apkPath);
        writeLocalApkMeta({
          revision: remoteRev,
          version: remoteVersion,
          sizeBytes: fullBuf.length,
          sha256: actualSha,
          filename: remoteFilename,
          updatedAt: new Date().toISOString(),
        });
        return true;
      } catch (err) {
        console.warn('APK hydration warning:', err instanceof Error ? err.message : err);
        lastMissingCloudCheckAt = Date.now();
        return fs.existsSync(apkPath) && fs.statSync(apkPath).size >= 1024;
      } finally {
        hydratingApkPromise = null;
      }
    })();

    return hydratingApkPromise;
  }

  app.get('/api/apk-info', async (req, res) => {
    const requestedRev = typeof req.query.rev === 'string' ? req.query.rev : undefined;
    await ensureApkFromFirestoreIfNeeded(requestedRev);
    const apkPath = getApkFilePath();
    if (!fs.existsSync(apkPath)) {
      res.json({
        available: false,
        sizeBytes: 0,
        filename: 'JOB-EXAM-PRO.apk',
        version: '',
        revision: '',
        downloadUrl: '/api/download-apk',
      });
      return;
    }
    const stat = fs.statSync(apkPath);
    const meta = readLocalApkMeta();
    const revQuery = meta?.revision ? `?rev=${encodeURIComponent(meta.revision)}` : '';
    res.json({
      available: stat.isFile() && stat.size >= 1024,
      sizeBytes: stat.size,
      filename: 'JOB-EXAM-PRO.apk',
      version: meta?.version || '',
      revision: meta?.revision || '',
      downloadUrl: `/api/download-apk${revQuery}`,
    });
  });

  const handleApkDownload: express.RequestHandler = async (req, res) => {
    const requestedRev = typeof req.query.rev === 'string' ? req.query.rev : undefined;
    await ensureApkFromFirestoreIfNeeded(requestedRev);
    const apkPath = getApkFilePath();
    if (!fs.existsSync(apkPath)) {
      res.status(404).json({ error: 'APK ফাইলটি এখনো আপলোড করা হয়নি।' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="JOB-EXAM-PRO.apk"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.sendFile(apkPath);
  };

  app.get('/api/download-apk', handleApkDownload);
  app.get('/job-exam-pro.apk', handleApkDownload);

  const requireAdminAuth: express.RequestHandler = async (req, res, next) => {
    try {
      await verifyAdminBearerToken(req.headers.authorization);
      next();
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Admin authentication required',
      });
    }
  };

  app.post(
    '/api/admin/upload-apk',
    requireAdminAuth,
    express.raw({
      type: ['application/vnd.android.package-archive', 'application/octet-stream'],
      limit: '150mb',
    }),
    (req, res) => {
      try {
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length < 1024) {
          res.status(400).json({ error: 'সঠিক .apk ফাইল পাঠানো হয়নি।' });
          return;
        }
        // Android APK files are ZIP archives starting with PK\x03\x04
        if (buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
          res.status(400).json({ error: 'ফাইলটি বৈধ Android .apk প্যাকেজ নয়।' });
          return;
        }
        const rawRev = String(req.headers['x-apk-revision'] || '').trim();
        const revision = /^[a-zA-Z0-9_-]{1,64}$/.test(rawRev) ? rawRev : `rev-${Date.now()}`;
        const rawVer = String(req.headers['x-apk-version'] || '').trim().slice(0, 40);
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

        const apkPath = getApkFilePath();
        fs.mkdirSync(downloadsDir, { recursive: true });
        const tmpPath = `${apkPath}.tmp-${Date.now()}`;
        fs.writeFileSync(tmpPath, buf);
        fs.renameSync(tmpPath, apkPath);
        writeLocalApkMeta({
          revision,
          version: rawVer,
          sizeBytes: buf.length,
          sha256,
          filename: 'JOB-EXAM-PRO.apk',
          updatedAt: new Date().toISOString(),
        });

        res.json({
          ok: true,
          available: true,
          sizeBytes: buf.length,
          sha256,
          revision,
          version: rawVer,
          filename: 'JOB-EXAM-PRO.apk',
          downloadUrl: `/api/download-apk?rev=${encodeURIComponent(revision)}`,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'APK সংরক্ষণ ব্যর্থ হয়েছে।',
        });
      }
    }
  );

  app.delete('/api/admin/apk', requireAdminAuth, (_req, res) => {
    try {
      const apkPath = getApkFilePath();
      const metaPath = getApkMetaPath();
      if (fs.existsSync(apkPath)) {
        fs.unlinkSync(apkPath);
      }
      if (fs.existsSync(metaPath)) {
        fs.unlinkSync(metaPath);
      }
      res.json({ ok: true, available: false });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'APK মুছতে সমস্যা হয়েছে।',
      });
    }
  });

  // --- Automated Daily 8:00 AM (Asia/Dhaka) Job Circular Sync ---
  const jobSyncService = new JobCircularSyncService(downloadsDir, getFirebaseAppletConfig);
  jobSyncService.startDailyDhakaScheduler();

  app.get('/api/job-circulars/synced', async (_req, res) => {
    setNoStoreHeaders(res);
    let snap = jobSyncService.getSnapshot();
    const dhaka = getDhakaClock();
    const needs8AmRun = dhaka.hour >= 8 && snap.lastDhakaDate !== dhaka.dateStr;
    if (snap.circulars.length === 0 || needs8AmRun || jobSyncService.needsBuiltInBackfill()) {
      try {
        snap = await jobSyncService.runSync(needs8AmRun ? 'auto_8am' : 'startup');
      } catch {
        // return whatever cached snapshot is available
      }
    }
    res.json({
      ok: true,
      dhakaClock: dhaka,
      ...snap,
    });
  });

  app.post('/api/job-circulars/detail', async (req, res) => {
    setNoStoreHeaders(res);
    try {
      const b = (req.body || {}) as Record<string, unknown>;
      const str = (key: string, max: number) => (typeof b[key] === 'string' ? String(b[key]).trim().slice(0, max) : '');
      const rawKind = str('circularKind', 24);
      const circularKind = ['govt', 'private', 'admit_card', 'notice'].includes(rawKind)
        ? (rawKind as 'govt' | 'private' | 'admit_card' | 'notice')
        : undefined;
      const snap = jobSyncService.getSnapshot();
      const detail = await fetchCircularDetail({
        id: str('id', 128),
        title: str('title', 220),
        organization: str('organization', 200),
        deadline: str('deadline', 32),
        vacancies: str('vacancies', 80),
        qualification: str('qualification', 400),
        applicationFee: str('applicationFee', 120),
        salaryGrade: str('salaryGrade', 120),
        summary: str('summary', 2500),
        circularKind,
        applyUrl: str('applyUrl', 600),
        sourceUrl: str('sourceUrl', 600),
        noticePdfUrl: str('noticePdfUrl', 600),
        syncSourceId: str('syncSourceId', 128),
        allCirculars: snap.circulars,
      });
      res.json({ ok: true, detail });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'সার্কুলারের বিস্তারিত লোড করা যায়নি।',
      });
    }
  });

  app.get('/api/job-circulars/pdf', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || !/^https?:\/\/.+/i.test(rawUrl)) {
      res.status(400).json({ ok: false, error: 'সঠিক PDF লিংক প্রদান করা হয়নি।' });
      return;
    }
    try {
      const { buffer, contentType, filename } = await fetchExternalPdfSafe(rawUrl);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.setHeader('Content-Length', String(buffer.length));
      res.end(buffer);
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'আসল PDF ফাইল লোড করা যায়নি।',
      });
    }
  });

  app.post('/api/admin/validate-sync-source', requireAdminAuth, async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const parsed = await validateSafeExternalUrl(rawUrl);
      res.json({ ok: true, normalizedUrl: parsed.toString() });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'সঠিক URL নয়।',
      });
    }
  });

  app.post('/api/admin/sync-sources-cache', requireAdminAuth, async (req, res) => {
    try {
      const rawSources = Array.isArray(req.body?.sources) ? (req.body.sources as SyncSourceDescriptor[]) : [];
      const sanitized: SyncSourceDescriptor[] = [];
      for (const s of rawSources.slice(0, 50)) {
        if (!s || typeof s.url !== 'string' || typeof s.name !== 'string') continue;
        const parsed = await validateSafeExternalUrl(s.url);
        sanitized.push({
          id: String(s.id || '').slice(0, 128),
          name: String(s.name || '').trim().slice(0, 160),
          url: parsed.toString().slice(0, 600),
          defaultKind: ['govt', 'private', 'admit_card', 'notice'].includes(s.defaultKind) ? s.defaultKind : 'govt',
          defaultCategory: ['bcs_psc', 'govt', 'bank', 'teacher', 'defence', 'railway', 'other'].includes(s.defaultCategory)
            ? s.defaultCategory
            : 'govt',
          enabled: s.enabled !== false,
          isBuiltIn: Boolean(s.isBuiltIn),
        });
      }
      jobSyncService.setLocalSourcesCache(sanitized);
      res.json({ ok: true, count: sanitized.length });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'সোর্স সংরক্ষণ ব্যর্থ হয়েছে।',
      });
    }
  });

  app.post('/api/admin/sync-job-circulars', requireAdminAuth, async (req, res) => {
    try {
      const rawSources = Array.isArray(req.body?.sources) ? (req.body.sources as SyncSourceDescriptor[]) : [];
      let validatedSources: SyncSourceDescriptor[] | undefined;
      if (rawSources.length > 0) {
        validatedSources = [];
        for (const s of rawSources.slice(0, 50)) {
          if (!s || typeof s.url !== 'string' || typeof s.name !== 'string') continue;
          const parsed = await validateSafeExternalUrl(s.url);
          validatedSources.push({
            id: String(s.id || '').slice(0, 128),
            name: String(s.name || '').trim().slice(0, 160),
            url: parsed.toString().slice(0, 600),
            defaultKind: ['govt', 'private', 'admit_card', 'notice'].includes(s.defaultKind) ? s.defaultKind : 'govt',
            defaultCategory: ['bcs_psc', 'govt', 'bank', 'teacher', 'defence', 'railway', 'other'].includes(s.defaultCategory)
              ? s.defaultCategory
              : 'govt',
            enabled: s.enabled !== false,
            isBuiltIn: Boolean(s.isBuiltIn),
          });
        }
        jobSyncService.setLocalSourcesCache(validatedSources);
      }

      const snapshot = await jobSyncService.runSync('manual_admin', validatedSources);
      res.json({
        ok: true,
        dhakaClock: getDhakaClock(),
        ...snapshot,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'সিংক ব্যর্থ হয়েছে।',
      });
    }
  });

  app.post('/api/admin/synced-circulars/suppress', requireAdminAuth, (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    const suppressed = req.body?.suppressed !== false;
    if (!id) {
      res.status(400).json({ ok: false, error: 'Missing circular id' });
      return;
    }
    jobSyncService.setCircularSuppressed(id, suppressed);
    res.json({
      ok: true,
      dhakaClock: getDhakaClock(),
      ...jobSyncService.getSnapshot(),
    });
  });

  function formatGeminiErrorMsg(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    if (
      lower.includes('503') ||
      lower.includes('504') ||
      lower.includes('unavailable') ||
      lower.includes('high demand') ||
      lower.includes('deadline') ||
      lower.includes('timed out')
    ) {
      return 'AI সার্ভারে সাময়িক অতিরিক্ত চাপ বা সময়সীমা অতিক্রম করেছে। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।';
    }
    if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
      return 'AI ব্যবহারের দৈনিক/মিনিট সীমা সাময়িকভাবে পূর্ণ হয়েছে। একটু পর চেষ্টা করুন বা Settings > Secrets থেকে বিলিং-সক্রিয় API কী দিন।';
    }
    if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
      return 'GEMINI_API_KEY সঠিক নয়। Settings > Secrets প্যানেল থেকে কী যাচাই করুন।';
    }
    return raw || 'AI প্রসেসিং ব্যর্থ হয়েছে।';
  }

  function isTransientAiError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
    return (
      msg.includes('503') ||
      msg.includes('504') ||
      msg.includes('deadline') ||
      msg.includes('unavailable') ||
      msg.includes('high demand') ||
      msg.includes('429') ||
      msg.includes('resource_exhausted') ||
      msg.includes('500') ||
      msg.includes('internal') ||
      msg.includes('timeout') ||
      msg.includes('timed out') ||
      msg.includes('abort') ||
      msg.includes('fetch failed')
    );
  }

  function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
      promise.finally(() => {
        if (timer) clearTimeout(timer);
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${ms}ms`));
        }, ms);
      }),
    ]);
  }

  async function generateWithRetryAndFallback(
    ai: GoogleGenAI,
    contents: unknown,
    config: Record<string, unknown>,
    preferLowThinking = false,
    preferLiteFirst = false
  ) {
    const attempts: Array<{ model: string; thinking: ThinkingLevel; timeoutMs: number }> = preferLiteFirst
      ? [
          {
            model: 'gemini-3.1-flash-lite',
            thinking: ThinkingLevel.MINIMAL,
            timeoutMs: 28000,
          },
          {
            model: 'gemini-4-hydrogen',
            thinking: ThinkingLevel.LOW,
            timeoutMs: 25000,
          },
          {
            model: 'gemini-3.1-flash-lite',
            thinking: ThinkingLevel.MINIMAL,
            timeoutMs: 28000,
          },
        ]
      : [
          {
            model: 'gemini-4-hydrogen',
            thinking: preferLowThinking ? ThinkingLevel.LOW : ThinkingLevel.HIGH,
            timeoutMs: 16000,
          },
          {
            model: 'gemini-3.1-flash-lite',
            thinking: ThinkingLevel.MINIMAL,
            timeoutMs: 25000,
          },
          {
            model: 'gemini-3.1-flash-lite',
            thinking: ThinkingLevel.MINIMAL,
            timeoutMs: 25000,
          },
        ];
    let lastErr: unknown = null;
    const tStart = Date.now();
    for (let i = 0; i < attempts.length; i++) {
      const { model, thinking, timeoutMs } = attempts[i];
      try {
        const finalConfig =
          model === 'gemini-3.1-flash-lite'
            ? { ...config, thinkingConfig: { thinkingLevel: thinking } }
            : preferLowThinking
              ? { ...config, thinkingConfig: { thinkingLevel: thinking } }
              : config;
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: contents as string,
            config: finalConfig as never,
          }),
          timeoutMs,
          model
        );
        return {
          response,
          modelUsed: model,
          durationMs: Date.now() - tStart,
        };
      } catch (err) {
        lastErr = err;
        if (!isTransientAiError(err) || i === attempts.length - 1) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 450));
      }
    }
    throw lastErr;
  }

  app.post('/api/ai/explain-batch', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY কনফিগার করা নেই। AI Studio Settings > Secrets থেকে GEMINI_API_KEY যুক্ত করুন।',
        });
        return;
      }

      const rawQuestions = Array.isArray(req.body?.questions) ? (req.body.questions as BatchQuestionInput[]) : [];
      if (!rawQuestions.length) {
        res.status(400).json({ error: 'কোনো প্রশ্ন পাওয়া যায়নি।' });
        return;
      }

      const batch = rawQuestions.slice(0, 15).map((q, idx) => ({
        id: String(q.id || `q-${idx}`),
        question: String(q.question || '').slice(0, 1000),
        options: {
          A: String(q.options?.A || '-').slice(0, 300),
          B: String(q.options?.B || '-').slice(0, 300),
          C: String(q.options?.C || '-').slice(0, 300),
          D: String(q.options?.D || '-').slice(0, 300),
        },
        correctAnswer: String(q.correctAnswer || 'A').slice(0, 4),
        examName: String(q.examName || '').slice(0, 200),
      }));

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 25000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `You are an expert competitive job examination tutor (BCS, Primary Teacher, NTRCA, Bangladesh Bank, Govt Jobs).
For each MCQ below, write a clear, accurate, and concise 1-3 sentence explanation justifying the correct answer.
- If the question is in Bengali, write the explanation in natural, crisp Bengali.
- If the question is in English, write the explanation in clear English (or concise Bengali if examName is Bengali).
- For Math/Quantitative questions, include the short formula or step-by-step calculation.
- Return ONLY a JSON object matching the schema.

Questions:
${JSON.stringify(batch)}`;

      const { response } = await generateWithRetryAndFallback(
        ai,
        prompt,
        {
          systemInstruction:
            'Provide accurate, concise, exam-ready explanations for multiple-choice questions. Never invent fake citations.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['id', 'explanation'],
                },
              },
            },
            required: ['explanations'],
          },
        },
        true
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        explanations: Array.isArray(parsed?.explanations) ? parsed.explanations : [],
      });
    } catch (err: unknown) {
      const msg = formatGeminiErrorMsg(err);
      console.error('Gemini API Error:', err instanceof Error ? err.message : msg);
      res.status(502).json({ error: msg });
    }
  });

  function parseAiMcqJsonSafe(rawOut: string): {
    examName?: string;
    durationMinutes?: number;
    negativeMark?: number;
    questions?: Array<Record<string, unknown>>;
  } {
    const cleaned = String(rawOut || '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      // Salvage completed MCQ objects if Gemini hit output token limit mid-JSON
      const qIdx = cleaned.indexOf('"questions"');
      if (qIdx !== -1) {
        const arrStart = cleaned.indexOf('[', qIdx);
        if (arrStart !== -1) {
          const recovered: Array<Record<string, unknown>> = [];
          let inStr = false;
          let esc = false;
          let depth = 0;
          let objStart = -1;
          for (let i = arrStart + 1; i < cleaned.length; i++) {
            const ch = cleaned[i];
            if (inStr) {
              if (esc) esc = false;
              else if (ch === '\\') esc = true;
              else if (ch === '"') inStr = false;
              continue;
            }
            if (ch === '"') {
              inStr = true;
            } else if (ch === '{') {
              if (depth === 0) objStart = i;
              depth++;
            } else if (ch === '}') {
              depth--;
              if (depth === 0 && objStart !== -1) {
                try {
                  const obj = JSON.parse(cleaned.slice(objStart, i + 1));
                  if (obj && typeof obj === 'object' && obj.question) recovered.push(obj);
                } catch {
                  // skip malformed fragment
                }
                objStart = -1;
              }
            }
          }
          if (recovered.length > 0) {
            return { questions: recovered };
          }
        }
      }
      throw new Error('AI আউটপুট অসম্পূর্ণ ছিল। ছোট অংশে আবার চেষ্টা করুন।');
    }
  }

  app.post('/api/ai/extract-mcqs', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY কনফিগার করা নেই।',
        });
        return;
      }

      const rawTextInput = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'application/pdf';
      const imagesInput = Array.isArray(req.body?.images)
        ? (req.body.images as Array<{ mimeType?: string; data?: string }>).filter(
            (im) => im && typeof im.data === 'string' && im.data.trim().length > 0
          )
        : [];
      const examNameHint = typeof req.body?.examName === 'string' ? req.body.examName.trim() : '';
      const mode = req.body?.mode === 'bulk' ? 'bulk' : 'single';
      const previousPaperTitle =
        typeof req.body?.previousPaperTitle === 'string' ? req.body.previousPaperTitle.trim() : '';

      if (!rawTextInput && !fileBase64 && imagesInput.length === 0) {
        res.status(400).json({ error: 'PDF ফাইল, ছবি বা টেক্সট প্রদান করা হয়নি।' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 40000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const hasMedia = Boolean(fileBase64) || imagesInput.length > 0;
      const bulkRule =
        mode === 'bulk'
          ? `\n6. BULK MULTI-PAPER MODE: This input may contain MULTIPLE separate exam question papers, model tests, or sets. For EVERY question, set "paperTitle" to the exact exam/model-test/set title heading it belongs to (e.g. "৪৫তম বিসিএস প্রিলিমিনারি", "মডেল টেস্ট - ১", "প্রাথমিক শিক্ষক নিয়োগ ২০২৩"). Treat subject subheadings like "বাংলা অংশ", "ইংরেজি", "গণিত", or "সাধারণ জ্ঞান" as sections of the SAME exam (do NOT switch paperTitle for subject sections). Switch "paperTitle" ONLY when a new exam/paper/set heading appears or question numbering restarts from 1 for a new paper. If the input starts mid-paper without a new exam heading, set "paperTitle" to "${previousPaperTitle || examNameHint || 'প্রশ্নপত্র - ১'}".`
          : '';
      const instructionPrompt = `Extract EVERY SINGLE Multiple Choice Question (MCQ) from the provided ${hasMedia ? 'document/page images' : 'text'} in exact sequential order.
Rules:
1. COMPLETENESS IS MANDATORY: Extract ALL MCQs present across ALL columns, rows, and pages from top to bottom without skipping, sampling, summarizing, or omitting ANY question (even if there are 50+ or 100+ questions). Preserve exact Unicode Bengali, English questions/options, mathematical equations, numbers, and symbols (e.g. √, ∑, π, θ, °, ×, ÷, ±, ≤, ≥, ≠, ², ³, ½, α, β, Δ, %, $, =) WORD-FOR-WORD VERBATIM without rewording or translating (only fix broken Bijoy/spaced Bengali characters into proper Unicode Bengali). Read multi-column layouts top-to-bottom per column (left column completely before right column).
2. NO QUESTION NUMBER PREFIX: Do NOT include the question serial number (e.g. "1.", "১২.", "(5)", "Q.1:", "প্রশ্ন নং ১।") inside the "question" string. Put ONLY the clean question text in "question".
3. Map Bengali options ক/খ/গ/ঘ or English A/B/C/D (or a/b/c/d) or 1/2/3/4 into fields A, B, C, D verbatim (strip only the leading bullet like "ক)" or "A.").
4. Determine correctAnswer as strictly one of "A", "B", "C", or "D" (from answer key/tables/markers/ticks if present, or your expert knowledge).
5. If an explanation/solution/note (e.g. ব্যাখ্যা, সমাধান, বিস্তারিত, Explanation, Solution, Sol, Details, Hint, Note) is present for a question, copy it WORD-FOR-WORD VERBATIM into "explanation". Otherwise provide a brief, accurate 1 sentence explanation.
6. NEVER include third-party coaching/website watermarks, page footers, copyright notices (e.g. "All Rights Reserved", "MODHUDA MCQ", "মধু'দাএমিসিকউ", "Uttoron", "Satt Academy", "Biddabari", website URLs) in "examName", "paperTitle", "question", options, or "explanation". Skip watermark lines completely (if an option is replaced by a copyright notice in a PDF, leave it as "-").
7. Also detect examName (fallback: "${previousPaperTitle || examNameHint || 'চাকরি পরীক্ষার প্রশ্নপত্র'}"), durationMinutes (number, default 60), and negativeMark (number, default 0.25).${bulkRule}`;

      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
      if (imagesInput.length > 0) {
        imagesInput.slice(0, 8).forEach((img) => {
          parts.push({
            inlineData: {
              mimeType: String(img.mimeType || 'image/jpeg'),
              data: String(img.data || '').trim(),
            },
          });
        });
        parts.push({ text: instructionPrompt });
      } else if (fileBase64) {
        parts.push({
          inlineData: {
            mimeType: mimeType || 'application/pdf',
            data: fileBase64,
          },
        });
        parts.push({ text: instructionPrompt });
      }

      const preResult = rawTextInput ? preprocessPdfTextForAi(rawTextInput) : null;
      const preprocessedTextInput = preResult ? preResult.normalizedText : '';

      const contents = parts.length > 0 ? { parts } : `${instructionPrompt}\n\nTEXT:\n${preprocessedTextInput.slice(0, 60000)}`;

      const { response, modelUsed, durationMs } = await generateWithRetryAndFallback(
        ai,
        contents,
        {
          maxOutputTokens: 24576,
          systemInstruction:
            'You are an expert OCR and MCQ parser for Bangladeshi job exam question papers (BCS, Primary, NTRCA, Bank, Govt) supporting Bengali, English, and Mathematics. Return strictly valid JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              examName: { type: Type.STRING },
              durationMinutes: { type: Type.NUMBER },
              negativeMark: { type: Type.NUMBER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    paperTitle: { type: Type.STRING },
                    question: { type: Type.STRING },
                    A: { type: Type.STRING },
                    B: { type: Type.STRING },
                    C: { type: Type.STRING },
                    D: { type: Type.STRING },
                    correctAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['question', 'A', 'B', 'C', 'D', 'correctAnswer'],
                },
              },
            },
            required: ['questions'],
          },
        },
        true,
        true
      );

      const outText = (response.text ?? '{}').trim();
      const parsed = parseAiMcqJsonSafe(outText);
      const rawQuestionsList = Array.isArray(parsed?.questions)
        ? (parsed.questions as Array<Record<string, unknown>>)
        : [];
      const rawFallbackTitle = String(parsed?.examName || previousPaperTitle || examNameHint || 'চাকরি পরীক্ষার প্রশ্নপত্র').trim();
      const fallbackPaperTitle = sanitizeTitleOrSource(rawFallbackTitle, 'চাকরি পরীক্ষার প্রশ্নপত্র') || 'চাকরি পরীক্ষার প্রশ্নপত্র';
      const cleanedQuestionsList = rawQuestionsList.map((q) => {
        const cleanStem = stripExternalPlatformText(stripLeadingQuestionNumber(String(q.question || '').trim()));
        const rawPaper = String(q.paperTitle || '').trim();
        const qPaperTitle = rawPaper ? sanitizeTitleOrSource(rawPaper, fallbackPaperTitle) : fallbackPaperTitle;
        return {
          paperTitle: qPaperTitle,
          question: cleanStem,
          A: stripExternalPlatformText(String(q.A || '-').trim()) || '-',
          B: stripExternalPlatformText(String(q.B || '-').trim()) || '-',
          C: stripExternalPlatformText(String(q.C || '-').trim()) || '-',
          D: stripExternalPlatformText(String(q.D || '-').trim()) || '-',
          correctAnswer: String(q.correctAnswer || 'A').trim(),
          explanation: stripExternalPlatformText(String(q.explanation || '').trim(), { stripExternalImgTokens: true }),
        };
      });

      const synthLines: string[] = [];
      let lastTitle = '';
      let paperQIdx = 0;
      cleanedQuestionsList.forEach((q) => {
        const curTitle = q.paperTitle || fallbackPaperTitle;
        if (curTitle && curTitle !== lastTitle) {
          if (synthLines.length > 0) synthLines.push('----');
          synthLines.push(curTitle);
          lastTitle = curTitle;
          paperQIdx = 0;
        }
        paperQIdx++;
        const ans = q.correctAnswer || 'A';
        const exp = q.explanation;
        synthLines.push(
          `${paperQIdx}. ${q.question}\nক) ${q.A || '-'}\nখ) ${q.B || '-'}\nগ) ${q.C || '-'}\nঘ) ${q.D || '-'}\nউত্তর: ${ans}${exp ? `\nব্যাখ্যা: ${exp}` : ''}`
        );
      });

      const synthesizedAiText = synthLines.join('\n\n');
      const synthesizedText = preprocessedTextInput || synthesizedAiText;

      res.json({
        examName: fallbackPaperTitle,
        durationMinutes: Number(parsed?.durationMinutes) || 60,
        negativeMark: Number(parsed?.negativeMark ?? 0.25),
        rawText: synthesizedText,
        synthesizedAiText,
        questions: cleanedQuestionsList,
        preprocessingStats: preResult?.stats,
        modelUsed,
        durationMs,
      });
    } catch (err: unknown) {
      const msg = formatGeminiErrorMsg(err);
      console.error('Gemini PDF Extract Error:', err instanceof Error ? err.message : msg);
      res.status(502).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-websocket',
              enforce: 'pre',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs') || id.includes('vite/dist/client/bundledDevClient.mjs')) {
                  return code
                    .replace('transport.connect(createHMRHandler(handleMessage));', '/* HMR disabled */')
                    .replace(
                      'else throw new SendBeforeConnectError("send was called before connect");',
                      'else return;'
                    );
                }
                if (id.includes('pwa-entry-point-loaded')) {
                  return code.replace(/import\.meta\.hot\.send\([^)]*\);?/g, '/* HMR disabled */');
                }
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'version.json' ||
            /^workbox-.*\.js$/.test(base)
          ) {
            setNoStoreHeaders(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      setNoStoreHeaders(res);
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JOB EXAM PRO server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
