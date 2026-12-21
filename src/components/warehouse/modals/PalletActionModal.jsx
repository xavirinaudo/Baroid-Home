import React, { useState, useMemo, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { formatQty, roundQty } from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

/**
 * Modal de Movimiento de Pallet con corrección cognitiva (ERR-04, ERR-08, ERR-11, ERR-16):
 * - Pestaña 1 (Default): Registrar Consumo (−) en rojo Baroid.
 * - Pestaña 2: Conteo Físico / Fijar Restante (=) en azul.
 * - Pestaña 3: Merma / Rotura / Vaciar a 0 con motivo obligatorio.
 * - Barra visual en vivo: Antes -> Cambio -> Después.
 */
const PalletActionModal = ({
  isOpen,
  onClose,
  onConfirm,
  onOpenTransfer,
  warehouse,
  pallet,
  canEdit = true,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [actionTab, setActionTab] = useState('consume'); // 'consume' | 'recount' | 'loss'
  const [inputMode, setInputMode] = useState('packages'); // 'packages' | 'direct'
  const [packagesInput, setPackagesInput] = useState(1);
  const [directInput, setDirectInput] = useState(0);
  const [wellRef, setWellRef] = useState('');
  const [reasonCode, setReasonCode] = useState('CONSUMO_RECETA');
  const [notes, setNotes] = useState('');
  const [hasAmbiguity, setHasAmbiguity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  const currentQty = Number(pallet?.qty ?? pallet?.quantity ?? 0);
  const unitWeight = Number(pallet?.unit_weight ?? pallet?.unitWeight ?? 25) || 25;
  const unit = pallet?.unit || 'KG';
  const currentPackages = unitWeight > 0 ? roundQty(currentQty / unitWeight, 2) : 0;

  useEffect(() => {
    if (!isOpen || !pallet) return;
    setActionTab('consume');
    setInputMode(unitWeight > 1 && currentQty >= unitWeight ? 'packages' : 'direct');
    setPackagesInput(1);
    setDirectInput(Math.min(currentQty, unitWeight));
    setWellRef('');
    setReasonCode('CONSUMO_RECETA');
    setNotes('');
    setErrorMsg('');
    setHasAmbiguity(false);
  }, [isOpen, pallet?.id]);

  const preview = useMemo(() => {
    if (actionTab === 'loss') {
      return { before: currentQty, delta: -currentQty, after: 0 };
    }
    const enteredVal =
      inputMode === 'packages'
        ? roundQty((Number(packagesInput) || 0) * unitWeight, 2)
        : roundQty(Number(directInput) || 0, 2);

    if (actionTab === 'consume') {
      const after = roundQty(currentQty - enteredVal, 2);
      return { before: currentQty, delta: -enteredVal, after };
    }
    // recount (=)
    const after = Math.max(0, enteredVal);
    return { before: currentQty, delta: roundQty(after - currentQty, 2), after };
  }, [actionTab, inputMode, packagesInput, directInput, currentQty, unitWeight]);

  // ERR-16: Detección de residuo fantasma (< 0.5 kg/L o < 5% de un envase)
  const isDustRemnant =
    preview.after > 0 && (preview.after < 0.5 || (unitWeight >= 10 && preview.after < unitWeight * 0.05));

  const isNegative = preview.after < 0;

  if (!isOpen || !pallet) return null;

  const executeConfirm = async (forceZero = false) => {
    setErrorMsg('');
    if (hasAmbiguity) {
      setErrorMsg(lang === 'es' ? 'Resolvé la confirmación decimal/miles antes de guardar.' : 'Resolve thousands/decimal ambiguity first.');
      return;
    }

    const finalAfter = forceZero ? 0 : preview.after;
    const finalDelta = roundQty(finalAfter - currentQty, 2);

    if (finalAfter < 0) {
      setErrorMsg(lang === 'es' ? 'No podés consumir más que el stock disponible en este pallet.' : 'Cannot consume more than available pallet stock.');
      return;
    }
    if (actionTab === 'consume' && Math.abs(finalDelta) <= 0) {
      setErrorMsg(lang === 'es' ? 'Ingresá una cantidad consumida mayor a 0.' : 'Enter a consumed quantity greater than 0.');
      return;
    }
    if (actionTab === 'loss' && !notes.trim()) {
      setErrorMsg(lang === 'es' ? 'Ingresá el motivo de merma/vaciado para la auditoría.' : 'Enter a mandatory reason for audit trail.');
      return;
    }

    setBusy(true);
    try {
      let opType = 'CONSUMPTION';
      const payload = {
        pallet_id: pallet.id,
        expected_product_id: pallet.product_id,
        expected_lot_id: pallet.chemical_lot_id,
        well_name: wellRef.trim(),
        reason_code: reasonCode,
        notes: notes.trim(),
        validation_flags: {
          input_mode: inputMode,
          residual_rounding: forceZero
        }
      };

      if (actionTab === 'loss') {
        opType = reasonCode === 'VACIAR_CONSUMO' ? 'DEPLETE' : 'LOSS_DAMAGE';
        payload.new_qty = 0;
      } else if (actionTab === 'consume') {
        opType = 'CONSUMPTION';
        payload.consume_qty = Math.abs(finalDelta);
      } else {
        opType = 'RECONCILIATION_ADJ';
        payload.new_qty = finalAfter;
      }

      await onConfirm({
        opType,
        expectedRowVersion: pallet.row_version ?? null,
        payload
      });
      onClose();
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    executeConfirm(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-lg bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[92vh] flex flex-col"
      >
        <div
          className={`h-2 w-full ${
            actionTab === 'consume'
              ? 'bg-halliburton-red'
              : actionTab === 'recount'
                ? 'bg-blue-600'
                : 'bg-amber-500'
          }`}
        />

        {/* Header with Warehouse Banner (ERR-07) */}
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-zinc-900 dark:bg-slate-800 text-white text-[11px] font-mono font-black">
                {pallet.col_label || pallet.col}{pallet.row_label || pallet.row}
              </span>
              <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white leading-tight">
                {pallet.product_name || pallet.product}
              </h3>
            </div>
            <p className="text-xs font-bold text-zinc-500 dark:text-slate-400 mt-0.5">
              {warehouse?.name} &bull; Lote:{' '}
              <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                {pallet.lot_number || pallet.lot}
              </span>{' '}
              &bull; Stock: <span className="font-mono font-black text-zinc-900 dark:text-white">{formatQty(currentQty, lang)} {unit}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Action Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setActionTab('consume'); setReasonCode('CONSUMO_RECETA'); }}
              className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                actionTab === 'consume' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {tw('consumeTab')}
            </button>
            <button
              type="button"
              onClick={() => { setActionTab('recount'); setReasonCode('CONTEO_FISICO'); setDirectInput(currentQty); setPackagesInput(currentPackages); }}
              className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                actionTab === 'recount' ? 'bg-blue-600 text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {tw('recountTab')}
            </button>
            <button
              type="button"
              onClick={() => { setActionTab('loss'); setReasonCode('BROKEN_BAG'); }}
              className={`py-2 px-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
                actionTab === 'loss' ? 'bg-amber-500 text-slate-950 shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {tw('lossTab')}
            </button>
          </div>

          {actionTab !== 'loss' && (
            <>
              {/* Packages vs Direct Mode */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('packages')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase ${
                      inputMode === 'packages' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {tw('byPackagesMode')} ({unitWeight} {unit})
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('direct')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase ${
                      inputMode === 'direct' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {tw('directMode')} ({unit})
                  </button>
                </div>

                {actionTab === 'consume' && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      if (inputMode === 'packages') setPackagesInput(currentPackages);
                      else setDirectInput(currentQty);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-halliburton-red text-[11px] font-black uppercase"
                  >
                    100%
                  </button>
                )}
              </div>

              {inputMode === 'packages' ? (
                <NumericField
                  autoFocus
                  label={actionTab === 'consume' ? tw('consumeQtyLabel') : tw('remainingQtyLabel')}
                  unit={lang === 'es' ? 'env.' : 'pkg'}
                  value={packagesInput}
                  onChange={setPackagesInput}
                  showSteppers
                  step={1}
                  bigStep={5}
                  lang={lang}
                  onAmbiguityChange={setHasAmbiguity}
                />
              ) : (
                <NumericField
                  autoFocus
                  label={actionTab === 'consume' ? tw('consumeQtyLabel') : tw('remainingQtyLabel')}
                  unit={unit}
                  value={directInput}
                  onChange={setDirectInput}
                  showSteppers
                  step={unitWeight}
                  bigStep={unitWeight * 5}
                  lang={lang}
                  onAmbiguityChange={setHasAmbiguity}
                />
              )}
            </>
          )}

          {/* Before -> Change -> After Bar */}
          <div className="grid grid-cols-3 gap-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 text-center">
            <div>
              <span className="text-[10px] font-black uppercase text-zinc-400 block">{tw('beforeLabel')}</span>
              <span className="text-base font-black tabular-nums text-zinc-800 dark:text-slate-200">
                {formatQty(preview.before, lang)} {unit}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-zinc-400 block">{tw('changeLabel')}</span>
              <span
                className={`text-base font-black tabular-nums ${
                  preview.delta < 0
                    ? 'text-halliburton-red'
                    : preview.delta > 0
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-zinc-500'
                }`}
              >
                {preview.delta > 0 ? '+' : ''}{formatQty(preview.delta, lang)} {unit}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-zinc-400 block">{tw('afterLabel')}</span>
              <span
                className={`text-base font-black tabular-nums ${
                  isNegative ? 'text-red-600' : preview.after === 0 ? 'text-amber-600' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatQty(preview.after, lang)} {unit}
              </span>
            </div>
          </div>

          {isDustRemnant && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-800 dark:text-amber-200">
                {tw('dustRemnantWarn', { qty: formatQty(preview.after, lang), unit })}
              </span>
              <button
                type="button"
                onClick={() => executeConfirm(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
              >
                {tw('roundToZeroBtn')}
              </button>
            </div>
          )}

          {/* Well / Reason / Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('wellRefLabel')}
              </label>
              <input
                type="text"
                value={wellRef}
                onChange={(e) => setWellRef(e.target.value)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[44px] input-style text-sm font-bold"
                placeholder="Ej: LCav-215(h) / HASA 14"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('reasonLabel')}
              </label>
              <select
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[44px] input-style text-xs font-black uppercase"
              >
                {actionTab === 'consume' && (
                  <>
                    <option value="CONSUMO_RECETA">Consumo Receta / Sistema</option>
                    <option value="PILDORA_BACHE">Píldora / Bache</option>
                    <option value="SALMUERA">Preparación Salmuera</option>
                  </>
                )}
                {actionTab === 'recount' && (
                  <>
                    <option value="CONTEO_FISICO">Conteo Físico / Arqueo</option>
                    <option value="CONCILIACION_WS">Conciliación WellSight</option>
                    <option value="ERROR_CARGA">Corrección de Carga</option>
                  </>
                )}
                {actionTab === 'loss' && (
                  <>
                    <option value="BROKEN_BAG">Rotura de Envase / Merma</option>
                    <option value="SPILL_HSE">Derrame (Reportar HSE)</option>
                    <option value="EXPIRED_DISPOSAL">Vencido / Disposición</option>
                    <option value="VACIAR_CONSUMO">Consumo Total (Vaciar a 0)</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
              {tw('notesLabel')}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onKeyDown={(e) => handleKeyDownEnterNext(e, { onLastFieldSubmit: handleSubmit })}
              data-submit-on-enter="true"
              className="w-full min-h-[44px] input-style text-sm font-semibold"
              placeholder={lang === 'es' ? 'Detalle del tratamiento o ajuste...' : 'Treatment or adjustment notes...'}
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const msg =
                      lang === 'es'
                        ? `¿Vaciar totalmente ${pallet.product_name || pallet.product} (Lote: ${pallet.lot_number || pallet.lot}) a 0?`
                        : `Empty ${pallet.product_name || pallet.product} (Lot: ${pallet.lot_number || pallet.lot}) to 0?`;
                    if (window.confirm(msg)) executeConfirm(true);
                  }}
                  className="min-h-[44px] px-3 rounded-2xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-halliburton-red border border-red-200 dark:border-red-900 text-xs font-black uppercase tracking-wider flex items-center gap-1"
                >
                  <Icon name="trash-2" size={13} />
                  <span>{lang === 'es' ? 'Vaciar a 0' : 'Empty to 0'}</span>
                </button>
              )}
              {canEdit && onOpenTransfer && (
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenTransfer(pallet); }}
                  className="min-h-[44px] px-3 rounded-2xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-black uppercase tracking-wider flex items-center gap-1"
                >
                  <Icon name="truck" size={13} />
                  <span>{tw('transferBtn')}</span>
                </button>
              )}
            </div>

            <div className="flex gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
              >
                {tw('cancelBtn')}
              </button>
              {canEdit && (
                <button
                  type="submit"
                  disabled={busy || isNegative || hasAmbiguity}
                  className="min-h-[44px] px-5 btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg disabled:opacity-40"
                >
                  {busy ? tw('loadingLabel') : tw('confirmMoveBtn')}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PalletActionModal;
