import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { UserPublic, ViewRoute } from '../types.ts';

interface NavbarProps {
  activeView: ViewRoute;
  onNavigate: (view: ViewRoute) => void;
  user: UserPublic | null;
  onOpenAuth: () => void;
}

const NAV_ITEMS: { id: ViewRoute; label: string }[] = [
  { id: 'home', label: 'Movies' },
  { id: 'theatres', label: 'Theatres' },
  { id: 'bookmyshow', label: 'BookMyShow' },
  { id: 'tickets', label: 'My Tickets' },
  { id: 'offers', label: 'Offers' },
  { id: 'admin', label: 'Admin' },
];

export function Navbar({ activeView, onNavigate, user, onOpenAuth }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: ViewRoute) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-500"
      style={{
        borderColor: 'var(--mm-border)',
        backgroundColor: 'var(--mm-surface-glass)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-display text-xl font-bold tracking-tight transition-colors hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ color: 'var(--mm-text)' }}
        >
          Movie Magic
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-5 lg:gap-6">
          {NAV_ITEMS.map((item) => {
            const active =
              activeView === item.id ||
              (item.id === 'home' && activeView === 'booking') ||
              (item.id === 'tickets' && activeView === 'ticket');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  color: active ? 'var(--mm-accent)' : 'var(--mm-text-muted)',
                }}
              >
                {item.label}
                {active && (
                  <span
                    className="animate-mm-underline absolute inset-x-0 -bottom-[21px] h-[2px]"
                    style={{ backgroundColor: 'var(--mm-accent)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav(user.role === 'admin' ? 'admin' : 'dashboard')}
              className="mm-btn-primary rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user.role === 'admin' ? 'Admin Panel' : user.name.split(' ')[0]}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mm-btn-primary rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-10 w-10 items-center justify-center rounded-md border md:hidden cursor-pointer"
            style={{ borderColor: 'var(--mm-border)', color: 'var(--mm-text)' }}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile"
          className="border-t px-4 py-3 md:hidden animate-mm-fade-up"
          style={{
            borderColor: 'var(--mm-border)',
            backgroundColor: 'var(--mm-surface)',
          }}
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className="rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors"
                style={{
                  backgroundColor: activeView === item.id ? 'var(--mm-surface-elevated)' : 'transparent',
                  color: activeView === item.id ? 'var(--mm-accent)' : 'var(--mm-text-muted)',
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
