import type { ReactNode } from 'react';

export type IconName = 'book' | 'library' | 'plus' | 'search' | 'settings' | 'close' | 'left' | 'right' | 'spark' | 'send' | 'text' | 'info' | 'check' | 'trash' | 'more' | 'stop' | 'fit';

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    book: <><path d="M12 5C8 2 4 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-2-1-6-2-10 1Zm0 0v16" /><path d="m5 7 4 1m6 0 4-1" /></>,
    library: <><path d="M4 3h4v18H4zM11 3h4v18h-4zM18 4l3 16" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
    settings: <><path d="M4 7h16M4 17h16" /><circle cx="8" cy="7" r="3" fill="currentColor" /><circle cx="16" cy="17" r="3" fill="currentColor" /></>,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    left: <path d="m14 6-6 6 6 6" />,
    right: <path d="m10 6 6 6-6 6" />,
    spark: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" /><path d="m20 2 .7 2.3L23 5l-2.3.7L20 8l-.7-2.3L17 5l2.3-.7L20 2Z" /></>,
    send: <><path d="m3 10 18-7-7 18-3-8-8-3Z" /><path d="m11 13 10-10" /></>,
    text: <><path d="M5 4h14M12 4v16M8 20h8M5 4v3m14-3v3" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v.1" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    fit: <><path d="M8 4H4v16h4m8-16h4v16h-4M7 12h10m-8-2-2 2 2 2m6-4 2 2-2 2" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
