import { Badge } from "@/components/ui/badge";
import type { PoolRoundStatus } from "@/types/pool.types";

const config: Record<PoolRoundStatus, { label: string; variant: "default" | "active" | "pending" | "eliminated" | "brand" }> = {
  PENDING:              { label: "Próximamente",  variant: "default" },
  OPEN:                 { label: "Abierta",       variant: "active" },
  LOCKED:               { label: "Cerrada",       variant: "pending" },
  PARTIALLY_FINISHED:   { label: "En juego",      variant: "brand" },
  FINISHED:             { label: "Finalizada",    variant: "default" },
};

export function RoundStatusBadge({ status }: { status: PoolRoundStatus }) {
  const { label, variant } = config[status] ?? { label: status, variant: "default" };
  return <Badge variant={variant}>{label}</Badge>;
}
