/** Explicit registration keeps future 006 specs on the same fresh isolated app as booking. */
export const SLICE_006_SPECS = [
  "settings-harness.spec.ts",
  "professional-profile.spec.ts",
  "booking-settings.spec.ts",
  "booking-journey.spec.ts",
] as const;

export function selectIsolatedSpecs(namedFiles: readonly string[], inherited: Record<string, string | undefined> = {}) {
  const filenames = namedFiles.map((file) => file.replaceAll("\\", "/").split("/").pop()!);
  const runsDST = filenames.includes("booking-dst.spec.ts") || inherited.SAKINAH_TEST_DST_RUN === "1";
  if (runsDST && filenames.some((file) => file.includes(".spec") && file !== "booking-dst.spec.ts")) {
    throw new Error("DST requires its own exclusive app and clock.");
  }
  const runs006 = filenames.some((file) => (SLICE_006_SPECS as readonly string[]).includes(file));
  const runsDiscovery = runsDST || runs006 || filenames.some((file) => /^(?:discovery|booking(?:-auth)?|availability(?:-keyboard)?)\.spec\.ts$/.test(file)) || inherited.SAKINAH_TEST_DISCOVERY_RUN === "1";
  return { runsDST, runsDiscovery, runs006 };
}
