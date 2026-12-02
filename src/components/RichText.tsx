import React from 'react';

const IMG_TOKEN_RE = /(\[img:(?:https?:\/\/|data:image\/)[^\]]+\])/g;

export const RichText: React.FC<{
  text?: string;
  compact?: boolean;
}> = ({ text = '', compact = false }) => {
  if (!text) return null;
  if (!text.includes('[img:')) {
    return <>{text}</>;
  }

  const parts = text.split(IMG_TOKEN_RE);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('[img:') && part.endsWith(']')) {
          const url = part.slice(5, -1).trim();
          if (!url) return null;
          return (
            <img
              key={idx}
              src={url}
              alt=""
              loading="lazy"
              className={
                compact
                  ? 'my-1 max-w-full max-h-24 rounded-lg bg-white p-1 border border-emerald-500/30 object-contain block'
                  : 'my-2 max-w-full max-h-72 rounded-xl bg-white p-1.5 border border-emerald-500/30 object-contain block'
              }
            />
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};
