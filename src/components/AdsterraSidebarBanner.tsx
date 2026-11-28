import React from 'react';

const BANNER_SRC_DOC = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        overflow: hidden;
        background: transparent;
      }
    </style>
  </head>
  <body>
    <script>
      atOptions = {
        'key' : '92e9fee3eb9ea175b0dee7f2e861e3c7',
        'format' : 'iframe',
        'height' : 300,
        'width' : 160,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bicea.org/22/92e9fee3eb9ea175b0dee7f2e861e3c7"></script>
  </body>
</html>`;

export const AdsterraSidebarBanner: React.FC = () => {
  return (
    <aside
      aria-label="Advertisement"
      className="w-full xl:w-[176px] shrink-0 flex justify-center xl:sticky xl:top-24 mt-2 xl:mt-4"
    >
      <div className="w-[160px] h-[300px] rounded-xl overflow-hidden bg-[#0f1b33]/50 border border-slate-800/60">
        <iframe
          title="Advertisement Banner"
          srcDoc={BANNER_SRC_DOC}
          width={160}
          height={300}
          scrolling="no"
          frameBorder={0}
          className="w-[160px] h-[300px] border-0 overflow-hidden block"
        />
      </div>
    </aside>
  );
};
