// The pieces the owner wants to sell most, in the order they lead the store.
export const FEATURED_HANDLES = ["bone-creme", "bone-preto", "meias-bold", "casaco-preto"];

export function splitFeatured(products, handles = FEATURED_HANDLES) {
  const byHandle = new Map(products.map((p) => [p.handle, p]));
  const featured = handles.map((h) => byHandle.get(h)).filter(Boolean);
  const featuredSet = new Set(featured);
  return { featured, rest: products.filter((p) => !featuredSet.has(p)) };
}
