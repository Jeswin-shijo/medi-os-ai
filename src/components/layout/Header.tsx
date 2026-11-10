import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { Search, Bell, ChevronDown, Menu, Settings, LogOut } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { RollingText } from '../common/RollingText';

interface HeaderProps {
  /** Opens the sidebar drawer; the button only shows on phones. */
  onOpenNav: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenNav }) => {
  const { setIsCommandPaletteOpen, setActiveScreen, user, openAlertCount, signOut } = useApp();
  const name = user?.name ?? '';
  const role = user?.specialty || user?.role || '';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      pillRef.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header className="app-header">
      <button className="header-icon-btn header-menu-btn" aria-label="Open menu" onClick={onOpenNav}>
        <Menu size={22} strokeWidth={1.75} />
      </button>

      {/* Global search: opens the command palette (patients by name, UHID or phone, and every screen). */}
      <div className="global-search-container" onClick={() => setIsCommandPaletteOpen(true)}>
        <Search size={18} strokeWidth={2} className="search-icon-left" />
        <input
          type="text"
          readOnly
          className="global-search-input"
          placeholder="Search patients, agents and screens…"
          aria-label="Search patients, agents and screens"
          onClick={() => setIsCommandPaletteOpen(true)}
        />
      </div>
      <button className="header-icon-btn header-search-btn" aria-label="Search patients" onClick={() => setIsCommandPaletteOpen(true)}>
        <Search size={21} strokeWidth={1.9} />
      </button>

      <div className="header-right-actions">
        <button
          className="header-icon-btn header-bell"
          aria-label={openAlertCount > 0 ? `Notifications & alerts, ${openAlertCount} open` : 'Notifications & alerts'}
          onClick={() => setActiveScreen('tasks-alerts')}
        >
          <Bell size={22} strokeWidth={1.75} />
          {openAlertCount > 0 && <RollingText className="header-bell-badge" value={openAlertCount} />}
        </button>

        <div className="header-user" ref={menuRef}>
          <button
            ref={pillRef}
            className="header-doctor-pill"
            aria-label={`${name}, account menu`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Avatar name={name} src={user?.avatar || undefined} size={38} />
            <span className="header-doctor-text">
              <span className="header-doctor-name">{name}</span>
              <span className="header-doctor-role">{role}</span>
            </span>
            <ChevronDown size={18} className="header-doctor-chevron" aria-hidden="true" />
          </button>
          {menuOpen && (
            <div className="pop-menu header-user-menu" role="menu" aria-label="Account">
              <button
                role="menuitem"
                className="header-user-item"
                onClick={() => {
                  setMenuOpen(false);
                  setActiveScreen('settings');
                }}
              >
                <Settings size={16} strokeWidth={1.9} aria-hidden="true" />
                Profile & settings
              </button>
              <button
                role="menuitem"
                className="header-user-item is-danger"
                onClick={() => {
                  setMenuOpen(false);
                  signOut();
                }}
              >
                <LogOut size={16} strokeWidth={1.9} aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
