/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_BUILD_ID__: string;

interface Window {
  __JOB_EXAM_IN_PROGRESS__?: boolean;
  __DEFERRED_PWA_PROMPT__?: Event | null;
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs' {
  export const WorkerMessageHandler: unknown;
}
