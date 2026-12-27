/**
 * Motor de Búsqueda Inteligente para Baroid Hub:
 * - Normalización sin acentos (NFD) y minúsculas ("calibracion" == "Calibración").
 * - Expansión de sinónimos técnicos Oil & Gas (ES + EN) para que los ingenieros
 *   encuentren cualquier JSA, calibración, link o calculadora aunque usen jerga de campo.
 */

export const stripAccents = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Grupos de sinónimos de campo (si el usuario escribe cualquiera, expande a los términos del grupo)
const SYNONYM_GROUPS = [
  ['jsa', 'ats', 'ra', 'riesgo', 'risk', 'assessment', 'appian', 'permiso', 'seguridad', 'hse'],
  ['sueldo', 'recibo', 'haberes', 'paycheck', 'payslip', 'firma digital', 'liquidacion'],
  ['fann', 'viscosimetro', 'viscometer', 'reologia', 'rheology', 'vp', 'yp', 'tau0', 'geles', 'lecturas'],
  ['barita', 'baroid', 'densificar', 'densificacion', 'peso', 'silo', 'silos', 'weight up', 'bolsones'],
  ['retorta', 'retort', 'lgs', 'wps', 'salinidad', 'salinity', 'cloruros', 'chloride', 'cacl2', 'salmuera', 'brine'],
  ['es meter', 'estabilidad', 'electrica', 'electrical', 'emulsion', 'chip'],
  ['balanza', 'balance', 'densidad', 'mud balance', 'presurizada'],
  ['ph', 'medidor', 'acidez', 'alcalinidad', 'pf', 'mf', 'titulacion', 'cal', 'lime', 'soda ash'],
  ['hpht', 'filtrado', 'ltlp', 'celda', 'filtrate'],
  ['derrame', 'spill', 'sds', 'msds', 'ficha', 'baratag', 'carteles', 'higiene', 'segregacion', 'quimicos'],
  ['lavaojos', 'duchas', 'extintores', 'contenedores', 'trailers', 'auditoria', 'checklist', 'inspeccion'],
  ['norma', 'api', '13b', 'accuris', 'estandar', 'standard', 'handbook', 'manual'],
  ['remito', 'retorno', 'devolucion', 'pedido', 'solicitud', 'envio', 'materiales', 'orden produccion'],
  ['guardia', 'handover', 'traspaso', 'turno', 'tour', 'minuta', 'reunion'],
  ['zaranda', 'zarandas', 'shaker', 'centrifuga', 'ecs', 'solidos', 'telas', 'screens'],
  ['pildora', 'slug', 'bache', 'maniobra', 'sondeo', 'trip', 'llenado', 'trip sheet', 'tank'],
  ['pozo', 'volumen', 'casing', 'anular', 'bomba', 'emboladas', 'strokes', 'fondo arriba', 'wellbore'],
  ['almacen', 'warehouse', 'lote', 'lotes', 'pallet', 'pallets', 'stock', 'deposito', 'galpon'],
  ['conciliacion', 'reconciliation', 'inventario', 'wellsight', 'cierre', 'diferencia'],
  ['piletas', 'pits', 'tanques', 'succion', 'activo', 'reserva'],
  ['formulacion', 'receta', 'recetas', 'pad', 'obm', 'wbm', 'mezcla', 'blending', 'owr', 'gasoil', 'aceite'],
  ['vacaciones', 'horario', 'reloj', 'asistencia', 'learning', 'cursos', 'successfactors', 'taxi', 'viaje', 'journey'],
  ['powerpoint', 'ppt', 'plantilla', 'branding', 'logo', 'presentacion'],
  ['dfg', 'hidraulica', 'software', 'instalador', 'descarga', 'wellsight'],
  ['observacion', 'observaciones', 'one view', 'charla', 'zero', 'red zone', 'walk the line', 'epp', 'ppe']
];

const SYNONYM_LOOKUP = new Map();
SYNONYM_GROUPS.forEach((group) => {
  group.forEach((term) => {
    const clean = stripAccents(term);
    if (!SYNONYM_LOOKUP.has(clean)) SYNONYM_LOOKUP.set(clean, new Set());
    group.forEach((peer) => SYNONYM_LOOKUP.get(clean).add(stripAccents(peer)));
  });
});

/**
 * Comprueba si un texto (título, subsector, sector, descripción o keywords)
 * coincide con la búsqueda del usuario aplicando normalización sin acentos y sinónimos.
 */
export const matchesSmartSearch = (haystackParts, rawQuery) => {
  const q = stripAccents(rawQuery);
  if (!q) return true;

  const haystack = stripAccents(
    Array.isArray(haystackParts) ? haystackParts.filter(Boolean).join(' ') : haystackParts
  );
  if (!haystack) return false;

  // 1. Coincidencia directa de frase completa sin acentos
  if (haystack.includes(q)) return true;

  // 2. Coincidencia de frase completa mediante sinónimo exacto (ej. "haberes" -> "sueldo")
  const wholeSyns = SYNONYM_LOOKUP.get(q);
  if (wholeSyns) {
    for (const s of wholeSyns) {
      if (haystack.includes(s)) return true;
    }
  }

  // 3. Coincidencia multi-palabra: cada palabra (o uno de sus sinónimos) debe estar en el haystack
  const words = q.split(' ').filter((w) => w.length >= 2);
  if (words.length === 0) return haystack.includes(q);

  return words.every((w) => {
    if (haystack.includes(w)) return true;
    const syns = SYNONYM_LOOKUP.get(w);
    if (syns) {
      for (const s of syns) {
        if (haystack.includes(s)) return true;
      }
    }
    return false;
  });
};
