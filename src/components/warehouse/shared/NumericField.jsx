import React, { useState, useEffect } from 'react';
import {
  sanitizeDecimalInput,
  isAmbiguousThousandsInput,
  getAmbiguousInterpretations,
  parseFieldNumber,
  roundQty
} from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

/**
 * Input numérico ergonómico de campo:
 * - Acepta coma (,) y punto (.) transparentemente (inputMode="decimal")
 * - Detecta ambigüedad de miles (ej. "1.200" vs "1,2") y pide confirmación inline (ERR-03)
 * - Desactiva rueda del mouse y flechas Up/Down accidentales (ERR-05)
 * - Autoselección al enfocar + tamaño >= 15-16px + tabular-nums + min-h-[44px]
 * - Steppers táctiles opcionales excluidos de Tab (tabIndex={-1})
 */
const NumericField = ({
  value,
  onChange,
  label,
  unit = '',
  hideLabelUnit = false,
  placeholder = '0',
  min = 0,
  max = Infinity,
  step = 1,
  bigStep = 5,
  showSteppers = false,
  disabled = false,
  autoFocus = false,
  submitOnEnter = false,
  onLastFieldSubmit,
  onAmbiguityChange,
  lang = 'es',
  className = ''
}) => {
  const tw = useWarehouseI18n(lang);
  const [rawText, setRawText] = useState(value === null || value === undefined ? '' : String(value));
  const [ambiguousRaw, setAmbiguousRaw] = useState(null);

  useEffect(() => {
    const incoming = value === null || value === undefined ? '' : String(value);
    const parsedLocal = parseFieldNumber(rawText);
    const parsedIncoming = parseFieldNumber(incoming);
    if (incoming === '' && rawText !== '') {
      setRawText('');
      setAmbiguousRaw(null);
      if (onAmbiguityChange) onAmbiguityChange(false);
    } else if (Number.isFinite(parsedIncoming) && parsedIncoming !== parsedLocal) {
      setRawText(incoming);
      setAmbiguousRaw(null);
      if (onAmbiguityChange) onAmbiguityChange(false);
    }
  }, [value]);

  const handleInputChange = (e) => {
    const sanitized = sanitizeDecimalInput(e.target.value);
    setRawText(sanitized);

    if (isAmbiguousThousandsInput(sanitized)) {
      setAmbiguousRaw(sanitized);
      if (onAmbiguityChange) onAmbiguityChange(true);
      return;
    }

    setAmbiguousRaw(null);
    if (onAmbiguityChange) onAmbiguityChange(false);

    if (sanitized === '') {
      onChange('');
      return;
    }
    const parsed = parseFieldNumber(sanitized);
    if (Number.isFinite(parsed)) {
      onChange(parsed);
    }
  };

  const resolveAmbiguity = (chosenNumber) => {
    setRawText(String(chosenNumber));
    setAmbiguousRaw(null);
    if (onAmbiguityChange) onAmbiguityChange(false);
    onChange(chosenNumber);
  };

  const applyDelta = (delta) => {
    if (disabled) return;
    const current = parseFieldNumber(rawText);
    const base = Number.isFinite(current) ? current : 0;
    const next = Math.min(max, Math.max(min, roundQty(base + delta, 3)));
    setRawText(String(next));
    setAmbiguousRaw(null);
    if (onAmbiguityChange) onAmbiguityChange(false);
    onChange(next);
  };

  const handleKeyDown = (e) => {
    // ERR-05: Evitar incrementos involuntarios con flechas en inputs numéricos
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      return;
    }
    if (ambiguousRaw && e.key === 'Enter') {
      e.preventDefault();
      return;
    }
    handleKeyDownEnterNext(e, { onLastFieldSubmit });
  };

  const interp = ambiguousRaw ? getAmbiguousInterpretations(ambiguousRaw) : null;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 leading-tight whitespace-nowrap truncate">
          {label}
          {unit && !hideLabelUnit && <span className="ml-1.5 text-halliburton-red font-black">({unit})</span>}
        </label>
      )}

      <div className="flex items-center gap-1.5">
        {showSteppers && (
          <>
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => applyDelta(-bigStep)}
              className="min-h-[44px] px-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-slate-700 active:scale-95 disabled:opacity-40"
            >
              -{bigStep}
            </button>
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => applyDelta(-step)}
              className="min-h-[44px] px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-black text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-slate-700 active:scale-95 disabled:opacity-40"
            >
              -{step}
            </button>
          </>
        )}

        <div className="relative flex-1">
          <input
            type="text"
            inputMode="decimal"
            value={rawText}
            disabled={disabled}
            autoFocus={autoFocus}
            placeholder={placeholder}
            data-submit-on-enter={submitOnEnter ? 'true' : undefined}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            onWheel={(e) => e.currentTarget.blur()}
            onFocus={(e) => e.currentTarget.select()}
            className={`w-full min-h-[44px] input-style text-base font-bold tabular-nums text-center ${
              unit ? 'pr-12' : ''
            } ${ambiguousRaw ? 'border-amber-500 ring-2 ring-amber-400/40' : ''}`}
          />
          {unit && (
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black uppercase text-zinc-400 dark:text-slate-500">
              {unit}
            </span>
          )}
        </div>

        {showSteppers && (
          <>
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => applyDelta(step)}
              className="min-h-[44px] px-3 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm font-black text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-slate-700 active:scale-95 disabled:opacity-40"
            >
              +{step}
            </button>
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => applyDelta(bigStep)}
              className="min-h-[44px] px-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-slate-700 active:scale-95 disabled:opacity-40"
            >
              +{bigStep}
            </button>
          </>
        )}
      </div>

      {ambiguousRaw && interp && (
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-400 text-xs space-y-2">
          <p className="font-bold text-amber-800 dark:text-amber-300">
            {tw('ambiguousThousandsPrompt', {
              thousands: interp.asThousands.toLocaleString('es-AR'),
              decimal: String(interp.asDecimal).replace('.', ',')
            })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => resolveAmbiguity(interp.asThousands)}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase tracking-wider"
            >
              {tw('useThousandsBtn', { val: interp.asThousands.toLocaleString('es-AR') })}
            </button>
            <button
              type="button"
              onClick={() => resolveAmbiguity(interp.asDecimal)}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-400 text-amber-800 dark:text-amber-200 font-black uppercase tracking-wider"
            >
              {tw('useDecimalBtn', { val: String(interp.asDecimal).replace('.', ',') })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NumericField;
