import { create } from "zustand";
import type { Notification } from "@/types/pool.types";

interface NotificationsState {
  unreadCount: number;
  recentNotifications: Notification[];
  setUnreadCount: (n: number) => void;
  incrementUnread: () => void;
  decrementUnread: () => void;
  addRecentNotification: (n: Notification) => void;
  clearRecentNotifications: () => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  unreadCount: 0,
  recentNotifications: [],
  setUnreadCount: (n) => set({ unreadCount: Math.max(0, n) }),
  incrementUnread: () => set((s) => ({ unreadCount: s.unreadCount + 1 })),
  decrementUnread: () => set((s) => ({ unreadCount: Math.max(0, s.unreadCount - 1) })),
  addRecentNotification: (n) =>
    set((s) => ({
      recentNotifications: [n, ...s.recentNotifications].slice(0, 20),
    })),
  clearRecentNotifications: () => set({ recentNotifications: [] }),
}));
