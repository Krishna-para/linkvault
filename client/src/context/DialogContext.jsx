import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from '../components/ui/Modal';

/**
 * Promise-based replacements for window.confirm / window.prompt:
 *   const ok = await confirm({ title, message, confirmLabel, danger })
 *   const name = await prompt({ title, label, defaultValue })
 */
const DialogContext = createContext(null);

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [value, setValue] = useState('');
  const resolver = useRef(null);

  const open = useCallback((config) => new Promise((resolve) => {
    resolver.current = resolve;
    setValue(config.defaultValue || '');
    setDialog(config);
  }), []);

  const close = (result) => {
    resolver.current?.(result);
    resolver.current = null;
    setDialog(null);
  };

  const confirm = useCallback((c) => open({ ...c, kind: 'confirm' }), [open]);
  const prompt = useCallback((c) => open({ ...c, kind: 'prompt' }), [open]);

  const cancelResult = dialog?.kind === 'confirm' ? false : null;

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}
      <Modal open={!!dialog} onClose={() => close(cancelResult)} title={dialog?.title} description={dialog?.message} width="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (dialog.kind === 'prompt') {
              if (value.trim()) close(value.trim());
            } else close(true);
          }}
        >
          {dialog?.kind === 'prompt' && (
            <label className="grid gap-1.5 text-sm font-medium text-ink-soft">
              {dialog.label}
              <input className="input" value={value} onChange={(e) => setValue(e.target.value)} data-autofocus maxLength={100} />
            </label>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => close(cancelResult)}>Cancel</button>
            <button type="submit" className={`btn ${dialog?.danger ? 'btn-danger' : 'btn-primary'}`} data-autofocus={dialog?.kind === 'confirm' ? true : undefined}>
              {dialog?.confirmLabel || 'OK'}
            </button>
          </div>
        </form>
      </Modal>
    </DialogContext.Provider>
  );
}

export const useDialog = () => useContext(DialogContext);
