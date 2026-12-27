import React, { useMemo } from 'react';
import Icon from './Icon';
import { translations, translateText } from '../data/translations';

const resolveUrl = (url) => {
  if (url && (url.startsWith('documents/') || url.startsWith('/documents/'))) {
    const cleanUrl = url.startsWith('/') ? url.slice(1) : url;
    const baseUrl = (typeof window !== 'undefined' && window.__BASE_URL__) || '/';
    return `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}${cleanUrl}`;
  }
  return url;
};

const HomeHub = ({
  sectors = [],
  favoritesList = [],
  favCalculators = [],
  calcDirectory = [],
  topUsage = [],
  hubSyncSource = 'cloud',
  cloudUser = null,
  searchQuery = '',
  setSearchQuery,
  setActiveSector,
  setRequestedCalcTab,
  trackLinkClick,
  openProtectedModal,
  setShowModal,
  setModalData,
  lang = 'es'
}) => {
  const isEn = lang === 'en';
  const t = translations[lang] || translations.es;

  const resolveLabel = (item) => {
    if (!item) return '';
    if (isEn) return item.name_en || translateText(item.name_es || item.name, 'en');
    return item.name_es || item.name;
  };

  // Mapa rápido link.id -> objeto link completo del catálogo en vivo
  const linkById = useMemo(() => {
    const map = new Map();
    sectors.forEach((s) =>
      (s.subsectors || []).forEach((sub) =>
        (sub.links || []).forEach((l) => {
          map.set(l.id, { ...l, sectorId: s.id, sectorName: resolveLabel(s), subName: resolveLabel(sub) });
        })
      )
    );
    return map;
  }, [sectors, lang]);

  const totalLinksCount = useMemo(() => linkById.size, [linkById]);

  const suggestionChips = isEn
    ? ['Fann Calibration', 'Pit RA', 'Rheology', 'Payslip', 'Warehouse']
    : ['Calibración Fann', 'RA Piletas', 'Reología', 'Recibo de Sueldo', 'Almacén'];

  const toolCards = [
    {
      id: 'warehouse',
      icon: 'package',
      accent: 'bg-halliburton-red text-white',
      title: t.warehouseLotsTitle || (isEn ? 'Warehouse & Lots' : 'Almacén y Lotes'),
      desc: isEn
        ? 'Live pallets, lots, barite silos & offline field sync'
        : 'Pallets en vivo, lotes, silos de barita y modo campo offline'
    },
    {
      id: 'calculator',
      icon: 'calculator',
      accent: 'bg-zinc-900 dark:bg-slate-700 text-white',
      title: t.fluidCalculator || (isEn ? 'Fluid Calculators' : '15 Calculadoras de Fluido'),
      desc: isEn
        ? 'Rheology, wellbore vol., LGS/WPS, slugs & Trip Sheet'
        : 'Reología, volúmenes de pozo, LGS/WPS, píldoras y Trip Sheet'
    },
    {
      id: 'formulation',
      icon: 'beaker',
      accent: 'bg-emerald-600 text-white',
      title: t.tabFormulation || (isEn ? 'Fluid Formulation' : 'Formulación + Recetas PAD'),
      desc: isEn
        ? 'OBM/WBM systems, CaCl₂ brines & cloud-saved PAD recipes'
        : 'Sistemas OBM/WBM, salmueras CaCl₂ y Recetas del PAD en la nube'
    },
    {
      id: 'inventory',
      icon: 'clipboard-check',
      accent: 'bg-blue-600 text-white',
      title: t.inventoryReconciliation || (isEn ? 'Inventory Reconciliation' : 'Conciliación WellSight'),
      desc: isEn
        ? 'Physical stock & silos vs. WellSight net consumption'
        : 'Stock físico y silos contra consumo neto de WellSight'
    },
    {
      id: 'piletas',
      icon: 'layout',
      accent: 'bg-amber-500 text-slate-950',
      title: t.mudPitSystem || (isEn ? 'Mud Pit System' : 'Sistema de Piletas'),
      desc: isEn
        ? 'Active, reserve & suction pit volume tracking'
        : 'Control de volúmenes en piletas activas, reserva y succión'
    }
  ];

  // Top usados en vivo (resueltos contra el catálogo o herramientas actuales)
  const resolvedTopUsage = useMemo(() => {
    const items = [];
    for (const row of topUsage || []) {
      if (row.resource_type === 'link') {
        const l = linkById.get(row.resource_id);
        if (l) {
          items.push({
            kind: 'link',
            id: l.id,
            label: resolveLabel(l),
            sub: l.sectorName,
            hits: row.total_hits,
            dayHits: row.day_hits || 0,
            nightHits: row.night_hits || 0,
            link: l
          });
        }
      } else if (row.resource_type === 'calculator') {
        const c = calcDirectory.find((x) => x.id === row.resource_id);
        if (c) {
          items.push({
            kind: 'calculator',
            id: c.id,
            label: c.label,
            sub: t.fluidCalculator,
            icon: c.icon,
            hits: row.total_hits,
            dayHits: row.day_hits || 0,
            nightHits: row.night_hits || 0
          });
        }
      } else if (row.resource_type === 'module') {
        const tool = toolCards.find((x) => x.id === row.resource_id);
        if (tool) {
          items.push({
            kind: 'module',
            id: tool.id,
            label: tool.title,
            sub: isEn ? 'Operational Module' : 'Módulo Operativo',
            icon: tool.icon,
            hits: row.total_hits,
            dayHits: row.day_hits || 0,
            nightHits: row.night_hits || 0
          });
        }
      }
      if (items.length >= 6) break;
    }
    return items;
  }, [topUsage, linkById, calcDirectory, lang]);

  // Fallback curado si aún no hay tráfico registrado en hub_usage_stats
  const essentialFallbackLinks = useMemo(() => {
    if (resolvedTopUsage.length > 0) return [];
    const picks = [];
    sectors.forEach((s) => {
      const firstSub = s.subsectors?.[0];
      const firstLink = firstSub?.links?.[0];
      if (firstLink) {
        picks.push({
          ...firstLink,
          sectorName: resolveLabel(s)
        });
      }
    });
    return picks.slice(0, 6);
  }, [resolvedTopUsage.length, sectors, lang]);

  const favCalcObjects = useMemo(
    () => calcDirectory.filter((c) => favCalculators.includes(c.id)),
    [calcDirectory, favCalculators]
  );

  const handleOpenLink = (e, l) => {
    if (trackLinkClick) trackLinkClick(l.id);
    if (l.id === 'l_soft_accuris') {
      e.preventDefault();
      setShowModal('accuris-guide');
    } else if (l.id === 'l_hr_2') {
      e.preventDefault();
      setModalData({ url: resolveUrl(l.url) });
      setShowModal('payslip-warning');
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* HERO: Buscador Universal Inteligente + Guía 30s + Radar */}
      <section className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 shadow-lg p-5 sm:p-7">
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-halliburton-red via-red-600 to-zinc-900 dark:to-slate-700" />

        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <span className={`w-1.5 h-1.5 rounded-full ${hubSyncSource === 'cloud' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                {hubSyncSource === 'cloud'
                  ? (isEn ? `Live Hub · ${totalLinksCount} Links` : `Hub en Vivo · ${totalLinksCount} Links`)
                  : (isEn ? 'Offline Ready' : 'Listo Offline')}
              </span>
            </div>
            <h2 className="title-font text-2xl sm:text-3xl font-black uppercase italic tracking-tight text-zinc-900 dark:text-white leading-tight">
              {isEn ? 'Find anything in Baroid Hub' : 'Encontrá todo en Baroid Hub'}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-zinc-500 dark:text-slate-400 mt-0.5">
              {isEn
                ? 'Search links, JSA, calibrations, calculators, or modules — works without accents & understands field jargon.'
                : 'Buscá enlaces, JSA, calibraciones, calculadoras o módulos — funciona sin tildes y entiende jerga de campo.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModal('quick-guide')}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
            >
              <Icon name="help-circle" size={14} className="text-halliburton-red" />
              <span>{isEn ? '30s Guide' : 'Guía 30s'}</span>
            </button>
            <button
              type="button"
              onClick={() => openProtectedModal('link-activity', { initialTab: 'radar' })}
              className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-halliburton-red dark:bg-slate-800 dark:hover:bg-halliburton-red text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Icon name="bar-chart-2" size={14} />
              <span>{isEn ? 'Usage Radar' : 'Radar de Uso'}</span>
            </button>
          </div>
        </div>

        {/* Barra de Búsqueda Hero */}
        <div className="relative group">
          <Icon
            name="search"
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-halliburton-red transition-colors"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Try "fann", "barite", "retort", "jsa", "payslip", "wellsight"...'
                : 'Probá "fann", "barita", "retorta", "ats", "recibo", "wellsight"...'
            }
            className="w-full min-h-[52px] bg-zinc-50 dark:bg-slate-900 border-2 border-zinc-200 dark:border-slate-700 focus:border-halliburton-red rounded-2xl pl-12 pr-24 text-sm sm:text-base font-bold text-zinc-900 dark:text-white placeholder-zinc-400 outline-none shadow-inner transition-all"
          />
          <span className="hidden sm:inline-flex items-center gap-1 absolute right-3.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-[10px] font-mono font-bold text-zinc-400">
            Ctrl+K / /
          </span>
        </div>

        {/* Sugerencias rápidas */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mr-1">
            {isEn ? 'Quick try:' : 'Probá buscar:'}
          </span>
          {suggestionChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setSearchQuery(chip)}
              className="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-halliburton-red hover:text-white dark:bg-slate-800 dark:hover:bg-halliburton-red text-zinc-600 dark:text-slate-300 text-[11px] font-bold transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>
      </section>

      {/* MAPA DE HERRAMIENTAS OPERATIVAS ("Qué podés hacer") */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {isEn ? 'Operational Tools & Engineering Modules' : 'Herramientas Operativas e Ingeniería'}
            </h3>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hidden sm:inline">
            {isEn ? '5 integrated modules' : '5 módulos integrados'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {toolCards.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveSector(tool.id)}
              className="group text-left p-4 rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm ${tool.accent}`}>
                  <Icon name={tool.icon} size={19} />
                </div>
                <Icon
                  name="arrow-right"
                  size={15}
                  className="text-zinc-300 dark:text-slate-600 group-hover:text-halliburton-red group-hover:translate-x-0.5 transition-all"
                />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase text-zinc-900 dark:text-white leading-snug group-hover:text-halliburton-red transition-colors">
                  {tool.title}
                </h4>
                <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400 mt-1 leading-snug line-clamp-2">
                  {tool.desc}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 2 COLUMNAS: TUS FAVORITOS + MÁS USADOS POR EL EQUIPO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Columna Izquierda: Tus Favoritos */}
        <section className="rounded-3xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Icon name="heart" size={16} className="text-halliburton-red fill-current" />
              <h3 className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white">
                {isEn ? 'Your Favorites' : 'Tus Favoritos'}
              </h3>
            </div>
            {(favoritesList.length > 0 || favCalcObjects.length > 0) && (
              <button
                type="button"
                onClick={() => setActiveSector('favorites')}
                className="text-[10px] font-black uppercase text-halliburton-red hover:underline"
              >
                {isEn ? 'View all →' : 'Ver todos →'}
              </button>
            )}
          </div>

          {favoritesList.length === 0 && favCalcObjects.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/50 border border-dashed border-zinc-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-bold text-zinc-500 dark:text-slate-400">
                {isEn
                  ? 'Tap ♥ on any link or ★ on any calculator to pin your daily shortcuts here (synced across devices).'
                  : 'Tocá ♥ en cualquier enlace o ★ en tus calculadoras para fijar acá tus accesos diarios (sincronizados en tus dispositivos).'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSector('calculator')}
                  className="px-3 py-1.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-black uppercase text-zinc-700 dark:text-slate-200"
                >
                  ★ {t.fluidCalculator}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSector(sectors[0]?.id || 'sec_safety')}
                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-[11px] font-black uppercase text-halliburton-red"
                >
                  ♥ {isEn ? 'Browse Links' : 'Explorar Links'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {favCalcObjects.slice(0, 3).map((c) => (
                <button
                  key={`home-fav-calc-${c.id}`}
                  type="button"
                  onClick={() => {
                    setActiveSector('calculator');
                    if (setRequestedCalcTab) setRequestedCalcTab(c.id);
                  }}
                  className="w-full p-2.5 rounded-xl bg-zinc-50 hover:bg-red-50/70 dark:bg-slate-900/60 dark:hover:bg-slate-800 border border-zinc-100 dark:border-slate-800 flex items-center gap-3 text-left transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Icon name={c.icon} size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-zinc-800 dark:text-white truncate group-hover:text-halliburton-red">
                      {c.label}
                    </div>
                    <div className="text-[10px] font-bold text-zinc-400 uppercase">{t.fluidCalculator}</div>
                  </div>
                  <Icon name="star" size={13} className="text-amber-500 fill-amber-400 shrink-0" />
                </button>
              ))}
              {favoritesList.slice(0, 5).map((l) => (
                <a
                  key={`home-fav-link-${l.id}`}
                  href={resolveUrl(l.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => handleOpenLink(e, l)}
                  className="p-2.5 rounded-xl bg-zinc-50 hover:bg-red-50/70 dark:bg-slate-900/60 dark:hover:bg-slate-800 border border-zinc-100 dark:border-slate-800 flex items-center gap-3 transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 text-halliburton-red flex items-center justify-center shrink-0">
                    <Icon name="file-text" size={15} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-zinc-800 dark:text-white truncate group-hover:text-halliburton-red">
                      {resolveLabel(l)}
                    </div>
                    <div className="text-[10px] font-bold text-zinc-400 truncate">{l.description || l.url}</div>
                  </div>
                  <Icon name="external-link" size={13} className="text-zinc-300 group-hover:text-halliburton-red shrink-0" />
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Columna Derecha: Más Usados por el Equipo (En Vivo) */}
        <section className="rounded-3xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Icon name="trending-up" size={16} className="text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-xs font-black uppercase tracking-wider text-zinc-800 dark:text-white">
                {resolvedTopUsage.length > 0
                  ? (isEn ? 'Most Used by the Team (Live)' : 'Más Usados por el Equipo (En Vivo)')
                  : (isEn ? 'Field Essential Shortcuts' : 'Accesos Esenciales de Campo')}
              </h3>
            </div>
            {cloudUser && (
              <button
                type="button"
                onClick={() => openProtectedModal('link-activity', { initialTab: 'radar' })}
                className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                {isEn ? 'Open Radar →' : 'Ver Radar →'}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {resolvedTopUsage.length > 0
              ? resolvedTopUsage.map((item, idx) =>
                  item.kind === 'link' ? (
                    <a
                      key={`top-link-${item.id}`}
                      href={resolveUrl(item.link.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => handleOpenLink(e, item.link)}
                      className="p-2.5 rounded-xl bg-zinc-50 hover:bg-emerald-50/60 dark:bg-slate-900/60 dark:hover:bg-slate-800 border border-zinc-100 dark:border-slate-800 flex items-center gap-3 transition-colors group"
                    >
                      <span className="w-6 h-6 rounded-lg bg-zinc-200 dark:bg-slate-800 text-[10px] font-black text-zinc-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-zinc-800 dark:text-white truncate group-hover:text-halliburton-red">
                          {item.label}
                        </div>
                        <div className="text-[10px] font-bold text-zinc-400 truncate">{item.sub}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-black shrink-0">
                        {item.hits}
                      </span>
                    </a>
                  ) : (
                    <button
                      key={`top-tool-${item.kind}-${item.id}`}
                      type="button"
                      onClick={() => {
                        if (item.kind === 'calculator') {
                          setActiveSector('calculator');
                          if (setRequestedCalcTab) setRequestedCalcTab(item.id);
                        } else {
                          setActiveSector(item.id);
                        }
                      }}
                      className="w-full p-2.5 rounded-xl bg-zinc-50 hover:bg-emerald-50/60 dark:bg-slate-900/60 dark:hover:bg-slate-800 border border-zinc-100 dark:border-slate-800 flex items-center gap-3 text-left transition-colors group"
                    >
                      <span className="w-6 h-6 rounded-lg bg-zinc-200 dark:bg-slate-800 text-[10px] font-black text-zinc-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-zinc-800 dark:text-white truncate group-hover:text-halliburton-red">
                          {item.label}
                        </div>
                        <div className="text-[10px] font-bold text-zinc-400 truncate">{item.sub}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-black shrink-0">
                        {item.hits}
                      </span>
                    </button>
                  )
                )
              : essentialFallbackLinks.map((l) => (
                  <a
                    key={`ess-link-${l.id}`}
                    href={resolveUrl(l.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => handleOpenLink(e, l)}
                    className="p-2.5 rounded-xl bg-zinc-50 hover:bg-red-50/60 dark:bg-slate-900/60 dark:hover:bg-slate-800 border border-zinc-100 dark:border-slate-800 flex items-center gap-3 transition-colors group"
                  >
                    <div className="w-8 h-8 rounded-lg bg-zinc-200/70 dark:bg-slate-800 text-halliburton-red flex items-center justify-center shrink-0">
                      <Icon name="link" size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-zinc-800 dark:text-white truncate group-hover:text-halliburton-red">
                        {resolveLabel(l)}
                      </div>
                      <div className="text-[10px] font-bold text-zinc-400 truncate">{l.sectorName}</div>
                    </div>
                    <Icon name="external-link" size={13} className="text-zinc-300 group-hover:text-halliburton-red shrink-0" />
                  </a>
                ))}
          </div>
        </section>
      </div>

      {/* DIRECTORIO DE CATEGORÍAS DE ENLACES EN TIEMPO REAL */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-5 bg-halliburton-red rounded-full" />
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
              {isEn ? 'Shared Links Directory (Real-Time)' : 'Directorio de Enlaces Útiles (En Vivo)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              openProtectedModal('add-link', {
                sid: sectors[0]?.id || '',
                subsid: sectors[0]?.subsectors?.[0]?.id || ''
              })
            }
            className="px-3 py-1.5 rounded-xl btn-primary text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5"
          >
            <Icon name="plus" size={13} />
            <span>{isEn ? 'Add Shared Link' : 'Aportar Link'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {sectors.map((sec) => {
            const subCount = (sec.subsectors || []).length;
            const linkCount = (sec.subsectors || []).reduce((acc, sub) => acc + (sub.links || []).length, 0);
            const brokenCount = (sec.subsectors || []).reduce(
              (acc, sub) => acc + (sub.links || []).filter((l) => l.health_status === 'broken_reported').length,
              0
            );
            return (
              <button
                key={`home-sec-${sec.id}`}
                type="button"
                onClick={() => setActiveSector(sec.id)}
                className="group text-left p-4 rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red shadow-sm hover:shadow-md transition-all flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-zinc-100 dark:bg-slate-800 group-hover:bg-halliburton-red text-halliburton-red group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <Icon name={sec.icon || 'folder'} size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black uppercase text-zinc-900 dark:text-white truncate group-hover:text-halliburton-red transition-colors">
                    {resolveLabel(sec)}
                  </div>
                  <div className="text-[11px] font-bold text-zinc-400 mt-0.5 flex items-center gap-2">
                    <span>{linkCount} {isEn ? 'links' : 'links'}</span>
                    <span>·</span>
                    <span>{subCount} {isEn ? (subCount === 1 ? 'group' : 'groups') : (subCount === 1 ? 'categoría' : 'categorías')}</span>
                    {brokenCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-black">
                        ⚠ {brokenCount}
                      </span>
                    )}
                  </div>
                </div>
                <Icon name="arrow-right" size={15} className="text-zinc-300 group-hover:text-halliburton-red shrink-0" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default HomeHub;
