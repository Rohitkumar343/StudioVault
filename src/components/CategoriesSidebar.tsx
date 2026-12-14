import React, { useState } from 'react';
import {
  Archive,
  Check,
  Clock,
  Folder,
  FolderOpen,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CategoryColorToken,
  LibraryFilterSelection,
  ProjectCategory,
  WatchedFolder,
} from '../types/project';
import { CATEGORY_COLOR_DOT, CATEGORY_COLOR_OPTIONS } from '../utils/formatters';

interface CategoriesSidebarProps {
  categories: ProjectCategory[];
  watchedFolders: WatchedFolder[];
  selection: LibraryFilterSelection;
  onSelect: (selection: LibraryFilterSelection) => void;
  counts: {
    all: number;
    favorites: number;
    recent: number;
    archived: number;
    byCategory: Record<string, number>;
    byFolder: Record<string, number>;
  };
  onAddFolder: () => void;
  onRemoveFolder: (folderId: string) => void;
  onAddCategory: (name: string, color: CategoryColorToken) => void;
  onUpdateCategory: (categoryId: string, name: string, color: CategoryColorToken) => void;
  onDeleteCategory: (categoryId: string) => void;
}

export const CategoriesSidebar: React.FC<CategoriesSidebarProps> = ({
  categories,
  watchedFolders,
  selection,
  onSelect,
  counts,
  onAddFolder,
  onRemoveFolder,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<CategoryColorToken>('violet');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<CategoryColorToken>('slate');

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddCategory(trimmed, newColor);
    setNewName('');
    setNewColor('violet');
    setIsAdding(false);
  };

  const startEditing = (cat: ProjectCategory, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
    setIsAdding(false);
  };

  const handleEditSubmit = (e: React.FormEvent, categoryId: string) => {
    e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) return;
    onUpdateCategory(categoryId, trimmed, editColor);
    setEditingId(null);
  };

  const quickItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-[#222532] text-[#F3F4F6] border border-[#2F3346]'
        : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#191B24] border border-transparent'
    }`;

  return (
    <aside
      aria-label="Categories sidebar"
      className="w-56 shrink-0 bg-[#121318] border-r border-[#1E202B] flex flex-col py-4 px-3 overflow-y-auto select-none"
    >
      {/* Projects Quick Filters */}
      <div className="mb-5">
        <h2 className="px-3 mb-2 text-[12px] font-semibold text-[#6B7280] tracking-tight">
          Projects
        </h2>
        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => onSelect({ type: 'all' })}
            className={quickItemClass(selection.type === 'all')}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Folder className="w-4 h-4 shrink-0 text-[#A78BFA]" />
              <span className="truncate">All Projects</span>
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{counts.all}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect({ type: 'favorites' })}
            className={quickItemClass(selection.type === 'favorites')}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Star className="w-4 h-4 shrink-0 text-[#9CA3AF]" />
              <span className="truncate">Favorites</span>
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{counts.favorites}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelect({ type: 'recent' })}
            className={quickItemClass(selection.type === 'recent')}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Clock className="w-4 h-4 shrink-0 text-[#9CA3AF]" />
              <span className="truncate">Recent</span>
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{counts.recent}</span>
          </button>
        </nav>
      </div>

      {/* Added / Watched Folders */}
      <div className="mb-5">
        <div className="flex items-center justify-between px-3 mb-2">
          <h2 className="text-[12px] font-semibold text-[#6B7280] tracking-tight">
            Folders
          </h2>
          <button
            type="button"
            onClick={onAddFolder}
            title="Add Folder"
            aria-label="Add Folder"
            className="w-6 h-6 rounded-md bg-[#1B1D26] hover:bg-[#252836] border border-[#262936] flex items-center justify-center text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1">
          {watchedFolders.length === 0 ? (
            <button
              type="button"
              onClick={onAddFolder}
              className="w-full px-3 py-2 text-left text-[12px] text-[#6B7280] hover:text-[#9CA3AF] rounded-lg hover:bg-[#191B24] transition-colors"
            >
              No folders added. Click + to select one.
            </button>
          ) : (
            watchedFolders.map((folder) => {
              const isSelected =
                selection.type === 'folder' && selection.folderId === folder.id;
              const folderCount = counts.byFolder[folder.id] ?? folder.projectCount ?? 0;

              return (
                <div
                  key={folder.id}
                  onClick={() => onSelect({ type: 'folder', folderId: folder.id })}
                  title={folder.path}
                  className={`group flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#222532] text-[#F3F4F6] border border-[#2F3346]'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#191B24] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <FolderOpen
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#A78BFA]' : 'text-[#8C92A4]'
                      }`}
                    />
                    <span className="truncate">{folder.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveFolder(folder.id);
                      }}
                      title={`Remove ${folder.label}`}
                      aria-label={`Remove ${folder.label}`}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-[#6B7280] hover:text-rose-400 hover:bg-[#282C3C] transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <span className="text-[12px] text-[#6B7280] tabular-nums min-w-[1.25rem] text-right">
                      {folderCount}
                    </span>
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* User-Created Editable Categories */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between px-3 mb-2">
          <h2 className="text-[12px] font-semibold text-[#6B7280] tracking-tight">
            Categories
          </h2>
          <button
            type="button"
            onClick={() => {
              setIsAdding((prev) => !prev);
              setEditingId(null);
            }}
            title="Add Category"
            aria-label="Add Category"
            className="w-6 h-6 rounded-md bg-[#1B1D26] hover:bg-[#252836] border border-[#262936] flex items-center justify-center text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Add Category Inline Form */}
        {isAdding && (
          <form
            onSubmit={handleCreateSubmit}
            className="mb-2.5 p-2.5 rounded-lg bg-[#171922] border border-[#2B2F40] space-y-2"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Category name..."
              autoFocus
              maxLength={28}
              className="w-full px-2.5 py-1.5 text-[12px] rounded-md bg-[#101117] border border-[#2B2F40] text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#8B5CF6]"
            />
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                {CATEGORY_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.token}
                    type="button"
                    onClick={() => setNewColor(opt.token)}
                    title={opt.label}
                    aria-label={`Color ${opt.label}`}
                    className={`w-3.5 h-3.5 rounded-full ${opt.dotClass} transition-transform ${
                      newColor === opt.token ? 'ring-2 ring-white ring-offset-1 ring-offset-[#171922] scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#232634]"
                  aria-label="Cancel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <button
                  type="submit"
                  className="p-1 rounded bg-[#8B5CF6] text-white hover:bg-[#7C3AED]"
                  aria-label="Save category"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="space-y-1">
          {categories.length === 0 && !isAdding && (
            <div className="px-3 py-2 text-[12px] text-[#6B7280]">
              No categories yet. Click + to create one.
            </div>
          )}

          {categories.map((cat) => {
            const isSelected =
              selection.type === 'category' && selection.categoryId === cat.id;
            const catCount = counts.byCategory[cat.id] ?? 0;

            if (editingId === cat.id) {
              return (
                <form
                  key={cat.id}
                  onSubmit={(e) => handleEditSubmit(e, cat.id)}
                  className="p-2 rounded-lg bg-[#171922] border border-[#8B5CF6]/60 space-y-2"
                >
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                    maxLength={28}
                    className="w-full px-2 py-1 text-[12px] rounded bg-[#101117] border border-[#2B2F40] text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      {CATEGORY_COLOR_OPTIONS.map((opt) => (
                        <button
                          key={opt.token}
                          type="button"
                          onClick={() => setEditColor(opt.token)}
                          className={`w-3 h-3 rounded-full ${opt.dotClass} ${
                            editColor === opt.token ? 'ring-2 ring-white ring-offset-1 ring-offset-[#171922]' : 'opacity-65'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCategory(cat.id);
                          setEditingId(null);
                        }}
                        title="Delete category"
                        className="p-1 rounded text-[#9CA3AF] hover:text-rose-400 hover:bg-[#232634]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        title="Cancel"
                        className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#232634]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="submit"
                        title="Save"
                        className="p-1 rounded bg-[#8B5CF6] text-white hover:bg-[#7C3AED]"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={cat.id}
                className={`group flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                  isSelected
                    ? 'bg-[#222532] text-[#F3F4F6] border border-[#2F3346]'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#191B24] border border-transparent'
                }`}
                onClick={() => onSelect({ type: 'category', categoryId: cat.id })}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${CATEGORY_COLOR_DOT[cat.color]}`}
                  />
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => startEditing(cat, e)}
                    title={`Edit ${cat.name}`}
                    aria-label={`Edit ${cat.name}`}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[#6B7280] hover:text-[#F3F4F6] hover:bg-[#282C3C] transition-opacity"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <span className="text-[12px] text-[#6B7280] tabular-nums min-w-[1.25rem] text-right">
                    {catCount}
                  </span>
                </span>
              </div>
            );
          })}

          {/* Archived Filter Entry */}
          <button
            type="button"
            onClick={() => onSelect({ type: 'archived' })}
            className={`${quickItemClass(selection.type === 'archived')} mt-1`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Archive className="w-4 h-4 shrink-0 text-[#9CA3AF]" />
              <span className="truncate">Archived</span>
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{counts.archived}</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
