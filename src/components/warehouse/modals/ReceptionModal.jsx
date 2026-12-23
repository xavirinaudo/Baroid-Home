import React, { useState, useMemo, useEffect } from 'react';
import Icon from '../../Icon';
import NumericField from '../shared/NumericField';
import { createCustomProductCloud } from '../../../services/warehouseApi';
import { getShortProductName } from '../../../data/baroidProductCatalog';
import { normalizeLotCode, analyzeLotConflicts } from '../../../utils/lotUtils';
import { formatQty, roundQty } from '../../../utils/decimalUtils';
import { handleKeyDownEnterNext, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const getPackageKindLabel = (unit, unitWeight, lang) => {
  const w = Number(unitWeight) || 0;
  if (unit === 'LT') {
    if (w >= 900) return lang === 'es' ? 'IBC' : 'IBC';
    if (w >= 100) return lang === 'es' ? 'Tambores' : 'Drums';
    return lang === 'es' ? 'Baldes' : 'Pails';
  }
  if (w >= 500) return lang === 'es' ? 'Bolsones' : 'Big Bags';
  return lang === 'es' ? 'Bolsas' : 'Bags';
};

const getLastProductKey = (whId) => `baroid_wh_last_prod_${whId || 'local'}`;

/**
 * Modal de Recepción de Pallet — Rápido, alineado e inteligente:
 * - Prioriza automáticamente los productos ya presentes en este almacén (chips rápidos + optgroup).
 * - Recuerda el último producto agregado en el almacén para agilizar cargas repetitivas.
 * - Permite elegir CUALQUIER producto (sólido o líquido) en cualquier celda sin restricción de zona.
 * - Solo muestra el nombre limpio del producto (sin descripción entre paréntesis).
 * - Conserva recomendación de lote similar y casillas perfectamente alineadas.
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
  editingBy = null,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [productId, setProductId] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('KG');
  const [lotInput, setLotInput] = useState('');
  const [entryMode, setEntryMode] = useState('packages'); // 'packages' | 'direct'
  const [packageCount, setPackageCount] = useState(45);
  const [unitWeight, setUnitWeight] = useState(25);
  const [directQty, setDirectQty] = useState(1125);
  const [hasAmbiguity, setHasAmbiguity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEscapeStack(isOpen, onClose, 35);

  const zone = targetSlot?.zone || (sector?.sector_type === 'dual' ? 'solidos' : 'mixto');

  // Ranking de productos ya existentes en este almacén (más usados primero) + resto del catálogo alfabético
  const { inWarehouseCatalog, otherCatalog } = useMemo(() => {
    const countById = new Map();
    const countByName = new Map();
    existingPallets.forEach((p) => {
      const q = Number(p.qty ?? p.quantity ?? 0);
      if (q <= 0 || p.status === 'depleted' || p.status === 'in_transit') return;
      if (p.product_id) {
        countById.set(p.product_id, (countById.get(p.product_id) || 0) + 1);
      }
      const nKey = String(p.product_name || p.product || '').trim().toLowerCase();
      if (nKey) {
        countByName.set(nKey, (countByName.get(nKey) || 0) + 1);
      }
    });

    const active = [];
    const rest = [];
    catalog.forEach((c) => {
      const byId = countById.get(c.id) || 0;
      const byName = countByName.get(String(c.name || '').trim().toLowerCase()) || 0;
      const freq = Math.max(byId, byName);
      if (freq > 0) {
        active.push({ ...c, _freq: freq });
      } else {
        rest.push(c);
      }
    });

    active.sort((a, b) => b._freq - a._freq || String(a.name || '').localeCompare(String(b.name || '')));
    rest.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    return { inWarehouseCatalog: active, otherCatalog: rest };
  }, [catalog, existingPallets]);

  const selectedProduct = useMemo(
    () => catalog.find((c) => c.id === productId) || null,
    [catalog, productId]
  );

  const applyProductDefaults = (prod) => {
    if (!prod) return;
    const uw = Number(prod.unit_weight || prod.unitWeight || 25);
    const isBarablok = String(prod.name || '').toUpperCase().includes('BARABLOK');
    const rawNom = Number(prod.nominal_pallet_qty || prod.nominalPallet || 0);
    const nom = isBarablok && uw === 25 && (!rawNom || rawNom === 1250) ? 1125 : (rawNom || uw * 50);
    setUnitWeight(uw);
    setPackageCount(Math.max(1, Math.round(nom / uw)));
    setDirectQty(nom);
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setLotInput('');
    setIsCustom(false);
    setCustomName('');
    setCustomUnit('KG');
    setEntryMode('packages');
    setHasAmbiguity(false);

    // 1) Último producto agregado en este almacén -> 2) Más frecuente en este almacén -> 3) Primero del catálogo
    let initialProd = null;
    try {
      const savedId = window.localStorage.getItem(getLastProductKey(warehouse?.id));
      if (savedId) {
        initialProd = catalog.find((c) => c.id === savedId) || null;
      }
    } catch {
      // ignore storage errors
    }
    if (!initialProd && inWarehouseCatalog.length > 0) {
      initialProd = inWarehouseCatalog[0];
    }
    if (!initialProd && otherCatalog.length > 0) {
      initialProd = otherCatalog[0];
    }

    if (initialProd) {
      setProductId(initialProd.id);
      applyProductDefaults(initialProd);
    } else {
      setProductId('');
    }
  }, [isOpen, targetSlot?.colId, targetSlot?.rowId, warehouse?.id]);

  const handleProductChange = (nextId) => {
    setErrorMsg('');
    if (nextId === '__CUSTOM__') {
      setIsCustom(true);
      setProductId('');
      setUnitWeight(25);
      setPackageCount(45);
      setDirectQty(1125);
      return;
    }
    setIsCustom(false);
    setProductId(nextId);
    const prod = catalog.find((c) => c.id === nextId);
    if (prod) {
      applyProductDefaults(prod);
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

  // Protección "Dedo Gordo" (Factor 3x o 0.1x vs pallet estándar)
  const fatFingerWarn = useMemo(() => {
    if (totalQty <= 0) return null;
    const rawNom = Number(selectedProduct?.nominal_pallet_qty || selectedProduct?.nominalPallet || 0);
    const isBarablok = String(selectedProduct?.name || '').toUpperCase().includes('BARABLOK');
    const nominal = isBarablok && Number(unitWeight) === 25 && (!rawNom || rawNom === 1250) ? 1125 : rawNom;
    if (!nominal || nominal <= 0) return null;

    if (totalQty >= nominal * 3) {
      const div10Pkg = entryMode === 'packages' ? Math.round((Number(packageCount) || 0) / 10) : null;
      const div10Direct = entryMode === 'direct' ? roundQty(totalQty / 10, 2) : null;
      const canSuggestDiv10 = totalQty / 10 >= nominal * 0.25 && totalQty / 10 <= nominal * 2;
      return { kind: 'high', nominal, canSuggestDiv10, div10Pkg, div10Direct };
    }
    if (nominal >= 200 && totalQty <= nominal * 0.1) {
      return { kind: 'low', nominal, canSuggestDiv10: false };
    }
    return null;
  }, [totalQty, selectedProduct, unitWeight, entryMode, packageCount]);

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

      try {
        window.localStorage.setItem(getLastProductKey(warehouse?.id), resolvedProduct.id);
      } catch {
        // ignore storage errors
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

  const perUnitLabel =
    activeUnit === 'LT'
      ? (lang === 'es' ? 'LT por envase' : 'LT per unit')
      : (lang === 'es' ? 'KG por envase' : 'KG per unit');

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

        {editingBy && (
          <div className="mx-6 mt-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
            <span
              className="w-6 h-6 rounded-full text-[10px] font-black text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: editingBy.color || '#0284C7' }}
            >
              {editingBy.initials}
            </span>
            <span>
              {lang === 'en'
                ? `${editingBy.name} is currently loading this slot.`
                : `${editingBy.name} está cargando esta misma celda ahora.`}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Producto: accesos rápidos de este almacén + desplegable agrupado */}
          <div className="space-y-2">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
              {tw('productLabel')}
            </label>

            {inWarehouseCatalog.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {inWarehouseCatalog.slice(0, 8).map((c) => {
                  const active = !isCustom && productId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      tabIndex={-1}
                      onClick={() => handleProductChange(c.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 border ${
                        active
                          ? 'bg-halliburton-red text-white border-halliburton-red shadow-sm'
                          : 'bg-zinc-50 hover:bg-zinc-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-zinc-700 dark:text-slate-200 border-zinc-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? '#FFFFFF' : (c.color_hex || c.color || '#CC0000') }}
                      />
                      <span>{getShortProductName(c.name)}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <select
              value={isCustom ? '__CUSTOM__' : productId}
              onChange={(e) => handleProductChange(e.target.value)}
              onKeyDown={handleKeyDownEnterNext}
              className="w-full min-h-[46px] input-style text-sm font-bold"
            >
              <option value="">{tw('selectProductPlaceholder')}</option>
              {inWarehouseCatalog.length > 0 && (
                <optgroup label={lang === 'es' ? '★ En este almacén (Más usados)' : '★ In this warehouse (Most used)'}>
                  {inWarehouseCatalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={lang === 'es' ? 'Catálogo completo Baroid' : 'Full Baroid Catalog'}>
                {otherCatalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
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

          {/* Número de Lote + Recomendación de lote similar */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
              {tw('lotNumberLabel')}
            </label>
            <input
              type="text"
              autoFocus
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
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                entryMode === 'packages' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-500'
              }`}
            >
              {pkgLabel}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setEntryMode('direct')}
              className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                entryMode === 'direct' ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow' : 'text-zinc-500'
              }`}
            >
              {tw('directMode')} ({activeUnit})
            </button>
          </div>

          {/* Casillas perfectamente alineadas */}
          {entryMode === 'packages' ? (
            <div className="grid grid-cols-2 gap-3 items-end">
              <NumericField
                label={lang === 'es' ? `Cant. ${pkgLabel}` : `${pkgLabel} Qty`}
                value={packageCount}
                onChange={setPackageCount}
                lang={lang}
                onAmbiguityChange={setHasAmbiguity}
              />
              <NumericField
                label={perUnitLabel}
                unit={activeUnit}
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
              label={tw('totalToReceiveLabel')}
              unit={activeUnit}
              hideLabelUnit
              value={directQty}
              onChange={setDirectQty}
              submitOnEnter
              onLastFieldSubmit={handleSubmit}
              lang={lang}
              onAmbiguityChange={setHasAmbiguity}
            />
          )}

          {/* Resumen de Total */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                {tw('totalToReceiveLabel')}
              </span>
              <span className="text-xs font-bold text-zinc-600 dark:text-slate-300">
                {entryMode === 'packages'
                  ? `${packageCount || 0} ${pkgLabel.toLowerCase()} × ${unitWeight || 0} ${activeUnit}`
                  : `${tw('directMode')} (${activeUnit})`}
              </span>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-zinc-900 dark:text-white tabular-nums">
                {formatQty(totalQty, lang)}
              </span>
              <span className="text-sm font-black text-halliburton-red ml-1">{activeUnit}</span>
            </div>
          </div>

          {fatFingerWarn && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-800 dark:text-amber-200">
                {fatFingerWarn.kind === 'high'
                  ? (lang === 'es'
                      ? `⚠ Cantidad muy alta (estándar: ${formatQty(fatFingerWarn.nominal, lang)} ${activeUnit}). Verificá si hay un cero de más.`
                      : `⚠ Very high quantity (standard: ${formatQty(fatFingerWarn.nominal, lang)} ${activeUnit}). Check for extra zero.`)
                  : (lang === 'es'
                      ? `⚠ Cantidad muy baja (estándar: ${formatQty(fatFingerWarn.nominal, lang)} ${activeUnit}). Verificá si falta un cero.`
                      : `⚠ Very low quantity (standard: ${formatQty(fatFingerWarn.nominal, lang)} ${activeUnit}). Check for missing zero.`)}
              </span>
              {fatFingerWarn.canSuggestDiv10 && (
                <button
                  type="button"
                  onClick={() => {
                    if (entryMode === 'packages' && fatFingerWarn.div10Pkg > 0) {
                      setPackageCount(fatFingerWarn.div10Pkg);
                    } else if (entryMode === 'direct' && fatFingerWarn.div10Direct > 0) {
                      setDirectQty(fatFingerWarn.div10Direct);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black uppercase shrink-0"
                >
                  {lang === 'es'
                    ? `Usar ${entryMode === 'packages' ? fatFingerWarn.div10Pkg : formatQty(fatFingerWarn.div10Direct, lang)}`
                    : `Use ${entryMode === 'packages' ? fatFingerWarn.div10Pkg : formatQty(fatFingerWarn.div10Direct, lang)}`}
                </button>
              )}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
            >
              {tw('cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={busy || hasAmbiguity}
              className="flex-1 min-h-[46px] btn-primary rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg disabled:opacity-40 flex items-center justify-center gap-2"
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
