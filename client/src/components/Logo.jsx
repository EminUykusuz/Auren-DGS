import { useId } from 'react';

// Auren işareti: koyu karo üzerinde gradyanlı "A"; çaprazın yerinde işaretlenmiş doğru cevap (✓).
// leg/dot gradyanın iki ucu (kurum rengi vb. için değiştirilebilir). tile=false → karosuz (zaten kutu içindeyse).
export default function Logo({ size = 28, leg = '#10B981', dot = '#22D3EE', className, title, tile = true }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false">
      <defs><linearGradient id={id} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor={leg} /><stop offset="1" stopColor={dot} /></linearGradient></defs>
      {tile && <rect width="64" height="64" rx="16" fill="#0F1B24" />}
      <path d="M13 49 32 12l19 37" fill="none" stroke={`url(#${id})`} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 40l7 7 13-17" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
