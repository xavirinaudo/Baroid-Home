import { useCallback } from 'react';
import { translations } from '../data/translations';

export const useWarehouseI18n = (lang = 'es') => {
  const dict = (translations[lang] || translations.es)?.wh || translations.es.wh;
  const fallback = translations.es.wh;

  const tw = useCallback(
    (key, params = {}) => {
      let str = dict?.[key] ?? fallback?.[key] ?? key;
      if (params && typeof params === 'object') {
        Object.keys(params).forEach((k) => {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(params[k]));
        });
      }
      return str;
    },
    [dict, fallback]
  );

  return tw;
};
