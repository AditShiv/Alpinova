import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ChevronDown, X } from 'lucide-react';
import { TV_SELECT_OPEN_EVENT, TvSelectOpenDetail } from '../lib/tvRemoteNavigation';

interface SelectOptionItem {
  value: string;
  label: string;
  disabled: boolean;
}

interface ActivePickerState {
  selectEl: HTMLSelectElement;
  title: string;
  options: SelectOptionItem[];
  currentValue: string;
  openedAt: number;
}

function resolveSelectLabel(selectEl: HTMLSelectElement): string {
  const aria = selectEl.getAttribute('aria-label')?.trim();
  if (aria) return aria;

  if (selectEl.id) {
    const byFor = document.querySelector(`label[for="${CSS.escape(selectEl.id)}"]`);
    const text = byFor?.textContent?.trim();
    if (text) return text;
  }

  const parentLabel = selectEl.closest('div')?.querySelector('label')?.textContent?.trim();
  if (parentLabel) return parentLabel;

  return 'Choose an Option';
}

export const TvSelectPickerOverlay: React.FC<{ enabled: boolean }> = ({ enabled }) => {
  const [picker, setPicker] = useState<ActivePickerState | null>(null);
  const restoreTargetRef = useRef<HTMLSelectElement | null>(null);

  useEffect(() => {
    if (!enabled) {
      setPicker(null);
      return;
    }

    const onOpenSelect = (e: Event) => {
      const detail = (e as CustomEvent<TvSelectOpenDetail>).detail;
      const selectEl = detail?.selectEl;
      if (!selectEl || !selectEl.isConnected || selectEl.disabled) return;

      const options: SelectOptionItem[] = Array.from(selectEl.options).map((opt) => ({
        value: opt.value,
        label: (opt.textContent || opt.label || opt.value).trim(),
        disabled: opt.disabled,
      }));

      if (options.length === 0) return;

      restoreTargetRef.current = selectEl;
      setPicker({
        selectEl,
        title: resolveSelectLabel(selectEl),
        options,
        currentValue: selectEl.value,
        openedAt: performance.now(),
      });
    };

    window.addEventListener(TV_SELECT_OPEN_EVENT, onOpenSelect);
    return () => {
      window.removeEventListener(TV_SELECT_OPEN_EVENT, onOpenSelect);
    };
  }, [enabled]);

  function closePicker() {
    const target = restoreTargetRef.current;
    setPicker(null);
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
      });
    }
  }

  function handleChooseOption(value: string, viaPointer: boolean) {
    if (!picker) return;
    if (viaPointer && performance.now() - picker.openedAt < 160) {
      return;
    }
    const { selectEl } = picker;
    if (selectEl && selectEl.isConnected) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(selectEl, value);
      } else {
        selectEl.value = value;
      }
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    closePicker();
  }

  if (!enabled || !picker || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={picker.title}
      className="fixed inset-0 z-[80] bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && performance.now() - picker.openedAt >= 180) {
          closePicker();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[84vh] bg-white border border-slate-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-900">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <ChevronDown className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {picker.title}
              </h2>
              <p className="text-xs text-slate-500">
                Use D-Pad Up / Down to highlight · Press OK / Enter to choose
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tv-back="true"
            onClick={closePicker}
            className="inline-flex items-center gap-1.5 px-4 min-h-[46px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold shrink-0"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-2.5">
          {picker.options.map((opt) => {
            const isSelected = opt.value === picker.currentValue;
            return (
              <button
                key={`${opt.value}-${opt.label}`}
                type="button"
                disabled={opt.disabled}
                data-tv-autofocus={isSelected ? 'true' : undefined}
                onClick={(e) => handleChooseOption(opt.value, e.detail > 0)}
                className={`w-full min-h-[54px] px-5 py-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors disabled:opacity-40 ${
                  isSelected
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                    : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800 font-semibold'
                }`}
              >
                <span className="text-base truncate">{opt.label}</span>
                {isSelected && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};
