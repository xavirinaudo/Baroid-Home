import React, { useEffect } from 'react';
import Icon from './Icon';

const QuickGuideModal = ({ onClose, onNavigate, lang = 'es' }) => {
  const isEn = lang === 'en';

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pillars = [
    {
      icon: 'search',
      color: 'bg-halliburton-red text-white',
      title: isEn ? 'Smart Universal Search' : 'Buscador Inteligente',
      desc: isEn
        ? 'Press "/" or Ctrl+K anywhere. Works without accents and understands field synonyms (e.g. "fann", "jsa", "barite", "retort", "payslip").'
        : 'Apretá "/" o Ctrl+K desde cualquier pestaña. Entiende sin tildes y con jerga de campo (ej. "fann", "ats", "barita", "retorta", "haberes").',
      actionLabel: isEn ? 'Go to Home' : 'Ir a Inicio',
      target: 'home'
    },
    {
      icon: 'package',
      color: 'bg-blue-600 text-white',
      title: isEn ? 'Live Warehouse + Field Offline Mode' : 'Almacén en Vivo + Modo Campo Offline',
      desc: isEn
        ? 'Manage pallets, lots, and barite silos in real time with live operator presence. Works without signal and syncs automatically when back online.'
        : 'Controlá pallets, lotes y silos de barita en tiempo real con presencia en vivo. Funciona sin señal y sincroniza solo al volver internet.',
      actionLabel: isEn ? 'Open Warehouse' : 'Abrir Almacén',
      target: 'warehouse'
    },
    {
      icon: 'calculator',
      color: 'bg-emerald-600 text-white',
      title: isEn ? '15 Fluid Calculators & PAD Recipes' : '15 Calculadoras y Recetas del PAD',
      desc: isEn
        ? 'Rheology, wellbore volumetrics, LGS/WPS, slugs, FIT, Trip Sheet and OBM/WBM formulations with saved PAD recipes & 1-click WhatsApp copy.'
        : 'Reología, volúmenes de pozo, LGS/WPS, píldoras, FIT, Trip Sheet y formulaciones OBM/WBM con Recetas del PAD guardadas en tu cuenta.',
      actionLabel: isEn ? 'Open Calculators' : 'Abrir Calculadoras',
      target: 'calculator'
    },
    {
      icon: 'link',
      color: 'bg-amber-500 text-slate-950',
      title: isEn ? 'Live Collaborative Links Hub' : 'Links Útiles Colaborativos en Vivo',
      desc: isEn
        ? 'Anyone signed in can add new JSA/calibrations, update broken URLs, or flag dead links. Updates appear live for everyone with 1-click rollback.'
        : 'Cualquier usuario logueado puede aportar JSA/calibraciones, actualizar URLs o reportar links caídos. Se actualiza en vivo para todos con papelera reversible.',
      actionLabel: isEn ? 'Explore HSE Links' : 'Ver Links HSE',
      target: 'sec_safety'
    }
  ];

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in text-left">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#151c2c] w-full max-w-2xl max-h-[88vh] rounded-3xl shadow-2xl border border-zinc-200 dark:border-slate-800 overflow-hidden flex flex-col animate-modal-in">
        <div className="h-1.5 w-full bg-halliburton-red shrink-0" />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-halliburton-red text-white flex items-center justify-center shadow-md">
              <Icon name="compass" size={20} />
            </div>
            <div>
              <h3 className="title-font text-lg font-black uppercase italic tracking-tight text-zinc-900 dark:text-white leading-tight">
                {isEn ? 'What can you do in Baroid Hub?' : '¿Qué podés hacer en Baroid Hub?'}
              </h3>
              <p className="text-[11px] font-bold text-zinc-500 dark:text-slate-400">
                {isEn ? '30-second quick tour for field & plant engineers' : 'Guía rápida de 30 segundos para ingenieros de campo y planta'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {pillars.map((p, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-200 dark:border-slate-800 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${p.color}`}>
                      <Icon name={p.icon} size={17} />
                    </div>
                    <h4 className="text-xs font-black uppercase tracking-tight text-zinc-900 dark:text-white leading-snug">
                      {p.title}
                    </h4>
                  </div>
                  <p className="text-xs font-medium text-zinc-600 dark:text-slate-300 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(p.target);
                      onClose();
                    }}
                    className="self-start text-[10px] font-black uppercase tracking-wider text-halliburton-red hover:underline flex items-center gap-1"
                  >
                    <span>{p.actionLabel}</span>
                    <Icon name="arrow-right" size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="p-4 rounded-2xl bg-zinc-900 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold flex items-center gap-2 flex-wrap">
              <span className="text-zinc-400 uppercase text-[10px] font-black tracking-widest">
                {isEn ? 'Shortcuts:' : 'Atajos:'}
              </span>
              <kbd className="px-2 py-0.5 rounded-md bg-white/15 font-mono text-[11px]">Ctrl + K</kbd>
              <span className="text-zinc-300 text-[11px]">{isEn ? 'Search' : 'Buscar'}</span>
              <kbd className="px-2 py-0.5 rounded-md bg-white/15 font-mono text-[11px]">/</kbd>
              <span className="text-zinc-300 text-[11px]">{isEn ? 'Quick focus' : 'Foco rápido'}</span>
              <kbd className="px-2 py-0.5 rounded-md bg-white/15 font-mono text-[11px]">Esc</kbd>
              <span className="text-zinc-300 text-[11px]">{isEn ? 'Close / Clear' : 'Cerrar / Limpiar'}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-halliburton-red hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-widest"
            >
              {isEn ? 'Got it' : 'Entendido'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickGuideModal;
