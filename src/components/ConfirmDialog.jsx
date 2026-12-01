import { createContext, useCallback, useContext, useState } from 'react';

const ConfirmCtx = createContext(null);

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null); // { message, resolve }

  const confirm = useCallback(message => {
    return new Promise(resolve => {
      setState({ message, resolve });
    });
  }, []);

  function handle(result) {
    state?.resolve(result);
    setState(null);
  }

  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {state && (
        <div className="confirm-overlay">
          <div className="confirm-box">
            <h3>Confirmar</h3>
            <p>{state.message}</p>
            <div className="confirm-btns">
              <button className="btn secondary" onClick={() => handle(false)}>Cancelar</button>
              <button className="btn danger" onClick={() => handle(true)}>Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error('useConfirm precisa estar dentro de <ConfirmProvider>');
  return ctx;
}
