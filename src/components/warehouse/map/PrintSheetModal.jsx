import React, { useMemo } from 'react';
import Icon from '../../Icon';
import { getShortProductName, hexToRgba } from '../../../data/baroidProductCatalog';
import { formatQty } from '../../../utils/decimalUtils';
import { useEscapeStack } from '../../../utils/keyboardNavigation';
import { useWarehouseI18n } from '../../../hooks/useWarehouseI18n';

/**
 * Vista Preliminar e Impresión en 1 sola hoja A4 Horizontal (Landscape)
 * para conteo físico en planta/equipo — preserva el diseño original de Baroid Home
 * y soporta columnas arbitrarias, zonas duales/mixtas y celdas pasillo/bloqueadas.
 */
const PrintSheetModal = ({
  isOpen,
  onClose,
  warehouse,
  sector,
  pallets = [],
  bariteSilos = [],
  catalog = [],
  stats = { occupied: 0, totalSlots: 0, pct: 0, free: 0 },
  lang = 'es'
}) => {
  const tw = useWarehouseI18n(lang);
  useEscapeStack(isOpen, onClose, 45);

  const zones = sector?.layout_config?.zones || {};
  const overrides = sector?.layout_config?.cell_overrides || {};
  const zoneEntries = Object.entries(zones);

  const catalogById = useMemo(() => {
    const map = new Map();
    catalog.forEach((c) => map.set(c.id, c));
    return map;
  }, [catalog]);

  const catalogByName = useMemo(() => {
    const map = new Map();
    catalog.forEach((c) => map.set(String(c.name || '').toLowerCase(), c));
    return map;
  }, [catalog]);

  const palletBySlot = useMemo(() => {
    const map = new Map();
    pallets.forEach((p) => {
      if ((p.status === 'full' || p.status === 'partial') && Number(p.qty ?? p.quantity ?? 0) > 0) {
        map.set(`${p.zone}:${p.col_id}:${p.row_id}`, p);
      }
    });
    return map;
  }, [pallets]);

  const printTotals = useMemo(() => {
    let solidsKg = 0;
    let liquidsLt = 0;
    let count = 0;
    pallets.forEach((p) => {
      const q = Number(p.qty ?? p.quantity ?? 0);
      if ((p.status === 'full' || p.status === 'partial') && q > 0) {
        count += 1;
        if (String(p.unit || '').toUpperCase() === 'LT') liquidsLt += q;
        else solidsKg += q;
      }
    });
    const cleanSilos = Array.isArray(bariteSilos)
      ? bariteSilos.map((s, idx) => ({
          id: s.id || `s_${idx + 1}`,
          name: s.name || `Silo ${idx + 1}`,
          kg: Number(s.kg) || 0
        }))
      : [];
    const totalSilosKg = cleanSilos.reduce((acc, s) => acc + s.kg, 0);
    return { solidsKg, liquidsLt, count, cleanSilos, totalSilosKg };
  }, [pallets, bariteSilos]);

  // Cálculo dinámico de altura de tarjeta y tamaños de fuente para entrar en 1 sola página A4 Landscape (incluyendo tira de Silos y Totales)
  const printMetrics = useMemo(() => {
    let totalRows = 0;
    let maxCols = 1;
    zoneEntries.forEach(([, cfg]) => {
      totalRows += (cfg.row_ids || []).length;
      maxCols = Math.max(maxCols, (cfg.col_ids || []).length);
    });
    if (totalRows <= 0) totalRows = 4;

    let cardH = 44;
    let titlePx = 8;
    let lotPx = 9;
    let qtyPx = 8;
    let gapPx = 3;

    if (totalRows <= 4) {
      cardH = 74;
      titlePx = 10.5;
      lotPx = 11.5;
      qtyPx = 9.5;
      gapPx = 4;
    } else if (totalRows <= 6) {
      cardH = 58;
      titlePx = 9;
      lotPx = 10;
      qtyPx = 8.5;
      gapPx = 3.5;
    } else if (totalRows <= 8) {
      cardH = 50;
      titlePx = 8.5;
      lotPx = 9.5;
      qtyPx = 8;
      gapPx = 3;
    } else if (totalRows <= 12) {
      cardH = 44;
      titlePx = 7.6;
      lotPx = 8.6;
      qtyPx = 7.4;
      gapPx = 2.5;
    } else {
      cardH = Math.max(34, Math.floor(430 / totalRows));
      titlePx = 6.8;
      lotPx = 7.5;
      qtyPx = 6.6;
      gapPx = 2;
    }

    if (maxCols >= 11) {
      titlePx = Math.max(6.8, titlePx - 0.8);
      lotPx = Math.max(7.6, lotPx - 0.8);
      qtyPx = Math.max(6.6, qtyPx - 0.6);
    }

    return { cardH, titlePx, lotPx, qtyPx, gapPx };
  }, [zoneEntries]);

  if (!isOpen || !sector) return null;

  const now = new Date();
  const locale = lang === 'en' ? 'en-US' : 'es-AR';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col justify-start items-center overflow-y-auto p-4 sm:p-6 print:p-0 print:bg-white print:static print:overflow-visible">
      {/* Barra Superior de Control (No se imprime) */}
      <div className="w-full max-w-7xl bg-white dark:bg-slate-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 mb-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xl no-print">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-halliburton-red text-white flex items-center justify-center shrink-0 shadow-md">
            <Icon name="printer" size={20} />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {tw('printPreviewTitle')}
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
              {tw('printPreviewSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-slate-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
          >
            <Icon name="x" size={16} />
            <span>{tw('closeBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 px-5 py-2.5 btn-primary rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md"
          >
            <Icon name="printer" size={16} />
            <span>{tw('printNowBtn')}</span>
          </button>
        </div>
      </div>

      {/* HOJA IMPRIMIBLE A4 HORIZONTAL (1 SOLA PÁGINA) */}
      <div
        id="printableWarehouseSheet"
        style={{
          width: '100%',
          maxWidth: '1220px',
          boxSizing: 'border-box',
          backgroundColor: '#ffffff',
          color: '#000000',
          padding: '10px 12px',
          borderRadius: '12px',
          border: '1px solid #d4d4d8',
          margin: '0 auto',
          overflow: 'hidden'
        }}
        className="print:border-none print:shadow-none print:p-0 print:m-0 print:w-full print:max-w-none print:min-w-0 print:rounded-none"
      >
        {/* ENCABEZADO OFICIAL */}
        <div
          style={{
            borderBottom: '2px solid #000000',
            paddingBottom: '4px',
            marginBottom: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: 'Arial, Helvetica, sans-serif'
          }}
        >
          <div>
            <h1 style={{ fontSize: '16px', fontWeight: 800, textTransform: 'uppercase', color: '#000000', margin: 0, lineHeight: 1.1 }}>
              {(warehouse?.name || 'BAROID WAREHOUSE').toUpperCase()} {warehouse?.code ? `(${warehouse.code})` : ''}
            </h1>
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#3f3f46', textTransform: 'uppercase', marginTop: '2px' }}>
              SECTOR: {(sector.name || '').toUpperCase()} &bull; {tw('officialSheetFooter')}
            </div>
          </div>
          <div style={{ textAlign: 'right', lineHeight: 1.25 }}>
            <div style={{ fontSize: '11px', fontWeight: 800, color: '#000000', fontFamily: 'monospace' }}>
              {tw('issuedLabel')}: {now.toLocaleDateString(locale)} - {now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} hs
            </div>
            <div style={{ fontSize: '10px', fontWeight: 700, color: '#3f3f46' }}>
              {tw('occupancyLabel')}: {stats.occupied} / {stats.totalSlots} ({stats.pct}%) &bull; {tw('freeSlotsLabel')}: {stats.free}
            </div>
          </div>
        </div>

        {/* ZONAS DEL ALMACÉN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {zoneEntries.map(([zKey, zCfg]) => {
            const cols = zCfg.col_ids || [];
            const rows = zCfg.row_ids || [];
            const isLiquids = zKey === 'liquidos';
            const zoneLabel =
              zKey === 'solidos'
                ? tw('solidsZoneTitle')
                : zKey === 'liquidos'
                  ? tw('liquidsZoneTitle')
                  : sector.name.toUpperCase();

            return (
              <div key={`print-zone-${zKey}`} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: isLiquids ? '1px solid #c084fc' : '1px solid #a1a1aa',
                    paddingBottom: '2px'
                  }}
                >
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: isLiquids ? '#581c87' : '#000000',
                      backgroundColor: isLiquids ? '#faf5ff' : '#f4f4f5',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      border: isLiquids ? '1px solid #d8b4fe' : '1px solid #d4d4d8',
                      fontFamily: 'Arial, Helvetica, sans-serif'
                    }}
                  >
                    {zoneLabel}
                  </span>
                  <span style={{ fontSize: '9px', fontWeight: 700, color: isLiquids ? '#7e22ce' : '#52525b', fontFamily: 'monospace' }}>
                    {rows.length} × {cols.length}
                  </span>
                </div>

                {/* Encabezado de Letras de Columna */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `20px repeat(${cols.length}, minmax(0, 1fr))`,
                    gap: `${printMetrics.gapPx}px`,
                    alignItems: 'center'
                  }}
                >
                  <div />
                  {cols.map((col) => (
                    <div
                      key={`ph-${zKey}-${col.id}`}
                      style={{
                        textAlign: 'center',
                        fontSize: '8.5px',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        color: '#52525b'
                      }}
                    >
                      {col.label}
                    </div>
                  ))}
                </div>

                {/* Grilla Filas x Columnas */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: `${printMetrics.gapPx}px` }}>
                  {rows.map((row) => (
                    <div
                      key={`pr-${zKey}-${row.id}`}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `20px repeat(${cols.length}, minmax(0, 1fr))`,
                        gap: `${printMetrics.gapPx}px`,
                        alignItems: 'center'
                      }}
                    >
                      <div
                        style={{
                          textAlign: 'center',
                          fontSize: '8.5px',
                          fontWeight: 800,
                          fontFamily: 'monospace',
                          color: '#52525b'
                        }}
                      >
                        {row.label}
                      </div>

                      {cols.map((col) => {
                        const slotKey = `${zKey}:${col.id}:${row.id}`;
                        const ov = overrides[slotKey];
                        const p = palletBySlot.get(slotKey);

                        if (ov === 'dead' || ov === 'blocked' || ov === 'pillar') {
                          return (
                            <div
                              key={slotKey}
                              style={{
                                height: `${printMetrics.cardH}px`,
                                border: '1px dashed #e4e4e7',
                                borderRadius: '5px',
                                backgroundColor: '#fafafa',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '7px',
                                fontWeight: 700,
                                color: '#a1a1aa'
                              }}
                              className="page-break-avoid"
                            >
                              {tw('deadLabel')}
                            </div>
                          );
                        }

                        if (ov === 'aisle') {
                          return (
                            <div
                              key={slotKey}
                              style={{
                                height: `${printMetrics.cardH}px`,
                                border: '1px solid #d4d4d8',
                                borderRadius: '5px',
                                backgroundColor: '#f4f4f5',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '7px',
                                fontWeight: 800,
                                color: '#71717a'
                              }}
                              className="page-break-avoid"
                            >
                              {tw('aisleLabel')}
                            </div>
                          );
                        }

                        if (p) {
                          const qty = Number(p.qty ?? p.quantity ?? 0);
                          const cap = Number(p.nominal_qty ?? p.capacityNominal ?? qty) || 1;
                          const isPartial = p.status === 'partial' || (cap > 0 && qty < cap);
                          const pct = cap > 0 ? Math.min(100, Math.round((qty / cap) * 100)) : 100;
                          const prodDef = catalogById.get(p.product_id) || catalogByName.get(String(p.product_name || '').toLowerCase());
                          const prodColor = prodDef?.color_hex || prodDef?.color || (isLiquids ? '#7E22CE' : '#991B1B');
                          const bgTint = hexToRgba(prodColor, 0.12);
                          const shortName = getShortProductName(p.product_name || p.product);

                          return (
                            <div
                              key={slotKey}
                              style={{
                                backgroundColor: bgTint,
                                borderColor: prodColor,
                                borderWidth: '1.5px',
                                borderStyle: isPartial ? 'dashed' : 'solid',
                                borderRadius: '6px',
                                height: `${printMetrics.cardH}px`,
                                padding: '2px 3px',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'center',
                                alignItems: 'center',
                                gap: '1px',
                                textAlign: 'center',
                                overflow: 'hidden',
                                boxSizing: 'border-box',
                                fontFamily: 'Arial, Helvetica, sans-serif'
                              }}
                              className="page-break-avoid"
                            >
                              <div
                                style={{
                                  width: '100%',
                                  fontSize: `${printMetrics.titlePx}px`,
                                  lineHeight: 1.2,
                                  color: '#000000',
                                  fontWeight: 800,
                                  textTransform: 'uppercase',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  flexShrink: 0
                                }}
                              >
                                {shortName}
                              </div>
                              <div
                                style={{
                                  width: '100%',
                                  fontSize: `${printMetrics.lotPx}px`,
                                  lineHeight: 1.2,
                                  color: '#09090b',
                                  fontWeight: 800,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  flexShrink: 0
                                }}
                              >
                                L: {p.lot_number || p.lot}
                              </div>
                              <div
                                style={{
                                  width: '100%',
                                  fontSize: `${printMetrics.qtyPx}px`,
                                  lineHeight: 1.2,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '2px',
                                  flexShrink: 0
                                }}
                              >
                                <span style={{ color: '#18181b', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                  {formatQty(qty, lang)} {p.unit}
                                </span>
                                {isPartial && (
                                  <span style={{ fontSize: '6.5px', lineHeight: 1.1, backgroundColor: '#fbbf24', color: '#000000', fontWeight: 800, padding: '1px 2.5px', borderRadius: '2px' }}>
                                    {pct}%
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        }

                        // Celda Vacía (con posición tenue para conteo físico)
                        return (
                          <div
                            key={slotKey}
                            style={{
                              height: `${printMetrics.cardH}px`,
                              border: isLiquids || ov === 'tray' ? '1.2px dashed #c084fc' : '1.2px dashed #d4d4d8',
                              borderRadius: '6px',
                              backgroundColor: 'transparent',
                              boxSizing: 'border-box',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '7.5px',
                              fontWeight: 700,
                              fontFamily: 'monospace',
                              color: isLiquids || ov === 'tray' ? '#a855f7' : '#a1a1aa'
                            }}
                            className="page-break-avoid"
                          >
                            {col.label}{row.label}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* TIRA COMPACTA DE SILOS DE BARITA (CON CASILLA PARA ANOTAR A LAPICERA) + RESUMEN DE TOTALES */}
        <div
          style={{
            marginTop: '6px',
            padding: '5px 8px',
            border: '1.5px solid #27272a',
            borderRadius: '6px',
            backgroundColor: '#fafafa',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontFamily: 'Arial, Helvetica, sans-serif'
          }}
          className="page-break-avoid"
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', flex: '1 1 auto' }}>
            <span
              style={{
                fontSize: '8.5px',
                fontWeight: 900,
                textTransform: 'uppercase',
                backgroundColor: '#18181b',
                color: '#ffffff',
                padding: '2px 6px',
                borderRadius: '4px'
              }}
            >
              {lang === 'es' ? 'SILOS BARITA' : 'BARITE SILOS'}
            </span>
            {printTotals.cleanSilos.length > 0 ? (
              <>
                {printTotals.cleanSilos.map((s) => (
                  <span
                    key={s.id}
                    style={{
                      fontSize: '8.5px',
                      fontWeight: 700,
                      color: '#09090b',
                      backgroundColor: '#ffffff',
                      border: '1px solid #a1a1aa',
                      borderRadius: '4px',
                      padding: '2px 6px',
                      fontFamily: 'monospace'
                    }}
                  >
                    {s.name}: {formatQty(s.kg, lang, 0)} kg | {lang === 'es' ? 'Real' : 'Count'}: ________ kg
                  </span>
                ))}
                <span style={{ fontSize: '9px', fontWeight: 900, color: '#000000', fontFamily: 'monospace' }}>
                  TOTAL: {formatQty(printTotals.totalSilosKg, lang, 0)} kg ({formatQty(printTotals.totalSilosKg / 1000, lang, 1)} TN)
                </span>
              </>
            ) : (
              <>
                <span style={{ fontSize: '8.5px', fontWeight: 700, color: '#27272a', fontFamily: 'monospace' }}>
                  Silo 1: ___________ kg
                </span>
                <span style={{ fontSize: '8.5px', fontWeight: 700, color: '#27272a', fontFamily: 'monospace' }}>
                  Silo 2: ___________ kg
                </span>
                <span style={{ fontSize: '8.5px', fontWeight: 700, color: '#27272a', fontFamily: 'monospace' }}>
                  Total: ___________ kg
                </span>
              </>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '8.5px',
              fontWeight: 800,
              color: '#09090b',
              fontFamily: 'monospace',
              borderLeft: '1px solid #d4d4d8',
              paddingLeft: '8px'
            }}
          >
            <span>PALLETS: {printTotals.count}</span>
            <span>&bull;</span>
            <span>{lang === 'es' ? 'SÓLIDOS' : 'SOLIDS'}: {formatQty(printTotals.solidsKg, lang, 0)} kg</span>
            <span>&bull;</span>
            <span>{lang === 'es' ? 'LÍQUIDOS' : 'LIQUIDS'}: {formatQty(printTotals.liquidsLt, lang, 0)} L</span>
          </div>
        </div>

        {/* PIE DE PLANILLA DE CONTEO FÍSICO */}
        <div
          style={{
            marginTop: '6px',
            paddingTop: '4px',
            borderTop: '2px solid #000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '8.5px',
            fontWeight: 700,
            color: '#27272a',
            textTransform: 'uppercase',
            fontFamily: 'Arial, Helvetica, sans-serif'
          }}
        >
          <span>{tw('countingOfficerLabel')}</span>
          <span>{tw('signatureApprovalLabel')}</span>
          <span>{tw('officialSheetFooter')}</span>
        </div>
      </div>

      {/* ESTILOS DE IMPRESIÓN NATIVA A4 LANDSCAPE 1 SOLA HOJA */}
      <style>{`
        @media print {
          @page {
            size: landscape;
            margin: 3mm;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            height: 100% !important;
            max-height: 100% !important;
            overflow: hidden !important;
            background: white !important;
            color: black !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          #printableWarehouseSheet, #printableWarehouseSheet * {
            visibility: visible !important;
          }
          #printableWarehouseSheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            height: auto !important;
            max-height: 204mm !important;
            margin: 0 !important;
            padding: 2mm !important;
            box-sizing: border-box !important;
            background: white !important;
            color: black !important;
            z-index: 999999 !important;
            overflow: hidden !important;
            box-shadow: none !important;
            border: none !important;
            page-break-after: avoid !important;
            page-break-before: avoid !important;
            page-break-inside: avoid !important;
          }
          .no-print {
            display: none !important;
          }
          .page-break-avoid {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>
    </div>
  );
};

export default PrintSheetModal;
