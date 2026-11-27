import { useState } from 'react';
import { CakeSlice } from 'lucide-react';
import { isSafeDisplayUrl } from '../utils/format.ts';

export function RibbonBow({ className = 'w-6 h-4 text-[#87515D]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 22"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 11C14.5 6.2 7.5 3.2 4.5 6.2C1.8 8.9 5.8 13.8 18 11Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 11C21.5 6.2 28.5 3.2 31.5 6.2C34.2 8.9 30.2 13.8 18 11Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.8 12.2L12.5 20M19.2 12.2L23.5 20"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="18" cy="11" r="2.1" fill="#FFF9F5" stroke="currentColor" strokeWidth="1.25" />
    </svg>
  );
}

export function BowDivider({ className = 'my-8' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-4 ${className}`} aria-hidden="true">
      <span className="h-px flex-1 bg-[#EBC5CF]/80" />
      <span className="w-1.5 h-1.5 rounded-full bg-[#FFF9F5] border border-[#D8B9A5]" />
      <RibbonBow className="w-7 h-4 text-[#87515D]/75" />
      <span className="w-1.5 h-1.5 rounded-full bg-[#FFF9F5] border border-[#D8B9A5]" />
      <span className="h-px flex-1 bg-[#EBC5CF]/80" />
    </div>
  );
}

export function BlossomAccent({ className = 'w-5 h-5 text-[#D8B9A5]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 3.5C13.6 3.5 14.5 5.4 13.5 7.2C15.3 6.2 17.5 6.9 18 8.6C18.5 10.3 16.8 11.7 14.8 11.7C16.8 12.4 17.7 14.4 16.6 16C15.5 17.6 13.3 17.2 12.3 15.4C12.3 17.4 10.6 19 8.8 18.4C7 17.8 7 15.4 8.6 14C6.6 14.5 4.8 13.1 5.2 11.2C5.6 9.3 7.8 8.9 9.5 10C8.1 8.4 8.7 6.1 10.4 5.4C11 4.1 11.5 3.5 12 3.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="11.6" cy="11.2" r="1.4" fill="#F7E4E8" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

export function PearlRow({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2 ${className}`} aria-hidden="true">
      <span className="w-1.5 h-1.5 rounded-full bg-[#FFF9F5] border border-[#D8B9A5]" />
      <span className="w-2 h-2 rounded-full bg-[#F7E4E8] border border-[#EBC5CF]" />
      <span className="w-1.5 h-1.5 rounded-full bg-[#FFF9F5] border border-[#D8B9A5]" />
    </div>
  );
}

interface CakeImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function CakeImage({ src, alt, className = 'w-full h-full object-cover' }: CakeImageProps) {
  const [failed, setFailed] = useState(false);
  const valid = isSafeDisplayUrl(src);

  if (!valid || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F7E4E8] via-[#FFF9F5] to-[#EBC5CF]/50 text-[#87515D]/70 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <CakeSlice className="w-8 h-8 mb-2 stroke-[1.5]" />
        <span className="font-display text-base text-[#6D4C48] line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
