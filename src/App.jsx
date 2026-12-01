import { useAuth } from './hooks/useAuth';
import { AppProvider, useApp } from './context/AppContext';
import { ConfirmProvider } from './components/ConfirmDialog';
import Login from './components/Login';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Entradas from './pages/Entradas';
import Fixas from './pages/Fixas';
import Investir from './pages/Investir';
import Cartoes from './pages/Cartoes';
import Gastos from './pages/Gastos';
import Projecao from './pages/Projecao';
import Parcelamentos from './pages/Parcelamentos';
import Simulador from './pages/Simulador';
import QuitarDividas from './pages/QuitarDividas';
import Config from './pages/Config';
import EmConstrucao from './pages/EmConstrucao';

function Router() {
  const { tab, loading } = useApp();

  if (loading) {
    return <div style={{ padding: 40, color: 'var(--text-dim)' }}>Carregando…</div>;
  }

  switch (tab) {
    case 'dashboard': return <Dashboard />;
    case 'entradas': return <Entradas />;
    case 'fixas': return <Fixas />;
    case 'investir': return <Investir />;
    case 'cartoes': return <Cartoes />;
    case 'gastos': return <Gastos />;
    case 'projecao': return <Projecao />;
    case 'parcelas': return <Parcelamentos />;
    case 'simular': return <Simulador />;
    case 'quitar': return <QuitarDividas />;
    case 'config': return <Config />;
    default: return <Dashboard />;
  }
}

function Shell() {
  return (
    <AppProvider>
      <ConfirmProvider>
        <Layout>
          <Router />
        </Layout>
      </ConfirmProvider>
    </AppProvider>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div style={{ padding: 40, color: 'var(--text-dim)' }}>Carregando…</div>;
  }
  if (!user) {
    return <Login />;
  }
  return <Shell />;
}
