import { nanoid } from "nanoid";

export const generateInviteCode = () => nanoid(8);

export const buildInviteUrl = (code: string) =>
  `${process.env.NEXT_PUBLIC_APP_URL}/unirse/${code}`;

export const buildInviteMessage = (poolName: string, inviteUrl: string) =>
  `¡Únete a la porra "${poolName}" en Porra de la Jornada! 🏆\n${inviteUrl}`;
