import React, { useState, useEffect, useMemo } from 'react';
import Icon from '../../Icon';
import { ALL_ALPHABET } from '../../../data/baroidProductCatalog';
import { useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

const cloneLayout = (cfg) => JSON.parse(JSON.stringify(cfg || { zones: {}, cell_overrides: {} }));

const nextAvailableColLetter = (existingCols = []) => {
  const used = new Set(existingCols.map((c) => c.label));
  const free = ALL_ALPHABET.find((ch) => !used.has(ch));
  return free || `C${existingCols.length + 1}`;
};

const nextAvailableRowLabel = (existingRows = []) => {
  const nums = existingRows.map((r) => parseInt(r.label, 10)).filter((n) => !Number.isNaN(n));
  const max = nums.length > 0 ? Math.max(...nums) : 0;
  return String(max + 1);
};

/**
 * Constructor Visual de Almacén ("Armar a Gusto"):
 * - Selección múltiple de filas o columnas arbitrarias (checkbox, Ctrl+Click, Shift+Click)
 * - Borrado arbitrario de filas/columnas + Insertar Antes/Después + Mantener letras o Reindexar
 * - Pincel de geometría irregular (Sólido, Bandeja Antiderrame, Pasillo, Espacio Muerto)
 * - HARD BLOCK en StockConflictModal con Auto-Reubicación 1-Clic (sin forzar borrado destructivo)
 */
const WarehouseBuilderView = ({
  warehouse,
  sector,
  pallets = [],
  canEditStructure = false,
  onSaveLayout,
  onCreateSector,
  onToast,
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  const [sectorName, setSectorName] = useState(sector?.name || 'Zona de Productos Químicos');
  const [layout, setLayout] = useState(() => cloneLayout(sector?.layout_config));
  const [isDirty, setIsDirty] = useState(false);
  const [activeZone, setActiveZone] = useState(() => {
    const keys = Object.keys(sector?.layout_config?.zones || {});
    return keys[0] || 'mixto';
  });
  const [brush, setBrush] = useState('select'); // 'select' | 'solid' | 'tray' | 'aisle' | 'dead'
  const [reindexLabels, setReindexLabels] = useState(false);
  const [selectedCols, setSelectedCols] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [lastClickedIdx, setLastClickedIdx] = useState(null);
  const [conflictModal, setConflictModal] = useState(null); // { conflicts: [], autoPlan: [] }
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEscapeStack(
    selectedCols.length > 0 || selectedRows.length > 0 || Boolean(conflictModal),
    () => {
      if (conflictModal) setConflictModal(null);
      else {
        setSelectedCols([]);
        setSelectedRows([]);
      }
    },
    25
  );

  useEffect(() => {
    if (!sector) return;
    setSectorName(sector.name || '');
    const cloned = cloneLayout(sector.layout_config);
    setLayout(cloned);
    const zKeys = Object.keys(cloned.zones || {});
    if (zKeys.length > 0 && !zKeys.includes(activeZone)) {
      setActiveZone(zKeys[0]);
    }
    setSelectedCols([]);
    setSelectedRows([]);
    setConflictModal(null);
    setIsDirty(false);
  }, [sector?.id]);

  const zoneKeys = Object.keys(layout.zones || {});
  const zoneCfg = layout.zones?.[activeZone] || { row_ids: [], col_ids: [] };
  const cols = zoneCfg.col_ids || [];
  const rows = zoneCfg.row_ids || [];
  const overrides = layout.cell_overrides || {};

  const sectorPallets = useMemo(
    () => pallets.filter((p) => p.sector_id === sector?.id && (p.status === 'full' || p.status === 'partial')),
    [pallets, sector?.id]
  );

  const palletBySlot = useMemo(() => {
    const map = new Map();
    sectorPallets.forEach((p) => {
      map.set(`${p.zone}:${p.col_id}:${p.row_id}`, p);
    });
    return map;
  }, [sectorPallets]);

  if (!sector) {
    return (
      <div className="p-8 text-center bg-white dark:bg-[#151c2c] rounded-3xl border border-zinc-200 dark:border-slate-800">
        <p className="text-sm font-bold text-zinc-400">{tw('loadingLabel')}</p>
      </div>
    );
  }

  const updateZone = (updater) => {
    setIsDirty(true);
    setLayout((prev) => {
      const next = cloneLayout(prev);
      const z = next.zones[activeZone] || { row_ids: [], col_ids: [] };
      next.zones[activeZone] = updater(z, next);
      return next;
    });
  };

  const toggleColSelection = (colId, idx, e) => {
    setSelectedRows([]);
    if (e?.shiftKey && lastClickedIdx !== null && selectedCols.length > 0) {
      const start = Math.min(lastClickedIdx, idx);
      const end = Math.max(lastClickedIdx, idx);
      const range = cols.slice(start, end + 1).map((c) => c.id);
      setSelectedCols((prev) => Array.from(new Set([...prev, ...range])));
    } else {
      setSelectedCols((prev) => (prev.includes(colId) ? prev.filter((id) => id !== colId) : [...prev, colId]));
      setLastClickedIdx(idx);
    }
  };

  const toggleRowSelection = (rowId, idx, e) => {
    setSelectedCols([]);
    if (e?.shiftKey && lastClickedIdx !== null && selectedRows.length > 0) {
      const start = Math.min(lastClickedIdx, idx);
      const end = Math.max(lastClickedIdx, idx);
      const range = rows.slice(start, end + 1).map((r) => r.id);
      setSelectedRows((prev) => Array.from(new Set([...prev, ...range])));
    } else {
      setSelectedRows((prev) => (prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]));
      setLastClickedIdx(idx);
    }
  };

  const applyLabelsNormalization = (list, kind) => {
    if (!reindexLabels) return list.map((item, i) => ({ ...item, order: i + 1 }));
    return list.map((item, i) => ({
      ...item,
      label: kind === 'col' ? (ALL_ALPHABET[i] || `C${i + 1}`) : String(i + 1),
      order: i + 1
    }));
  };

  const handleAddCol = (insertIndex = null) => {
    updateZone((z) => {
      if (z.col_ids.length >= 26) return z;
      const newLabel = nextAvailableColLetter(z.col_ids);
      const newCol = { id: `c_${newLabel}_${Date.now().toString(36).slice(-3)}`, label: newLabel, order: z.col_ids.length + 1 };
      const copy = [...z.col_ids];
      if (insertIndex === null) copy.push(newCol);
      else copy.splice(insertIndex, 0, newCol);
      return { ...z, col_ids: applyLabelsNormalization(copy, 'col') };
    });
  };

  const handleAddRow = (insertIndex = null) => {
    updateZone((z) => {
      if (z.row_ids.length >= 20) return z;
      const newLabel = nextAvailableRowLabel(z.row_ids);
      const newRow = { id: `r_${newLabel}_${Date.now().toString(36).slice(-3)}`, label: newLabel, order: z.row_ids.length + 1 };
      const copy = [...z.row_ids];
      if (insertIndex === null) copy.push(newRow);
      else copy.splice(insertIndex, 0, newRow);
      return { ...z, row_ids: applyLabelsNormalization(copy, 'row') };
    });
  };

  // Cantidad de pallets dentro de las filas/columnas seleccionadas actualmente
  const selectedAffectedCount = useMemo(() => {
    if (selectedCols.length === 0 && selectedRows.length === 0) return 0;
    return sectorPallets.filter(
      (p) =>
        p.zone === activeZone &&
        (selectedCols.includes(p.col_id) || selectedRows.includes(p.row_id))
    ).length;
  }, [sectorPallets, activeZone, selectedCols, selectedRows]);

  const handleDeleteSelected = () => {
    if (selectedCols.length > 0) {
      if (cols.length - selectedCols.length < 1) {
        if (onToast) onToast(tw('minRowColWarn'));
        return;
      }
      const nextDraft = cloneLayout(layout);
      const remaining = nextDraft.zones[activeZone].col_ids.filter((c) => !selectedCols.includes(c.id));
      nextDraft.zones[activeZone].col_ids = applyLabelsNormalization(remaining, 'col');

      // Hard Block inmediato si hay pallets en las columnas seleccionadas
      const check = computeConflictsAndRelocations(nextDraft);
      if (check.conflicts.length > 0) {
        setLayout(nextDraft);
        setIsDirty(true);
        setSelectedCols([]);
        setConflictModal(check);
        return;
      }
      setLayout(nextDraft);
      setIsDirty(true);
      setSelectedCols([]);
    } else if (selectedRows.length > 0) {
      if (rows.length - selectedRows.length < 1) {
        if (onToast) onToast(tw('minRowColWarn'));
        return;
      }
      const nextDraft = cloneLayout(layout);
      const remaining = nextDraft.zones[activeZone].row_ids.filter((r) => !selectedRows.includes(r.id));
      nextDraft.zones[activeZone].row_ids = applyLabelsNormalization(remaining, 'row');

      const check = computeConflictsAndRelocations(nextDraft);
      if (check.conflicts.length > 0) {
        setLayout(nextDraft);
        setIsDirty(true);
        setSelectedRows([]);
        setConflictModal(check);
        return;
      }
      setLayout(nextDraft);
      setIsDirty(true);
      setSelectedRows([]);
    }
  };

  const handlePaintSelectedBlock = (overrideKind) => {
    setIsDirty(true);
    setLayout((prev) => {
      const next = cloneLayout(prev);
      if (!next.cell_overrides) next.cell_overrides = {};
      if (selectedCols.length > 0) {
        selectedCols.forEach((cid) => {
          rows.forEach((r) => {
            const k = `${activeZone}:${cid}:${r.id}`;
            if (overrideKind === 'clear') delete next.cell_overrides[k];
            else next.cell_overrides[k] = overrideKind;
          });
        });
      } else if (selectedRows.length > 0) {
        selectedRows.forEach((rid) => {
          cols.forEach((c) => {
            const k = `${activeZone}:${c.id}:${rid}`;
            if (overrideKind === 'clear') delete next.cell_overrides[k];
            else next.cell_overrides[k] = overrideKind;
          });
        });
      }
      return next;
    });
  };

  const handleCellClick = (colId, rowId) => {
    if (!canEditStructure || brush === 'select') return;
    setIsDirty(true);
    const key = `${activeZone}:${colId}:${rowId}`;
    setLayout((prev) => {
      const next = cloneLayout(prev);
      if (!next.cell_overrides) next.cell_overrides = {};
      if (brush === 'solid') {
        delete next.cell_overrides[key];
      } else if (next.cell_overrides[key] === brush) {
        delete next.cell_overrides[key];
      } else {
        next.cell_overrides[key] = brush;
      }
      return next;
    });
  };

  // Pre-verificación local de conflictos de stock + cálculo de plan de auto-reubicación
  const computeConflictsAndRelocations = (targetLayout) => {
    const conflicts = [];
    const survivingOccupied = new Set();

    for (const p of sectorPallets) {
      const z = targetLayout.zones?.[p.zone];
      const colOk = Boolean(z?.col_ids?.some((c) => c.id === p.col_id));
      const rowOk = Boolean(z?.row_ids?.some((r) => r.id === p.row_id));
      const ov = targetLayout.cell_overrides?.[`${p.zone}:${p.col_id}:${p.row_id}`];
      const cellBlocked = ov === 'dead' || ov === 'aisle' || ov === 'blocked' || ov === 'pillar';

      if (!colOk || !rowOk || cellBlocked) {
        conflicts.push(p);
      } else {
        survivingOccupied.add(`${p.zone}:${p.col_id}:${p.row_id}`);
      }
    }

    if (conflicts.length === 0) return { conflicts: [], autoPlan: [] };

    const autoPlan = [];
    const reserved = new Set(survivingOccupied);

    for (const p of conflicts) {
      const z = targetLayout.zones?.[p.zone];
      let targetSlot = null;
      if (z) {
        outer: for (const r of z.row_ids || []) {
          for (const c of z.col_ids || []) {
            const k = `${p.zone}:${c.id}:${r.id}`;
            const ov = targetLayout.cell_overrides?.[k];
            if (ov === 'dead' || ov === 'aisle' || ov === 'blocked' || ov === 'pillar') continue;
            if (reserved.has(k)) continue;
            targetSlot = {
              pallet_id: p.id,
              product_name: p.product_name,
              lot_number: p.lot_number,
              from_label: `${p.col_label}${p.row_label}`,
              to_zone: p.zone,
              to_col_id: c.id,
              to_row_id: r.id,
              to_col_label: c.label,
              to_row_label: r.label
            };
            reserved.add(k);
            break outer;
          }
        }
      }
      if (targetSlot) autoPlan.push(targetSlot);
    }

    return { conflicts, autoPlan };
  };

  const handleSave = async (relocations = []) => {
    if (!canEditStructure) return;
    setStatusMsg('');

    if (relocations.length === 0) {
      const check = computeConflictsAndRelocations(layout);
      if (check.conflicts.length > 0) {
        setConflictModal(check);
        return;
      }
    }

    setBusy(true);
    try {
      const res = await onSaveLayout({
        sectorId: sector.id,
        name: sectorName.trim() || sector.name,
        sectorType: sector.sector_type,
        layoutConfig: layout,
        relocations
      });
      if (res?.status === 'BLOCKED_OCCUPIED') {
        const check = computeConflictsAndRelocations(layout);
        setConflictModal(check);
      } else {
        setConflictModal(null);
        setIsDirty(false);
        setStatusMsg(lang === 'es' ? '✓ Diseño de almacén guardado y sincronizado en tiempo real.' : '✓ Warehouse layout saved and synced in real time.');
      }
    } catch (err) {
      setStatusMsg(`❌ ${String(err?.message || err)}`);
    } finally {
      setBusy(false);
    }
  };

  const hasSelection = selectedCols.length > 0 || selectedRows.length > 0;
  const selectionKind = selectedCols.length > 0 ? (lang === 'es' ? 'columna(s)' : 'column(s)') : (lang === 'es' ? 'fila(s)' : 'row(s)');
  const selectionCount = selectedCols.length || selectedRows.length;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header & Brush Toolbar */}
      <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-1.5 h-6 bg-halliburton-red rounded-full" />
            <div>
              <h2 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white leading-none">
                {tw('builderTitle')}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">
                {tw('builderSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isDirty && canEditStructure && (
              <>
                <span className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[11px] font-black uppercase animate-pulse">
                  ● {tw('unsavedChangesBadge')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLayout(cloneLayout(sector.layout_config));
                    setSectorName(sector.name || '');
                    setIsDirty(false);
                    setSelectedCols([]);
                    setSelectedRows([]);
                  }}
                  className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase text-zinc-600 dark:text-slate-300"
                >
                  {tw('resetDraftBtn')}
                </button>
              </>
            )}
            {onCreateSector && canEditStructure && (
              <button
                type="button"
                onClick={onCreateSector}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200"
              >
                + {lang === 'es' ? 'Nuevo Sector' : 'New Sector'}
              </button>
            )}
            <button
              type="button"
              disabled={!canEditStructure || busy}
              onClick={() => handleSave([])}
              className={`px-5 py-2.5 btn-primary rounded-xl text-xs font-black uppercase tracking-wider shadow-md flex items-center gap-1.5 disabled:opacity-40 ${
                isDirty ? 'ring-4 ring-halliburton-red/30' : ''
              }`}
            >
              <Icon name="save" size={14} />
              <span>{busy ? tw('loadingLabel') : tw('saveLayoutBtn')}</span>
            </button>
          </div>
        </div>

        {!canEditStructure && (
          <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs font-bold text-sky-700 dark:text-sky-300">
            {lang === 'es'
              ? 'Modo vista previa: solo el Administrador (Owner) del almacén puede modificar filas, columnas y estructura.'
              : 'Preview mode: only the Warehouse Admin (Owner) can modify rows, columns, and structure.'}
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}

        {/* Controls Row: Sector Name, Zone Switcher, Brush Tools, Label Mode */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-100 dark:border-slate-800">
          <input
            type="text"
            disabled={!canEditStructure}
            value={sectorName}
            onChange={(e) => setSectorName(e.target.value)}
            className="min-h-[40px] px-3.5 rounded-xl bg-zinc-50 dark:bg-slate-900 border border-zinc-200 dark:border-slate-700 text-sm font-black text-zinc-900 dark:text-white"
          />

          {zoneKeys.length > 1 && (
            <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800">
              {zoneKeys.map((zk) => (
                <button
                  key={zk}
                  type="button"
                  onClick={() => { setActiveZone(zk); setSelectedCols([]); setSelectedRows([]); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase ${
                    activeZone === zk ? 'bg-halliburton-red text-white shadow' : 'text-zinc-500'
                  }`}
                >
                  {zk}
                </button>
              ))}
            </div>
          )}

          {/* Paint Brushes */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'select', label: tw('brushSelect'), icon: 'mouse-pointer' },
              { id: 'solid', label: tw('brushSolid'), icon: 'box' },
              { id: 'tray', label: tw('brushTray'), icon: 'droplets' },
              { id: 'aisle', label: tw('brushAisle'), icon: 'columns' },
              { id: 'dead', label: tw('brushDead'), icon: 'slash' }
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                disabled={!canEditStructure}
                onClick={() => setBrush(b.id)}
                className={`px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all flex items-center gap-1.5 ${
                  brush === b.id
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-halliburton-red shadow'
                    : 'bg-zinc-50 dark:bg-slate-900 text-zinc-600 dark:text-slate-300 border-zinc-200 dark:border-slate-700'
                }`}
              >
                <Icon name={b.icon} size={13} />
                <span>{b.label}</span>
              </button>
            ))}
          </div>

          <label className="ml-auto flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={reindexLabels}
              onChange={(e) => setReindexLabels(e.target.checked)}
              className="accent-halliburton-red"
            />
            <span>{reindexLabels ? tw('reindexLabelsMode') : tw('keepLabelsMode')}</span>
          </label>
        </div>
      </div>

      {/* Interactive Blueprint Grid with Selectable Row & Column Headers */}
      <div className="bg-white dark:bg-[#151c2c] p-5 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm overflow-x-auto custom-scrollbar-thick">
        <div className="inline-block min-w-full">
          {/* Column Headers */}
          <div className="flex items-center gap-2 mb-2 pl-16">
            {cols.map((col, idx) => {
              const isSel = selectedCols.includes(col.id);
              return (
                <button
                  key={col.id}
                  type="button"
                  disabled={!canEditStructure}
                  onClick={(e) => toggleColSelection(col.id, idx, e)}
                  className={`w-[92px] h-9 rounded-xl border-2 text-xs font-black uppercase flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                    isSel
                      ? 'bg-halliburton-red text-white border-halliburton-red shadow-md'
                      : 'bg-zinc-100 dark:bg-slate-800 text-zinc-700 dark:text-slate-200 border-zinc-200 dark:border-slate-700 hover:border-halliburton-red'
                  }`}
                >
                  <span>{isSel ? '☑' : '☐'}</span>
                  <span className="font-mono">{col.label}</span>
                </button>
              );
            })}
            {canEditStructure && (
              <button
                type="button"
                onClick={() => handleAddCol(null)}
                className="h-9 px-3 rounded-xl border-2 border-dashed border-zinc-300 dark:border-slate-700 hover:border-halliburton-red text-xs font-black text-zinc-500 hover:text-halliburton-red shrink-0"
              >
                {tw('addColBtn')}
              </button>
            )}
          </div>

          {/* Rows */}
          <div className="space-y-2">
            {rows.map((row, rIdx) => {
              const isRowSel = selectedRows.includes(row.id);
              return (
                <div key={row.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEditStructure}
                    onClick={(e) => toggleRowSelection(row.id, rIdx, e)}
                    className={`w-14 h-[68px] rounded-xl border-2 text-xs font-black flex items-center justify-center gap-1 transition-all shrink-0 ${
                      isRowSel
                        ? 'bg-halliburton-red text-white border-halliburton-red shadow-md'
                        : 'bg-zinc-100 dark:bg-slate-800 text-zinc-700 dark:text-slate-200 border-zinc-200 dark:border-slate-700 hover:border-halliburton-red'
                    }`}
                  >
                    <span>{isRowSel ? '☑' : '☐'}</span>
                    <span className="font-mono">{row.label}</span>
                  </button>

                  {cols.map((col) => {
                    const key = `${activeZone}:${col.id}:${row.id}`;
                    const ov = overrides[key];
                    const occ = palletBySlot.get(key);
                    const inSelected = selectedCols.includes(col.id) || isRowSel;

                    let cellStyle = 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-500';
                    let cellBadge = `${col.label}${row.label}`;
                    if (ov === 'tray' || (activeZone === 'liquidos' && !ov)) {
                      cellStyle = 'bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800 text-purple-700 dark:text-purple-300';
                      cellBadge = `${tw('trayLabel')} ${col.label}${row.label}`;
                    } else if (ov === 'aisle') {
                      cellStyle = 'bg-zinc-200/70 dark:bg-slate-800/80 border-zinc-400 dark:border-slate-600 text-zinc-600 dark:text-slate-400';
                      cellBadge = tw('aisleLabel');
                    } else if (ov === 'dead') {
                      cellStyle = 'bg-zinc-900/10 dark:bg-black/40 border-dashed border-zinc-400/50 text-zinc-400 opacity-60';
                      cellBadge = tw('deadLabel');
                    }

                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={!canEditStructure}
                        onClick={() => handleCellClick(col.id, row.id)}
                        className={`w-[92px] h-[68px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-center text-center transition-all shrink-0 ${cellStyle} ${
                          inSelected ? 'ring-2 ring-halliburton-red bg-red-500/10' : ''
                        } ${occ ? 'border-amber-500 shadow-sm' : ''}`}
                      >
                        <span className="text-[10px] font-black font-mono uppercase">{cellBadge}</span>
                        {occ && (
                          <span className="mt-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[8px] font-black uppercase truncate max-w-full">
                            ⚠ {occ.product_name.slice(0, 10)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {canEditStructure && (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => handleAddRow(null)}
                className="w-14 py-2 rounded-xl border-2 border-dashed border-zinc-300 dark:border-slate-700 hover:border-halliburton-red text-xs font-black text-zinc-500 hover:text-halliburton-red"
              >
                {tw('addRowBtn')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Floating Contextual Bar for Selected Rows/Columns */}
      {hasSelection && canEditStructure && (
        <div className="sticky bottom-4 z-30 p-3.5 rounded-2xl bg-zinc-900 text-white shadow-2xl border border-halliburton-red/60 flex flex-wrap items-center justify-between gap-3 animate-modal-in">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <span className="w-2.5 h-2.5 rounded-full bg-halliburton-red" />
            <span>{tw('selectedCountBanner', { count: selectionCount, kind: selectionKind })}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (selectedCols.length > 0) {
                  const firstIdx = cols.findIndex((c) => c.id === selectedCols[0]);
                  handleAddCol(Math.max(0, firstIdx));
                } else {
                  const firstIdx = rows.findIndex((r) => r.id === selectedRows[0]);
                  handleAddRow(Math.max(0, firstIdx));
                }
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-black uppercase"
            >
              {tw('insertBeforeBtn')}
            </button>
            <button
              type="button"
              onClick={() => handlePaintSelectedBlock('tray')}
              className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-xs font-black uppercase"
            >
              {tw('brushTray')}
            </button>
            <button
              type="button"
              onClick={() => handlePaintSelectedBlock('aisle')}
              className="px-3 py-1.5 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-xs font-black uppercase"
            >
              {tw('brushAisle')}
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="px-3.5 py-1.5 rounded-xl bg-halliburton-red hover:bg-red-700 text-xs font-black uppercase flex items-center gap-1.5"
            >
              <Icon name="trash-2" size={13} />
              <span>
                {tw('deleteSelectedBtn')}
                {selectedAffectedCount > 0 ? ` (⚠ ${selectedAffectedCount})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => { setSelectedCols([]); setSelectedRows([]); }}
              className="p-1.5 rounded-xl hover:bg-zinc-800 text-zinc-400 hover:text-white"
            >
              <Icon name="x" size={15} />
            </button>
          </div>
        </div>
      )}

      {/* StockConflictModal (HARD BLOCK — Auto-Relocate or Manual Move ONLY) */}
      {conflictModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#151c2c] rounded-[2.5rem] border-2 border-red-500 shadow-2xl overflow-hidden animate-modal-in">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-100 dark:bg-red-950/60 text-halliburton-red flex items-center justify-center shrink-0">
                  <Icon name="shield-alert" size={22} />
                </div>
                <div>
                  <h3 className="title-font text-lg font-black uppercase italic text-zinc-900 dark:text-white">
                    {tw('conflictModalTitle')}
                  </h3>
                  <p className="text-xs font-semibold text-zinc-600 dark:text-slate-300 mt-1">
                    {tw('conflictModalDesc')}
                  </p>
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto custom-scrollbar divide-y divide-zinc-200 dark:divide-slate-800 rounded-2xl border border-zinc-200 dark:border-slate-800">
                {conflictModal.conflicts.map((p) => {
                  const planned = conflictModal.autoPlan.find((a) => a.pallet_id === p.id);
                  return (
                    <div key={p.id} className="p-3 text-xs flex items-center justify-between gap-2 bg-zinc-50 dark:bg-slate-900/50">
                      <div>
                        <span className="font-mono font-black text-halliburton-red">{p.col_label}{p.row_label}</span>
                        <span className="ml-2 font-bold text-zinc-900 dark:text-white">{p.product_name}</span>
                        <span className="ml-1.5 font-mono text-zinc-500">({p.lot_number})</span>
                      </div>
                      {planned && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-mono font-black">
                          &rarr; {planned.to_col_label}{planned.to_row_label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 pt-2">
                {conflictModal.autoPlan.length === conflictModal.conflicts.length && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSave(conflictModal.autoPlan)}
                    className="w-full min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-lg flex items-center justify-center gap-2"
                  >
                    <Icon name="check-circle" size={16} />
                    <span>{tw('autoRelocateBtn', { count: conflictModal.conflicts.length })}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConflictModal(null)}
                  className="w-full min-h-[44px] rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200"
                >
                  {tw('cancelManualMoveBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WarehouseBuilderView;
