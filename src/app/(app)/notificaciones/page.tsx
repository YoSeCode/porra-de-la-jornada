import { NotificationsPanel } from "@/components/notifications/notifications-panel";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Notificaciones" };

export default function NotificationsPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-white mb-6">Notificaciones</h1>
      <NotificationsPanel limit={50} />
    </div>
  );
}
