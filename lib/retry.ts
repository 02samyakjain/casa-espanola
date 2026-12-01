export const MAX_ATTEMPTS = 5;
export const BACKOFF_MIN = [1, 5, 15, 60, 180];
/** After a failed send on attempt N (1-based): give up on permanent errors or at MAX_ATTEMPTS, otherwise retry after a growing delay. */
export function nextStep(attempt: number, permanent: boolean): { action: "fail" } | { action: "retry"; delayMin: number } {
  if (permanent || attempt >= MAX_ATTEMPTS) return { action: "fail" };
  return { action: "retry", delayMin: BACKOFF_MIN[Math.min(Math.max(attempt, 1) - 1, BACKOFF_MIN.length - 1)] };
}
