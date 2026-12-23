import React, { useState, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { dispatchTransferCloud } from '../../../services/warehouseApi';
import { formatQty } from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const TransferModal = ({
  isOpen,
  onClose,
  onDispatched,
  sourceWarehouse,
  warehouses = [],
  pallet,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const targetOptions = warehouses.filter((w) => w.id !== sourceWarehouse?.id);
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [qty, setQty] = useState(0);
  const [remitoNumber, setRemitoNumber] = useState('');
  const [carrierInfo, setCarrierInfo] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  useEffect(() => {
    if (!isOpen || !pallet) return;
    setQty(Number(pallet.qty ?? pallet.quantity ?? 0));
    setTargetWarehouseId(targetOptions[0]?.id || '');
    setRemitoNumber('');
    setCarrierInfo('');
    setNotes('');
    setErrorMsg('');
  }, [isOpen, pallet?.id]);

  if (!isOpen || !pallet || !sourceWarehouse) return null;

  const maxQty = Number(pallet.qty ?? pallet.quantity ?? 0);
  const unit = pallet.unit || 'KG';

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    if (!targetWarehouseId) {
      setErrorMsg(lang === 'es' ? 'Seleccioná un almacén destino.' : 'Select a destination warehouse.');
      return;
    }
    if (Number(qty) <= 0 || Number(qty) > maxQty) {
      setErrorMsg(lang === 'es' ? 'La cantidad a transferir excede el stock del pallet.' : 'Transfer quantity exceeds pallet stock.');
      return;
    }

    setBusy(true);
    try {
      const res = await dispatchTransferCloud({
        sourceWarehouseId: sourceWarehouse.id,
        targetWarehouseId,
        remitoNumber,
        carrierInfo,
        notes,
        items: [{ pallet_id: pallet.id, qty: Number(qty) }]
      });
      if (onDispatched) onDispatched(res);
      onClose();
    } catch (err) {
      setErrorMsg(String(err?.message || err).replace(/^[A-Z_]+:\s*/, ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        data-form-container
        className="w-full max-w-md bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in"
      >
        <div className="h-1.5 bg-blue-600 w-full" />
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
                {tw('transferModalTitle')}
              </h3>
              <p className="text-xs font-bold text-zinc-500 dark:text-slate-400">
                {pallet.product_name || pallet.product} &bull; Lote {pallet.lot_number || pallet.lot} ({formatQty(maxQty, lang)} {unit})
              </p>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800">
              <Icon name="x" size={18} />
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {targetOptions.length === 0 ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-xs font-bold text-amber-800 dark:text-amber-200">
              {lang === 'es'
                ? 'Necesitás tener al menos 2 almacenes autorizados para despachar transferencias en tránsito.'
                : 'You need at least 2 authorized warehouses to dispatch in-transit transfers.'}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  {tw('targetWarehouseLabel')}
                </label>
                <select
                  value={targetWarehouseId}
                  onChange={(e) => setTargetWarehouseId(e.target.value)}
                  onKeyDown={handleKeyDownEnterNext}
                  className="w-full min-h-[44px] input-style text-sm font-bold"
                >
                  {targetOptions.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </select>
              </div>

              <NumericField
                label={tw('transferQtyLabel')}
                unit={unit}
                value={qty}
                onChange={setQty}
                max={maxQty}
                showSteppers
                step={Number(pallet.unit_weight || 25)}
                bigStep={Number(pallet.unit_weight || 25) * 5}
                lang={lang}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('remitoLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={remitoNumber}
                    onChange={(e) => setRemitoNumber(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-sm font-mono font-bold"
                    placeholder="REM-00521"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    {tw('carrierLabel')}
                  </label>
                  <input
                    type="text"
                    value={carrierInfo}
                    onChange={(e) => setCarrierInfo(e.target.value)}
                    onKeyDown={handleKeyDownEnterNext}
                    className="w-full min-h-[44px] input-style text-sm font-semibold"
                    placeholder={lang === 'en' ? 'Manifest / Truck' : 'PAS / Camión'}
                  />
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
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase text-zinc-700 dark:text-slate-300"
                >
                  {tw('cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg disabled:opacity-40"
                >
                  {busy ? tw('loadingLabel') : tw('confirmDispatchBtn')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default TransferModal;
