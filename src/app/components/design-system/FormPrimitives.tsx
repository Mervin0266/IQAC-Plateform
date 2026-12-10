import React from 'react';
import { AlertCircle, RefreshCw, LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';

export interface FormFieldProps {
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  required,
  hint,
  error,
  htmlFor,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold text-[#201E1E] tracking-tight"
        >
          {label}
          {required && (
            <span className="text-[#B42318] font-bold ml-1" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {hint && !error && (
        <p className="text-xs text-[#475569]">{hint}</p>
      )}
      {error && (
        <p className="text-xs text-[#B42318] flex items-center gap-1 font-medium mt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const FormInput = React.forwardRef<HTMLInputElement, FormInputProps>(
  ({ className = '', hasError, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={`w-full h-9 rounded-lg border bg-white px-3 py-1.5 text-xs text-[#201E1E] placeholder:text-slate-400 focus:outline-none transition-colors shadow-xs ${
          hasError
            ? 'border-[#B42318]/60 focus:border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20'
            : 'border-[#CBD5E1] focus:border-[#2957A4] focus:ring-2 focus:ring-[#2957A4]/20'
        } disabled:bg-[#F8FAFC] disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
        {...props}
      />
    );
  }
);
FormInput.displayName = 'FormInput';

export interface FormSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const FormSelect = React.forwardRef<HTMLSelectElement, FormSelectProps>(
  ({ className = '', hasError, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={`w-full h-9 rounded-lg border bg-white px-3 py-1.5 text-xs text-[#201E1E] focus:outline-none transition-colors shadow-xs font-medium cursor-pointer ${
          hasError
            ? 'border-[#B42318]/60 focus:border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20'
            : 'border-[#CBD5E1] focus:border-[#2957A4] focus:ring-2 focus:ring-[#2957A4]/20'
        } disabled:bg-[#F8FAFC] disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
        {...props}
      >
        {children}
      </select>
    );
  }
);
FormSelect.displayName = 'FormSelect';

export interface FormTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const FormTextarea = React.forwardRef<HTMLTextAreaElement, FormTextareaProps>(
  ({ className = '', hasError, rows = 3, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={`w-full rounded-lg border bg-white p-3 text-xs text-[#201E1E] placeholder:text-slate-400 focus:outline-none transition-colors shadow-xs ${
          hasError
            ? 'border-[#B42318]/60 focus:border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20'
            : 'border-[#CBD5E1] focus:border-[#2957A4] focus:ring-2 focus:ring-[#2957A4]/20'
        } disabled:bg-[#F8FAFC] disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
        {...props}
      />
    );
  }
);
FormTextarea.displayName = 'FormTextarea';

export interface FormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  icon?: LucideIcon;
  badge?: string;
  error?: string;
  loading?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  onSubmit: (e: React.FormEvent) => void;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  children: React.ReactNode;
}

export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  icon: Icon,
  badge,
  error,
  loading = false,
  submitLabel = 'Save Record',
  cancelLabel = 'Cancel',
  onSubmit,
  maxWidth = '2xl',
  children,
}: FormModalProps) {
  const maxWidthClass = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-md',
    lg: 'sm:max-w-lg',
    xl: 'sm:max-w-xl',
    '2xl': 'sm:max-w-2xl',
    '3xl': 'sm:max-w-3xl',
    '4xl': 'sm:max-w-4xl',
  }[maxWidth];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden p-0 bg-white rounded-xl shadow-lg border border-[#E2E8F0]`}>
        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Institutional Header */}
          <DialogHeader className="p-5 pr-12 pb-4 border-b border-[#E2E8F0] bg-[#F8FAFC] shrink-0 text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                {Icon && (
                  <div className="w-9 h-9 rounded-lg bg-[#EAF0FA] border border-[#C7D6EE] text-[#2957A4] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <DialogTitle className="text-base font-semibold text-[#201E1E] tracking-tight break-words">
                      {title}
                    </DialogTitle>
                    {badge && (
                      <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#EAF0FA] text-[#2957A4] border border-[#C7D6EE] shrink-0">
                        {badge}
                      </span>
                    )}
                  </div>
                  {description && (
                    <DialogDescription className="text-xs text-[#475569] mt-0.5 break-words">
                      {description}
                    </DialogDescription>
                  )}
                </div>
              </div>
            </div>
          </DialogHeader>

          {/* Form Body */}
          <div className="p-5 sm:p-6 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
            {error && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECDCA] rounded-lg text-[#B42318] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#B42318]" />
                <span className="font-medium">{error}</span>
              </div>
            )}
            {children}
          </div>

          {/* Institutional Footer */}
          <DialogFooter className="p-4 sm:p-5 border-t border-[#E2E8F0] bg-[#F8FAFC] shrink-0 flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 text-xs font-semibold text-[#201E1E] border-[#E2E8F0] rounded-lg hover:bg-slate-100"
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-9 px-5 text-xs font-semibold bg-[#2957A4] hover:bg-[#1F4482] text-white rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
            >
              {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{loading ? 'Processing...' : submitLabel}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
