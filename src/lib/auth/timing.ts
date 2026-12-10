/**
 * Waits so a call takes at least `floorMs` in total (contracts/rate-limits-and-sessions.md rule 3). A known and an
 * unknown identifier then take the same time. The wait is also applied when `work` throws.
 */
export const RESPONSE_FLOOR_MS = 600;

export async function withTimeFloor<T>(work: () => Promise<T>, floorMs: number = RESPONSE_FLOOR_MS): Promise<T> {
  const started = Date.now();
  const rest = async () => {
    const left = floorMs - (Date.now() - started);
    if (left > 0) await new Promise((done) => setTimeout(done, left));
  };
  try {
    const result = await work();
    await rest();
    return result;
  } catch (error) {
    await rest();
    throw error;
  }
}
