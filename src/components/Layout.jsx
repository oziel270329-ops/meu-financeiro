import { useApp } from '../context/AppContext';
import { TABS } from '../lib/tabs';

export default function Layout({ children }) {
  const { tab, setTab, mobileMode, setMobileMode, who, logout } = useApp();
  const current = TABS.find(t => t.id === tab);

  return (
    <>
      {!mobileMode && (
        <div className="sidebar">
          <div className="brand">
            <div className="brand-mark">OVERTECH</div>
            <div className="brand-title">Meu Financeiro</div>
          </div>
          <div className="sidebar-user">
            Logado como <b>{who}</b>
          </div>
          {TABS.map(t => (
            <div
              key={t.id}
              className={`nav-item${t.id === tab ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <span className="nav-icon">{t.icon}</span>{t.label}
            </div>
          ))}
          <div className="sidebar-foot">
            sistema desenvolvido por Overtech
            <div style={{ marginTop: 8 }}>
              <span className="logout-link" onClick={logout}>Sair</span>
            </div>
          </div>
        </div>
      )}

      {mobileMode && (
        <div className="mobile-header">
          <div>
            <div className="mobile-header-title">{current?.label || 'Meu Financeiro'}</div>
            <div className="mobile-header-sub">{who}</div>
          </div>
          <span className="logout-link" onClick={logout}>Sair</span>
        </div>
      )}

      <div className="main">{children}</div>

      {mobileMode && (
        <>
          <div className="mobile-nav">
            {TABS.map(t => (
              <div
                key={t.id}
                className={`mobile-nav-item${t.id === tab ? ' active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                <span className="mn-icon">{t.icon}</span>{t.short}
              </div>
            ))}
          </div>
          <div className="mobile-nav-fade" />
        </>
      )}

      <button className="toggle-mode-btn" onClick={() => setMobileMode(m => !m)}>
        {mobileMode ? '🖥 Desktop' : '📱 Mobile'}
      </button>
    </>
  );
}
