import type { MatchResult, SurvivorPickStatus } from "@/types/pool.types";

export const computeResult = (home: number, away: number): MatchResult => {
  if (home > away) return "H";
  if (away > home) return "A";
  return "D";
};

export const resultLabel: Record<MatchResult, string> = {
  H: "Local",
  A: "Visitante",
  D: "Empate",
};

export const survivorStatusLabel: Record<SurvivorPickStatus, string> = {
  PENDING:    "Pendiente",
  WIN:        "Victorioso",
  LOSS:       "Eliminado",
  DRAW:       "Eliminado (empate)",
  POSTPONED:  "Aplazado",
  NO_RESULT:  "Sin resultado",
};

export const survivorStatusColor: Record<SurvivorPickStatus, string> = {
  PENDING:   "text-yellow-400",
  WIN:       "text-green-400",
  LOSS:      "text-red-400",
  DRAW:      "text-orange-400",
  POSTPONED: "text-blue-400",
  NO_RESULT: "text-gray-400",
};

export const computeExactScorePoints = (
  predictedHome: number,
  predictedAway: number,
  actualHome: number,
  actualAway: number,
  settings: { points_1x2: number; points_exact: number; exact_includes_1x2: boolean }
): { points: number; isExact: boolean; is1x2Correct: boolean } => {
  const isExact = predictedHome === actualHome && predictedAway === actualAway;
  const predictedResult = computeResult(predictedHome, predictedAway);
  const actualResult    = computeResult(actualHome, actualAway);
  const is1x2Correct    = predictedResult === actualResult;

  let points = 0;
  if (isExact) {
    points = settings.points_exact + (settings.exact_includes_1x2 ? settings.points_1x2 : 0);
  } else if (is1x2Correct) {
    points = settings.points_1x2;
  }

  return { points, isExact, is1x2Correct };
};
