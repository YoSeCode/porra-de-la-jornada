import { format, formatDistanceToNow, isAfter, isBefore, addHours, differenceInMinutes } from "date-fns";
import { es } from "date-fns/locale";

export const formatDate = (date: string | Date, fmt = "dd MMM yyyy") =>
  format(new Date(date), fmt, { locale: es });

export const formatDateTime = (date: string | Date) =>
  format(new Date(date), "dd MMM yyyy, HH:mm", { locale: es });

export const formatTime = (date: string | Date) =>
  format(new Date(date), "HH:mm", { locale: es });

export const timeAgo = (date: string | Date) =>
  formatDistanceToNow(new Date(date), { locale: es, addSuffix: true });

export const isDeadlinePassed = (closes_at: string) =>
  isBefore(new Date(closes_at), new Date());

export const isDeadlineSoon = (closes_at: string, thresholdHours = 2) =>
  isAfter(new Date(closes_at), new Date()) &&
  isBefore(new Date(closes_at), addHours(new Date(), thresholdHours));

export const minutesUntilDeadline = (closes_at: string) =>
  differenceInMinutes(new Date(closes_at), new Date());

export const computeRoundCloseDate = (firstMatchAt: string, deadlineHours = 24) =>
  addHours(new Date(firstMatchAt), -deadlineHours);
