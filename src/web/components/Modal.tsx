import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  error: string;
  stale: boolean;
  onClose: () => void;
  onRefreshStale: () => void;
  children: ReactNode;
}

export function Modal({
  open,
  title,
  error,
  stale,
  onClose,
  onRefreshStale,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const staleBtnRef = useRef<HTMLButtonElement>(null);
  const prevTitleRef = useRef<string>("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      } else if (prevTitleRef.current !== title) {
        closeBtnRef.current?.focus();
      }
      dialog.scrollTop = 0;
      prevTitleRef.current = title;
    } else if (dialog.open) {
      dialog.close();
      prevTitleRef.current = "";
    }
  }, [open, title]);

  useEffect(() => {
    if (!open || !error) return;
    errorRef.current?.scrollIntoView({ block: "nearest" });
    if (stale) {
      staleBtnRef.current?.focus();
    }
  }, [open, error, stale]);

  return (
    <dialog
      ref={dialogRef}
      id="modal"
      aria-labelledby="modal-title"
      data-stale={stale ? "true" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div id="modal-content">
        {open && (
          <>
            <div className="modal-head">
              <h2 id="modal-title">{title}</h2>
              <button
                ref={closeBtnRef}
                type="button"
                id="close-modal"
                aria-label="关闭"
                onClick={onClose}
              >
                ×
              </button>
            </div>
            {children}
            <p ref={errorRef} id="modal-error" role="alert">
              {error}
              {stale && (
                <>
                  <br />
                  <button
                    ref={staleBtnRef}
                    type="button"
                    onClick={onRefreshStale}
                  >
                    关闭并刷新牌桌
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </dialog>
  );
}
