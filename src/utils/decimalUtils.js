/**
 * Utilidades de parseo y validación numérica para operación de campo (ES-AR / EN-US).
 * Resuelve ERR-03 (confusión coma vs punto decimal, ej. "1.200" vs "1,2").
 */

const AMBIGUOUS_THOUSANDS_RE = /^\d{1,3}\.\d{3}$/;

export const isAmbiguousThousandsInput = (raw) => {
  if (raw === null || raw === undefined) return false;
  return AMBIGUOUS_THOUSANDS_RE.test(String(raw).trim());
};

export const getAmbiguousInterpretations = (raw) => {
  const s = String(raw || "").trim();
  const asThousands = Number(s.replace(/\./g, ""));
  const asDecimal = Number(s);
  return { asThousands, asDecimal };
};

export const sanitizeDecimalInput = (raw) => {
  if (raw === null || raw === undefined) return "";
  const cleaned = String(raw).replace(/[^0-9.,]/g, "");
  // Permitir solo un separador decimal (o punto/coma)
  const firstSepIdx = cleaned.search(/[.,]/);
  if (firstSepIdx === -1) return cleaned;
  const head = cleaned.slice(0, firstSepIdx + 1);
  const tail = cleaned.slice(firstSepIdx + 1).replace(/[.,]/g, "");
  return head + tail;
};

export const parseFieldNumber = (raw) => {
  if (raw === null || raw === undefined || raw === "") return NaN;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const normalized = String(raw).trim().replace(",", ".");
  if (!normalized) return NaN;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
};

export const formatQty = (value, lang = "es", maxDecimals = 2) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  const locale = lang === "en" ? "en-US" : "es-AR";
  return num.toLocaleString(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  });
};

export const roundQty = (value, decimals = 2) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
};
