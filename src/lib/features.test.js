import { describe, it, expect } from "vitest";
import { isStoreEnabled } from "./features";

describe("isStoreEnabled", () => {
  it("is on only when VITE_STORE_ENABLED is exactly true (ignoring case and spaces)", () => {
    expect(isStoreEnabled({ VITE_STORE_ENABLED: "true" })).toBe(true);
    expect(isStoreEnabled({ VITE_STORE_ENABLED: " TRUE " })).toBe(true);
  });

  it("is off when the variable is missing, empty, false or anything else, so production stays safe by default", () => {
    expect(isStoreEnabled({})).toBe(false);
    expect(isStoreEnabled({ VITE_STORE_ENABLED: "" })).toBe(false);
    expect(isStoreEnabled({ VITE_STORE_ENABLED: "false" })).toBe(false);
    expect(isStoreEnabled({ VITE_STORE_ENABLED: "yes" })).toBe(false);
    expect(isStoreEnabled({ VITE_STORE_ENABLED: "1" })).toBe(false);
  });

  it("reads the build's environment when no argument is given", () => {
    // .env.test turns the store on for the whole suite.
    expect(isStoreEnabled()).toBe(true);
  });
});
