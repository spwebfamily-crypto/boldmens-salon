import { describe, it, expect } from "vitest";
import { splitFeatured, FEATURED_HANDLES } from "./featured";

const p = (handle) => ({ id: handle, handle });

describe("splitFeatured", () => {
  it("puts the featured pieces first, in the owner's order", () => {
    const { featured, rest } = splitFeatured([
      p("casaco-creme"),
      p("meias-bold"),
      p("bone-creme"),
      p("t-shirt-preta"),
      p("bone-preto"),
    ]);
    expect(featured.map((x) => x.handle)).toEqual(["bone-creme", "bone-preto", "meias-bold"]);
    expect(rest.map((x) => x.handle)).toEqual(["casaco-creme", "t-shirt-preta"]);
  });

  it("leaves every product in the normal list when no handle matches", () => {
    const input = [p("a"), p("b")];
    const { featured, rest } = splitFeatured(input);
    expect(featured).toEqual([]);
    expect(rest).toEqual(input);
  });

  it("features the four pieces the owner named", () => {
    expect(FEATURED_HANDLES).toEqual(["bone-creme", "bone-preto", "meias-bold", "casaco-preto"]);
  });
});
