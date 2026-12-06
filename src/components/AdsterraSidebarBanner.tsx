import React from 'react';

export const AdsterraSidebarBanner: React.FC = () => {
  return (
    <aside
      aria-label="Advertisement"
      className="w-full xl:w-[176px] shrink-0 flex justify-center xl:sticky xl:top-24 mt-2 xl:mt-4"
    >
      <div className="w-[160px] h-[300px] rounded-xl overflow-hidden bg-[#0b3624]/60 border border-[#174a35]/70">
        <iframe
          title="Advertisement Banner"
          src="/ads/sidebar-banner.html"
          loading="lazy"
          width={160}
          height={300}
          scrolling="no"
          frameBorder={0}
          allow="autoplay; popups"
          className="w-[160px] h-[300px] border-0 overflow-hidden block"
        />
      </div>
    </aside>
  );
};
