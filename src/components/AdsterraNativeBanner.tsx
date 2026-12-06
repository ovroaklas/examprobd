import React, { useEffect, useRef } from 'react';

const AD_SCRIPT_SRC = 'https://bicea.org/21/acf97c632c2954c598b04e100ecd517f';
const AD_CONTAINER_ID = 'container-acf97c632c2954c598b04e100ecd517f';

export const AdsterraNativeBanner: React.FC = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const injectScript = () => {
      const wrapper = wrapperRef.current;
      const container = document.getElementById(AD_CONTAINER_ID);
      if (!wrapper || !container) return;

      if (container.childElementCount > 0) return;
      if (wrapper.querySelector(`script[src="${AD_SCRIPT_SRC}"]`)) return;

      const script = document.createElement('script');
      script.async = true;
      script.setAttribute('data-cfasync', 'false');
      script.src = AD_SCRIPT_SRC;

      wrapper.appendChild(script);
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(injectScript, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(injectScript, 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <section
      ref={wrapperRef}
      aria-label="Sponsored"
      className="mt-8 w-full overflow-hidden rounded-2xl"
    >
      <div id={AD_CONTAINER_ID} />
    </section>
  );
};
