import { useEffect, useRef, useState, type ReactNode } from 'react';
export function HoverAccount({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false),
    ref = useRef<HTMLDetailsElement>(null),
    fromHover = useRef(false);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <details
      ref={ref}
      className="account-menu"
      open={open}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          fromHover.current = true;
          setOpen(true);
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          fromHover.current = false;
          setOpen(false);
        }
      }}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <summary
        onClick={(e) => {
          if (e.detail > 0 && fromHover.current && open) e.preventDefault();
          fromHover.current = false;
        }}
      >
        {summary}
      </summary>
      <div>{children}</div>
    </details>
  );
}
