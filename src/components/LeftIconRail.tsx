import React from 'react';
import { Archive, FolderKanban, Settings, Star } from 'lucide-react';
import type { PrimaryRailSection } from '../types/project';

interface LeftIconRailProps {
  activeSection: PrimaryRailSection;
  onSelectSection: (section: PrimaryRailSection) => void;
}

export const LeftIconRail: React.FC<LeftIconRailProps> = ({
  activeSection,
  onSelectSection,
}) => {
  const navItems: {
    id: PrimaryRailSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'library', label: 'Library', icon: FolderKanban },
    { id: 'archive', label: 'Archive', icon: Archive },
    { id: 'favorites', label: 'Favorites', icon: Star },
  ];

  return (
    <aside
      aria-label="Primary navigation"
      className="w-14 shrink-0 bg-[#101116] border-r border-[#1E202B] flex flex-col items-center py-3 justify-between select-none"
    >
      <div className="flex flex-col items-center gap-2 w-full px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={item.label}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                isActive
                  ? 'bg-[#251E3E] text-[#C4B5FD] border border-[#8B5CF6]/40'
                  : 'text-[#8C92A4] hover:text-[#F3F4F6] hover:bg-[#191B24]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-2 w-full px-2">
        <button
          type="button"
          onClick={() => onSelectSection('settings')}
          title="Settings"
          aria-label="Settings"
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
            activeSection === 'settings'
              ? 'bg-[#251E3E] text-[#C4B5FD] border border-[#8B5CF6]/40'
              : 'text-[#8C92A4] hover:text-[#F3F4F6] hover:bg-[#191B24]'
          }`}
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>
      </div>
    </aside>
  );
};
