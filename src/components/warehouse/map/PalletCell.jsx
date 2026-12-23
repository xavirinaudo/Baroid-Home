import React, { memo, useState } from 'react';
import Icon from '../../Icon';
import { getShortProductName } from '../../../data/baroidProductCatalog';
import { formatQty } from '../../../utils/decimalUtils';
import { getExpirySemaphore } from '../../../utils/lotUtils';

/**
 * Celda memoizada (React.memo) con interactividad completa y 60 FPS:
 * - Botón Copiar (📋) esquina sup. izq. y Vaciar/Eliminar (✕) esquina sup. der. (con confirmación)
 * - Modo Pegar (celdas vacías resaltadas en azul para pegar en 1 clic)
 * - Drag & Drop con estado local de hover (cero re-render del resto de la grilla)
 * - Soporte de celdas irregulares (pasillo / bloqueada), presencia en vivo y bloqueo HSE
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
  hasCopiedPallet,
  editingBy,
  trayLabel,
  freeLabel,
  aisleLabel,
  deadLabel,
  dropHereLabel,
  swapWithLabel,
  onClick,
  onDoubleClick,
  onCopyPallet,
  onQuickDeletePallet,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  lang = 'es'
}) => {
  const [isDragTarget, setIsDragTarget] = useState(false);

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

  const handleLocalDragOver = (e) => {
    if (!canEdit) return;
    const allowed = onDragOver(e, zone, overrideKind);
    if (allowed !== false && !isDragTarget) setIsDragTarget(true);
  };

  const handleLocalDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragTarget(false);
    }
  };

  const handleLocalDrop = (e) => {
    setIsDragTarget(false);
    if (canEdit) {
      onDrop(e, pallet || null, zone, colId, rowId, colLabel, rowLabel, overrideKind);
    }
  };

  if (!pallet) {
    return (
      <div
        role="button"
        tabIndex={isFocused ? 0 : -1}
        onClick={() => onClick(null, zone, colId, rowId, colLabel, rowLabel)}
        onDragOver={handleLocalDragOver}
        onDragLeave={handleLocalDragLeave}
        onDrop={handleLocalDrop}
        style={sizeStyle}
        className={`relative rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all select-none p-1 text-center overflow-hidden ${
          canEdit ? 'cursor-pointer' : 'cursor-default'
        } ${
          isFocused ? 'ring-2 ring-halliburton-red ring-offset-1' : ''
        } ${
          editingBy ? 'ring-2 ring-sky-400 ring-offset-1 border-sky-400 bg-sky-50/60 dark:bg-sky-950/30' : ''
        } ${
          isDragTarget
            ? 'bg-emerald-100/90 dark:bg-emerald-950/60 border-emerald-500 ring-4 ring-emerald-400 scale-105 shadow-xl text-emerald-700 dark:text-emerald-300'
            : hasCopiedPallet && canEdit
              ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900/50 hover:scale-105 text-blue-600 dark:text-blue-300'
              : isTray
                ? 'bg-purple-50/40 dark:bg-purple-950/20 border-purple-300 dark:border-purple-800/60 hover:border-purple-500 hover:bg-purple-50/80 text-purple-600 dark:text-purple-400'
                : 'bg-slate-50/80 dark:bg-slate-800/20 border-slate-200 dark:border-slate-800 hover:border-halliburton-red hover:bg-red-50/10 text-slate-400 dark:text-slate-500'
        }`}
        title={
          editingBy
            ? `${editingBy.name} ${lang === 'en' ? 'is editing this slot' : 'está editando esta celda'} (${colLabel}${rowLabel})`
            : hasCopiedPallet && canEdit
              ? `${lang === 'es' ? 'Pegar en' : 'Paste at'} ${colLabel}${rowLabel}`
              : isTray
                ? `${trayLabel} ${colLabel}${rowLabel} (${freeLabel})`
                : `+ ${colLabel}${rowLabel}`
        }
      >
        {editingBy && (
          <div
            className="absolute inset-x-0 bottom-0 px-1 py-0.5 text-[8px] font-black uppercase text-white flex items-center justify-center gap-1 z-20 shadow animate-pulse"
            style={{ backgroundColor: editingBy.color || '#0284C7' }}
          >
            <Icon name="edit-3" size={9} />
            <span className="truncate">{editingBy.initials}</span>
          </div>
        )}
        {isDragTarget ? (
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <Icon name="arrow-down" size={16} className="text-emerald-600 dark:text-emerald-400" />
            <span className="text-[9px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              {dropHereLabel}
            </span>
          </div>
        ) : hasCopiedPallet && canEdit ? (
          <span className="text-[10px] font-black text-blue-600 dark:text-blue-300 flex items-center gap-1 uppercase tracking-wider pointer-events-none">
            <Icon name="copy" size={11} /> {lang === 'es' ? 'Pegar' : 'Paste'} {colLabel}{rowLabel}
          </span>
        ) : isTray ? (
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
      onDragEnd={() => onDragEnd && onDragEnd()}
      onDragOver={handleLocalDragOver}
      onDragLeave={handleLocalDragLeave}
      onDrop={handleLocalDrop}
      onClick={() => onClick(pallet, zone, colId, rowId, colLabel, rowLabel)}
      onDoubleClick={() => onDoubleClick(pallet)}
      style={{ ...sizeStyle, backgroundColor: productColor || '#991B1B' }}
      className={`rounded-xl relative p-1 pt-3.5 flex flex-col items-center justify-center select-none transition-all overflow-hidden ${
        canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        isDragTarget
          ? 'ring-4 ring-sky-400 ring-offset-2 scale-105 z-30 shadow-2xl'
          : isSelected || isFocused
            ? 'ring-4 ring-sky-400 ring-offset-2 z-20 shadow-xl scale-105'
            : 'shadow-md hover:shadow-lg'
      } ${
        isPartial
          ? 'border-2 border-dashed border-amber-400 shadow-[inset_0_0_10px_rgba(245,158,11,0.3)]'
          : 'border border-white/25'
      } ${isDimmed ? 'opacity-20 grayscale contrast-75 scale-95' : ''} ${
        isHighlighted
          ? 'ring-4 ring-white shadow-[0_0_0_6px_rgba(245,158,11,0.9),0_10px_24px_rgba(0,0,0,0.45)] scale-105 z-30'
          : editingBy
            ? 'ring-2 ring-sky-400 ring-offset-1 z-20'
            : ''
      }`}
      title={`${prodName} | ${lang === 'en' ? 'Lot' : 'Lote'}: ${lotNum} | ${formatQty(qty, lang)} ${pallet.unit}${isPartial ? ` (${pct}%)` : ''} | Pos: ${colLabel}${rowLabel}${editingBy ? ` | ✏️ ${editingBy.name}` : ''}`}
    >
      {/* Overlay Swap cuando se arrastra otro pallet encima */}
      {isDragTarget && (
        <div className="absolute inset-0 bg-sky-950/85 rounded-xl flex flex-col items-center justify-center z-30 text-white font-bold p-1 pointer-events-none">
          <Icon name="refresh-cw" size={15} className="text-sky-300 mb-0.5" />
          <span className="text-[9px] font-black uppercase tracking-wider text-center leading-none">
            {swapWithLabel}
          </span>
        </div>
      )}

      {/* Botón Copiar (Esquina Sup. Izquierda) */}
      {canEdit && onCopyPallet && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onCopyPallet(pallet);
          }}
          className="absolute top-1 left-1 w-[18px] h-[18px] rounded-md bg-slate-900/60 border border-white/40 text-white flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-blue-600 hover:scale-110 transition-all z-10"
          title={lang === 'es' ? 'Copiar pallet (Ctrl+C)' : 'Copy pallet (Ctrl+C)'}
        >
          <Icon name="copy" size={10} />
        </button>
      )}

      {/* Botón Eliminar / Vaciar con confirmación (Esquina Sup. Derecha) */}
      {canEdit && onQuickDeletePallet && (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onQuickDeletePallet(pallet);
          }}
          className="absolute top-1 right-1 w-[18px] h-[18px] rounded-md bg-red-600/90 border border-white/60 text-white flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-red-700 hover:scale-110 transition-all z-10 shadow-sm"
          title={lang === 'es' ? 'Vaciar / Eliminar pallet a 0' : 'Empty / Delete pallet to 0'}
        >
          <Icon name="x" size={11} />
        </button>
      )}

      {/* Indicador de pallet pendiente de sincronizar (creado sin señal) */}
      {pallet._offlinePending && !isHighlighted && (
        <span
          className="absolute bottom-1 left-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-slate-900 shadow animate-pulse z-20"
          title={lang === 'en' ? 'Pending offline sync' : 'Pendiente de sincronizar (offline)'}
        />
      )}

      {/* Indicador de forma + alto contraste cuando el pallet coincide con filtro activo (accesible/sol directo) */}
      {isHighlighted && (
        <span className="absolute bottom-1 left-1 w-4 h-4 rounded-full bg-white text-slate-950 border border-amber-500 flex items-center justify-center z-20 shadow pointer-events-none">
          <Icon name="check" size={10} />
        </span>
      )}

      {/* Semáforo vencimiento / QC Hold */}
      {expSem.level !== 'none' && expSem.level !== 'green' && (
        <span
          className={`absolute bottom-1.5 right-1.5 w-2.5 h-2.5 rounded-full border border-white shadow ${
            expSem.level === 'red' ? 'bg-red-500 animate-ping' : 'bg-amber-400'
          }`}
          title={expSem.status === 'qc_hold' ? 'QC HOLD' : `Exp: ${pallet.expiry_date}`}
        />
      )}

      {/* Presencia en Vivo: Otro usuario editando este slot */}
      {editingBy && (
        <div
          className="absolute inset-x-0 bottom-0 px-1 py-0.5 text-[8.5px] font-black uppercase text-white flex items-center justify-center gap-1 z-20 shadow-md animate-pulse"
          style={{ backgroundColor: editingBy.color || '#0284C7' }}
          title={`${editingBy.name} ${lang === 'en' ? 'is editing this cell' : 'está editando esta celda'}`}
        >
          <Icon name="edit-3" size={9} />
          <span className="truncate">{editingBy.initials}</span>
        </div>
      )}

      {/* Contenido Central */}
      <div className="flex flex-col items-center justify-center text-center w-full gap-0.5 leading-none pointer-events-none">
        <span
          className="text-[9.5px] font-black uppercase text-white tracking-tight drop-shadow max-w-[96%] overflow-hidden line-clamp-2 text-center"
          style={{ lineHeight: '1.05' }}
        >
          {shortName}
        </span>
        <span className="text-[11.5px] font-black text-white font-mono tabular-nums tracking-tight drop-shadow">
          {formatQty(qty, lang)} {pallet.unit}
        </span>
        <span
          className={`${
            String(lotNum).length <= 7
              ? 'text-[11px]'
              : String(lotNum).length <= 10
                ? 'text-[10px]'
                : String(lotNum).length <= 13
                  ? 'text-[9.5px]'
                  : 'text-[8.5px]'
          } font-black text-amber-200 bg-black/25 px-1.5 py-[1px] rounded font-mono tracking-tight drop-shadow truncate max-w-[96%]`}
        >
          {lotNum}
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
