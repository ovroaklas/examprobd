import { registerSW } from 'virtual:pwa-register';

const RELOAD_GUARD_KEY = 'jobexampro_reloaded_build_id';
const VERSION_POLL_INTERVAL_MS = 120_000;
const MIN_CHECK_COOLDOWN_MS = 60_000;

let initialized = false;
let pendingReloadTargetId: string | null = null;
let reloadScheduled = false;
let checkInFlight = false;
let lastCheckAt = 0;
let swRegistration: ServiceWorkerRegistration | undefined;

function getClientBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

function isExamInProgress(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__JOB_EXAM_IN_PROGRESS__);
}

async function clearAppCachesAndReload(targetBuildId?: string) {
  if (reloadScheduled || typeof window === 'undefined') return;
  reloadScheduled = true;

  if (targetBuildId) {
    try {
      const alreadyReloaded = sessionStorage.getItem(RELOAD_GUARD_KEY);
      if (alreadyReloaded === targetBuildId) {
        reloadScheduled = false;
        return;
      }
      sessionStorage.setItem(RELOAD_GUARD_KEY, targetBuildId);
    } catch {
      // ignore sessionStorage errors
    }
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !key.includes('fonts-cache'))
          .map((key) => caches.delete(key))
      );
    }
  } catch {
    // ignore cache deletion errors
  }

  window.location.reload();
}

function triggerReloadWhenSafe(targetBuildId?: string) {
  if (isExamInProgress()) {
    pendingReloadTargetId = targetBuildId || 'sw-update';
    return;
  }
  void clearAppCachesAndReload(targetBuildId);
}

async function checkForAppUpdate(force = false) {
  if (checkInFlight || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const clientBuildId = getClientBuildId();
  if (clientBuildId === 'dev') return;

  const now = Date.now();
  if (!force && now - lastCheckAt < MIN_CHECK_COOLDOWN_MS) return;
  lastCheckAt = now;

  checkInFlight = true;
  try {
    const res = await fetch(`/api/app-version?t=${now}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return;

    const data = (await res.json()) as { buildId?: string };
    const serverBuildId = String(data?.buildId || '').trim();
    if (
      serverBuildId &&
      serverBuildId !== 'dev' &&
      serverBuildId !== 'unknown' &&
      serverBuildId !== clientBuildId
    ) {
      if (swRegistration) {
        await swRegistration.update().catch(() => {});
      }
      triggerReloadWhenSafe(serverBuildId);
    }
  } catch {
    // ignore transient offline/network errors
  } finally {
    checkInFlight = false;
  }
}

export function initInstantAutoUpdate() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const isCapacitorNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );

  if (!isCapacitorNative && 'serviceWorker' in navigator) {
    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        swRegistration = registration;
      },
      onNeedRefresh() {
        void updateSW(true);
      },
    });
  }

  window.addEventListener('jobexam:exam-idle', () => {
    if (pendingReloadTargetId && !isExamInProgress()) {
      const target = pendingReloadTargetId === 'sw-update' ? undefined : pendingReloadTargetId;
      pendingReloadTargetId = null;
      void clearAppCachesAndReload(target);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  });

  window.addEventListener('focus', () => {
    void checkForAppUpdate();
  });

  window.addEventListener('online', () => {
    void checkForAppUpdate(true);
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, VERSION_POLL_INTERVAL_MS);

  void checkForAppUpdate();
}
