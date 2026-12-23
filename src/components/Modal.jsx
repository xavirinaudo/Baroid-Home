import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import AccurisGuideModal from './AccurisGuideModal';
import PayslipWarningModal from './PayslipWarningModal';

const ModalFormBody = ({ showModal, setShowModal, modalData, addSector, addSubsector, addLink, updateItem, lang }) => {
  const [form, setForm] = useState({
    name: modalData?.name || '',
    url: modalData?.url || '',
    icon: modalData?.icon || 'folder'
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setShowModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setShowModal]);

  const submit = (e) => {
    e.preventDefault();
    if (showModal === 'add-sector') addSector(form.name, form.icon);
    if (showModal === 'add-subsector') addSubsector(modalData.sid, form.name);
    if (showModal === 'add-link') addLink(modalData.sid, modalData.subsid, form.name, form.url);
    if (showModal === 'edit-item') updateItem(modalData.type, modalData.id, form.name, form.url, form.icon);
  };

  const isEn = lang === 'en';
  const labelManage = isEn ? 'Manage Element' : 'Gestionar Elemento';
  const labelName = isEn ? 'Name' : 'Nombre';
  const labelCancel = isEn ? 'Cancel' : 'Cancelar';
  const labelSave = isEn ? 'Save Changes' : 'Guardar Cambios';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in text-left">
      <div className="bg-white dark:bg-[#151c2c] w-full max-w-md rounded-3xl shadow-2xl relative border border-zinc-200 dark:border-slate-800 overflow-hidden animate-modal-in">
        <div className="h-1.5 w-full bg-halliburton-red" />

        <div className="px-6 py-4 border-b border-zinc-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h3 className="title-font text-lg font-black text-zinc-900 dark:text-white uppercase italic tracking-tight">
            {labelManage}
          </h3>
          <button
            type="button"
            onClick={() => setShowModal(null)}
            className="p-2 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-5">
          <div>
            <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
              {labelName}
            </label>
            <input
              type="text"
              autoFocus
              required
              className="w-full min-h-[44px] input-style text-sm font-bold"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          {(showModal === 'add-link' || (showModal === 'edit-item' && modalData.type === 'link')) && (
            <div>
              <label className="text-[11px] font-extrabold text-zinc-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                URL
              </label>
              <input
                type="url"
                required
                className="w-full min-h-[44px] input-style text-sm font-bold"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
              />
            </div>
          )}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowModal(null)}
              className="min-h-[44px] px-5 rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-300"
            >
              {labelCancel}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[44px] btn-primary rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg"
            >
              {labelSave}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Modal = ({ showModal, setShowModal, modalData, addSector, addSubsector, addLink, updateItem, lang }) => {
  if (!showModal) return null;

  if (showModal === 'accuris-guide') {
    return <AccurisGuideModal setShowModal={setShowModal} lang={lang} />;
  }

  if (showModal === 'payslip-warning') {
    return <PayslipWarningModal setShowModal={setShowModal} modalData={modalData} lang={lang} />;
  }

  return (
    <ModalFormBody
      showModal={showModal}
      setShowModal={setShowModal}
      modalData={modalData}
      addSector={addSector}
      addSubsector={addSubsector}
      addLink={addLink}
      updateItem={updateItem}
      lang={lang}
    />
  );
};

export default Modal;
