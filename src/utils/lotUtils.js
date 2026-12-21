/**
 * Normalización forense de Números de Lote, distancia de Levenshtein (ERR-01)
 * y semáforo de vencimiento / cuarentena QC (ERR-13).
 */

const INVALID_LOT_TOKENS = new Set([
  "", "SL", "S/L", "SINLOTE", "SIN-LOTE", "NA", "N/A", "NONE",
  "TEST", "PRUEBA", "XXX", "000", "0000", "123", "1234", "12345"
]);

export const normalizeLotCode = (raw) => {
  const trimmed = String(raw || "").trim();
  const displayNorm = trimmed
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9-]/g, "");
  const canonicalKey = displayNorm
    .replace(/-/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return { raw: trimmed, displayNorm, canonicalKey };
};

export const isInvalidGarbageLot = (raw) => {
  const { displayNorm } = normalizeLotCode(raw);
  const compact = displayNorm.replace(/-/g, "");
  if (compact.length < 3) return true;
  return INVALID_LOT_TOKENS.has(compact) || INVALID_LOT_TOKENS.has(displayNorm);
};

export const buildTempNoLotCode = (warehouseCode = "WH") => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const seq = String(Math.floor(100 + Math.random() * 900));
  const cleanCode = String(warehouseCode || "WH").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return `TEMP-NOLOT-${cleanCode}-${ymd}-${seq}`;
};

export const levenshteinDistance = (a, b) => {
  const s1 = String(a || "");
  const s2 = String(b || "");
  if (s1 === s2) return 0;
  if (!s1.length) return s2.length;
  if (!s2.length) return s1.length;

  const matrix = Array.from({ length: s2.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= s1.length; j += 1) matrix[0][j] = j;

  for (let i = 1; i <= s2.length; i += 1) {
    for (let j = 1; j <= s1.length; j += 1) {
      const cost = s2[i - 1] === s1[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[s2.length][s1.length];
};

/**
 * Detecta lotes similares del mismo producto (Levenshtein <= 2 o misma clave canónica O/0 I/1)
 * y colisiones con OTRO producto (ERR-12).
 */
export const analyzeLotConflicts = (rawLot, productName, existingPallets = []) => {
  const { displayNorm, canonicalKey } = normalizeLotCode(rawLot);
  if (displayNorm.length < 3) {
    return { similarSameProduct: null, crossProductConflict: null };
  }

  const seenSame = new Map();
  let crossProductConflict = null;

  for (const p of existingPallets) {
    const pLot = normalizeLotCode(p.lot || p.lot_number || "");
    if (pLot.displayNorm.length < 3) continue;
    const pProd = String(p.product || p.product_name || "").trim();

    if (pProd.toLowerCase() === String(productName || "").trim().toLowerCase()) {
      if (pLot.displayNorm === displayNorm) continue; // Coincidencia exacta, no es typo
      const dist = levenshteinDistance(pLot.displayNorm, displayNorm);
      if (pLot.canonicalKey === canonicalKey || dist <= 2) {
        const prev = seenSame.get(pLot.displayNorm) || { lot: pLot.displayNorm, count: 0, dist };
        prev.count += 1;
        seenSame.set(pLot.displayNorm, prev);
      }
    } else if (pLot.canonicalKey === canonicalKey && !crossProductConflict) {
      crossProductConflict = { lot: pLot.displayNorm, otherProduct: pProd };
    }
  }

  let similarSameProduct = null;
  for (const candidate of seenSame.values()) {
    if (!similarSameProduct || candidate.dist < similarSameProduct.dist) {
      similarSameProduct = candidate;
    }
  }

  return { similarSameProduct, crossProductConflict };
};

export const getExpirySemaphore = (expiryDate, qcStatus = "approved") => {
  if (qcStatus === "qc_hold") {
    return { status: "qc_hold", level: "red", daysLeft: null };
  }
  if (!expiryDate) {
    return { status: "ok", level: "none", daysLeft: null };
  }
  const exp = new Date(expiryDate + "T23:59:59");
  if (Number.isNaN(exp.getTime())) {
    return { status: "ok", level: "none", daysLeft: null };
  }
  const diffDays = Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0 || qcStatus === "expired") {
    return { status: "expired", level: "red", daysLeft: diffDays };
  }
  if (diffDays <= 60) {
    return { status: "expiring_soon", level: "amber", daysLeft: diffDays };
  }
  return { status: "ok", level: "green", daysLeft: diffDays };
};
