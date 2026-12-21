import React, { memo } from 'react';
import Icon from '../../Icon';
import { getShortProductName } from '../../../data/baroidProductCatalog';
import { formatQty } from '../../../utils/decimalUtils';
import { getExpirySemaphore } from '../../../utils/lotUtils';

/**
 * Celda memoizada (React.memo) preservando 100% la estética visual de WarehouseLotsSystem:
 * - Tarjeta color-coded del producto, cantidad en mono, Lote en amber-200, barra parcial ámbar
 * - SIN botón X de borrado accidental (ERR-08)
 * - Soporte de celdas irregulares (pasillo / bloqueada), presencia en vivo (editingBy) y bloqueo HSE
 */
const PalletCell = memo(({
  zone,
  colId,
  rowId,
  colLabel,
  rowLabel,
  overrideKind,
  pallet,
  productColor,
  cardWidth,
  cardHeight,
  isSelected,
  isFocused,
  isDimmed,
  isHighlighted,
  canEdit,
  editingBy,
  trayLabel,
  freeLabel,
  aisleLabel,
  deadLabel,
  hseBlockTooltip,
  onClick,
  onDoubleClick,
  onDragStart,
  onDragOver,
  onDrop,
  lang = 'es'
}) => {
  const sizeStyle = {
    width: `${cardWidth}px`,
    height: `${cardHeight}px`,
    minWidth: `${cardWidth}px`,
    maxWidth: `${cardWidth}px`,
    minHeight: `${cardHeight}px`,
    maxHeight: `${cardHeight}px`
  };

  if (overrideKind === 'dead' || overrideKind === 'blocked' || overrideKind === 'pillar') {
    return (
      <div
        style={sizeStyle}
        className="rounded-xl border border-dashed border-zinc-300/60 dark:border-slate-800/80 bg-zinc-200/30 dark:bg-slate-900/20 flex items-center justify-center select-none opacity-45"
        title={deadLabel}
      >
        <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 dark:text-slate-600">
          {deadLabel}
        </span>
      </div>
    );
  }

  if (overrideKind === 'aisle') {
    return (
      <div
        style={sizeStyle}
        className="rounded-xl border border-zinc-300/80 dark:border-slate-700/70 bg-zinc-100/80 dark:bg-slate-800/40 flex items-center justify-center select-none"
        title={aisleLabel}
      >
        <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 dark:text-slate-500">
          {aisleLabel}
        </span>
      </div>
    );
  }

  const isTray = zone === 'liquidos' || overrideKind === 'tray';

  if (!pallet) {
    return (
      <div
        role="button"
        tabIndex={isFocused ? 0 : -1}
        onClick={() => onClick(null, zone, colId, rowId, colLabel, rowLabel)}
        onDragOver={(e) => canEdit && onDragOver(e, zone, overrideKind)}
        onDrop={(e) => canEdit && onDrop(e, null, zone, colId, rowId, colLabel, rowLabel, overrideKind)}
        style={sizeStyle}
        className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all select-none p-1 text-center ${
          canEdit ? 'cursor-pointer' : 'cursor-default'
        } ${
          isFocused ? 'ring-2 ring-halliburton-red ring-offset-1' : ''
        } ${
          isTray
            ? 'bg-purple-50/40 dark:bg-purple-950/20 border-purple-300 dark:border-purple-800/60 hover:border-purple-500 hover:bg-purple-50/80 text-purple-600 dark:text-purple-400'
            : 'bg-slate-50/80 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 hover:border-halliburton-red hover:bg-red-50/10 text-slate-400 dark:text-slate-500'
        }`}
        title={isTray ? `${trayLabel} ${colLabel}${rowLabel} (${freeLabel})` : `+ ${colLabel}${rowLabel}`}
      >
        {isTray ? (
          <div className="flex flex-col items-center justify-center leading-tight pointer-events-none">
            <span className="text-[9px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
              {trayLabel}
            </span>
            <span className="text-xs font-black tracking-wider text-purple-700 dark:text-purple-300">
              {colLabel}{rowLabel}
            </span>
            <span className="text-[8px] font-bold text-purple-500/80 dark:text-purple-400/80 uppercase">
              {freeLabel}
            </span>
          </div>
        ) : (
          <span className="text-xs font-black tracking-wider text-slate-400 dark:text-slate-600 pointer-events-none">
            + {colLabel}{rowLabel}
          </span>
        )}
      </div>
    );
  }

  const qty = Number(pallet.qty ?? pallet.quantity ?? 0);
  const cap = Number(pallet.nominal_qty ?? pallet.capacityNominal ?? qty) || 1;
  const isPartial = pallet.status === 'partial' || (cap > 0 && qty < cap);
  const pct = cap > 0 ? Math.min(100, Math.round((qty / cap) * 100)) : 100;
  const prodName = pallet.product_name || pallet.product || '';
  const lotNum = pallet.lot_number || pallet.lot || 'S/L';
  const shortName = getShortProductName(prodName);
  const expSem = getExpirySemaphore(pallet.expiry_date, pallet.lot_qc_status);

  return (
    <div
      role="button"
      tabIndex={isFocused ? 0 : -1}
      draggable={canEdit}
      onDragStart={(e) => canEdit && onDragStart(e, pallet)}
      onDragOver={(e) => canEdit && onDragOver(e, zone, overrideKind)}
      onDrop={(e) => canEdit && onDrop(e, pallet, zone, colId, rowId, colLabel, rowLabel, overrideKind)}
      onClick={() => onClick(pallet, zone, colId, rowId, colLabel, rowLabel)}
      onDoubleClick={() => onDoubleClick(pallet)}
      style={{ ...sizeStyle, backgroundColor: productColor || '#991B1B' }}
      className={`rounded-xl relative p-1.5 flex flex-col items-center justify-center select-none transition-all overflow-hidden ${
        canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        isSelected || isFocused
          ? 'ring-4 ring-sky-400 ring-offset-2 z-20 shadow-xl scale-105'
          : 'shadow-md hover:shadow-lg'
      } ${
        isPartial
          ? 'border-2 border-dashed border-amber-400 shadow-[inset_0_0_10px_rgba(245,158,11,0.3)]'
          : 'border border-white/25'
      } ${isDimmed ? 'opacity-20 grayscale contrast-75 scale-95' : ''} ${
        isHighlighted ? 'ring-4 ring-amber-400 ring-offset-2 scale-105 z-30 shadow-2xl' : ''
      }`}
      title={`${prodName} | Lote: ${lotNum} | ${formatQty(qty, lang)} ${pallet.unit}${isPartial ? ` (${pct}%)` : ''} | Pos: ${colLabel}${rowLabel}`}
    >
      {/* Posición discreta esquina superior izquierda */}
      <span className="absolute top-1 left-1.5 text-[8px] font-mono font-black text-white/75 pointer-events-none">
        {colLabel}{rowLabel}
      </span>

      {/* Semáforo vencimiento / QC Hold (esquina sup. derecha) */}
      {expSem.level !== 'none' && expSem.level !== 'green' && (
        <span
          className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full border border-white shadow ${
            expSem.level === 'red' ? 'bg-red-500 animate-ping' : 'bg-amber-400'
          }`}
          title={expSem.status === 'qc_hold' ? 'QC HOLD' : `Exp: ${pallet.expiry_date}`}
        />
      )}

      {/* Presencia en Vivo: Otro usuario editando este slot */}
      {editingBy && (
        <div
          className="absolute inset-x-0 top-0 px-1 py-0.5 text-[8px] font-black uppercase text-white flex items-center justify-center gap-1 z-20 shadow"
          style={{ backgroundColor: editingBy.color || '#0284C7' }}
        >
          <Icon name="edit-3" size={9} />
          <span className="truncate">{editingBy.initials}</span>
        </div>
      )}

      {/* Contenido Central — Idéntico al estilo actual */}
      <div className="flex flex-col items-center justify-center text-center w-full gap-0.5 leading-none pointer-events-none mt-1">
        <span
          className="text-[10px] font-black uppercase text-white tracking-tight drop-shadow max-w-[96%] overflow-hidden line-clamp-2 text-center"
          style={{ lineHeight: '1.08' }}
        >
          {shortName}
        </span>
        <span className="text-[12px] font-black text-white font-mono tabular-nums tracking-tight drop-shadow">
          {formatQty(qty, lang)} {pallet.unit}
        </span>
        <span className="text-[9.5px] font-black text-amber-200 font-mono tracking-tight drop-shadow truncate max-w-[95%]">
          L: {lotNum}
        </span>
        {isPartial && (
          <span className="bg-amber-500 text-slate-950 text-[7.5px] font-black px-1 py-0.5 rounded uppercase tracking-wider shadow-sm">
            {pct}%
          </span>
        )}
      </div>

      {/* Barra de nivel ámbar para parciales */}
      {isPartial && (
        <div
          className="absolute bottom-0 left-0 h-[3px] bg-amber-400 shadow-[0_0_6px_#f59e0b]"
          style={{ width: `${pct}%` }}
        />
      )}
    </div>
  );
});

PalletCell.displayName = 'PalletCell';

export default PalletCell;
