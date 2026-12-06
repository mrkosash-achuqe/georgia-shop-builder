import { useFeature } from "@/context/SiteSettingsContext";
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft, MapPin, CreditCard, Truck, CheckCircle2, ShieldCheck, Tag, X, Gift } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import SEO from "@/components/SEO";
import { trackBeginCheckout, trackPurchase } from "@/lib/analytics";
import { useLoyalty, POINTS_PER_GEL } from "@/hooks/useLoyalty";
import { markCartRecovered } from "@/hooks/useAbandonedCart";

type PaymentMethod = "card" | "cash" | "transfer";

type Zone = {
  id: string;
  name_ka: string;
  name_en: string;
  fee: number;
  free_threshold: number | null;
};

type AppliedPromo = {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
};

const InputField = ({ label, field, value, error, onChange, type = "text", placeholder = "", colSpan = false }: {
  label: string; field: string; value: string; error?: string; onChange: (field: string, value: string) => void;
  type?: string; placeholder?: string; colSpan?: boolean;
}) => (
  <div className={colSpan ? "sm:col-span-2" : ""}>
    <label htmlFor={`checkout-${field}`} className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
    <input id={`checkout-${field}`} name={field} type={type} value={value} onChange={(e) => onChange(field, e.target.value)} placeholder={placeholder}
      aria-invalid={!!error} aria-describedby={error ? `checkout-${field}-error` : undefined}
      className={`w-full rounded-lg border px-4 py-2.5 text-sm text-foreground bg-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary transition-colors ${error ? "border-destructive" : "border-border"}`} />
    {error && <p id={`checkout-${field}-error`} className="text-xs text-destructive mt-1">{error}</p>}
  </div>
);

const Checkout = () => {
  const { lang, t } = useLanguage();
  const fLoyalty = useFeature("loyalty");
  const { items, totalPrice, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const ct = t.checkout;

  const [step, setStep] = useState<"form" | "confirmed">("form");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", email: "", city: "", address: "", note: "" });
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneId, setZoneId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedNumber, setConfirmedNumber] = useState<string>("");
  const [promoInput, setPromoInput] = useState("");
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [promo, setPromo] = useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = useState("");
  const { balance: loyaltyBalance, refresh: refreshLoyalty } = useLoyalty();
  const [usePoints, setUsePoints] = useState(false);
  const beginCheckoutTracked = useRef(false);

  useEffect(() => {
    supabase.from("shipping_zones").select("*").eq("is_active", true).order("sort_order")
      .then(({ data }) => {
        const list = (data || []) as Zone[];
        setZones(list);
        if (list.length) setZoneId((current) => current || list[0].id);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name, phone, city, address").eq("id", user.id).maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        const [firstName = "", ...rest] = (data.full_name || "").trim().split(" ");
        const lastName = rest.join(" ");
        setForm((prev) => ({
          ...prev,
          firstName: prev.firstName || firstName,
          lastName: prev.lastName || lastName,
          phone: prev.phone || (data.phone || ""),
          email: prev.email || (user.email || ""),
          city: prev.city || (data.city || ""),
          address: prev.address || (data.address || ""),
        }));
      });
  }, [user]);

  useEffect(() => {
    if (!beginCheckoutTracked.current && items.length > 0) {
      trackBeginCheckout(items, lang, totalPrice);
      beginCheckoutTracked.current = true;
    }
  }, [items, lang, totalPrice]);

  useEffect(() => {
    if (step === "confirmed") window.scrollTo(0, 0);
  }, [step]);

  const selectedZone = zones.find((z) => z.id === zoneId);
  const deliveryFee = selectedZone
    ? (selectedZone.free_threshold !== null && totalPrice >= Number(selectedZone.free_threshold) ? 0 : Number(selectedZone.fee))
    : 0;
  const discount = promo
    ? (promo.discount_type === "percent"
        ? Math.min(totalPrice, Math.round((totalPrice * promo.discount_value) / 100 * 100) / 100)
        : Math.min(totalPrice, Number(promo.discount_value)))
    : 0;
  const afterPromo = Math.max(0, totalPrice - discount + deliveryFee);
  const maxRedeemablePoints = Math.min(loyaltyBalance, Math.floor(afterPromo * POINTS_PER_GEL));
  const pointsUsed = usePoints ? maxRedeemablePoints : 0;
  const pointsDiscount = Math.round((pointsUsed / POINTS_PER_GEL) * 100) / 100;
  const grandTotal = Math.max(0, Math.round((afterPromo - pointsDiscount) * 100) / 100);

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setApplyingPromo(true);
    setPromoError("");
    const { data, error } = await supabase
      .from("promo_codes")
      .select("*")
      .eq("code", code)
      .eq("is_active", true)
      .maybeSingle();
    if (error || !data) {
      setPromoError("კოდი ვერ მოიძებნა");
      setApplyingPromo(false);
      return;
    }
    const now = new Date();
    if (data.starts_at && new Date(data.starts_at) > now) { setPromoError("კოდი ჯერ არ არის აქტიური"); setApplyingPromo(false); return; }
    if (data.expires_at && new Date(data.expires_at) < now) { setPromoError("კოდი ვადაგასულია"); setApplyingPromo(false); return; }
    if (data.max_uses !== null && data.used_count >= data.max_uses) { setPromoError("კოდი ამოწურულია"); setApplyingPromo(false); return; }
    if (Number(data.min_order_amount) > totalPrice) { setPromoError(`მინ. შეკვეთა: ${data.min_order_amount}₾`); setApplyingPromo(false); return; }
    setPromo({ id: data.id, code: data.code, discount_type: data.discount_type as "percent" | "fixed", discount_value: Number(data.discount_value) });
    toast.success(`✅ კოდი გააქტიურდა: ${data.code}`);
    setApplyingPromo(false);
  };

  const removePromo = () => { setPromo(null); setPromoInput(""); setPromoError(""); };

  const updateField = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => { const next = { ...prev }; delete next[field]; return next; });
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.firstName.trim()) errs.firstName = ct.required;
    if (!form.lastName.trim()) errs.lastName = ct.required;
    if (!form.phone.trim()) errs.phone = ct.required;
    if (!form.email.trim()) errs.email = ct.required;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = ct.invalidEmail;
    if (!form.city.trim()) errs.city = ct.required;
    if (!form.address.trim()) errs.address = ct.required;
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (items.length === 0) return;
    setSubmitting(true);
    try {
      // Guests cannot read orders back through RLS. Generate both values locally
      // instead of using INSERT ... RETURNING, which would require a SELECT policy.
      const orderId = crypto.randomUUID();
      const now = new Date();
      const datePart = `${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
      const orderNumber = `ACH-${datePart}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
      const { error } = await supabase.from("orders").insert({
        id: orderId,
        order_number: orderNumber,
        user_id: user?.id ?? null,
        first_name: form.firstName.trim(),
        last_name: form.lastName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        note: form.note.trim(),
        subtotal: totalPrice,
        shipping_fee: deliveryFee,
        discount: discount,
        promo_code: promo?.code ?? null,
        total: grandTotal,
        payment_method: paymentMethod,
        status: "pending",
      });
      if (error) throw error;

      const itemsPayload = items.map((it) => ({
        order_id: orderId,
        product_id: it.product.id,
        product_name: lang === "ka" ? it.product.nameKa : it.product.nameEn,
        product_image: it.product.img || "",
        quantity: it.quantity,
        unit_price: it.product.price,
      }));
      const { error: itemsErr } = await supabase.from("order_items").insert(itemsPayload);
      if (itemsErr) throw itemsErr;

      if (promo) {
        const { data: cur } = await supabase.from("promo_codes").select("used_count").eq("id", promo.id).single();
        await supabase.from("promo_codes").update({ used_count: (cur?.used_count ?? 0) + 1 }).eq("id", promo.id);
      }

      setConfirmedNumber(orderNumber);

      if (user && pointsUsed > 0) {
        const { error: redeemErr } = await supabase.rpc("redeem_loyalty_points", {
          _order_id: orderId,
          _points: pointsUsed,
        });
        if (redeemErr) console.error("loyalty redeem failed", redeemErr);
        refreshLoyalty();
      }
      if (user) markCartRecovered(user.id);

      setStep("confirmed");
      trackPurchase(orderNumber, items, lang, grandTotal, deliveryFee, discount);
      clearCart();
    } catch (err: unknown) {
      const message = err && typeof err === "object" && "message" in err && typeof err.message === "string" ? err.message : "შეცდომა";
      toast.error("შეკვეთის გაგზავნა ვერ მოხერხდა: " + message);
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0 && step !== "confirmed") {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-lg text-muted-foreground mb-4">{ct.emptyCart}</p>
            <Link to="/" className="text-primary hover:underline font-medium">{ct.backToShop}</Link>
          </div>
        </div>
        <Footer /><CartDrawer />
      </div>
    );
  }

  if (step === "confirmed") {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="bg-card rounded-2xl border border-border p-8 md:p-12 max-w-lg w-full text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-3">{ct.orderConfirmed}</h1>
            <p className="text-muted-foreground mb-2">{ct.orderNumber}: #{confirmedNumber || `ACH-${Date.now().toString().slice(-6)}`}</p>
            <p className="text-muted-foreground mb-8">{ct.confirmationMessage}</p>
            <button onClick={() => navigate("/")} className="bg-primary text-primary-foreground px-8 py-3 rounded-lg font-semibold hover:opacity-90 transition-opacity">{ct.backToShop}</button>
          </div>
        </div>
        <Footer /><CartDrawer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SEO
        noindex
        title={lang === "ka" ? "შეკვეთის გაფორმება — აჩუქე" : "Checkout — achuqe"}
        description={lang === "ka"
          ? "დაასრულეთ შეკვეთა უსაფრთხოდ: მიწოდება საქართველოს მასშტაბით."
          : "Complete your order securely with delivery across Georgia."}
      />
      <Header />
      <main className="container mx-auto px-4 py-6 flex-1">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors mb-6">
          <ChevronLeft className="h-4 w-4" />{ct.backToShop}
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-8">{ct.title}</h1>
        <form onSubmit={handleSubmit}>
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="lg:flex-1 space-y-8">
              <section className="bg-card rounded-xl border border-border p-5 md:p-6">
                <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><MapPin className="h-5 w-5 text-primary" />{ct.deliveryAddress}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <InputField label={ct.firstName} field="firstName" value={form.firstName} error={errors.firstName} onChange={updateField} />
                  <InputField label={ct.lastName} field="lastName" value={form.lastName} error={errors.lastName} onChange={updateField} />
                  <InputField label={ct.phone} field="phone" value={form.phone} error={errors.phone} onChange={updateField} type="tel" placeholder="+995 5XX XX XX XX" />
                  <InputField label={ct.email} field="email" value={form.email} error={errors.email} onChange={updateField} type="email" placeholder="email@example.com" />
                  <InputField label={ct.city} field="city" value={form.city} error={errors.city} onChange={updateField} />
                  <InputField label={ct.address} field="address" value={form.address} error={errors.address} onChange={updateField} colSpan />
                  {zones.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-foreground mb-1.5">{ct.delivery}</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {zones.map((z) => {
                          const isFree = z.free_threshold !== null && totalPrice >= Number(z.free_threshold);
                          return (
                            <button key={z.id} type="button" onClick={() => setZoneId(z.id)}
                              className={`text-left p-3 rounded-lg border-2 text-sm transition-all ${zoneId === z.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}>
                              <div className="font-medium text-foreground">{lang === "ka" ? z.name_ka : (z.name_en || z.name_ka)}</div>
                              <div className="text-xs text-muted-foreground">{isFree ? ct.free : `${Number(z.fee).toFixed(0)} ${t.products.currency}`}{z.free_threshold && !isFree ? ` · უფასო ${Number(z.free_threshold).toFixed(0)}+` : ""}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1.5">{ct.note}</label>
                    <textarea value={form.note} onChange={(e) => updateField("note", e.target.value)} rows={3} placeholder={ct.notePlaceholder}
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm text-foreground bg-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none" />
                  </div>
                </div>
              </section>
              <section className="bg-card rounded-xl border border-border p-5 md:p-6">
                <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2"><CreditCard className="h-5 w-5 text-primary" />{ct.paymentMethod}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {([
                    { id: "card" as const, label: ct.payCard, icon: CreditCard },
                    { id: "cash" as const, label: ct.payCash, icon: Truck },
                    { id: "transfer" as const, label: ct.payTransfer, icon: ShieldCheck },
                  ]).map(({ id, label, icon: Icon }) => (
                    <button key={id} type="button" onClick={() => setPaymentMethod(id)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all text-sm font-medium ${paymentMethod === id ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                      <Icon className="h-6 w-6" />{label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
            <div className="lg:w-96">
              <div className="bg-card rounded-xl border border-border p-5 md:p-6 sticky top-24">
                <h2 className="text-lg font-semibold text-foreground mb-4">{ct.orderSummary}</h2>
                <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
                  {items.map((item) => {
                    const name = lang === "ka" ? item.product.nameKa : item.product.nameEn;
                    return (
                      <div key={item.product.id} className="flex gap-3">
                        <img src={item.product.img} alt={name} className="w-14 h-14 rounded-lg object-cover shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground line-clamp-1">{name}</p>
                          <p className="text-xs text-muted-foreground">{item.quantity} × {item.product.price} {t.products.currency}</p>
                        </div>
                        <span className="text-sm font-semibold text-foreground shrink-0">{item.quantity * item.product.price} {t.products.currency}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-border pt-4 space-y-2 text-sm">
                  <div className="flex justify-between text-muted-foreground"><span>{ct.subtotal}</span><span>{totalPrice} {t.products.currency}</span></div>
                  {discount > 0 && (
                    <div className="flex justify-between text-green-600 font-medium"><span>ფასდაკლება ({promo?.code})</span><span>-{discount.toFixed(2)} {t.products.currency}</span></div>
                  )}
                  <div className="flex justify-between text-muted-foreground"><span>{ct.delivery}</span><span>{deliveryFee === 0 ? ct.free : `${deliveryFee} ${t.products.currency}`}</span></div>
                  {pointsDiscount > 0 && (
                    <div className="flex justify-between text-green-600 font-medium"><span>ბონუს ქულები ({pointsUsed})</span><span>-{pointsDiscount.toFixed(2)} {t.products.currency}</span></div>
                  )}
                  <div className="flex justify-between text-foreground font-bold text-lg pt-2 border-t border-border"><span>{ct.total}</span><span className="text-primary">{grandTotal} {t.products.currency}</span></div>
                </div>
                {fLoyalty && user && loyaltyBalance > 0 && (
                  <label className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-secondary/30 p-3 cursor-pointer">
                    <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary" />
                    <span className="text-sm">
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        <Gift className="h-4 w-4 text-primary" />
                        {lang === "ka" ? "ბონუს ქულების გამოყენება" : "Use loyalty points"}
                      </span>
                      <span className="block text-xs text-muted-foreground mt-0.5">
                        {lang === "ka"
                          ? `ბალანსი: ${loyaltyBalance} ქულა · გამოიყენება ${maxRedeemablePoints} (-${(maxRedeemablePoints / POINTS_PER_GEL).toFixed(2)} ${t.products.currency})`
                          : `Balance: ${loyaltyBalance} pts · applies ${maxRedeemablePoints} (-${(maxRedeemablePoints / POINTS_PER_GEL).toFixed(2)} ${t.products.currency})`}
                      </span>
                    </span>
                  </label>
                )}
                {/* Promo code */}
                <div className="mt-4 pt-4 border-t border-border">
                  {promo ? (
                    <div className="flex items-center justify-between bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 text-sm">
                        <Tag className="h-4 w-4 text-green-600" />
                        <span className="font-mono font-semibold text-green-700">{promo.code}</span>
                      </div>
                      <button type="button" onClick={removePromo} className="text-muted-foreground hover:text-destructive">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-muted-foreground mb-1.5">პრომო კოდი</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoError(""); }}
                          placeholder="SUMMER2026"
                          className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                        <button type="button" onClick={applyPromo} disabled={applyingPromo || !promoInput.trim()}
                          className="px-4 py-2 rounded-lg bg-secondary text-foreground text-sm font-medium hover:bg-secondary/70 disabled:opacity-50">
                          {applyingPromo ? "..." : "გამოყენება"}
                        </button>
                      </div>
                      {promoError && <p className="text-xs text-destructive mt-1.5">{promoError}</p>}
                    </>
                  )}
                </div>
                <button type="submit" disabled={submitting} className="w-full mt-6 bg-primary text-primary-foreground py-3.5 rounded-lg font-semibold text-base hover:opacity-90 transition-opacity disabled:opacity-60">{submitting ? "..." : ct.placeOrder}</button>
                <p className="text-xs text-muted-foreground text-center mt-3 flex items-center justify-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />{ct.securePayment}</p>
              </div>
            </div>
          </div>
        </form>
      </main>
      <div className="mt-auto"><Footer /></div>
      <CartDrawer />
    </div>
  );
};

export default Checkout;
