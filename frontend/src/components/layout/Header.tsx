import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { resolveAvatarUrl } from '../../utils/format';
import Avatar from '../ui/Avatar';
import LanguageSelector from './LanguageSelector';
import ThemeToggle from './ThemeToggle';

const USER_MENU_LINKS = [
  { to: '/profile', labelKey: 'header.profile' },
  { to: '/subscriptions', labelKey: 'header.subscriptions' },
  { to: '/history', labelKey: 'header.history' },
  { to: '/playlists', labelKey: 'header.playlists' },
  { to: '/playlists/liked', labelKey: 'header.likedVideos' },
  { to: '/analytics', labelKey: 'header.analytics' },
];

export const Header: React.FC = () => {
  const { t } = useTranslation();
  const { user, isAuthenticated, logout } = useAuth();
  const { theme } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  // Mobile (< lg): the search and the actions collapse behind the hamburger button
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  // Starts with the current ?q= so the box still shows the query after reloading /search
  const [searchText, setSearchText] = useState(searchParams.get('q') ?? '');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close both menus after navigating to another page
  useEffect(() => {
    setMenuOpen(false);
    setDropdownOpen(false);
  }, [location.pathname, location.search]);

  // Close the user menu with Escape or a click outside it
  useEffect(() => {
    if (!dropdownOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDropdownOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [dropdownOpen]);

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
  };

  const handleLogout = async () => {
    setDropdownOpen(false);
    await logout();
    navigate('/login');
  };

  const displayName = user ? user.displayName || user.username : '';
  // "Log In" / "Register" remember the current page so logging in returns there (keeps it while on those pages)
  const onAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const authLinkState = onAuthPage ? location.state : { from: location };

  return (
    <header className="navbar navbar-expand-lg pt-header sticky-top">
      <nav className="container-fluid pt-header-bar" aria-label={t('header.mainNav')}>
        <Link to="/" className="navbar-brand d-flex align-items-center py-0 me-0" aria-label={t('header.home')}>
          <img
            src={theme === 'dark' ? '/logo-dark.svg' : '/logo.svg'}
            alt={t('header.logoAlt')}
            className="pt-logo"
            width={150}
            height={36}
          />
        </Link>

        <div className="pt-header-group ms-auto order-lg-last ms-lg-0">
          <ThemeToggle />
          <button
            type="button"
            className="pt-icon-btn d-lg-none"
            aria-controls="main-navigation"
            aria-expanded={menuOpen}
            aria-label={t('header.toggleNavigation')}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>

        <div id="main-navigation" className={`collapse navbar-collapse pt-nav-collapse ${menuOpen ? 'show' : ''}`}>
          <form className="pt-search mx-lg-auto" role="search" onSubmit={handleSearch}>
            <input
              type="search"
              className="form-control pt-search-input"
              placeholder={t('header.searchPlaceholder')}
              aria-label={t('header.searchPlaceholder')}
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
            <button type="submit" className="pt-search-btn" aria-label={t('header.search')} title={t('header.search')}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M15.5 15.5L20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </form>

          {/* Inside the collapse: on mobile the language selector is reachable from the hamburger menu */}
          <div className="pt-header-group">
            <LanguageSelector />
            {isAuthenticated && user ? (
              <>
                <Link to="/upload" className="btn btn-primary pt-header-btn">
                  {t('header.upload')}
                </Link>
                <div className="dropdown position-relative" ref={dropdownRef}>
                  <button
                    type="button"
                    className="btn pt-header-btn pt-user-btn dropdown-toggle"
                    onClick={() => setDropdownOpen(!dropdownOpen)}
                    aria-expanded={dropdownOpen}
                    aria-haspopup="true"
                    aria-label={t('header.userMenu')}
                  >
                    <Avatar src={resolveAvatarUrl(user.avatarUrl)} name={user.username} size={28} />
                    <span className="text-truncate" style={{ maxWidth: '10rem' }}>
                      {displayName}
                    </span>
                  </button>

                  {dropdownOpen && (
                    <ul
                      className="dropdown-menu dropdown-menu-end show position-absolute end-0 mt-2 shadow"
                      style={{ minWidth: '200px' }}
                    >
                      <li className="dropdown-item-text">
                        <div className="fw-bold">{displayName}</div>
                        <small className="text-body-secondary">{user.email}</small>
                      </li>
                      <li>
                        <hr className="dropdown-divider" />
                      </li>
                      {USER_MENU_LINKS.map((link) => (
                        <li key={link.to}>
                          <Link to={link.to} className="dropdown-item" onClick={() => setDropdownOpen(false)}>
                            {t(link.labelKey)}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link
                          to={`/users/${encodeURIComponent(user.username)}`}
                          className="dropdown-item"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t('header.publicProfile')}
                        </Link>
                      </li>
                      <li>
                        <hr className="dropdown-divider" />
                      </li>
                      <li>
                        <button type="button" className="dropdown-item text-danger" onClick={handleLogout}>
                          {t('header.logout')}
                        </button>
                      </li>
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link to="/login" state={authLinkState} className="btn btn-outline-primary pt-header-btn">
                  {t('header.login')}
                </Link>
                <Link to="/register" state={authLinkState} className="btn btn-primary pt-header-btn">
                  {t('header.register')}
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
};

export default Header;
