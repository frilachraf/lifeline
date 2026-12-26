import * as Crypto from "expo-crypto";

// The shared packages use the standard names, which Hermes does not have.
const target = globalThis as { crypto?: Partial<typeof globalThis.crypto> };
target.crypto = {
  ...target.crypto,
  randomUUID: () => Crypto.randomUUID() as ReturnType<typeof crypto.randomUUID>,
  getRandomValues: Crypto.getRandomValues as typeof crypto.getRandomValues,
};
