import React, { useState, useMemo, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { createCustomProductCloud } from '../../../services/warehouseApi';
import { normalizeLotCode, analyzeLotConflicts } from '../../../utils/lotUtils';
import { formatQty, roundQty } from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const getPackageKindLabel = (unit, unitWeight, lang) => {
  const w = Number(unitWeight) || 0;
  if (unit === 'LT') {
    if (w >= 900) return lang === 'es' ? 'IBC / Totes' : 'IBC Totes';
    if (w >= 100) return lang === 'es' ? 'Tambores' : 'Drums';
    return lang === 'es' ? 'Baldes' : 'Pails';
  }
  if (w >= 500) return lang === 'es' ? 'Bolsones' : 'Big Bags';
  return lang === 'es' ? 'Bolsas' : 'Bags';
};

/**
 * Modal de Recepción de Pallet — Ultra-limpio y rápido:
 * - Permite elegir CUALQUIER producto (sólido o líquido) en cualquier celda sin restricción de zona.
 * - Solo muestra el nombre limpio del producto (sin descripción entre paréntesis).
 * - Lote + Cantidad de envases + Peso/Vol. por envase editable + Total a ingresar (sin steppers -5/-1/+1/+5).
 * - Sin campos innecesarios (remito, vencimiento ni observaciones).
 */
const ReceptionModal = ({
  isOpen,
  onClose,
  onConfirm,
  warehouse,
  sector,
  targetSlot,
  catalog = [],
  existingPallets = [],
  onCatalogAdded,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [productId, setProductId] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('KG');
  const [lotInput, setLotInput] = useState('');
  const [entryMode, setEntryMode] = useState('packages'); // 'packages' | 'direct'
  const [packageCount, setPackageCount] = useState(50);
  const [unitWeight, setUnitWeight] = useState(25);
  const [directQty, setDirectQty] = useState(1250);
  const [hasAmbiguity, setHasAmbiguity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  const zone = targetSlot?.zone || (sector?.sector_type === 'dual' ? 'solidos' : 'mixto');

  // Todos los productos (sólidos y líquidos juntos, ordenados alfabéticamente)
  const allCatalogSorted = useMemo(
    () => [...catalog].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [catalog]
  );

  const selectedProduct = useMemo(
    () => catalog.find((c) => c.id === productId) || null,
    [catalog, productId]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setLotInput('');
    setIsCustom(false);
    setCustomName('');
    setCustomUnit('KG');
    setEntryMode('packages');
    setHasAmbiguity(false);

    if (allCatalogSorted.length > 0) {
      const first = allCatalogSorted[0];
      setProductId(first.id);
      const uw = Number(first.unit_weight || first.unitWeight || 25);
      const nom = Number(first.nominal_pallet_qty || first.nominalPallet || uw * 50);
      setUnitWeight(uw);
      setPackageCount(Math.max(1, Math.round(nom / uw)));
      setDirectQty(nom);
    } else {
      setProductId('');
    }
  }, [isOpen, targetSlot?.colId, targetSlot?.rowId]);

  const handleProductChange = (nextId) => {
    setErrorMsg('');
    if (nextId === '__CUSTOM__') {
      setIsCustom(true);
      setProductId('');
      setUnitWeight(25);
      setPackageCount(50);
      setDirectQty(1250);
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

  const activeUnit = isCustom ? customUnit : (selectedProduct?.unit || 'KG');
  const pkgLabel = getPackageKindLabel(activeUnit, unitWeight, lang);

  const totalQty = useMemo(() => {
    if (entryMode === 'packages') {
      return roundQty((Number(packageCount) || 0) * (Number(unitWeight) || 0), 2);
    }
    return roundQty(Number(directQty) || 0, 2);
  }, [entryMode, packageCount, unitWeight, directQty]);

  const lotAnalysis = useMemo(() => {
    if (!lotInput.trim()) return { similarSameProduct: null };
    const prodName = isCustom ? customName : selectedProduct?.name;
    return analyzeLotConflicts(lotInput, prodName, existingPallets);
  }, [lotInput, isCustom, customName, selectedProduct, existingPallets]);

  if (!isOpen || !targetSlot) return null;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (hasAmbiguity) {
      setErrorMsg(lang === 'es' ? 'Confirmá si el número ingresado es miles o decimal.' : 'Confirm thousands vs decimal value.');
      return;
    }
    if (totalQty <= 0) {
      setErrorMsg(lang === 'es' ? 'La cantidad total debe ser mayor a 0.' : 'Total quantity must be greater than 0.');
      return;
    }

    const finalLot = lotInput.trim() ? normalizeLotCode(lotInput).displayNorm : 'S/L';

    setBusy(true);
    try {
      let resolvedProduct = selectedProduct;
      if (isCustom) {
        if (!customName.trim()) {
          setErrorMsg(lang === 'es' ? 'Ingresá el nombre del producto.' : 'Enter the product name.');
          setBusy(false);
          return;
        }
        resolvedProduct = await createCustomProductCloud({
          warehouseId: warehouse.id,
          name: customName.trim(),
          productType: customUnit === 'LT' ? 'liquido' : 'solido',
          unit: customUnit,
          unitWeight: Number(unitWeight) || 25,
          defaultPackage: `${pkgLabel} ${unitWeight} ${customUnit}`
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
            ? `${packageCount} ${pkgLabel} × ${unitWeight} ${activeUnit}`
            : `${totalQty} ${activeUnit}`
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
        className="w-full max-w-md bg-white dark:bg-[#151c2c] rounded-[2.5rem] border border-zinc-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-in max-h-[92vh] flex flex-col"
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
              {warehouse?.name} &bull; {sector?.name}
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

          {/* Producto (Solo nombre limpio, TODOS sólidos y líquidos) */}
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
              {allCatalogSorted.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {warehouse?.id && <option value="__CUSTOM__">{tw('customProductOption')}</option>}
            </select>
          </div>

          {isCustom && (
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-2xl bg-zinc-50 dark:bg-slate-900/60 border border-zinc-200 dark:border-slate-800">
              <div className="col-span-2">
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
                onChange={(e) => setCustomUnit(e.target.value)}
                className="min-h-[42px] input-style text-xs font-black uppercase"
              >
                <option value="KG">KG</option>
                <option value="LT">LT</option>
              </select>
            </div>
          )}

          {/* Número de Lote */}
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
              {tw('lotNumberLabel')}
            </label>
            <input
              type="text"
              value={lotInput}
              onChange={(e) => setLotInput(e.target.value.toUpperCase())}
              onBlur={() => setLotInput((prev) => (prev.trim() ? normalizeLotCode(prev).displayNorm : ''))}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full min-h-[46px] input-style text-base font-mono font-black tracking-wider uppercase"
              placeholder={tw('lotPlaceholder')}
            />

            {lotAnalysis.similarSameProduct && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-800 dark:text-amber-200">
                  {tw('similarLotWarn', {
                    lot: lotAnalysis.similarSameProduct.lot,
                    count: lotAnalysis.similarSameProduct.count
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setLotInput(lotAnalysis.similarSameProduct.lot)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
                >
                  {tw('useExistingLotBtn', { lot: lotAnalysis.similarSameProduct.lot })}
                </button>
              </div>
            )}
          </div>

          {/* Modo de Carga: Por Envases vs Directo */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setEntryMode('packages')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider ${
                entryMode === 'packages' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-500'
              }`}
            >
              {pkgLabel}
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
            <div className="grid grid-cols-2 gap-3">
              <NumericField
                label={lang === 'es' ? `Cant. ${pkgLabel}` : `${pkgLabel} Qty`}
                value={packageCount}
                onChange={setPackageCount}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
              <NumericField
                label={tw('unitWeightLabel')}
                unit={activeUnit}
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
              label={tw('directQtyLabel')}
              unit={activeUnit}
              value={directQty}
              onChange={setDirectQty}
              submitOnEnter
              onLastFieldSubmit={handleSubmit}
              lang={lang}
              onAmbiguityChange={setHasAmbiguity}
            />
          )}

          {/* Total a Ingresar */}
          <div className="p-4 rounded-2xl border-2 bg-zinc-50 dark:bg-slate-900/70 border-zinc-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 block">
                {tw('totalToReceiveLabel')}
              </span>
              {entryMode === 'packages' && (
                <span className="text-xs font-bold text-zinc-600 dark:text-slate-300 tabular-nums">
                  {packageCount} {pkgLabel.toLowerCase()} × {unitWeight} {activeUnit}
                </span>
              )}
            </div>
            <span className="title-font text-2xl font-black tabular-nums text-zinc-900 dark:text-white">
              {formatQty(totalQty, lang)} <span className="text-sm text-halliburton-red">{activeUnit}</span>
            </span>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
            >
              {tw('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={busy || hasAmbiguity || totalQty <= 0}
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
