import React, { useState, useMemo, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { formatQty, roundQty } from '../../../utils/decimalUtils';
import { useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const getPackageKindLabel = (unit, unitWeight, lang) => {
  const w = Number(unitWeight) || 0;
  if (unit === 'LT') {
    if (w >= 900) return 'IBC';
    if (w >= 100) return lang === 'es' ? 'Tambores' : 'Drums';
    return lang === 'es' ? 'Baldes' : 'Pails';
  }
  if (w >= 500) return lang === 'es' ? 'Bolsones' : 'Big Bags';
  return lang === 'es' ? 'Bolsas' : 'Bags';
};

/**
 * Modal simple y rápido al hacer doble clic en un pallet:
 * - Predeterminado: "Cantidad que queda (=)" (primera pestaña). También permite "Consumo (−)".
 * - Cargar en Bolsas/Bolsones/Tambores/IBC/Baldes (con empaquetado editable) o directo en KG/LT.
 * - Casillas perfectamente alineadas en altura y ubicación.
 * - Sin envío entre almacenes por el momento.
 */
const PalletActionModal = ({
  isOpen,
  onClose,
  onConfirm,
  pallet,
  livePallet = null,
  palletRemoved = false,
  canEdit = true,
  editingBy = null,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [actionTab, setActionTab] = useState('recount'); // 'recount' (predeterminado) | 'consume'
  const [inputMode, setInputMode] = useState('packages'); // 'packages' | 'direct'
  const [unitWeight, setUnitWeight] = useState(25);
  const [packagesInput, setPackagesInput] = useState('');
  const [directInput, setDirectInput] = useState('');
  const [hasAmbiguity, setHasAmbiguity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activePalletSnap, setActivePalletSnap] = useState(pallet);

  useEscapeStack(isOpen, onClose, 35);

  const effectivePallet = activePalletSnap || pallet;
  const hasRemoteUpdate = Boolean(
    livePallet &&
      effectivePallet &&
      livePallet.id === effectivePallet.id &&
      livePallet.row_version != null &&
      effectivePallet.row_version != null &&
      Number(livePallet.row_version) !== Number(effectivePallet.row_version)
  );

  const currentQty = Number(effectivePallet?.qty ?? effectivePallet?.quantity ?? 0);
  const defaultUw = Number(effectivePallet?.unit_weight ?? effectivePallet?.unitWeight ?? 25) || 25;
  const unit = effectivePallet?.unit || 'KG';
  const isLiquid = unit === 'LT';
  const isIbc = isLiquid && (defaultUw >= 900 || defaultUw <= 1);
  const pkgLabel = getPackageKindLabel(unit, unitWeight, lang);
  const currentPackages = unitWeight > 0 ? roundQty(currentQty / unitWeight, 2) : 0;

  useEffect(() => {
    if (!isOpen || !pallet) return;
    setActivePalletSnap(pallet);
    const initUw = Number(pallet?.unit_weight ?? pallet?.unitWeight ?? 25) || 25;
    const initQty = Number(pallet?.qty ?? pallet?.quantity ?? 0);
    const initLiq = (pallet?.unit || 'KG') === 'LT';
    setActionTab('recount');
    setUnitWeight(initUw);
    // Líquidos siempre abren en Litros (LT) directos; IBC no permite carga por envase para evitar confusión (ej. 500 IBC vs 500 LT)
    setInputMode(initLiq ? 'direct' : (initUw > 1 && initQty >= initUw ? 'packages' : 'direct'));
    setPackagesInput('');
    setDirectInput('');
    setErrorMsg('');
    setHasAmbiguity(false);
  }, [isOpen, pallet?.id]);

  const preview = useMemo(() => {
    const rawStr = inputMode === 'packages' ? packagesInput : directInput;
    const rawNum = Number(rawStr);
    const hasVal = rawStr !== '' && Number.isFinite(rawNum);
    const enteredVal = hasVal
      ? inputMode === 'packages'
        ? roundQty(rawNum * (Number(unitWeight) || defaultUw), 2)
        : roundQty(rawNum, 2)
      : 0;

    if (actionTab === 'consume') {
      const after = roundQty(currentQty - enteredVal, 2);
      const delta = enteredVal === 0 ? 0 : -enteredVal;
      return { before: currentQty, delta, after, hasVal };
    }
    if (!hasVal) return { before: currentQty, delta: 0, after: currentQty, hasVal: false };
    const after = Math.max(0, enteredVal);
    const diff = roundQty(after - currentQty, 2);
    return { before: currentQty, delta: diff === 0 ? 0 : diff, after, hasVal: true };
  }, [actionTab, inputMode, packagesInput, directInput, currentQty, unitWeight, defaultUw]);

  const isNegative = preview.after < 0;

  // Protección "Dedo Gordo" al cargar cantidad que queda (ej. tipear 300 bolsas en vez de 30)
  const fatFingerWarn = useMemo(() => {
    if (actionTab !== 'recount' || !preview.hasVal || preview.after <= 0) return null;
    const baseRef = Math.max(currentQty, Number(pallet?.nominal_qty || 0), defaultUw * 10);
    if (baseRef > 0 && preview.after >= baseRef * 2.5) {
      const rawNum = Number(inputMode === 'packages' ? packagesInput : directInput);
      const div10 = Number.isFinite(rawNum) ? roundQty(rawNum / 10, 2) : 0;
      const canSuggest = div10 > 0 && (inputMode === 'packages' ? div10 * unitWeight : div10) <= baseRef * 1.5;
      return { div10, canSuggest };
    }
    return null;
  }, [actionTab, preview, currentQty, pallet?.nominal_qty, defaultUw, inputMode, packagesInput, directInput, unitWeight]);

  if (!isOpen || !pallet) return null;

  const executeConfirm = async (forceZero = false) => {
    setErrorMsg('');
    if (hasAmbiguity) {
      setErrorMsg(lang === 'es' ? 'Confirmá si el número ingresado es miles o decimal.' : 'Resolve thousands/decimal ambiguity first.');
      return;
    }

    const finalAfter = forceZero ? 0 : preview.after;
    const finalDelta = roundQty(finalAfter - currentQty, 2);

    if (finalAfter < 0) {
      setErrorMsg(lang === 'es' ? 'No podés consumir más que el stock disponible.' : 'Cannot consume more than available stock.');
      return;
    }
    if (!forceZero && !preview.hasVal) {
      setErrorMsg(lang === 'es' ? 'Ingresá una cantidad para actualizar.' : 'Enter a quantity to update.');
      return;
    }

    setBusy(true);
    try {
      let opType = 'RECONCILIATION_ADJ';
      const payload = {
        pallet_id: pallet.id,
        expected_product_id: pallet.product_id,
        expected_lot_id: pallet.chemical_lot_id,
        unit_weight: Number(unitWeight) || defaultUw,
        reason_code: forceZero ? 'VACIAR_CONSUMO' : actionTab === 'consume' ? 'CONSUMO_RECETA' : 'CONTEO_FISICO'
      };

      if (forceZero) {
        opType = 'DEPLETE';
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
        expectedRowVersion: effectivePallet?.row_version ?? null,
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

  const perUnitLabel =
    unit === 'LT'
      ? (lang === 'es' ? 'LT por envase' : 'LT per unit')
      : (lang === 'es' ? 'KG por envase' : 'KG per unit');

  const pkgInputLabel =
    actionTab === 'recount'
      ? (lang === 'es' ? `Quedan (${pkgLabel})` : `Left (${pkgLabel})`)
      : (lang === 'es' ? `Consumo (${pkgLabel})` : `Consume (${pkgLabel})`);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-md bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in"
      >
        <div className={`h-2 w-full ${actionTab === 'recount' ? 'bg-halliburton-red' : 'bg-zinc-900 dark:bg-slate-600'}`} />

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
              {lang === 'es' ? 'Lote:' : 'Lot:'}{' '}
              <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                {pallet.lot_number || pallet.lot}
              </span>{' '}
              &bull; Stock:{' '}
              <span className="font-mono font-black text-zinc-900 dark:text-white">
                {formatQty(currentQty, lang)} {unit}
              </span>
              {!isIbc && (
                <span className="text-zinc-400">
                  {' '}({currentPackages} {pkgLabel.toLowerCase()})
                </span>
              )}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {palletRemoved && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-700 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <Icon name="alert-triangle" size={16} className="shrink-0" />
              <span>{tw('conflictPalletGoneBanner')}</span>
            </div>
          )}

          {!palletRemoved && hasRemoteUpdate && livePallet && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>
                {tw('conflictLiveUpdatedBanner', {
                  qty: formatQty(Number(livePallet.qty || 0), lang),
                  unit: livePallet.unit || unit
                })}
              </span>
              <button
                type="button"
                onClick={() => {
                  setActivePalletSnap(livePallet);
                  setUnitWeight(Number(livePallet.unit_weight || defaultUw) || 25);
                  setPackagesInput('');
                  setDirectInput('');
                  setErrorMsg('');
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
              >
                {tw('refreshModalBtn')}
              </button>
            </div>
          )}

          {editingBy && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-full text-[10px] font-black text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: editingBy.color || '#0284C7' }}
              >
                {editingBy.initials}
              </span>
              <span>
                {lang === 'en'
                  ? `${editingBy.name} is currently editing this slot. Coordinate to avoid overwriting changes.`
                  : `${editingBy.name} está editando esta celda en este momento. Coordiná para no pisar cambios.`}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* 2 Pestañas claras: Cantidad que queda (=) PREDETERMINADA primero, Consumo (−) segundo */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setActionTab('recount'); setPackagesInput(''); setDirectInput(''); }}
              className={`py-2.5 px-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                actionTab === 'recount' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {lang === 'es' ? 'Cantidad que queda (=)' : 'Remaining Qty (=)'}
            </button>
            <button
              type="button"
              onClick={() => { setActionTab('consume'); setPackagesInput(''); setDirectInput(''); }}
              className={`py-2.5 px-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                actionTab === 'consume' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              {lang === 'es' ? 'Consumo (−)' : 'Consume (−)'}
            </button>
          </div>

          {/* Unidad adaptada al material: IBC es exclusivamente LT directos; otros líquidos muestran LT primero; sólidos Bolsas/KG */}
          {!isIbc && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
              {isLiquid ? (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('direct')}
                    className={`py-1.5 rounded-lg text-xs font-black uppercase ${
                      inputMode === 'direct' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {unit}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('packages')}
                    className={`py-1.5 rounded-lg text-xs font-black uppercase ${
                      inputMode === 'packages' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {pkgLabel}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('packages')}
                    className={`py-1.5 rounded-lg text-xs font-black uppercase ${
                      inputMode === 'packages' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {pkgLabel}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setInputMode('direct')}
                    className={`py-1.5 rounded-lg text-xs font-black uppercase ${
                      inputMode === 'direct' ? 'bg-white dark:bg-slate-700 text-zinc-900 dark:text-white shadow-sm' : 'text-zinc-500'
                    }`}
                  >
                    {unit}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Casillas perfectamente alineadas */}
          {!isIbc && inputMode === 'packages' ? (
            <div className="grid grid-cols-2 gap-3 items-end">
              <NumericField
                autoFocus
                label={pkgInputLabel}
                placeholder={actionTab === 'recount' ? String(currentPackages) : '0'}
                value={packagesInput}
                onChange={setPackagesInput}
                submitOnEnter
                onLastFieldSubmit={handleSubmit}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
              <NumericField
                label={perUnitLabel}
                unit={unit}
                hideLabelUnit
                value={unitWeight}
                onChange={setUnitWeight}
                submitOnEnter
                onLastFieldSubmit={handleSubmit}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
            </div>
          ) : (
            <NumericField
              autoFocus
              label={actionTab === 'recount' ? tw('remainingQtyLabel') : tw('consumeQtyLabel')}
              placeholder={actionTab === 'recount' ? String(currentQty) : '0'}
              unit={unit}
              hideLabelUnit
              value={directInput}
              onChange={setDirectInput}
              submitOnEnter
              onLastFieldSubmit={handleSubmit}
              lang={lang}
              onAmbiguityChange={setHasAmbiguity}
            />
          )}

          {/* Barra Antes -> Cambio -> Después */}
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

          {fatFingerWarn && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-800 dark:text-amber-200">
                {lang === 'es'
                  ? `⚠ Supera ampliamente el stock actual (${formatQty(currentQty, lang)} ${unit}). ¿Un cero de más?`
                  : `⚠ Far exceeds current stock (${formatQty(currentQty, lang)} ${unit}). Extra zero?`}
              </span>
              {fatFingerWarn.canSuggest && (
                <button
                  type="button"
                  onClick={() => {
                    if (inputMode === 'packages') setPackagesInput(fatFingerWarn.div10);
                    else setDirectInput(fatFingerWarn.div10);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
                >
                  {lang === 'es' ? `Usar ${fatFingerWarn.div10}` : `Use ${fatFingerWarn.div10}`}
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                onClick={() => executeConfirm(true)}
                className="min-h-[44px] px-3.5 rounded-2xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-halliburton-red border border-red-200 dark:border-red-900 text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
              >
                <Icon name="trash-2" size={13} />
                <span>{lang === 'es' ? 'Vaciar a 0' : 'Empty to 0'}</span>
              </button>
            )}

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
                  disabled={busy || isNegative || hasAmbiguity || palletRemoved}
                  className="min-h-[44px] px-5 btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg disabled:opacity-40"
                >
                  {busy ? tw('loadingLabel') : tw('saveBtn')}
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
