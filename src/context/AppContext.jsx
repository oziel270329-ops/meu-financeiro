import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useCollection } from '../hooks/useCollection';
import { useDoc } from '../hooks/useDoc';
import { useAuth, displayNameOf } from '../hooks/useAuth';
import { ymNow } from '../lib/finance';

const AppCtx = createContext(null);

export function AppProvider({ children }) {
  const { user, logout } = useAuth();

  const recurringDebts = useCollection('recurringDebts');
  const cards = useCollection('cards');
  const purchases = useCollection('purchases');
  const expenses = useCollection('expenses');
  const incomes = useCollection('incomes');
  const investments = useCollection('investments');
  const settings = useDoc('settings', 'app', { investGoalPct: 15 });

  const [viewMonth, setViewMonth] = useState(ymNow());
  const [tab, setTab] = useState('dashboard');

  const [mobileMode, setMobileMode] = useState(() => {
    const saved = localStorage.getItem('view-mode');
    if (saved) return saved === 'mobile';
    return window.innerWidth < 860;
  });
  useEffect(() => {
    document.body.classList.toggle('mobile-mode', mobileMode);
    localStorage.setItem('view-mode', mobileMode ? 'mobile' : 'desktop');
  }, [mobileMode]);

  const who = displayNameOf(user);

  const loading =
    recurringDebts.loading || cards.loading || purchases.loading ||
    expenses.loading || incomes.loading || investments.loading || settings.loading;

  const value = useMemo(() => ({
    user, logout, who,
    viewMonth, setViewMonth, tab, setTab,
    mobileMode, setMobileMode,
    recurringDebts, cards, purchases, expenses, incomes, investments, settings,
    loading,
  }), [
    user, who, viewMonth, tab, mobileMode,
    recurringDebts, cards, purchases, expenses, incomes, investments, settings, loading,
  ]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp precisa estar dentro de <AppProvider>');
  return ctx;
}
