import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LanguageProvider } from "../../contexts/LanguageContext";
import FeaturedCard from "./FeaturedCard";

const eur = (amount) => ({ amount, currencyCode: "EUR" });
const product = (images) => ({
  id: "p1",
  handle: "bone-creme",
  name: "Boné Creme",
  category: "HEADWEAR",
  description: "",
  images,
  price: eur(25),
  hasSizes: false,
  soldOut: false,
  variants: [{ id: "v1", size: null, price: eur(25), available: true, quantityAvailable: 3 }],
});

const two = [
  { url: "/front.jpg", alt: "front" },
  { url: "/back.jpg", alt: "back" },
];

function renderCard(p, onClick = vi.fn()) {
  render(
    <LanguageProvider>
      <FeaturedCard product={p} language="PT" onClick={onClick} />
    </LanguageProvider>,
  );
  return onClick;
}

const shownSrc = () => screen.getByTestId("featured-image").getAttribute("src");

describe("FeaturedCard", () => {
  it("shows the name and the price", () => {
    renderCard(product(two));
    expect(screen.getByText("Boné Creme")).toBeInTheDocument();
    expect(screen.getByText((t) => t.replace(/\s/g, " ") === "25,00 €")).toBeInTheDocument();
  });

  it("swaps to the second photo on hover and back on leave", () => {
    renderCard(product(two));
    const card = screen.getByRole("button");
    expect(shownSrc()).toBe("/front.jpg");
    fireEvent.mouseEnter(card);
    expect(shownSrc()).toBe("/back.jpg");
    fireEvent.mouseLeave(card);
    expect(shownSrc()).toBe("/front.jpg");
  });

  it("keeps the only photo when there is no second one", () => {
    renderCard(product([two[0]]));
    fireEvent.mouseEnter(screen.getByRole("button"));
    expect(shownSrc()).toBe("/front.jpg");
  });

  it("opens the product on click", () => {
    const onClick = renderCard(product(two));
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
