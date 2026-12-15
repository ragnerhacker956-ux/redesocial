import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useFirebase } from '../context/FirebaseContext';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, siteSettings } = useFirebase();
  const location = useLocation();
  const [desktopClosed, setDesktopClosed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 992) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopClosed((prev) => !prev);
    }
  };

  return (
    <>
      <Topbar onToggleSidebar={handleToggleSidebar} />
      <div className="sx-shell">
        {profile && mobileOpen && (
          <div
            className="sx-sidebar-backdrop d-lg-none"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        )}
        {profile && (
          <Sidebar
            desktopClosed={desktopClosed}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
        )}
        <main
          className={`sx-main-area ${
            profile && !desktopClosed ? 'sx-main-with-sidebar' : 'sx-main-full'
          }`}
        >
          {children}
        </main>
        <footer
          className={`py-4 mt-5 border-top ${
            profile && !desktopClosed ? 'sx-main-with-sidebar' : 'sx-main-full'
          }`}
          style={{ borderColor: 'rgba(226,232,240,0.08)' }}
        >
          <div className="container-xl d-flex flex-wrap justify-content-between align-items-center gap-3 small text-secondary">
            <div>
              © {new Date().getFullYear()} {siteSettings.siteName} · Protect · Detect · Prevent
            </div>
            <div className="d-flex gap-4">
              <Link to="/site/about" className="text-secondary">
                Sobre
              </Link>
              <Link to="/site/terms" className="text-secondary">
                Código de Ética
              </Link>
              <Link to="/site/privacy" className="text-secondary">
                Privacidade
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
};
