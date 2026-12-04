import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addToCart: vi.fn(),
  setIsOpen: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mocks.navigate,
}));
vi.mock("@/context/SiteSettingsContext", () => ({ useFeature: () => false }));
vi.mock("@/context/CartContext", () => ({ useCart: () => ({ addToCart: mocks.addToCart, setIsOpen: mocks.setIsOpen }) }));
vi.mock("@/context/WishlistContext", () => ({ useWishlist: () => ({ toggleWishlist: vi.fn(), isInWishlist: () => false }) }));
vi.mock("@/context/CompareContext", () => ({ useCompare: () => ({ toggleCompare: vi.fn(), isInCompare: () => false, isFull: false }) }));
vi.mock("@/i18n/LanguageContext", () => ({ useLanguage: () => ({ t: { quickBuy: { buyNow: "Buy now" } } }) }));

import ProductCard from "./ProductCard";

const product = {
  id: "product-1",
  img: "/product.jpg",
  images: ["/product.jpg"],
  nameKa: "ტესტი",
  nameEn: "Test product",
  descKa: "",
  descEn: "",
  price: 30,
  rating: 5,
  reviews: 1,
  category: "test",
  material: "wood",
  dimensions: "10x10",
  inStock: true,
};

describe("quick buy", () => {
  it("closes the cart drawer before opening checkout", () => {
    render(<MemoryRouter><ProductCard product={product} lang="en" currency="GEL" /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Buy now" }));
    expect(mocks.addToCart).toHaveBeenCalledWith(product, 1);
    expect(mocks.setIsOpen).toHaveBeenCalledWith(false);
    expect(mocks.navigate).toHaveBeenCalledWith("/checkout");
  });
});
