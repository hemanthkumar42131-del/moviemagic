export type MotionModel = 'iris' | 'curtain' | 'glide' | 'minimal';

const MOTION_OPTIONS: { id: MotionModel; label: string; hint: string }[] = [
  { id: 'iris', label: 'Iris', hint: 'Optical aperture & prism depth' },
  { id: 'curtain', label: 'Curtain', hint: 'Theatrical 3D stage lift' },
  { id: 'glide', label: 'Glide', hint: 'Liquid silk easing' },
  { id: 'minimal', label: 'Calm', hint: 'Subtle minimal fades' },
];

interface MotionModelDockProps {
  motion: MotionModel;
  onChange: (motion: MotionModel) => void;
}

export function MotionModelDock({ motion, onChange }: MotionModelDockProps) {
  return (
    <div
      role="group"
      aria-label="Choose inner animation model"
      className="inline-flex items-center gap-1 rounded-lg border p-1 transition-colors duration-300"
      style={{
        backgroundColor: 'var(--mm-surface)',
        borderColor: 'var(--mm-border)',
      }}
    >
      <span
        className="hidden pl-2 pr-1 text-[11px] font-medium sm:inline"
        style={{ color: 'var(--mm-text-subtle)' }}
      >
        Motion
      </span>
      {MOTION_OPTIONS.map((opt) => {
        const active = motion === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={active}
            title={opt.hint}
            className="rounded-md px-2.5 py-1 text-[11px] font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: active ? 'var(--mm-accent-soft)' : 'transparent',
              color: active ? 'var(--mm-accent)' : 'var(--mm-text-muted)',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
