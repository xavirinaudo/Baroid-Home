import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../Icon';
import PalletCell from './PalletCell';
import BariteSilosPanel from './BariteSilosPanel';
import PrintSheetModal from './PrintSheetModal';
import { formatQty } from '../../../utils/decimalUtils';
import { isTypingTarget, useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

/**
 * Vista 2 — Mapa Interactivo de Almacén en Tiempo Real:
 * Preserva 100% la estética original de WarehouseLotsSystem (toolbar redondeado con barra roja,
 * grilla Sólidos/Líquidos con bandejas moradas, tarjetas color-coded, panel lateral Por Lote / Acumulado,
 * zoom - 100% + y exportación CSV con limpieza de Blob URLs).
 */
const WarehouseMapView = ({
  warehouse,
  sectors = [],
  activeSectorId,
  onSelectSector,
  pallets = [],
  catalog = [],
  canEdit = true,
  canEditStructure = false,
  presenceUsers = [],
  currentUserId = null,
  onSetEditingSlot,
  incomingCount = 0,
  initialFilterText = '',
  onOpenReception,
  onOpenPalletAction,
  onOpenTransfer,
  onOpenIncoming,
  onOpenBuilder,
  onOpenShare,
  onImportJsonFile,
  onExportJsonBackup,
  onPastePallet,
  onQuickDepletePallet,
  onMoveOrSwapPallet,
  onSaveBariteSilos,
  onJumpToLotTrace,
  onToast,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const jsonInputRef = useRef(null);
  const optionsMenuRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState(initialFilterText || '');
  const [activeFilter, setActiveFilter] = useState(null); // { type: 'partial'|'product'|'lot', value }
  const [zoomLevel, setZoomLevel] = useState(1);
  const [sidebarTab, setSidebarTab] = useState('lot'); // 'lot' | 'consolidated'
  const [selectedPalletId, setSelectedPalletId] = useState(null);
  const [copiedPallet, setCopiedPallet] = useState(null);
  const [focusedCoord, setFocusedCoord] = useState(null); // { zone, rIdx, cIdx }
  const [draggedPallet, setDraggedPallet] = useState(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);

  useEffect(() => {
    if (!showOptionsMenu) return;
    const onDocClick = (e) => {
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(e.target)) {
        setShowOptionsMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showOptionsMenu]);

  useEscapeStack(
    Boolean(showOptionsMenu || copiedPallet || selectedPalletId || activeFilter),
    () => {
      if (showOptionsMenu) setShowOptionsMenu(false);
      else if (copiedPallet) setCopiedPallet(null);
      else if (selectedPalletId) setSelectedPalletId(null);
      else if (activeFilter) setActiveFilter(null);
    },
    15
  );

  useEffect(() => {
    if (initialFilterText) setSearchQuery(initialFilterText);
  }, [initialFilterText]);

  const activeSector = useMemo(
    () => sectors.find((s) => s.id === activeSectorId) || sectors[0] || null,
    [sectors, activeSectorId]
  );

  const catalogById = useMemo(() => {
    const map = new Map();
    catalog.forEach((c) => map.set(c.id, c));
    return map;
  }, [catalog]);

  const catalogByName = useMemo(() => {
    const map = new Map();
    catalog.forEach((c) => map.set(String(c.name).toLowerCase(), c));
    return map;
  }, [catalog]);

  const sectorPallets = useMemo(
    () =>
      pallets.filter(
        (p) =>
          (!activeSector || p.sector_id === activeSector.id) &&
          (p.status === 'full' || p.status === 'partial') &&
          Number(p.qty ?? p.quantity ?? 0) > 0
      ),
    [pallets, activeSector]
  );

  const palletBySlot = useMemo(() => {
    const map = new Map();
    sectorPallets.forEach((p) => {
      map.set(`${p.zone}:${p.col_id}:${p.row_id}`, p);
    });
    return map;
  }, [sectorPallets]);

  const editingBySlot = useMemo(() => {
    const map = new Map();
    presenceUsers.forEach((u) => {
      if (u.editingSlot && (!currentUserId || u.userId !== currentUserId)) {
        map.set(u.editingSlot, u);
      }
    });
    return map;
  }, [presenceUsers, currentUserId]);

  const selectedPallet = useMemo(
    () => sectorPallets.find((p) => p.id === selectedPalletId) || null,
    [sectorPallets, selectedPalletId]
  );

  // Estadísticas del sector (excluyendo celdas 'dead' y 'aisle')
  const stats = useMemo(() => {
    const zones = activeSector?.layout_config?.zones || {};
    const overrides = activeSector?.layout_config?.cell_overrides || {};
    let totalSlots = 0;
    Object.entries(zones).forEach(([zKey, zCfg]) => {
      for (const r of zCfg.row_ids || []) {
        for (const c of zCfg.col_ids || []) {
          const ov = overrides[`${zKey}:${c.id}:${r.id}`];
          if (ov === 'dead' || ov === 'aisle' || ov === 'blocked' || ov === 'pillar') continue;
          totalSlots += 1;
        }
      }
    });
    const occupied = sectorPallets.length;
    const free = Math.max(0, totalSlots - occupied);
    const pct = totalSlots > 0 ? Math.round((occupied / totalSlots) * 100) : 0;
    return { totalSlots, occupied, free, pct };
  }, [activeSector, sectorPallets]);

  // Resumen agrupado jerárquicamente: Producto (Nivel 1) -> Lotes de ese producto (Nivel 2)
  const stockSummary = useMemo(() => {
    const byProd = new Map();

    sectorPallets.forEach((p) => {
      const qty = Number(p.qty ?? p.quantity ?? 0);
      const prod = p.product_name || p.product;
      const lot = p.lot_number || p.lot || 'S/L';
      const unit = p.unit || 'KG';
      const prodDef = catalogById.get(p.product_id) || catalogByName.get(String(prod || '').toLowerCase());
      const color = prodDef?.color_hex || prodDef?.color || '#CC0000';

      const prodKey = `${prod}__${unit}`;
      if (!byProd.has(prodKey)) {
        byProd.set(prodKey, {
          product: prod,
          unit,
          color,
          qty: 0,
          count: 0,
          lotsMap: new Map()
        });
      }
      const pEntry = byProd.get(prodKey);
      pEntry.qty += qty;
      pEntry.count += 1;

      if (!pEntry.lotsMap.has(lot)) {
        pEntry.lotsMap.set(lot, { product: prod, lot, unit, qty: 0, count: 0, slots: [] });
      }
      const lEntry = pEntry.lotsMap.get(lot);
      lEntry.qty += qty;
      lEntry.count += 1;
      lEntry.slots.push(`${p.col_label}${p.row_label}`);
    });

    const groupedProducts = Array.from(byProd.values())
      .map((p) => ({
        ...p,
        lots: Array.from(p.lotsMap.values()).sort((a, b) => a.lot.localeCompare(b.lot))
      }))
      .sort((a, b) => a.product.localeCompare(b.product));

    const totalLotsCount = groupedProducts.reduce((acc, p) => acc + p.lots.length, 0);

    return { groupedProducts, totalLotsCount };
  }, [sectorPallets, catalogById, catalogByName]);

  // Navegación 2D por flechas del teclado + Enter en el mapa (sin borrar con Backspace/Delete - ERR-08)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (isTypingTarget(e.target)) return;
      if (!activeSector) return;
      const zones = activeSector.layout_config?.zones || {};
      const zoneKeys = Object.keys(zones);
      if (zoneKeys.length === 0) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const cur = focusedCoord || { zone: zoneKeys[0], rIdx: 0, cIdx: 0 };
        const z = zones[cur.zone] || zones[zoneKeys[0]];
        const rMax = Math.max(0, (z?.row_ids?.length || 1) - 1);
        const cMax = Math.max(0, (z?.col_ids?.length || 1) - 1);
        let nextR = cur.rIdx;
        let nextC = cur.cIdx;
        if (e.key === 'ArrowUp') nextR = Math.max(0, cur.rIdx - 1);
        if (e.key === 'ArrowDown') nextR = Math.min(rMax, cur.rIdx + 1);
        if (e.key === 'ArrowLeft') nextC = Math.max(0, cur.cIdx - 1);
        if (e.key === 'ArrowRight') nextC = Math.min(cMax, cur.cIdx + 1);
        setFocusedCoord({ zone: cur.zone, rIdx: nextR, cIdx: nextC });
      } else if (e.key === 'Enter' && focusedCoord) {
        const z = zones[focusedCoord.zone];
        const row = z?.row_ids?.[focusedCoord.rIdx];
        const col = z?.col_ids?.[focusedCoord.cIdx];
        if (!row || !col) return;
        const pal = palletBySlot.get(`${focusedCoord.zone}:${col.id}:${row.id}`);
        if (pal) {
          onOpenPalletAction(pal);
        } else if (canEdit) {
          onOpenReception({
            zone: focusedCoord.zone,
            colId: col.id,
            rowId: row.id,
            colLabel: col.label,
            rowLabel: row.label
          });
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedPallet && canEdit) {
        e.preventDefault();
        setCopiedPallet(selectedPallet);
        if (onToast) {
          onToast(
            lang === 'es'
              ? `📋 Copiado: ${selectedPallet.product_name} (Lote: ${selectedPallet.lot_number}). Hacé clic en cualquier celda libre (+) para pegar.`
              : `📋 Copied: ${selectedPallet.product_name} (Lot: ${selectedPallet.lot_number}). Click any empty slot (+) to paste.`
          );
        }
      } else if (e.key.toLowerCase() === 'n' && canEdit) {
        e.preventDefault();
        openFirstFreeSlot();
      } else if (e.key === '+' || e.key === '=') {
        setZoomLevel((z) => Math.min(1.3, Math.round((z + 0.05) * 100) / 100));
      } else if (e.key === '-') {
        setZoomLevel((z) => Math.max(0.6, Math.round((z - 0.05) * 100) / 100));
      } else if (e.key === '0') {
        setZoomLevel(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSector, focusedCoord, palletBySlot, canEdit]);

  const openFirstFreeSlot = () => {
    if (!activeSector || !canEdit) return;
    const zones = activeSector.layout_config?.zones || {};
    const overrides = activeSector.layout_config?.cell_overrides || {};
    for (const [zKey, zCfg] of Object.entries(zones)) {
      for (const r of zCfg.row_ids || []) {
        for (const c of zCfg.col_ids || []) {
          const k = `${zKey}:${c.id}:${r.id}`;
          const ov = overrides[k];
          if (ov === 'dead' || ov === 'aisle' || ov === 'blocked' || ov === 'pillar') continue;
          if (!palletBySlot.has(k)) {
            onOpenReception({ zone: zKey, colId: c.id, rowId: r.id, colLabel: c.label, rowLabel: r.label });
            return;
          }
        }
      }
    }
    if (onToast) onToast(lang === 'es' ? 'No hay celdas libres en este sector.' : 'No free slots in this sector.');
  };

  const handleCopyPallet = useCallback(
    (pallet) => {
      if (!canEdit || !pallet) return;
      setCopiedPallet(pallet);
      if (onToast) {
        onToast(
          lang === 'es'
            ? `📋 Copiado: ${pallet.product_name} (Lote: ${pallet.lot_number}). Hacé clic en cualquier celda libre (+) para pegar.`
            : `📋 Copied: ${pallet.product_name} (Lot: ${pallet.lot_number}). Click any empty slot (+) to paste.`
        );
      }
    },
    [canEdit, onToast, lang]
  );

  const handleQuickDeletePallet = useCallback(
    (pallet) => {
      if (!canEdit || !pallet || !onQuickDepletePallet) return;
      onQuickDepletePallet(pallet);
      if (selectedPalletId === pallet.id) setSelectedPalletId(null);
    },
    [canEdit, onQuickDepletePallet, selectedPalletId]
  );

  const handleCellClick = useCallback(
    (pallet, zone, colId, rowId, colLabel, rowLabel) => {
      if (!pallet) {
        if (!canEdit) return;
        // Si hay un pallet copiado en portapapeles, pegar en 1 clic en cualquier celda libre
        if (copiedPallet && onPastePallet) {
          onPastePallet({
            sector_id: activeSector.id,
            zone,
            col_id: colId,
            row_id: rowId,
            col_label: colLabel,
            row_label: rowLabel,
            product_id: copiedPallet.product_id,
            product_name: copiedPallet.product_name,
            lot_number: copiedPallet.lot_number,
            qty: Number(copiedPallet.qty ?? copiedPallet.quantity ?? 0),
            nominal_qty: Number(copiedPallet.nominal_qty ?? copiedPallet.capacityNominal ?? copiedPallet.qty ?? 0),
            unit: copiedPallet.unit,
            unit_weight: Number(copiedPallet.unit_weight ?? copiedPallet.unitWeight ?? 25),
            package_details: copiedPallet.package_details || '',
            expiry_date: copiedPallet.expiry_date || null,
            remito_number: copiedPallet.remito_ref || '',
            notes: `Copiado desde ${copiedPallet.col_label}${copiedPallet.row_label}`
          });
          return;
        }
        onOpenReception({ zone, colId, rowId, colLabel, rowLabel });
        return;
      }
      setSelectedPalletId(pallet.id);
    },
    [canEdit, copiedPallet, onPastePallet, activeSector, onOpenReception]
  );

  const handleCellDblClick = useCallback(
    (pallet) => {
      if (!pallet) return;
      onOpenPalletAction(pallet);
    },
    [onOpenPalletAction]
  );

  const handleDragStart = useCallback((e, pallet) => {
    setDraggedPallet(pallet);
    e.dataTransfer.effectAllowed = 'move';
    if (onSetEditingSlot && pallet) {
      onSetEditingSlot(`${pallet.zone}:${pallet.col_id}:${pallet.row_id}`, `${pallet.col_label}${pallet.row_label}`);
    }
  }, [onSetEditingSlot]);

  const handleDragEnd = useCallback(() => {
    setDraggedPallet(null);
    if (onSetEditingSlot) onSetEditingSlot(null, null);
  }, [onSetEditingSlot]);

  const handleDragOver = useCallback(
    (e) => {
      if (!draggedPallet) return false;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      return true;
    },
    [draggedPallet]
  );

  const handleDrop = useCallback(
    (e, targetPallet, targetZone, targetColId, targetRowId, targetColLabel, targetRowLabel) => {
      e.preventDefault();
      if (!draggedPallet || !canEdit) return;
      if (targetPallet && targetPallet.id === draggedPallet.id) {
        setDraggedPallet(null);
        return;
      }

      onMoveOrSwapPallet({
        sourcePallet: draggedPallet,
        targetPallet,
        toSectorId: activeSector.id,
        toZone: targetZone,
        toColId: targetColId,
        toRowId: targetRowId,
        toColLabel: targetColLabel,
        toRowLabel: targetRowLabel
      });
      setDraggedPallet(null);
      if (onSetEditingSlot) onSetEditingSlot(null, null);
    },
    [draggedPallet, canEdit, activeSector, onMoveOrSwapPallet, onSetEditingSlot]
  );

  const handleExportCsv = () => {
    if (sectorPallets.length === 0) return;
    const headers = ['Warehouse', 'Sector', 'Zone', 'Slot', 'Product', 'Lot', 'Quantity', 'Unit', 'Status', 'Waybill'];
    const lines = [headers.join(';')];
    sectorPallets.forEach((p) => {
      lines.push(
        [
          `"${warehouse?.name || ''}"`,
          `"${activeSector?.name || ''}"`,
          p.zone,
          `${p.col_label}${p.row_label}`,
          `"${p.product_name}"`,
          `"${p.lot_number}"`,
          Number(p.qty || 0),
          p.unit,
          p.status,
          `"${p.remito_ref || ''}"`
        ].join(';')
      );
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `Baroid_${warehouse?.code || 'WH'}_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const cardWidth = Math.round(104 * zoomLevel);
  const cardHeight = Math.round(82 * zoomLevel);

  const zones = activeSector?.layout_config?.zones || {};
  const overrides = activeSector?.layout_config?.cell_overrides || {};
  const zoneEntries = Object.entries(zones);

  return (
    <div className="space-y-4 text-left animate-fade-in">
      {/* Toolbar Operativa (Misma estética que WarehouseLotsSystem actual) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900/60 p-4 rounded-3xl border border-zinc-200 dark:border-zinc-800/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h2 className="text-xl lg:text-2xl font-black uppercase italic leading-none tracking-tight text-zinc-800 dark:text-white">
              {warehouse?.name || tw('moduleTitle')}
            </h2>
            {warehouse?.code && (
              <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-slate-800 text-zinc-500 dark:text-slate-400 font-mono text-[11px] font-black">
                {warehouse.code}
              </span>
            )}
          </div>
          <p className="text-[11px] font-bold text-zinc-400 pl-4 uppercase tracking-wider mt-0.5">
            {activeSector?.name} &bull; {stats.occupied}/{stats.totalSlots} ({stats.pct}%) &bull; {stats.free} {tw('freeSlotsLabel')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canEdit && (
            <button
              type="button"
              onClick={openFirstFreeSlot}
              className="flex items-center gap-1.5 px-4 py-2 bg-halliburton-red hover:bg-red-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all active:scale-95"
            >
              <Icon name="plus-circle" size={14} />
              <span>{tw('receivePalletBtn')}</span>
            </button>
          )}

          {incomingCount > 0 && onOpenIncoming && (
            <button
              type="button"
              onClick={onOpenIncoming}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md animate-pulse"
            >
              <Icon name="truck" size={14} />
              <span>{tw('incomingTransfersBtn')} ({incomingCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveFilter((prev) => (prev?.type === 'partial' ? null : { type: 'partial', value: 'partial' }))}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
              activeFilter?.type === 'partial'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30'
            }`}
          >
            <Icon name="sparkles" size={14} />
            <span>{activeFilter?.type === 'partial' ? tw('showingPartialsBtn') : tw('partialsBtn')}</span>
          </button>

          {/* Acciones diarias directas (Ley de Hick: solo las 3 acciones frecuentes visibles) */}
          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition-all"
            title={tw('printPreviewTitle')}
          >
            <Icon name="printer" size={14} />
            <span>{tw('printSheetBtn')}</span>
          </button>

          {/* Input oculto para Cargar JSON (siempre montado para que el menú Opciones lo abra sin problemas) */}
          {canEdit && onImportJsonFile && (
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
                e.target.value = '';
              }}
            />
          )}

          {/* Menú compacto "Opciones" para acciones ocasionales (CSV, JSON, Constructor, Permisos) */}
          <div className="relative" ref={optionsMenuRef}>
            <button
              type="button"
              onClick={() => setShowOptionsMenu((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all ${
                showOptionsMenu
                  ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900'
                  : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-slate-700'
              }`}
            >
              <Icon name="settings" size={14} />
              <span>{lang === 'es' ? 'Opciones' : 'Options'}</span>
            </button>

            {showOptionsMenu && (
              <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-700 shadow-2xl p-1.5 z-40 space-y-0.5">
                {canEditStructure && onOpenBuilder && (
                  <button
                    type="button"
                    onClick={() => { setShowOptionsMenu(false); onOpenBuilder(); }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-left text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-slate-200 flex items-center gap-2.5"
                  >
                    <Icon name="sliders" size={14} className="text-halliburton-red" />
                    <span>{tw('tabBuilder')}</span>
                  </button>
                )}
                {canEditStructure && onOpenShare && (
                  <button
                    type="button"
                    onClick={() => { setShowOptionsMenu(false); onOpenShare(); }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-left text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-slate-200 flex items-center gap-2.5"
                  >
                    <Icon name="lock" size={14} className="text-halliburton-red" />
                    <span>{tw('sharePermissionsBtn')}</span>
                  </button>
                )}
                <div className="my-1 border-t border-zinc-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => { setShowOptionsMenu(false); handleExportCsv(); }}
                  className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-left text-xs font-bold text-zinc-700 dark:text-slate-300 flex items-center gap-2.5"
                >
                  <Icon name="download" size={14} className="text-zinc-500" />
                  <span>{lang === 'es' ? 'Exportar Excel / CSV' : 'Export CSV'}</span>
                </button>
                {canEdit && onImportJsonFile && (
                  <button
                    type="button"
                    onClick={() => { setShowOptionsMenu(false); jsonInputRef.current?.click(); }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-left text-xs font-bold text-zinc-700 dark:text-slate-300 flex items-center gap-2.5"
                  >
                    <Icon name="upload" size={14} className="text-halliburton-red" />
                    <span>{tw('loadJsonBtn')}</span>
                  </button>
                )}
                {onExportJsonBackup && (
                  <button
                    type="button"
                    onClick={() => { setShowOptionsMenu(false); onExportJsonBackup(); }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-slate-800 text-left text-xs font-bold text-zinc-700 dark:text-slate-300 flex items-center gap-2.5"
                  >
                    <Icon name="download" size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span>{tw('backupJsonBtn')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Zoom */}
          <div className="flex items-center bg-zinc-100 dark:bg-slate-800/80 rounded-xl p-1 border border-zinc-200 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(0.6, Math.round((z - 0.05) * 100) / 100))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <Icon name="minus" size={12} />
            </button>
            <span
              onClick={() => setZoomLevel(1)}
              className="text-[11px] font-black px-1.5 text-zinc-600 dark:text-zinc-300 cursor-pointer hover:text-halliburton-red select-none tabular-nums"
            >
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(1.3, Math.round((z + 0.05) * 100) / 100))}
              className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <Icon name="plus" size={12} />
            </button>
          </div>
        </div>
      </div>

      {/* Sector Tabs + Inline Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-1">
          {sectors.map((sec) => {
            const count = pallets.filter((p) => p.sector_id === sec.id && (p.status === 'full' || p.status === 'partial')).length;
            const active = sec.id === activeSector?.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSelectSector(sec.id)}
                className={`px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all flex items-center gap-2 ${
                  active
                    ? 'bg-halliburton-red text-white shadow-md'
                    : 'bg-white dark:bg-slate-900 text-zinc-600 dark:text-slate-300 border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red'
                }`}
              >
                <span>{sec.name}</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${active ? 'bg-white/20 text-white' : 'bg-zinc-100 dark:bg-slate-800 text-zinc-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'es' ? 'Filtrar producto o lote en mapa...' : 'Filter product or lot on map...'}
              className="min-h-[38px] pl-3 pr-8 rounded-xl bg-white dark:bg-slate-900 border border-zinc-200 dark:border-slate-700 text-xs font-bold text-zinc-900 dark:text-white w-full sm:w-56"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-halliburton-red"
              >
                &times;
              </button>
            )}
          </div>
          {activeFilter && (
            <button
              type="button"
              onClick={() => setActiveFilter(null)}
              className="px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-black"
            >
              {activeFilter.value} &times;
            </button>
          )}
        </div>
      </div>

      {/* Dock Flotante Inferior vía Portal (siempre fijo al viewport, cero salto visual y seguro sobre barra móvil) */}
      {typeof document !== 'undefined' && (copiedPallet && canEdit ? (
        createPortal(
          <div className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 w-max max-w-[95vw] px-3.5 sm:px-4 py-2.5 sm:py-3 bg-blue-950/95 text-white border-2 border-blue-400 rounded-2xl flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-2.5 text-xs">
              <div className="w-7 h-7 rounded-xl bg-blue-500 text-white flex items-center justify-center shrink-0">
                <Icon name="copy" size={14} />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-black text-blue-300 uppercase tracking-wider">
                  {lang === 'es' ? 'Pegar:' : 'Paste:'}
                </span>
                <span className="font-black text-white">{copiedPallet.product_name}</span>
                <span className="font-mono font-black text-amber-300">L: {copiedPallet.lot_number}</span>
                <span className="font-mono text-blue-100">
                  ({formatQty(copiedPallet.qty, lang)} {copiedPallet.unit})
                </span>
                <span className="text-blue-200/80 hidden md:inline">
                  &bull; {lang === 'es' ? 'Clic en celda libre para pegar' : 'Click any free slot to paste'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCopiedPallet(null)}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-black uppercase tracking-wider"
            >
              {tw('cancelBtn')} (Esc)
            </button>
          </div>,
          document.body
        )
      ) : selectedPallet ? (
        createPortal(
          <div className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 w-max max-w-[95vw] px-3.5 sm:px-4 py-2.5 rounded-2xl bg-zinc-900/95 text-white flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shadow-2xl border border-zinc-700/80 backdrop-blur-md">
            <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-sky-500 text-slate-950 font-mono font-black">
                {selectedPallet.col_label}{selectedPallet.row_label}
              </span>
              <span className="font-black">{selectedPallet.product_name}</span>
              <span className="font-mono text-amber-300">L: {selectedPallet.lot_number}</span>
              <span className="font-mono text-zinc-300">
                ({formatQty(selectedPallet.qty, lang)} {selectedPallet.unit})
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onOpenPalletAction(selectedPallet)}
                  className="px-3 py-1.5 rounded-xl bg-halliburton-red hover:bg-red-700 text-white text-xs font-black uppercase"
                >
                  {lang === 'es' ? 'Editar / Stock' : 'Edit / Stock'}
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => handleCopyPallet(selectedPallet)}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black uppercase flex items-center gap-1"
                >
                  <Icon name="copy" size={12} />
                  <span>{lang === 'es' ? 'Copiar' : 'Copy'}</span>
                </button>
              )}
              {canEdit && onQuickDepletePallet && (
                <button
                  type="button"
                  onClick={() => handleQuickDeletePallet(selectedPallet)}
                  className="px-3 py-1.5 rounded-xl bg-red-900/80 hover:bg-red-700 text-white text-xs font-black uppercase flex items-center gap-1"
                >
                  <Icon name="trash-2" size={12} />
                  <span>{lang === 'es' ? 'Vaciar' : 'Empty'}</span>
                </button>
              )}
              {onJumpToLotTrace && (
                <button
                  type="button"
                  onClick={() => onJumpToLotTrace(selectedPallet.lot_number)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-black uppercase"
                >
                  {tw('tabLotTrace')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedPalletId(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
                title="Esc"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          </div>,
          document.body
        )
      ) : null)}

      {/* Full-Width Warehouse Canvas (100% width for maximum visibility) */}
      <div className="space-y-4 w-full">
        {zoneEntries.map(([zKey, zCfg]) => {
          const cols = zCfg.col_ids || [];
          const rows = zCfg.row_ids || [];
          const zoneTitle =
            zKey === 'solidos'
              ? tw('solidsZoneTitle')
              : zKey === 'liquidos'
                ? tw('liquidsZoneTitle')
                : tw('mixedZoneTitle');

          return (
            <div
              key={zKey}
              className="bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-3 w-full"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-xl ${
                    zKey === 'liquidos'
                      ? 'bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
                      : 'bg-zinc-100 dark:bg-slate-800 text-zinc-700 dark:text-slate-200'
                  }`}
                >
                  {zoneTitle}
                </span>
                <span className="text-[11px] font-mono font-bold text-zinc-400">
                  {rows.length} × {cols.length}
                </span>
              </div>

              <div className="overflow-x-auto custom-scrollbar-thick pb-2">
                <div className="inline-block min-w-full">
                  {/* Column Headers */}
                  <div className="flex items-center gap-2 mb-1.5 pl-9">
                    {cols.map((col) => (
                      <div
                        key={col.id}
                        style={{ width: `${cardWidth}px`, minWidth: `${cardWidth}px` }}
                        className="text-center text-xs font-mono font-black text-zinc-400 dark:text-slate-500 uppercase"
                      >
                        {col.label}
                      </div>
                    ))}
                  </div>

                  {/* Rows */}
                  <div className="space-y-2">
                    {rows.map((row, rIdx) => (
                      <div key={row.id} className="flex items-center gap-2">
                        <div className="w-7 text-center text-xs font-mono font-black text-zinc-400 dark:text-slate-500 shrink-0">
                          {row.label}
                        </div>
                        {cols.map((col, cIdx) => {
                          const slotKey = `${zKey}:${col.id}:${row.id}`;
                          const pallet = palletBySlot.get(slotKey) || null;
                          const overrideKind = overrides[slotKey] || null;
                          const prodDef = pallet
                            ? catalogById.get(pallet.product_id) || catalogByName.get(String(pallet.product_name || '').toLowerCase())
                            : null;

                          let isDimmed = false;
                          let isHighlighted = false;
                          const cleanQ = searchQuery.trim().toLowerCase();
                          if (pallet) {
                            const isPart = pallet.status === 'partial' || (Number(pallet.nominal_qty) > 0 && Number(pallet.qty) < Number(pallet.nominal_qty));
                            if (cleanQ) {
                              const m =
                                String(pallet.product_name || '').toLowerCase().includes(cleanQ) ||
                                String(pallet.lot_number || '').toLowerCase().includes(cleanQ);
                              if (m) isHighlighted = true;
                              else isDimmed = true;
                            } else if (activeFilter) {
                              if (activeFilter.type === 'partial') {
                                if (isPart) isHighlighted = true;
                                else isDimmed = true;
                              } else if (activeFilter.type === 'lot') {
                                if (pallet.lot_number === activeFilter.value) isHighlighted = true;
                                else isDimmed = true;
                              } else if (activeFilter.type === 'product') {
                                if (pallet.product_name === activeFilter.value) isHighlighted = true;
                                else isDimmed = true;
                              }
                            }
                          }

                          const isFocused =
                            focusedCoord?.zone === zKey &&
                            focusedCoord?.rIdx === rIdx &&
                            focusedCoord?.cIdx === cIdx;

                          return (
                            <PalletCell
                              key={slotKey}
                              zone={zKey}
                              colId={col.id}
                              rowId={row.id}
                              colLabel={col.label}
                              rowLabel={row.label}
                              overrideKind={overrideKind}
                              pallet={pallet}
                              productColor={prodDef?.color_hex || prodDef?.color || '#991B1B'}
                              cardWidth={cardWidth}
                              cardHeight={cardHeight}
                              isSelected={Boolean(pallet && pallet.id === selectedPalletId)}
                              isFocused={isFocused}
                              isDimmed={isDimmed}
                              isHighlighted={isHighlighted}
                              canEdit={canEdit}
                              hasCopiedPallet={Boolean(copiedPallet)}
                              editingBy={editingBySlot.get(slotKey) || null}
                              trayLabel={tw('trayLabel')}
                              freeLabel={tw('freeLabel')}
                              aisleLabel={tw('aisleLabel')}
                              deadLabel={tw('deadLabel')}
                              dropHereLabel={tw('dropHereLabel')}
                              swapWithLabel={tw('swapWithLabel')}
                              onClick={handleCellClick}
                              onDoubleClick={handleCellDblClick}
                              onCopyPallet={handleCopyPallet}
                              onQuickDeletePallet={handleQuickDeletePallet}
                              onDragStart={handleDragStart}
                              onDragEnd={handleDragEnd}
                              onDragOver={handleDragOver}
                              onDrop={handleDrop}
                              lang={lang}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Silos de Barita en Locación (conectado en tiempo real con Conciliación / WellSight) */}
      <BariteSilosPanel
        silos={warehouse?.metadata?.barite_silos || []}
        canEdit={canEdit}
        onSaveSilos={onSaveBariteSilos}
        lang={lang}
      />

      {/* Resumen de Lotes y Productos debajo del mapa — Agrupado Jerárquicamente (Producto -> Lotes) */}
      <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-4 w-full">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-slate-800">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {tw('stockSummaryTitle')}
            </h3>
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-zinc-50 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800 text-xs font-bold">
              <span className="text-zinc-500 uppercase">{tw('occupancyLabel')}:</span>
              <span className="font-mono font-black text-halliburton-red">{stats.pct}%</span>
              <span className="text-zinc-400">({stats.occupied}/{stats.totalSlots} · {stats.free} {tw('freeSlotsLabel').toLowerCase()})</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSidebarTab('lot')}
                className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase ${
                  sidebarTab === 'lot' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'
                }`}
              >
                {tw('stockByLotTab')} ({stockSummary.totalLotsCount})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('consolidated')}
                className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase ${
                  sidebarTab === 'consolidated' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'
                }`}
              >
                {tw('consolidatedTab')} ({stockSummary.groupedProducts.length})
              </button>
            </div>
          </div>
        </div>

        {stockSummary.groupedProducts.length === 0 ? (
          <p className="text-xs font-bold text-zinc-400 text-center py-6">{tw('noResults')}</p>
        ) : sidebarTab === 'lot' ? (
          /* Vista Jerárquica: Nivel 1 = Producto resaltado | Nivel 2 = Sub-filas de Lotes con hover suave */
          <div className="space-y-3">
            {stockSummary.groupedProducts.map((prod) => {
              const isProdActive = activeFilter?.type === 'product' && activeFilter.value === prod.product;
              return (
                <div
                  key={`${prod.product}-${prod.unit}`}
                  className={`rounded-2xl border overflow-hidden transition-all ${
                    isProdActive
                      ? 'border-halliburton-red ring-2 ring-halliburton-red/20'
                      : 'border-zinc-200 dark:border-slate-800'
                  }`}
                >
                  {/* Nivel 1: Encabezado de Producto Resaltado */}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveFilter((prev) =>
                        prev?.type === 'product' && prev.value === prod.product
                          ? null
                          : { type: 'product', value: prod.product }
                      )
                    }
                    className="w-full px-4 py-3 bg-zinc-50 dark:bg-slate-900/90 hover:bg-zinc-100/90 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-3 text-left border-b border-zinc-200/80 dark:border-slate-800"
                    style={{ borderLeft: `5px solid ${prod.color}` }}
                  >
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: prod.color }}
                      />
                      <span className="text-base font-black uppercase tracking-tight text-zinc-900 dark:text-white">
                        {prod.product}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                        {prod.lots.length} {lang === 'en' ? (prod.lots.length === 1 ? 'lot' : 'lots') : (prod.lots.length === 1 ? 'lote' : 'lotes')} &bull; {prod.count} pallet(s)
                      </span>
                    </div>
                    <span className="text-base font-mono font-black tabular-nums text-zinc-900 dark:text-white shrink-0">
                      {formatQty(prod.qty, lang)}{' '}
                      <span className="text-xs text-halliburton-red">{prod.unit}</span>
                    </span>
                  </button>

                  {/* Nivel 2: Sub-filas indentadas de Lotes con hover sutil */}
                  <div className="divide-y divide-zinc-100 dark:divide-slate-800/80 bg-white dark:bg-[#151c2c]">
                    {prod.lots.map((lotItem) => {
                      const isLotActive = activeFilter?.type === 'lot' && activeFilter.value === lotItem.lot;
                      return (
                        <div
                          key={`${prod.product}-${lotItem.lot}`}
                          onClick={() =>
                            setActiveFilter((prev) =>
                              prev?.type === 'lot' && prev.value === lotItem.lot
                                ? null
                                : { type: 'lot', value: lotItem.lot }
                            )
                          }
                          className={`pl-7 pr-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            isLotActive
                              ? 'bg-amber-50 dark:bg-amber-950/40'
                              : 'hover:bg-amber-50/60 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 flex-wrap min-w-0">
                            <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 font-mono text-xs font-black text-amber-700 dark:text-amber-300">
                              L: {lotItem.lot}
                            </span>
                            <span className="text-xs font-bold text-zinc-500 dark:text-slate-400">
                              {lotItem.count} {lotItem.count === 1 ? 'pallet' : 'pallets'}
                            </span>
                          </div>
                          <span className="text-sm font-mono font-black tabular-nums text-zinc-800 dark:text-slate-200 shrink-0 text-right">
                            {formatQty(lotItem.qty, lang)} {lotItem.unit}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Vista Acumulada compacta por Producto */
          <div className="divide-y divide-zinc-100 dark:divide-slate-800 rounded-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden">
            {stockSummary.groupedProducts.map((prod) => {
              const isProdActive = activeFilter?.type === 'product' && activeFilter.value === prod.product;
              return (
                <div
                  key={`${prod.product}-${prod.unit}`}
                  onClick={() =>
                    setActiveFilter((prev) =>
                      prev?.type === 'product' && prev.value === prod.product
                        ? null
                        : { type: 'product', value: prod.product }
                    )
                  }
                  style={{ borderLeft: `5px solid ${prod.color}` }}
                  className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isProdActive
                      ? 'bg-amber-50 dark:bg-amber-950/40'
                      : 'hover:bg-amber-50/50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black uppercase text-zinc-900 dark:text-white">{prod.product}</div>
                    <div className="text-xs text-zinc-500 dark:text-slate-400 font-semibold">
                      {prod.count} pallet(s) &bull; {prod.lots.length} {lang === 'en' ? (prod.lots.length === 1 ? 'lot' : 'lots') : (prod.lots.length === 1 ? 'lote' : 'lotes')} ({prod.lots.map((l) => l.lot).join(', ')})
                    </div>
                  </div>
                  <span className="text-base font-mono font-black tabular-nums text-halliburton-red shrink-0">
                    {formatQty(prod.qty, lang)} {prod.unit}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Vista Preliminar A4 Horizontal (1 sola hoja para conteo físico + Silos de Barita) */}
      <PrintSheetModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        warehouse={warehouse}
        sector={activeSector}
        pallets={sectorPallets}
        bariteSilos={warehouse?.metadata?.barite_silos || []}
        catalog={catalog}
        stats={stats}
        lang={lang}
      />
    </div>
  );
};

export default WarehouseMapView;
