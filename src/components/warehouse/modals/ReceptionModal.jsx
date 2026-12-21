import React, { useState, useMemo, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { createCustomProductCloud } from '../../../services/warehouseApi';
import {
  normalizeLotCode,
  isInvalidGarbageLot,
  buildTempNoLotCode,
  analyzeLotConflicts
} from '../../../utils/lotUtils';
import { formatQty, roundQty } from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const ReceptionModal = ({
  isOpen,
  onClose,
  onConfirm,
  warehouse,
  sector,
  targetSlot, // { zone, colId, rowId, colLabel, rowLabel }
  catalog = [],
  existingPallets = [],
  onCatalogAdded,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [productId, setProductId] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState('solido');
  const [customUnit, setCustomUnit] = useState('KG');
  const [lotInput, setLotInput] = useState('');
  const [noLegibleLot, setNoLegibleLot] = useState(false);
  const [entryMode, setEntryMode] = useState('packages'); // 'packages' | 'direct'
  const [packageCount, setPackageCount] = useState(50);
  const [unitWeight, setUnitWeight] = useState(25);
  const [directQty, setDirectQty] = useState(1250);
  const [remitoNumber, setRemitoNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [softConfirmChecked, setSoftConfirmChecked] = useState(false);
  const [crossLotConfirmed, setCrossLotConfirmed] = useState(false);
  const [hasAmbiguity, setHasAmbiguity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  const zone = targetSlot?.zone || (sector?.sector_type === 'dual' ? 'solidos' : 'mixto');

  const filteredCatalog = useMemo(() => {
    if (zone === 'solidos') return catalog.filter((c) => (c.product_type || c.type) === 'solido');
    if (zone === 'liquidos') return catalog.filter((c) => (c.product_type || c.type) === 'liquido');
    return catalog;
  }, [catalog, zone]);

  const selectedProduct = useMemo(
    () => catalog.find((c) => c.id === productId) || null,
    [catalog, productId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSoftConfirmChecked(false);
    setCrossLotConfirmed(false);
    setNoLegibleLot(false);
    setLotInput('');
    setRemitoNumber('');
    setExpiryDate('');
    setNotes('');
    setIsCustom(false);
    setCustomType(zone === 'liquidos' ? 'liquido' : 'solido');
    setCustomUnit(zone === 'liquidos' ? 'LT' : 'KG');

    if (filteredCatalog.length > 0) {
      const first = filteredCatalog[0];
      setProductId(first.id);
      const uw = Number(first.unit_weight || first.unitWeight || 25);
      const nom = Number(first.nominal_pallet_qty || first.nominalPallet || uw * 50);
      setUnitWeight(uw);
      setPackageCount(Math.max(1, Math.round(nom / uw)));
      setDirectQty(nom);
    } else {
      setProductId('');
    }
  }, [isOpen, targetSlot?.colId, targetSlot?.rowId, zone]);

  const handleProductChange = (nextId) => {
    setErrorMsg('');
    setSoftConfirmChecked(false);
    setCrossLotConfirmed(false);
    if (nextId === '__CUSTOM__') {
      setIsCustom(true);
      setProductId('');
      setUnitWeight(zone === 'liquidos' ? 208 : 25);
      setPackageCount(zone === 'liquidos' ? 4 : 50);
      return;
    }
    setIsCustom(false);
    setProductId(nextId);
    const prod = catalog.find((c) => c.id === nextId);
    if (prod) {
      const uw = Number(prod.unit_weight || prod.unitWeight || 25);
      const nom = Number(prod.nominal_pallet_qty || prod.nominalPallet || uw * 50);
      setUnitWeight(uw);
      setPackageCount(Math.max(1, Math.round(nom / uw)));
      setDirectQty(nom);
    }
  };

  const totalQty = useMemo(() => {
    if (entryMode === 'packages') {
      return roundQty((Number(packageCount) || 0) * (Number(unitWeight) || 0), 2);
    }
    return roundQty(Number(directQty) || 0, 2);
  }, [entryMode, packageCount, unitWeight, directQty]);

  const activeUnit = isCustom ? customUnit : (selectedProduct?.unit || 'KG');
  const softMax = Number(selectedProduct?.soft_max_pallet_qty || selectedProduct?.softMax || 2000);
  const hardMax = Number(selectedProduct?.hard_max_pallet_qty || selectedProduct?.hardMax || 4500);
  const isOverHard = totalQty > hardMax;
  const isOverSoft = !isOverHard && totalQty > softMax;

  const lotAnalysis = useMemo(() => {
    if (noLegibleLot || !lotInput.trim()) return { similarSameProduct: null, crossProductConflict: null };
    const prodName = isCustom ? customName : selectedProduct?.name;
    return analyzeLotConflicts(lotInput, prodName, existingPallets);
  }, [lotInput, noLegibleLot, isCustom, customName, selectedProduct, existingPallets]);

  if (!isOpen || !targetSlot) return null;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (hasAmbiguity) {
      setErrorMsg(lang === 'es' ? 'Confirmá si el número ingresado es miles o decimal antes de guardar.' : 'Confirm thousands vs decimal interpretation before saving.');
      return;
    }

    if (totalQty <= 0) {
      setErrorMsg(lang === 'es' ? 'La cantidad total debe ser mayor a 0.' : 'Total quantity must be greater than 0.');
      return;
    }

    if (isOverHard) {
      setErrorMsg(tw('hardLimitError', { qty: formatQty(totalQty, lang), unit: activeUnit, hardMax: formatQty(hardMax, lang) }));
      return;
    }

    if (isOverSoft && !softConfirmChecked) {
      setErrorMsg(lang === 'es' ? 'Marcá la casilla de verificación de capacidad excedida.' : 'Check the over-capacity confirmation box.');
      return;
    }

    if (lotAnalysis.crossProductConflict && !crossLotConfirmed) {
      setErrorMsg(lang === 'es' ? 'Confirmá la advertencia de lote compartido con otro producto.' : 'Confirm the cross-product lot collision warning.');
      return;
    }

    let finalLot = '';
    if (noLegibleLot) {
      finalLot = buildTempNoLotCode(warehouse?.code || 'WH');
    } else {
      if (isInvalidGarbageLot(lotInput)) {
        setErrorMsg(
          lang === 'es'
            ? 'Ingresá un N° de Lote real (mín. 3 caracteres válidos) o marcá "Envase sin lote legible".'
            : 'Enter a valid Lot Number (min 3 valid chars) or check "Unreadable lot label".'
        );
        return;
      }
      finalLot = normalizeLotCode(lotInput).displayNorm;
    }

    setBusy(true);
    try {
      let resolvedProduct = selectedProduct;
      if (isCustom) {
        if (!customName.trim()) {
          setErrorMsg(lang === 'es' ? 'Ingresá el nombre del producto personalizado.' : 'Enter the custom product name.');
          setBusy(false);
          return;
        }
        if (zone === 'solidos' && customType === 'liquido') {
          setErrorMsg(tw('hseBlockTooltip'));
          setBusy(false);
          return;
        }
        resolvedProduct = await createCustomProductCloud({
          warehouseId: warehouse.id,
          name: customName.trim(),
          productType: customType,
          unit: customUnit,
          unitWeight: Number(unitWeight) || 25
        });
        if (onCatalogAdded) onCatalogAdded(resolvedProduct);
      }

      if (!resolvedProduct) {
        setErrorMsg(lang === 'es' ? 'Seleccioná un producto químico.' : 'Select a chemical product.');
        setBusy(false);
        return;
      }

      await onConfirm({
        sector_id: sector.id,
        zone,
        col_id: targetSlot.colId,
        row_id: targetSlot.rowId,
        col_label: targetSlot.colLabel,
        row_label: targetSlot.rowLabel,
        product_id: resolvedProduct.id,
        product_name: resolvedProduct.name,
        lot_number: finalLot,
        qty: totalQty,
        nominal_qty: totalQty,
        unit: resolvedProduct.unit || activeUnit,
        unit_weight: Number(unitWeight) || resolvedProduct.unit_weight || 25,
        package_details:
          entryMode === 'packages'
            ? `${packageCount} × ${unitWeight} ${activeUnit}`
            : resolvedProduct.default_package || '',
        remito_number: remitoNumber.trim(),
        expiry_date: expiryDate || null,
        notes: notes.trim(),
        validation_flags: {
          input_mode: entryMode,
          soft_limit_override: isOverSoft,
          cross_product_lot_override: Boolean(lotAnalysis.crossProductConflict),
          temp_no_lot_quarantine: noLegibleLot
        }
      });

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
        className="w-full max-w-lg bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[92vh] flex flex-col"
      >
        <div className="h-1.5 bg-halliburton-red w-full" />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
                {tw('receptionTitle')}
              </h3>
              <span className="px-2.5 py-0.5 rounded-lg bg-halliburton-red text-white text-xs font-mono font-black">
                {targetSlot.colLabel}{targetSlot.rowLabel}
              </span>
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-slate-400 mt-0.5">
              {warehouse?.name} &bull; {sector?.name} ({zone.toUpperCase()})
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
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
              <Icon name="alert-triangle" size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Product Selector */}
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
              {tw('productLabel')}
            </label>
            <select
              autoFocus
              value={isCustom ? '__CUSTOM__' : productId}
              onChange={(e) => handleProductChange(e.target.value)}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full min-h-[46px] input-style text-sm font-bold"
            >
              <option value="">{tw('selectProductPlaceholder')}</option>
              {filteredCatalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.default_package || c.defaultPackage} · {c.unit})
                </option>
              ))}
              {warehouse?.id && <option value="__CUSTOM__">{tw('customProductOption')}</option>}
            </select>
          </div>

          {isCustom && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  onKeyDown={handleKeyDownEnterNext}
                  placeholder={lang === 'es' ? 'Nombre del producto' : 'Product name'}
                  className="w-full min-h-[42px] input-style text-sm font-bold"
                />
              </div>
              <select
                value={customUnit}
                onChange={(e) => {
                  const u = e.target.value;
                  setCustomUnit(u);
                  setCustomType(u === 'LT' ? 'liquido' : 'solido');
                }}
                className="min-h-[42px] input-style text-xs font-black uppercase"
              >
                {zone !== 'liquidos' && <option value="KG">KG (Sólido)</option>}
                {zone !== 'solidos' && <option value="LT">LT (Líquido)</option>}
              </select>
            </div>
          )}

          {/* Lot Number + Levenshtein Poka-Yoke */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                {tw('lotNumberLabel')}
              </label>
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noLegibleLot}
                  onChange={(e) => setNoLegibleLot(e.target.checked)}
                  className="accent-amber-600"
                />
                <span>{tw('noLegibleLotLabel')}</span>
              </label>
            </div>

            {!noLegibleLot && (
              <input
                type="text"
                value={lotInput}
                onChange={(e) => setLotInput(e.target.value.toUpperCase())}
                onBlur={() => setLotInput((prev) => normalizeLotCode(prev).displayNorm)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[46px] input-style text-base font-mono font-black tracking-wider uppercase"
                placeholder={tw('lotPlaceholder')}
              />
            )}

            {lotAnalysis.similarSameProduct && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-800 dark:text-amber-200">
                  {tw('similarLotWarn', {
                    lot: lotAnalysis.similarSameProduct.lot,
                    count: lotAnalysis.similarSameProduct.count
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setLotInput(lotAnalysis.similarSameProduct.lot)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
                >
                  {tw('useExistingLotBtn', { lot: lotAnalysis.similarSameProduct.lot })}
                </button>
              </div>
            )}

            {lotAnalysis.crossProductConflict && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-400 space-y-1.5 text-xs">
                <p className="font-bold text-red-700 dark:text-red-300">
                  {tw('crossProductLotWarn', {
                    lot: lotAnalysis.crossProductConflict.lot,
                    otherProduct: lotAnalysis.crossProductConflict.otherProduct
                  })}
                </p>
                <label className="flex items-center gap-2 font-bold text-red-800 dark:text-red-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={crossLotConfirmed}
                    onChange={(e) => setCrossLotConfirmed(e.target.checked)}
                    className="accent-red-600"
                  />
                  <span>{lang === 'es' ? 'Confirmo que el proveedor usa este mismo lote' : 'Confirm supplier uses this shared lot'}</span>
                </label>
              </div>
            )}
          </div>

          {/* Entry Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setEntryMode('packages')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider ${
                entryMode === 'packages' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-500'
              }`}
            >
              {tw('byPackagesMode')}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setEntryMode('direct')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider ${
                entryMode === 'direct' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-500'
              }`}
            >
              {tw('directMode')} ({activeUnit})
            </button>
          </div>

          {entryMode === 'packages' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NumericField
                label={tw('packagesCountLabel')}
                value={packageCount}
                onChange={setPackageCount}
                showSteppers
                step={1}
                bigStep={5}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
              <NumericField
                label={tw('unitWeightLabel')}
                unit={activeUnit}
                value={unitWeight}
                onChange={setUnitWeight}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
            </div>
          ) : (
            <NumericField
              label={tw('directQtyLabel')}
              unit={activeUnit}
              value={directQty}
              onChange={setDirectQty}
              showSteppers
              step={25}
              bigStep={100}
              lang={lang}
              onAmbiguityChange={setHasAmbiguity}
            />
          )}

          {/* Live Total Preview */}
          <div
            className={`p-3.5 rounded-2xl border-2 flex items-center justify-between ${
              isOverHard
                ? 'bg-red-50 dark:bg-red-950/40 border-red-500'
                : isOverSoft
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400'
                  : 'bg-zinc-50 dark:bg-slate-900/70 border-zinc-200 dark:border-slate-800'
            }`}
          >
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 block">
                {tw('totalToReceiveLabel')}
              </span>
              {entryMode === 'packages' && (
                <span className="text-xs font-bold text-zinc-600 dark:text-slate-300 tabular-nums">
                  {packageCount} × {unitWeight} {activeUnit}
                </span>
              )}
            </div>
            <span className="title-font text-2xl font-black tabular-nums text-zinc-900 dark:text-white">
              {formatQty(totalQty, lang)} <span className="text-sm text-halliburton-red">{activeUnit}</span>
            </span>
          </div>

          {isOverSoft && (
            <label className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={softConfirmChecked}
                onChange={(e) => setSoftConfirmChecked(e.target.checked)}
                className="mt-0.5 accent-amber-600"
              />
              <span>{tw('softLimitWarn', { qty: formatQty(totalQty, lang), unit: activeUnit, softMax: formatQty(softMax, lang) })}</span>
            </label>
          )}

          {/* Optional Traceability Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('remitoLabel')}
              </label>
              <input
                type="text"
                value={remitoNumber}
                onChange={(e) => setRemitoNumber(e.target.value)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[44px] input-style text-sm font-mono font-bold"
                placeholder="REM-00412"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                {tw('expiryDateLabel')}
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                onKeyDown={handleKeyDownEnterNext}
                className="w-full min-h-[44px] input-style text-sm font-bold"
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
              placeholder={lang === 'es' ? 'Ej: Descarga camión proveedor / QC aprobado' : 'Ex: Supplier truck unloading / QC approved'}
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
            >
              {tw('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={busy || isOverHard || hasAmbiguity}
              className="flex-1 min-h-[46px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Icon name="check-circle" size={16} />
              <span>{busy ? tw('loadingLabel') : tw('confirmReceptionBtn')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReceptionModal;
