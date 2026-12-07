import { useFeature } from "@/context/SiteSettingsContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { CompareProvider } from "@/context/CompareContext";
import { SiteSettingsProvider } from "@/context/SiteSettingsContext";
import AuthModal from "@/components/AuthModal";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import ConsentBanner from "@/components/ConsentBanner";
import SupportChat from "@/components/SupportChat";
import { useAbandonedCart } from "@/hooks/useAbandonedCart";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";

const ProductDetail = lazy(() => import("./pages/ProductDetail.tsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.tsx"));
const Checkout = lazy(() => import("./pages/Checkout.tsx"));
const About = lazy(() => import("./pages/About.tsx"));
const Contact = lazy(() => import("./pages/Contact.tsx"));
const Delivery = lazy(() => import("./pages/Delivery.tsx"));
const Returns = lazy(() => import("./pages/Returns.tsx"));
const Blog = lazy(() => import("./pages/Blog.tsx"));
const Wishlist = lazy(() => import("./pages/Wishlist.tsx"));
const Compare = lazy(() => import("./pages/Compare.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const AdminUsers = lazy(() => import("./pages/AdminUsers.tsx"));
const AdminOrders = lazy(() => import("./pages/AdminOrders.tsx"));
const AdminShipping = lazy(() => import("./pages/AdminShipping.tsx"));
const AdminPromoCodes = lazy(() => import("./pages/AdminPromoCodes.tsx"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard.tsx"));
const AdminReviews = lazy(() => import("./pages/AdminReviews.tsx"));
const AdminBlog = lazy(() => import("./pages/AdminBlog.tsx"));
const AdminInventory = lazy(() => import("./pages/AdminInventory.tsx"));
const AdminRequests = lazy(() => import("./pages/AdminRequests.tsx"));
const AdminQuestions = lazy(() => import("./pages/AdminQuestions.tsx"));
const AdminCategories = lazy(() => import("./pages/AdminCategories.tsx"));
const AdminSettings = lazy(() => import("./pages/AdminSettings.tsx"));
const Account = lazy(() => import("./pages/Account.tsx"));
const TrackOrder = lazy(() => import("./pages/TrackOrder.tsx"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 10,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const PageFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const ConsentGate = () => (useFeature("consentBanner") ? <ConsentBanner consentKey="cookies" learnMoreHref="/returns" /> : null);

const CartPersistence = () => {
  useAbandonedCart();
  return null;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <LanguageProvider>
      <SiteSettingsProvider>
      <BrowserRouter>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <CompareProvider>
              <AuthModal />
              <AnalyticsTracker />
              <CartPersistence />
              <ConsentGate />
              <SupportChat />
              <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/product/:id" element={<ProductDetail />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/about" element={<About />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/delivery" element={<Delivery />} />
                <Route path="/returns" element={<Returns />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/wishlist" element={<Wishlist />} />
                <Route path="/compare" element={<Compare />} />
                <Route path="/account" element={<Account />} />
                <Route path="/account/orders" element={<Account />} />
                <Route path="/track" element={<TrackOrder />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                <Route path="/admin/users" element={<AdminUsers />} />
                <Route path="/admin/orders" element={<AdminOrders />} />
                <Route path="/admin/shipping" element={<AdminShipping />} />
                <Route path="/admin/promo" element={<AdminPromoCodes />} />
                <Route path="/admin/reviews" element={<AdminReviews />} />
                <Route path="/admin/blog" element={<AdminBlog />} />
<Route path="/admin/inventory" element={<AdminInventory />} />
                <Route path="/admin/requests" element={<AdminRequests />} />
                <Route path="/admin/questions" element={<AdminQuestions />} />
                <Route path="/admin/categories" element={<AdminCategories />} />
                <Route path="/admin/settings" element={<AdminSettings />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
              </CompareProvider>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
      </SiteSettingsProvider>
      </LanguageProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
