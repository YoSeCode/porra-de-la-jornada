// Cliente para football-data.org (solo server-side)
// NUNCA importar en componentes cliente

const BASE_URL = "https://api.football-data.org/v4";
const API_KEY = process.env.FOOTBALL_DATA_API_KEY!;

class RateLimiter {
  private queue: Array<() => void> = [];
  private running = 0;
  private readonly maxConcurrent = 1;
  private readonly delayMs = 6200; // ~9.7 req/min, safe under 10/min limit

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        this.running++;
        try {
          const result = await fn();
          resolve(result);
        } catch (e) {
          reject(e);
        } finally {
          this.running--;
          await new Promise(r => setTimeout(r, this.delayMs));
          this.processQueue();
        }
      });
      this.processQueue();
    });
  }

  private processQueue() {
    if (this.running < this.maxConcurrent && this.queue.length > 0) {
      const task = this.queue.shift()!;
      task();
    }
  }
}

const rateLimiter = new RateLimiter();

export async function footballDataFetch<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  return rateLimiter.execute(async () => {
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        "X-Auth-Token": API_KEY,
        "Content-Type": "application/json",
        ...options?.headers,
      },
      // Cache de Next.js: 1 hora para datos no críticos
      next: { revalidate: 3600 },
    });

    if (res.status === 429) {
      const retryAfter = res.headers.get("X-RequestCounter-Reset") ?? "60";
      throw new Error(`RATE_LIMIT:${retryAfter}`);
    }

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Football-data API error ${res.status}: ${body}`);
    }

    return res.json() as Promise<T>;
  });
}

// Shortcuts tipados
export const footballData = {
  getCompetitions: () =>
    footballDataFetch<{ competitions: import("@/types/api.types").FootballDataCompetition[] }>(
      "/competitions"
    ),
  getCompetitionTeams: (code: string, season?: number) =>
    footballDataFetch<{ teams: import("@/types/api.types").FootballDataTeam[]; season: { id: number } }>(
      `/competitions/${code}/teams${season ? `?season=${season}` : ""}`
    ),
  getCompetitionMatches: (code: string, matchday?: number, season?: number) =>
    footballDataFetch<{ matches: import("@/types/api.types").FootballDataMatch[] }>(
      `/competitions/${code}/matches?${new URLSearchParams({
        ...(matchday ? { matchday: matchday.toString() } : {}),
        ...(season ? { season: season.toString() } : {}),
      })}`
    ),
  getMatch: (id: number) =>
    footballDataFetch<import("@/types/api.types").FootballDataMatch>(`/matches/${id}`),
};
