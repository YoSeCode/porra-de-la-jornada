import slugifyFn from "slugify";

export const slugify = (text: string) =>
  slugifyFn(text, { lower: true, strict: true, locale: "es" });

export const truncate = (text: string, max = 100) =>
  text.length > max ? `${text.slice(0, max)}…` : text;

export const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

export const getInitials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

export const formatPoints = (pts: number) =>
  `${pts.toLocaleString("es-ES")} CR`;

export const formatPhoneNumber = (phone: string) => {
  // Si ya empieza con + devolver tal cual
  if (phone.startsWith("+")) return phone;
  // Asumir español si no tiene prefijo
  return `+34${phone.replace(/\D/g, "")}`;
};

export const parseInviteCodeFromUrl = (url: string): string | null => {
  try {
    const parts = new URL(url).pathname.split("/");
    const idx = parts.indexOf("unirse");
    return idx !== -1 ? parts[idx + 1] ?? null : null;
  } catch {
    return null;
  }
};
