import { Moon, Sun } from 'lucide-react';

export type CinemaTheme = 'royal' | 'sapphire' | 'emerald' | 'coral';
export type ColorMode = 'dark' | 'light';

interface ThemeOption {
  id: CinemaTheme;
  label: string;
  swatch: string;
}

const THEMES: ThemeOption[] = [
  { id: 'royal', label: 'Royal', swatch: '#D4AF37' },
  { id: 'sapphire', label: 'Sapphire', swatch: '#38BDF8' },
  { id: 'emerald', label: 'Emerald', swatch: '#34D399' },
  { id: 'coral', label: 'Coral', swatch: '#FB7185' },
];

interface ThemeDockProps {
  theme: CinemaTheme;
  onChange: (theme: CinemaTheme) => void;
  colorMode?: ColorMode;
  onColorModeChange?: (mode: ColorMode) => void;
  compact?: boolean;
}

export function ThemeDock({
  theme,
  onChange,
  colorMode = 'dark',
  onColorModeChange,
  compact = false,
}: ThemeDockProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Choose cinema theme"
        className="inline-flex items-center gap-1 rounded-lg border p-1 transition-colors duration-300"
        style={{
          backgroundColor: 'var(--mm-surface)',
          borderColor: 'var(--mm-border)',
        }}
      >
        {THEMES.map((opt) => {
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              aria-pressed={active}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--mm-surface-elevated)' : 'transparent',
                color: active ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                boxShadow: active ? `0 0 0 1px ${opt.swatch}88` : 'none',
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full transition-transform duration-300"
                style={{
                  backgroundColor: opt.swatch,
                  transform: active ? 'scale(1.15)' : 'scale(0.92)',
                }}
              />
              {!compact && <span>{opt.label}</span>}
            </button>
          );
        })}
      </div>

      {onColorModeChange && (
        <button
          type="button"
          onClick={() => onColorModeChange(colorMode === 'dark' ? 'light' : 'dark')}
          aria-label={`Switch to ${colorMode === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${colorMode === 'dark' ? 'light' : 'dark'} mode`}
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors duration-300 whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--mm-surface)',
            borderColor: 'var(--mm-border)',
            color: 'var(--mm-text)',
          }}
        >
          {colorMode === 'dark' ? (
            <Sun className="h-3.5 w-3.5" style={{ color: 'var(--mm-accent)' }} />
          ) : (
            <Moon className="h-3.5 w-3.5" style={{ color: 'var(--mm-accent-2)' }} />
          )}
          {!compact && <span>{colorMode === 'dark' ? 'Light' : 'Dark'}</span>}
        </button>
      )}
    </div>
  );
}
