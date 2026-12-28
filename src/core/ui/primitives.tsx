import React, { createContext, useCallback, useContext, useState } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { cn } from '@/core/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[13px] font-medium transition-all disabled:pointer-events-none disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950/15 active:scale-[0.985]',
  {
    variants: {
      variant: {
        default: 'bg-zinc-900 text-white hover:bg-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
        ai: 'bg-zinc-900 text-white hover:bg-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.08)]',
        toss: 'bg-[#E8F3FF] text-[#1B64DA] hover:bg-[#D5E8FF] font-semibold',
        secondary: 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200/75',
        outline: 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 shadow-[0_1px_1px_rgba(0,0,0,0.02)]',
        ghost: 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900',
        destructive: 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs',
      },
      size: {
        default: 'h-9 px-3.5',
        sm: 'h-8 px-2.5 text-xs',
        lg: 'h-11 px-5 text-sm font-semibold',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'flex h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/8 disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
        className
      )}
      {...props}
    />
  );
}

export function AmountInput({
  value,
  onChange,
  suffix = '원',
  placeholder = '0',
  className,
  allowDecimal = false,
  minimal = false,
}: {
  value: number | string;
  onChange: (numValue: number) => void;
  suffix?: string;
  placeholder?: string;
  className?: string;
  allowDecimal?: boolean;
  minimal?: boolean;
}) {
  const numeric = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '')) || 0;
  const display =
    value === '' || value === null || value === undefined
      ? ''
      : allowDecimal && String(value).includes('.')
        ? String(value)
        : numeric === 0 && String(value) === ''
          ? ''
          : numeric.toLocaleString('ko-KR');

  return (
    <div className={cn('relative flex items-center', className)}>
      <input
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        placeholder={placeholder}
        value={display}
        onChange={(e) => {
          const cleaned = allowDecimal
            ? e.target.value.replace(/[^0-9.]/g, '')
            : e.target.value.replace(/[^0-9]/g, '');
          onChange(cleaned ? Number(cleaned) : 0);
        }}
        className={cn(
          'flex h-8 w-full rounded-lg pl-2.5 pr-7 py-1 text-right text-[13px] font-semibold tabular-nums text-zinc-950 placeholder:text-zinc-300 focus:outline-none transition-colors',
          minimal
            ? 'border border-transparent bg-transparent hover:bg-zinc-100/80 focus:border-zinc-300 focus:bg-white'
            : 'border border-zinc-200 bg-white focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/8'
        )}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2.5 text-xs font-medium text-zinc-400">
          {suffix}
        </span>
      )}
    </div>
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'flex min-h-[88px] w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/8 disabled:cursor-not-allowed disabled:opacity-50 transition-colors',
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'ai' | 'amber' | 'emerald' | 'rose' | 'outline';
}) {
  const styles = {
    default: 'bg-zinc-100 text-zinc-700',
    ai: 'bg-zinc-900 text-white',
    amber: 'bg-amber-50 text-amber-700 border border-amber-200/70',
    emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
    rose: 'bg-rose-50 text-rose-600 border border-rose-200/70',
    outline: 'bg-white text-zinc-600 border border-zinc-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium leading-tight',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
        className
      )}
      {...props}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  headerAction,
  footer,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/50 backdrop-blur-[3px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-t-2xl sm:rounded-2xl bg-white border border-zinc-200/90 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150',
          maxWidth
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-zinc-950">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer focus:outline-none"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
        {footer && (
          <div className="border-t border-zinc-100 bg-zinc-50/70 px-5 py-3.5 shrink-0">{footer}</div>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = '확인',
  cancelText = '취소',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/50 backdrop-blur-[3px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
        <h3 className="text-[15px] font-semibold text-zinc-950">{title}</h3>
        <p className="mt-1.5 text-[13px] text-zinc-500 leading-relaxed">{description}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            {cancelText}
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm}>
            {confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}

type ToastType = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

const ToastContext = createContext<{ toast: (message: string, type?: ToastType) => void }>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-medium shadow-lg border backdrop-blur-md',
              item.type === 'success' && 'bg-zinc-900 text-white border-zinc-800',
              item.type === 'error' && 'bg-rose-600 text-white border-rose-500',
              item.type === 'info' && 'bg-white text-zinc-900 border-zinc-200'
            )}
          >
            {item.type === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />}
            {item.type === 'error' && <AlertCircle className="h-4 w-4 text-rose-100 shrink-0" />}
            {item.type === 'info' && <Info className="h-4 w-4 text-zinc-500 shrink-0" />}
            <span className="truncate">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
