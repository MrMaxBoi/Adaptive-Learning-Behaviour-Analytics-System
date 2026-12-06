import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './ui/Icon.js';

/**
 * Shared pop-up. Rendered into document.body through a portal, so it always
 * sits over the screen: an animated ancestor (the page's slide-in) would
 * otherwise trap a `position: fixed` child at the bottom of the page, under
 * the tab bar. Always a centred window with a margin on every side (phones
 * included), over a darkened page. Esc, the close button and a tap on the
 * backdrop all close it; the page behind does not scroll while it is open.
 */
export function Modal({
  onClose,
  labelledBy,
  className = '',
  children,
}: {
  onClose: () => void;
  labelledBy: string;
  className?: string;
  children: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} type="button" className="info-btn open modal-close" aria-label="Close" onClick={onClose}>
          <Icon name="x" size={18} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}
