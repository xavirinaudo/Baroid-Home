import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import Icon from '../../Icon';
import PalletCell from './PalletCell';
import PrintSheetModal from './PrintSheetModal';
import { formatQty } from '../../../utils/decimalUtils';
import { isTypingTarget } from '../../../utils/keyboardNavigation';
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
  onMoveOrSwapPallet,
  onJumpToLotTrace,
  onToast,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const jsonInputRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState(initialFilterText || '');
  const [activeFilter, setActiveFilter] = useState(null); // { type: 'partial'|'product'|'lot', value }
  const [zoomLevel, setZoomLevel] = useState(1);
  const [sidebarTab, setSidebarTab] = useState('lot'); // 'lot' | 'consolidated'
  const [selectedPalletId, setSelectedPalletId] = useState(null);
  const [focusedCoord, setFocusedCoord] = useState(null); // { zone, rIdx, cIdx }
  const [draggedPallet, setDraggedPallet] = useState(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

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
      if (u.editingSlot) map.set(u.editingSlot, u);
    });
    return map;
  }, [presenceUsers]);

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

  // Resumen por Lote y Acumulado para barra lateral derecha
  const stockSummary = useMemo(() => {
    const byLot = new Map();
    const byProd = new Map();

    sectorPallets.forEach((p) => {
      const qty = Number(p.qty ?? p.quantity ?? 0);
      const prod = p.product_name || p.product;
      const lot = p.lot_number || p.lot || 'S/L';
      const unit = p.unit || 'KG';

      const lotKey = `${prod}__${lot}__${unit}`;
      if (!byLot.has(lotKey)) {
        byLot.set(lotKey, { product: prod, lot, unit, qty: 0, count: 0, slots: [] });
      }
      const lEntry = byLot.get(lotKey);
      lEntry.qty += qty;
      lEntry.count += 1;
      lEntry.slots.push(`${p.col_label}${p.row_label}`);

      const prodKey = `${prod}__${unit}`;
      if (!byProd.has(prodKey)) {
        byProd.set(prodKey, { product: prod, unit, qty: 0, count: 0, lots: new Set(), slots: [] });
      }
      const pEntry = byProd.get(prodKey);
      pEntry.qty += qty;
      pEntry.count += 1;
      pEntry.lots.add(lot);
      pEntry.slots.push(`${p.col_label}${p.row_label}`);
    });

    return {
      byLot: Array.from(byLot.values()).sort((a, b) => a.product.localeCompare(b.product) || a.lot.localeCompare(b.lot)),
      byProd: Array.from(byProd.values()).sort((a, b) => a.product.localeCompare(b.product))
    };
  }, [sectorPallets]);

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

  const handleCellClick = useCallback(
    (pallet, zone, colId, rowId, colLabel, rowLabel) => {
      if (!pallet) {
        if (!canEdit) return;
        onOpenReception({ zone, colId, rowId, colLabel, rowLabel });
        return;
      }
      setSelectedPalletId(pallet.id);
    },
    [canEdit, onOpenReception]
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
  }, []);

  const handleDragOver = useCallback(
    (e, targetZone, targetOverride) => {
      if (!draggedPallet) return;
      const prodCat = catalogById.get(draggedPallet.product_id) || catalogByName.get(String(draggedPallet.product_name || '').toLowerCase());
      const isLiquid = (prodCat?.product_type || prodCat?.type || (draggedPallet.unit === 'LT' ? 'liquido' : 'solido')) === 'liquido';
      // ERR-19: Bloqueo HSE si arrastra líquido sobre zona sólidos sin bandeja
      if (isLiquid && (targetZone === 'solidos' || targetOverride === 'solid')) {
        e.dataTransfer.dropEffect = 'none';
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    },
    [draggedPallet, catalogById, catalogByName]
  );

  const handleDrop = useCallback(
    (e, targetPallet, targetZone, targetColId, targetRowId, targetColLabel, targetRowLabel, targetOverride) => {
      e.preventDefault();
      if (!draggedPallet || !canEdit) return;
      if (targetPallet && targetPallet.id === draggedPallet.id) {
        setDraggedPallet(null);
        return;
      }

      const prodCat = catalogById.get(draggedPallet.product_id) || catalogByName.get(String(draggedPallet.product_name || '').toLowerCase());
      const isLiquid = (prodCat?.product_type || prodCat?.type || (draggedPallet.unit === 'LT' ? 'liquido' : 'solido')) === 'liquido';
      if (isLiquid && (targetZone === 'solidos' || targetOverride === 'solid')) {
        if (onToast) onToast(tw('hseBlockTooltip'));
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
    },
    [draggedPallet, canEdit, catalogById, catalogByName, activeSector, onMoveOrSwapPallet, onToast, tw]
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

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 rounded-xl text-xs font-black uppercase tracking-wider shadow-sm transition-all"
            title={tw('printPreviewTitle')}
          >
            <Icon name="printer" size={14} />
            <span>{tw('printSheetBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider"
          >
            <Icon name="download" size={14} />
            <span className="hidden sm:inline">CSV</span>
          </button>

          {/* Cargar JSON (Archivo descargado previo) */}
          {canEdit && onImportJsonFile && (
            <>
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
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider"
                title={tw('loadJsonBtn')}
              >
                <Icon name="upload" size={14} className="text-halliburton-red" />
                <span>{tw('loadJsonBtn')}</span>
              </button>
            </>
          )}

          {/* Respaldar JSON completo */}
          {onExportJsonBackup && (
            <button
              type="button"
              onClick={onExportJsonBackup}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider"
              title={tw('backupJsonBtn')}
            >
              <Icon name="download" size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span className="hidden lg:inline">{tw('backupJsonBtn')}</span>
            </button>
          )}

          {canEditStructure && onOpenBuilder && (
            <button
              type="button"
              onClick={onOpenBuilder}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider"
            >
              <Icon name="sliders" size={14} className="text-halliburton-red" />
              <span className="hidden md:inline">{tw('tabBuilder')}</span>
            </button>
          )}

          {canEditStructure && onOpenShare && (
            <button
              type="button"
              onClick={onOpenShare}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider"
            >
              <Icon name="lock" size={14} className="text-halliburton-red" />
              <span className="hidden md:inline">{tw('sharePermissionsBtn')}</span>
            </button>
          )}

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

        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'es' ? 'Filtrar producto o lote en mapa...' : 'Filter product or lot on map...'}
              className="min-h-[38px] pl-3 pr-8 rounded-xl bg-white dark:bg-slate-900 border border-zinc-200 dark:border-slate-700 text-xs font-bold text-zinc-900 dark:text-white w-56"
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

      {/* Selected Pallet Contextual Action Bar */}
      {selectedPallet && (
        <div className="p-3 rounded-2xl bg-zinc-900 text-white flex flex-wrap items-center justify-between gap-2 shadow-lg border border-sky-500/40">
          <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-sky-500 text-slate-950 font-mono font-black">
              {selectedPallet.col_label}{selectedPallet.row_label}
            </span>
            <span className="font-black">{selectedPallet.product_name}</span>
            <span className="font-mono text-amber-300">L: {selectedPallet.lot_number}</span>
            <span className="font-mono">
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
                {tw('consumeTab')}
              </button>
            )}
            {canEdit && onOpenTransfer && (
              <button
                type="button"
                onClick={() => onOpenTransfer(selectedPallet)}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase"
              >
                {tw('transferBtn')}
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
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        </div>
      )}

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
                              editingBy={editingBySlot.get(slotKey) || null}
                              trayLabel={tw('trayLabel')}
                              freeLabel={tw('freeLabel')}
                              aisleLabel={tw('aisleLabel')}
                              deadLabel={tw('deadLabel')}
                              hseBlockTooltip={tw('hseBlockTooltip')}
                              onClick={handleCellClick}
                              onDoubleClick={handleCellDblClick}
                              onDragStart={handleDragStart}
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

      {/* Resumen de Lotes y Productos debajo del mapa en formato listado completo */}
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
                {tw('stockByLotTab')} ({stockSummary.byLot.length})
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('consolidated')}
                className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase ${
                  sidebarTab === 'consolidated' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'
                }`}
              >
                {tw('consolidatedTab')} ({stockSummary.byProd.length})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar-thick">
          {sidebarTab === 'lot' ? (
            stockSummary.byLot.length === 0 ? (
              <p className="text-xs font-bold text-zinc-400 text-center py-6">{tw('noResults')}</p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-slate-900/70 border-b border-zinc-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">{tw('productCol')}</th>
                    <th className="py-2.5 px-3">{tw('lotNumberLabel')}</th>
                    <th className="py-2.5 px-3">{tw('positionsCol')}</th>
                    <th className="py-2.5 px-4 text-right">{tw('stockTotalCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-slate-800">
                  {stockSummary.byLot.map((item) => {
                    const isActiveRow = activeFilter?.type === 'lot' && activeFilter.value === item.lot;
                    return (
                      <tr
                        key={`${item.product}-${item.lot}`}
                        onClick={() => setActiveFilter((prev) => (prev?.type === 'lot' && prev.value === item.lot ? null : { type: 'lot', value: item.lot }))}
                        className={`cursor-pointer transition-colors ${
                          isActiveRow
                            ? 'bg-amber-50 dark:bg-amber-950/40'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-black text-zinc-900 dark:text-white">{item.product}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-amber-600 dark:text-amber-400">{item.lot}</td>
                        <td className="py-2.5 px-3 text-xs font-mono font-bold text-zinc-500 dark:text-slate-400">
                          {item.count} pallet(s) &bull; {item.slots.join(', ')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-black tabular-nums text-zinc-900 dark:text-white whitespace-nowrap">
                          {formatQty(item.qty, lang)} {item.unit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : stockSummary.byProd.length === 0 ? (
            <p className="text-xs font-bold text-zinc-400 text-center py-6">{tw('noResults')}</p>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-zinc-50 dark:bg-slate-900/70 border-b border-zinc-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">{tw('productCol')}</th>
                  <th className="py-2.5 px-3">Lotes</th>
                  <th className="py-2.5 px-3">{tw('positionsCol')}</th>
                  <th className="py-2.5 px-4 text-right">{tw('stockTotalCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-slate-800">
                {stockSummary.byProd.map((item) => {
                  const isActiveRow = activeFilter?.type === 'product' && activeFilter.value === item.product;
                  return (
                    <tr
                      key={`${item.product}-${item.unit}`}
                      onClick={() => setActiveFilter((prev) => (prev?.type === 'product' && prev.value === item.product ? null : { type: 'product', value: item.product }))}
                      className={`cursor-pointer transition-colors ${
                        isActiveRow
                          ? 'bg-amber-50 dark:bg-amber-950/40'
                          : 'hover:bg-zinc-50/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-black text-zinc-900 dark:text-white">{item.product}</td>
                      <td className="py-2.5 px-3 text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                        {Array.from(item.lots).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-mono font-bold text-zinc-500 dark:text-slate-400">
                        {item.count} pallet(s)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-black tabular-nums text-halliburton-red whitespace-nowrap">
                        {formatQty(item.qty, lang)} {item.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal Vista Preliminar A4 Horizontal (1 sola hoja para conteo físico) */}
      <PrintSheetModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        warehouse={warehouse}
        sector={activeSector}
        pallets={sectorPallets}
        catalog={catalog}
        stats={stats}
        lang={lang}
      />
    </div>
  );
};

export default WarehouseMapView;
