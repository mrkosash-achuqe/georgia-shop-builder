import { useFeature } from "@/context/SiteSettingsContext";
import { Heart, Star, Zap, Scale } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Product } from "@/data/products";
import { useWishlist } from "@/context/WishlistContext";
import { useCart } from "@/context/CartContext";
import { useCompare } from "@/context/CompareContext";
import { useLanguage } from "@/i18n/LanguageContext";

interface ProductCardProps {
  product: Product;
  lang: string;
  currency: string;
}

const ProductCard = ({ product, lang, currency }: ProductCardProps) => {
  const name = lang === "ka" ? product.nameKa : product.nameEn;
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { addToCart, setIsOpen } = useCart();
  const { toggleCompare, isInCompare, isFull } = useCompare();
  const { t } = useLanguage();
  const fWish = useFeature("wishlist"), fCompare = useFeature("compare");
  const navigate = useNavigate();
  const wishlisted = isInWishlist(product.id);

  return (
    <Link
      to={`/product/${product.id}`}
      className="group bg-card rounded-xl border border-border overflow-hidden hover:shadow-lg transition-shadow block"
    >
      <div className="relative aspect-square overflow-hidden">
        <img
          src={product.img}
          alt={name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          decoding="async"
          width={512}
          height={512}
        />
        {fWish && <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product);
          }}
          className={`absolute bottom-3 right-3 bg-card/80 backdrop-blur-sm rounded-full p-2 transition-colors ${
            wishlisted ? "text-primary" : "text-muted-foreground hover:text-primary"
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? "fill-primary" : ""}`} />
        </button>}
        {fCompare && <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleCompare(product); }}
          disabled={!isInCompare(product.id) && isFull}
          aria-label={lang === "ka" ? "შედარება" : "Compare"}
          className={`absolute bottom-3 right-12 bg-card/80 backdrop-blur-sm rounded-full p-2 transition-colors disabled:opacity-40 ${
            isInCompare(product.id) ? "text-primary" : "text-muted-foreground hover:text-primary"
          }`}
        >
          <Scale className="h-4 w-4" />
        </button>}
        {!product.inStock && (
          <div className="absolute top-3 left-3 bg-destructive text-destructive-foreground text-xs font-medium px-2 py-1 rounded-md">
            {lang === "ka" ? "არ არის მარაგში" : "Out of Stock"}
          </div>
        )}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-medium text-foreground line-clamp-1 mb-1.5">{name}</h3>
        <div className="flex items-center gap-1 mb-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`h-3.5 w-3.5 ${
                i < Math.floor(product.rating) ? "fill-star text-star" : "text-border"
              }`}
            />
          ))}
          <span className="text-xs text-muted-foreground ml-1">({product.rating})</span>
        </div>
        <p className="text-base font-bold text-foreground">
          {product.price} {currency}
        </p>
        {product.inStock && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              addToCart(product, 1);
              setIsOpen(false);
              navigate("/checkout");
            }}
            className="mt-2 w-full flex items-center justify-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium py-2 hover:opacity-90 transition-opacity"
          >
            <Zap className="h-3.5 w-3.5" /> {t.quickBuy.buyNow}
          </button>
        )}
      </div>
    </Link>
  );
};

export default ProductCard;
