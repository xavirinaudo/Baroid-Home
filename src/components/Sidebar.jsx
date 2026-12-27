import React from 'react';
import Icon from './Icon';
import { translations } from '../data/translations';

const Sidebar = ({
  sectors,
  setActiveSector,
  activeSector,
  searchQuery,
  setSearchQuery,
  isEditing,
  setIsEditing,
  resetToDefaults,
  resetSectorsOnly,
  exportData,
  importData,
  fileInputRef,
  searchInputRef,
  favorites,
  favCalculators = [],
  sidebarCollapsed = false,
  setSidebarCollapsed,
  deleteItem,
  setShowModal,
  setModalData,
  openProtectedModal,
  cloudUser = null,
  onOpenGuide,
  onOpenRadar,
  isMobileSidebarOpen,
  setIsMobileSidebarOpen,
  lang
}) => {
  const t = translations[lang] || translations['es'];
  const totalFavs = (favorites?.length || 0) + (favCalculators?.length || 0);
  const collapsed = Boolean(sidebarCollapsed);

  const navBtnClass = (isActive) =>
    `w-full flex items-center ${collapsed ? 'lg:justify-center lg:px-0' : ''} gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all hover:bg-zinc-50 dark:hover:bg-slate-800/50 ${
      isActive ? 'sidebar-item-active shadow-md' : 'text-zinc-600 dark:text-zinc-400'
    }`;

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 lg:relative lg:translate-x-0 w-[260px] ${
        collapsed ? 'lg:w-[74px]' : 'lg:w-[260px]'
      } sidebar-bg h-screen flex flex-col transition-all duration-200 ease-in-out shrink-0 ${
        isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      {/* Logo + Collapse Toggle */}
      <div className={`p-4 ${collapsed ? 'lg:px-3 lg:justify-center' : 'px-5 justify-between'} flex items-center gap-2`}>
        <div className={`flex items-center gap-3 overflow-hidden ${collapsed ? 'lg:hidden' : ''}`}>
          <div className="w-10 h-10 bg-halliburton-red rounded-xl flex items-center justify-center shadow-md shadow-red-900/30 shrink-0">
            <Icon name="activity" size={20} className="text-white" />
          </div>
          <div className="overflow-hidden">
            <h1 className="text-lg font-black tracking-tighter text-zinc-800 dark:text-white uppercase italic truncate">Baroid Hub</h1>
            <span className="text-[8.5px] font-bold text-halliburton-red uppercase tracking-[0.25em] truncate block">Field Operations</span>
          </div>
        </div>

        {/* Desktop Collapse / Expand Button */}
        {setSidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className={`hidden lg:flex items-center justify-center rounded-xl transition-all shrink-0 ${
              collapsed
                ? 'w-11 h-11 bg-halliburton-red text-white shadow-md hover:bg-red-700'
                : 'p-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-500 dark:text-slate-300'
            }`}
            title={
              collapsed
                ? (lang === 'es' ? 'Expandir barra lateral' : 'Expand sidebar')
                : (lang === 'es' ? 'Plegar barra lateral' : 'Collapse sidebar')
            }
          >
            <Icon name={collapsed ? 'panel-left-open' : 'panel-left-close'} size={17} />
          </button>
        )}

        <button
          onClick={() => setIsMobileSidebarOpen(false)}
          className="lg:hidden p-1.5 text-zinc-400 hover:text-halliburton-red transition-colors ml-auto"
          title={lang === 'es' ? 'Cerrar Menú' : 'Close Menu'}
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      {/* Buscador Universal (Colapsado: ícono que expande y enfoca) */}
      <div className={`mb-3.5 group ${collapsed ? 'px-3.5 lg:px-3' : 'px-3.5'}`}>
        {collapsed && (
          <button
            type="button"
            onClick={() => {
              if (setSidebarCollapsed) setSidebarCollapsed(false);
              setTimeout(() => searchInputRef.current?.focus(), 120);
            }}
            className="hidden lg:flex w-full h-10 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-500 hover:text-halliburton-red items-center justify-center transition-colors"
            title={t.searchPlaceholder}
          >
            <Icon name="search" size={17} />
          </button>
        )}
        <div className={`relative ${collapsed ? 'lg:hidden' : ''}`}>
          <input
            ref={searchInputRef}
            type="text"
            placeholder={t.searchPlaceholder}
            className="w-full bg-zinc-50 dark:bg-slate-900 border-2 border-zinc-100 dark:border-zinc-800 rounded-xl py-2.5 pl-9 pr-8 text-xs font-bold placeholder-zinc-400 focus:border-halliburton-red outline-none transition-all shadow-sm group-hover:shadow-md text-zinc-800 dark:text-white"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchQuery('');
                e.currentTarget.blur();
              }
            }}
          />
          <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-halliburton-red transition-colors" />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md text-zinc-400 hover:text-halliburton-red transition-colors"
              title={lang === 'es' ? 'Limpiar búsqueda (Esc)' : 'Clear search (Esc)'}
            >
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Menú Principal */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-3 space-y-1 pb-8">
        <button
          onClick={() => { setActiveSector('home'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'home' && !searchQuery)}
          title={lang === 'en' ? 'Home Hub' : 'Inicio'}
        >
          <Icon name="home" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{lang === 'en' ? 'Home' : 'Inicio'}</span>
        </button>

        <button
          onClick={() => { setActiveSector('favorites'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={`${navBtnClass(activeSector === 'favorites' && !searchQuery)} relative`}
          title={t.favorites}
        >
          <Icon name="heart" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.favorites}</span>
          {totalFavs > 0 && (
            <span
              className={`${
                collapsed
                  ? 'lg:absolute lg:top-1 lg:right-1 lg:px-1 lg:py-0 lg:text-[8px]'
                  : 'ml-auto px-1.5 py-0.5 text-[9.5px]'
              } bg-zinc-100 dark:bg-slate-800 text-zinc-700 dark:text-zinc-200 rounded-full font-black`}
            >
              {totalFavs}
            </span>
          )}
        </button>

        <div className={`my-3 px-3 ${collapsed ? 'lg:hidden' : ''}`}>
          <span className="text-[9.5px] font-black text-zinc-400 uppercase tracking-[0.2em]">{t.calculationsAndOps}</span>
        </div>
        {collapsed && <div className="hidden lg:block h-[1px] bg-zinc-100 dark:bg-zinc-800 my-2 mx-2" />}

        <button
          onClick={() => { setActiveSector('calculator'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'calculator' && !searchQuery)}
          title={t.fluidCalculator}
        >
          <Icon name="calculator" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.fluidCalculator}</span>
        </button>

        <button
          onClick={() => { setActiveSector('formulation'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'formulation' && !searchQuery)}
          title={t.tabFormulation}
        >
          <Icon name="beaker" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.tabFormulation}</span>
        </button>

        <button
          onClick={() => { setActiveSector('inventory'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'inventory' && !searchQuery)}
          title={t.inventoryReconciliation}
        >
          <Icon name="clipboard-check" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.inventoryReconciliation}</span>
        </button>

        <button
          onClick={() => { setActiveSector('piletas'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'piletas' && !searchQuery)}
          title={t.mudPitSystem}
        >
          <Icon name="layout" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.mudPitSystem}</span>
        </button>

        <button
          onClick={() => { setActiveSector('warehouse'); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
          className={navBtnClass(activeSector === 'warehouse' && !searchQuery)}
          title={t.warehouseLotsTitle || (lang === 'es' ? 'Almacén y Lotes' : 'Warehouse & Lots')}
        >
          <Icon name="package" size={17} className="shrink-0" />
          <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{t.warehouseLotsTitle || (lang === 'es' ? 'Almacén y Lotes' : 'Warehouse & Lots')}</span>
        </button>

        <div className="h-[1px] bg-zinc-100 dark:bg-zinc-800 my-3 mx-3"></div>
        <p className={`text-[9.5px] text-zinc-400 font-black uppercase tracking-[0.2em] ml-3 mb-1.5 ${collapsed ? 'lg:hidden' : ''}`}>{t.sectors}</p>

        {sectors.map((sec) => (
          <div key={sec.id} className="group relative">
            <button
              onClick={() => { setActiveSector(sec.id); setSearchQuery(''); setIsMobileSidebarOpen(false); }}
              className={navBtnClass(activeSector === sec.id && !searchQuery)}
              title={sec.name}
            >
              <Icon
                name={sec.icon}
                size={17}
                className="shrink-0"
                style={{ color: activeSector === sec.id && !searchQuery ? '#FFFFFF' : '#8E979D' }}
              />
              <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{sec.name}</span>
            </button>
            {isEditing && !collapsed && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1 opacity-0 group-hover:opacity-100 scale-90">
                <button
                  onClick={() => {
                    const data = { type: 'sector', id: sec.id, name: sec.name, name_es: sec.name_es, name_en: sec.name_en, icon: sec.icon };
                    if (openProtectedModal) openProtectedModal('edit-item', data);
                    else { setModalData(data); setShowModal('edit-item'); }
                  }}
                  className="p-1.5 text-zinc-400 hover:text-halliburton-red transition-colors"
                >
                  <Icon name="edit-2" size={13} />
                </button>
                <button
                  onClick={() => deleteItem('sector', sec.id)}
                  className="p-1.5 text-zinc-400 hover:text-halliburton-red transition-colors"
                >
                  <Icon name="trash-2" size={13} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Footer Admin + Radar + Guía Rápida */}
      <div className={`border-t border-zinc-100 dark:border-zinc-800 space-y-2 bg-white dark:bg-transparent ${collapsed ? 'p-3' : 'p-4'}`}>
        <div className={`grid gap-1.5 ${collapsed ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {onOpenRadar && (
            <button
              type="button"
              onClick={() => { onOpenRadar(); setIsMobileSidebarOpen(false); }}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider bg-zinc-50 hover:bg-halliburton-red hover:text-white dark:bg-slate-800/70 dark:hover:bg-halliburton-red text-zinc-600 dark:text-slate-300 border border-zinc-200 dark:border-slate-700 transition-colors"
              title={lang === 'en' ? 'Usage & Search Radar' : 'Radar de Uso y Búsquedas'}
            >
              <Icon name="bar-chart-2" size={13} />
              <span className={collapsed ? 'lg:hidden' : ''}>{lang === 'en' ? 'Radar' : 'Radar'}</span>
            </button>
          )}
          {onOpenGuide && (
            <button
              type="button"
              onClick={() => { onOpenGuide(); setIsMobileSidebarOpen(false); }}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider bg-zinc-50 hover:bg-zinc-200 dark:bg-slate-800/70 dark:hover:bg-slate-700 text-zinc-600 dark:text-slate-300 border border-zinc-200 dark:border-slate-700 transition-colors"
              title={lang === 'en' ? '30-second Quick Guide' : 'Guía Rápida (30s)'}
            >
              <Icon name="help-circle" size={13} className="text-halliburton-red" />
              <span className={collapsed ? 'lg:hidden' : ''}>{lang === 'en' ? 'Guide' : 'Guía'}</span>
            </button>
          )}
        </div>
        <button
          onClick={() => setIsEditing(!isEditing)}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
            isEditing ? 'bg-halliburton-red text-white' : 'bg-zinc-100 dark:bg-slate-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-slate-700'
          }`}
          title={isEditing ? t.finish : t.manageApp}
        >
          <Icon name={isEditing ? 'check' : 'settings'} size={14} />
          <span className={collapsed ? 'lg:hidden' : ''}>{isEditing ? t.finish : t.manageApp}</span>
        </button>
        {isEditing && !collapsed && (
          <>
            <button
              onClick={exportData}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest bg-zinc-50 dark:bg-slate-800/50 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-700 border border-zinc-200 dark:border-zinc-800"
            >
              <Icon name="download" size={12} /> {t.downloadBackup}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest bg-zinc-50 dark:bg-slate-800/50 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-700 border border-zinc-200 dark:border-zinc-800"
            >
              <Icon name="upload" size={12} /> {t.importBackup}
            </button>
            <input type="file" ref={fileInputRef} onChange={importData} accept=".json" className="hidden" />
            <button
              onClick={resetSectorsOnly}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest bg-zinc-50 dark:bg-slate-800/50 text-amber-600 dark:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 border border-amber-100 dark:border-amber-900/30"
            >
              <Icon name="refresh-cw" size={12} /> {t.restoreSectorsOnly}
            </button>
            <button
              onClick={resetToDefaults}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest bg-zinc-50 dark:bg-slate-800/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 border border-red-100 dark:border-red-900/30"
            >
              <Icon name="rotate-ccw" size={12} /> {t.restoreOriginal}
            </button>
          </>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
