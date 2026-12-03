import { describe, it, expect } from "vitest";
import { formatPrice } from "./storeMappers";

const money = (amount) => ({ amount, currencyCode: "EUR" });

describe("formatPrice", () => {
  it("formats euros for Portuguese", () => {
    expect(formatPrice(money(25), "PT").replace(/\s/g, " ")).toBe("25,00 €");
  });

  it("formats euros for English", () => {
    expect(formatPrice(money(25), "EN")).toBe("€25.00");
  });
});
