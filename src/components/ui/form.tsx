'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useI18n, type MessageKey } from '@/lib/i18n';
import { Button, cx } from './basics';
import { Dialog, toastError } from './feedback';

export type Values = Record<string, string | number | boolean | string[] | null>;
export interface Option { value: string; label: string }

interface FieldBase { name: string; label: string; hint?: string; required?: boolean; half?: boolean; disabled?: boolean; show?: (v: Values) => boolean }
export type FieldDef = FieldBase & (
  | { type: 'text' | 'email' | 'tel' | 'date' | 'textarea' }
  | { type: 'number'; min?: number; max?: number; step?: number }
  | { type: 'select'; options: Option[] | ((v: Values) => Option[]); empty?: string }
  | { type: 'multi'; options: Option[] | ((v: Values) => Option[]) }
  | { type: 'checkbox' }
);

export function Field({ label, error, hint, required, children, id, group }: { label: string; error?: string; hint?: string; required?: boolean; children: ReactNode; id: string; group?: boolean }) {
  const { t } = useI18n();
  const text = <>{label}{!required && !group && <span className="font-normal text-muted"> ({t('optional')})</span>}</>;
  return (
    <div role={group ? 'group' : undefined} aria-labelledby={group ? `${id}-label` : undefined}>
      {group ? <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium">{label}</span>
        : <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{text}</label>}
      {children}
      {error ? <p id={`${id}-error`} className="mt-1 text-sm text-bad">{error}</p> : hint ? <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

const resolve = (o: Option[] | ((v: Values) => Option[]), v: Values) => (typeof o === 'function' ? o(v) : o);

interface FormProps {
  title: string;
  submit: string;
  fields: FieldDef[];
  initial: Values;
  /** Extra checks: field name to message. */
  validate?: (v: Values) => Record<string, MessageKey | undefined>;
  /** Lets one field change others, for example clearing the project when the company changes. */
  onChange?: (v: Values, changed: string) => Values;
  onSubmit: (v: Values) => Promise<unknown>;
  onClose: () => void;
  wide?: boolean;
  children?: ReactNode;
  extraActions?: (v: Values) => ReactNode;
}

export function FormDialog({ title, submit, fields, initial, validate, onChange, onSubmit, onClose, wide, children, extraActions }: FormProps) {
  const { t } = useI18n();
  const base = useId();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, MessageKey | undefined>>({});
  const [busy, setBusy] = useState(false);

  const change = (name: string, value: Values[string]) => {
    const next = { ...values, [name]: value };
    setValues(onChange ? onChange(next, name) : next);
    setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const visible = fields.filter((f) => !f.show || f.show(values));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const found: Record<string, MessageKey | undefined> = {};
    for (const f of visible) {
      const v = values[f.name];
      if (f.required && (v === '' || v === null || v === undefined || (typeof v === 'string' && !v.trim()))) found[f.name] = 'error.required';
      else if (f.type === 'number') {
        const n = Number(v);
        if (!Number.isFinite(n)) found[f.name] = 'error.number';
        else if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) found[f.name] = 'error.range';
      } else if (f.type === 'email' && v && !/^\S+@\S+\.\S+$/.test(String(v))) found[f.name] = 'error.email';
    }
    for (const [k, m] of Object.entries(validate?.(values) ?? {})) if (m && !found[k]) found[k] = m;
    const first = visible.find((f) => found[f.name]);
    if (first) {
      setErrors(found);
      document.getElementById(`${base}-${first.name}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => {
        const f = fields.find((x) => x.name === k);
        return [k, f?.type === 'number' ? Number(v) : typeof v === 'string' ? v.trim() : v];
      }));
      await onSubmit(clean);
      onClose();
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose} wide={wide}>
      <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="grid flex-1 grid-cols-1 content-start gap-4 overflow-y-auto px-5 py-5 sm:grid-cols-2">
          {children && <div className="sm:col-span-2">{children}</div>}
          {visible.map((f) => {
            const id = `${base}-${f.name}`;
            const error = errors[f.name] ? t(errors[f.name]!) : undefined;
            const v = values[f.name];
            const shared = {
              id, disabled: f.disabled, 'aria-invalid': !!error, 'aria-required': f.required,
              'aria-describedby': error ? `${id}-error` : f.hint ? `${id}-hint` : undefined, className: 'control',
            };
            return (
              <div key={f.name} className={cx(!f.half && 'sm:col-span-2')}>
                {f.type === 'checkbox' ? (
                  <label className="flex items-start gap-3 py-1">
                    <input type="checkbox" id={id} checked={!!v} disabled={f.disabled} onChange={(e) => change(f.name, e.target.checked)} className="mt-1 size-4 accent-(--brand)" />
                    <span><span className="font-medium">{f.label}</span>{f.hint && <span className="block text-sm text-muted">{f.hint}</span>}</span>
                  </label>
                ) : (
                  <Field id={id} label={f.label} error={error} hint={f.hint} required={f.required} group={f.type === 'multi'}>
                    {f.type === 'textarea' ? <textarea {...shared} rows={3} value={String(v ?? '')} onChange={(e) => change(f.name, e.target.value)} />
                      : f.type === 'select' ? (
                        <select {...shared} value={String(v ?? '')} onChange={(e) => change(f.name, e.target.value || (f.empty !== undefined ? null : ''))}>
                          {f.empty !== undefined && <option value="">{f.empty}</option>}
                          {resolve(f.options, values).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      ) : f.type === 'multi' ? (
                        <div className="flex flex-wrap gap-2">
                          {resolve(f.options, values).map((o) => {
                            const on = (v as string[]).includes(o.value);
                            return (
                              <label key={o.value} className={cx('cursor-pointer rounded-lg border px-3 py-1.5 text-sm transition has-focus-visible:outline-2 has-focus-visible:outline-brand', on ? 'border-brand bg-brand-soft text-good' : 'border-line-strong hover:border-muted')}>
                                <input type="checkbox" className="sr-only" checked={on} disabled={f.disabled} onChange={() => change(f.name, on ? (v as string[]).filter((x) => x !== o.value) : [...(v as string[]), o.value])} />
                                {o.label}
                              </label>
                            );
                          })}
                          {!resolve(f.options, values).length && <span className="text-sm text-muted">{t('nothing_to_choose')}</span>}
                        </div>
                      ) : (
                        <input {...shared} type={f.type} inputMode={f.type === 'number' ? 'decimal' : undefined}
                          {...(f.type === 'number' ? { min: f.min, max: f.max, step: f.step ?? 'any' } : {})}
                          value={String(v ?? '')} onChange={(e) => change(f.name, e.target.value)} />
                      )}
                  </Field>
                )}
              </div>
            );
          })}
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
          {extraActions && <div className="mr-auto">{extraActions(values)}</div>}
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? t('saving') : submit}</Button>
        </footer>
      </form>
    </Dialog>
  );
}
