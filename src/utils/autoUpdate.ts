import { registerSW } from 'virtual:pwa-register';

const RELOAD_GUARD_KEY = 'jobexampro_reloaded_build_id';
const VERSION_POLL_INTERVAL_MS = 45_000;

let initialized = false;
let pendingReloadTargetId: string | null = null;
let reloadScheduled = false;
let checkInFlight = false;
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
      await Promise.all(keys.map((key) => caches.delete(key)));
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

async function checkForAppUpdate() {
  if (checkInFlight || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  checkInFlight = true;
  try {
    if (swRegistration) {
      swRegistration.update().catch(() => {
        // ignore sw check errors
      });
    }

    const clientBuildId = getClientBuildId();
    const res = await fetch(`/api/app-version?t=${Date.now()}`, {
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
      clientBuildId !== 'dev' &&
      serverBuildId !== clientBuildId
    ) {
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
    const hadController = Boolean(navigator.serviceWorker.controller);
    let controllerReloaded = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || controllerReloaded) return;
      controllerReloaded = true;
      triggerReloadWhenSafe();
    });

    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        swRegistration = registration;
        if (registration) {
          registration.update().catch(() => {});
        }
      },
      onNeedRefresh() {
        void updateSW(true);
        triggerReloadWhenSafe();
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
    void checkForAppUpdate();
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdate();
    }
  }, VERSION_POLL_INTERVAL_MS);

  void checkForAppUpdate();
}
