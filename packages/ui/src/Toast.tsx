import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { cn } from './cn';
import { motionAllowed } from './feedback/prefs';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  /** Red icon for failures (e.g. "Slot just got taken"). */
  danger?: boolean;
  /** One inline action, e.g. Undo. */
  action?: ToastAction;
  /** Up to two inline actions, e.g. Undo and WhatsApp. */
  actions?: ToastAction[];
}

interface ToastState {
  message: string;
  danger?: boolean;
  actions: ToastAction[];
  leaving?: boolean;
}

const EMPTY: ToastState = { message: '', actions: [] };

const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(EMPTY);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Slides out when motion is allowed; jsdom and reduced motion clear it at once.
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    if (motionAllowed()) setToast((t) => (t.message ? { ...t, leaving: true } : t));
    else setToast(EMPTY);
  }, []);
  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const actions = [
        ...(options.action ? [options.action] : []),
        ...(options.actions ?? []),
      ].slice(0, 2);
      setToast({ message, danger: options.danger, actions });
      clearTimeout(timer.current);
      timer.current = setTimeout(hide, actions.length ? 5000 : 2600);
    },
    [hide],
  );
  const Icon = toast.danger ? CircleAlert : CircleCheck;
  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[110px] z-50 flex justify-center px-4 lg:bottom-7"
      >
        {toast.message && (
          <div
            onAnimationEnd={(e) => {
              if (toast.leaving && e.animationName === 'toast-out') setToast(EMPTY);
            }}
            className={cn(
              'pointer-events-auto flex items-center gap-2.5 bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg',
              toast.leaving ? 'animate-toast-out' : 'animate-sheet-up',
            )}
          >
            <Icon
              aria-hidden
              size={18}
              className={cn('flex-none', toast.danger ? 'text-danger' : 'text-accent')}
            />
            {toast.message}
            {toast.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  // Hide first: the action may show its own toast ("Removed …").
                  hide();
                  a.onClick();
                }}
                className="ml-2 border-0 bg-transparent p-0 text-sm font-extrabold whitespace-nowrap text-accent underline"
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

export const useToast = () => use(ToastContext);
