/// <reference types="vite/client" />

declare const __APP_BUILD_ID__: string;

interface Window {
  __JOB_EXAM_IN_PROGRESS__?: boolean;
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs' {
  export const WorkerMessageHandler: unknown;
}
