import { create } from "zustand";

interface UIState {
  sidebarOpen: boolean;
  activePanelId: string | null;  // para drawers/panels
  toggleSidebar: () => void;
  setSidebarOpen: (v: boolean) => void;
  setActivePanelId: (id: string | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  activePanelId: null,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (v) => set({ sidebarOpen: v }),
  setActivePanelId: (id) => set({ activePanelId: id }),
}));
