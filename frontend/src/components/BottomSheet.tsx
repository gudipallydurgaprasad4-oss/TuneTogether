import React, { useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  tabs?: Array<{ id: string; label: string; badge?: number | string }>;
  activeTab?: string;
  onTabChange?: (id: string) => void;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  title,
  subtitle,
  onClose,
  tabs,
  activeTab,
  onTabChange,
  children,
}: BottomSheetProps) {
  const [expanded, setExpanded] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end pointer-events-none">
      {/* Subtle backdrop that lets user still peek at the player above */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 pointer-events-auto transition-opacity"
      />
      <div
        className={`relative z-10 w-full max-w-2xl mx-auto rounded-t-3xl bg-bg-secondary shadow-2xl border-t border-white/10 flex flex-col pointer-events-auto transition-all duration-300 ${
          expanded ? 'h-[86dvh]' : 'h-[58dvh] sm:h-[62dvh]'
        }`}
      >
        {/* Drag / Expand Handle */}
        <div className="flex items-center justify-center pt-2.5 pb-1">
          <button
            onClick={() => setExpanded((e) => !e)}
            className="w-12 h-1.5 rounded-full bg-white/20 hover:bg-brand-light transition"
            aria-label={expanded ? 'Collapse panel' : 'Expand panel'}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-2.5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-text-primary truncate">{title}</h3>
            {subtitle && <p className="text-xs text-text-muted truncate">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setExpanded((e) => !e)}
              className="p-2 rounded-xl bg-bg-card text-text-secondary hover:text-text-primary transition"
              title={expanded ? 'Collapse sheet' : 'Expand sheet'}
            >
              {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-bg-card text-text-secondary hover:text-text-primary transition"
              aria-label="Close sheet"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Section switcher inside sheet */}
        {tabs && tabs.length > 0 && onTabChange && (
          <div className="flex items-center gap-1.5 px-4 pb-3 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-brand-purple text-white'
                      : 'bg-bg-card text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && Number(tab.badge) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px]">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col px-4 pb-4">{children}</div>
      </div>
    </div>
  );
}
