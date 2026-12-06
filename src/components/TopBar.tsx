import { Compass, Footprints, Check } from 'lucide-react';

export type WorkspaceTab = 'planner' | 'nearby' | 'brief' | 'saved';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  walkMode: boolean;
  onToggleWalkMode: () => void;
  hasStops: boolean;
  savedCount: number;
  nearbyCount: number;
}

export function TopBar({
  activeTab,
  onTabChange,
  walkMode,
  onToggleWalkMode,
  hasStops,
  savedCount,
  nearbyCount,
}: TopBarProps) {
  const navItems: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    { id: 'planner', label: 'Itinerary' },
    { id: 'nearby', label: 'Nearby', count: nearbyCount > 0 ? nearbyCount : undefined },
    { id: 'brief', label: 'Local Brief' },
    { id: 'saved', label: 'Saved', count: savedCount > 0 ? savedCount : undefined },
  ];

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-rule">
      <div className="max-w-[1440px] mx-auto h-14 sm:h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Brand */}
        <button
          type="button"
          onClick={() => onTabChange('planner')}
          className="flex items-center gap-2.5 text-ink shrink-0"
        >
          <span className="w-8 h-8 rounded-lg bg-forest text-surface flex items-center justify-center">
            <Compass className="w-4 h-4" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
            Field Atlas
          </span>
        </button>

        {/* Center: Desktop Primary Navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative h-16 px-1 text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? 'text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span>{item.label}</span>
                {item.count !== undefined && (
                  <span className="font-mono text-[11px] tabular-nums text-ink-soft">
                    {item.count}
                  </span>
                )}
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-forest" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            disabled={!hasStops}
            onClick={onToggleWalkMode}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              walkMode
                ? 'bg-terracotta text-white hover:bg-terracotta/90'
                : 'bg-forest text-surface hover:bg-forest-hover'
            }`}
          >
            {walkMode ? (
              <>
                <Check className="w-4 h-4" />
                <span>End Walk</span>
              </>
            ) : (
              <>
                <Footprints className="w-4 h-4" />
                <span>Start Walk</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile full-width 4-tab bar so every tab is visible and tappable */}
      <nav
        aria-label="Mobile sections"
        className="md:hidden grid grid-cols-4 border-t border-rule bg-surface"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`relative py-2.5 text-xs font-medium whitespace-nowrap transition-colors flex items-center justify-center gap-1 ${
                isActive ? 'text-ink font-semibold' : 'text-ink-muted'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="font-mono text-[10px] tabular-nums text-ink-soft">
                  {item.count}
                </span>
              )}
              {isActive && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 bg-forest" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
