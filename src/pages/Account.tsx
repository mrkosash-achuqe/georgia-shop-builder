import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, User, Package, MapPin, Loader2, Gift, XCircle, RotateCcw } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useLoyalty, POINTS_PER_GEL } from "@/hooks/useLoyalty";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import SEO from "@/components/SEO";

type Order = {
  id: string;
  order_number: string;
  status: string;
  total: number;
  created_at: string;
};

type OrderRequest = {
  id: string;
  order_id: string;
  type: "cancel" | "return";
  reason: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
};

const reqStatusCls: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30",
  approved: "bg-green-500/10 text-green-700 border-green-500/30",
  rejected: "bg-red-500/10 text-red-700 border-red-500/30",
};

const statusColors: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30",
  paid: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  shipped: "bg-purple-500/10 text-purple-700 border-purple-500/30",
  delivered: "bg-green-500/10 text-green-700 border-green-500/30",
  completed: "bg-green-500/10 text-green-700 border-green-500/30",
  cancelled: "bg-red-500/10 text-red-700 border-red-500/30",
};

const Account = () => {
  const { lang, t } = useLanguage();
  const { user, profile, loading: authLoading, setAuthModalOpen } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as "profile" | "orders" | "address" | "loyalty") || "profile";
  const at = t.account;
  const { balance, history, loading: loyaltyLoading } = useLoyalty();

  const [form, setForm] = useState({ full_name: "", phone: "", city: "", address: "" });
  const [saving, setSaving] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [requests, setRequests] = useState<Record<string, OrderRequest[]>>({});
  const [reqForm, setReqForm] = useState<{ orderId: string; type: "cancel" | "return" } | null>(null);
  const [reqReason, setReqReason] = useState("");
  const [reqSaving, setReqSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) setAuthModalOpen(true);
  }, [authLoading, user, setAuthModalOpen]);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle().then(({ data }) => {
      if (data) {
        setForm({
          full_name: data.full_name || "",
          phone: data.phone || "",
          city: data.city || "",
          address: data.address || "",
        });
      }
    });
  }, [user, profile]);

  useEffect(() => {
    if (!user || tab !== "orders") return;
    setOrdersLoading(true);
    supabase.from("orders").select("id, order_number, status, total, created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false })
      .then(({ data }) => { setOrders((data as Order[]) || []); setOrdersLoading(false); });
    supabase.from("order_requests").select("id, order_id, type, reason, status, admin_note")
      .eq("user_id", user.id).order("created_at", { ascending: false })
      .then(({ data }) => {
        const map: Record<string, OrderRequest[]> = {};
        (data || []).forEach((r) => {
          const request: OrderRequest = { ...r, type: r.type as "cancel" | "return", status: r.status as "pending" | "approved" | "rejected" };
          (map[request.order_id] ||= []).push(request);
        });
        setRequests(map);
      });
  }, [user, tab]);

  const submitRequest = async () => {
    if (!user || !reqForm || !reqReason.trim()) return;
    setReqSaving(true);
    const { error } = await supabase.from("order_requests").insert({
      order_id: reqForm.orderId,
      user_id: user.id,
      email: user.email,
      type: reqForm.type,
      reason: reqReason.trim(),
    });
    setReqSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(lang === "ka" ? "მოთხოვნა გაიგზავნა ✅" : "Request sent ✅");
    setRequests((prev) => ({
      ...prev,
      [reqForm.orderId]: [...(prev[reqForm.orderId] || []), {
        id: crypto.randomUUID(), order_id: reqForm.orderId, type: reqForm.type,
        reason: reqReason.trim(), status: "pending", admin_note: null,
      }],
    }));
    setReqForm(null);
    setReqReason("");
  };

  const save = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({
      full_name: form.full_name.trim() || null,
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      address: form.address.trim() || null,
    }).eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("✅ " + at.saved);
  };

  const tabs: Array<{ id: "profile" | "orders" | "address" | "loyalty"; label: string; icon: typeof User }> = [
    { id: "profile", label: at.tabProfile, icon: User },
    { id: "orders", label: at.tabOrders, icon: Package },
    { id: "address", label: at.tabAddress, icon: MapPin },
    { id: "loyalty", label: lang === "ka" ? "ბონუს ქულები" : "Loyalty points", icon: Gift },
  ];

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
        <Footer />
        <CartDrawer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <SEO
        noindex
        title={lang === "ka" ? "ჩემი ანგარიში — აჩუქე" : "My Account — achuqe"}
        description={lang === "ka"
          ? "თქვენი შეკვეთები, ლოიალობის ქულები და პროფილის მონაცემები."
          : "Your orders, loyalty points and profile details."}
      />
      <Header />
      <main className="container mx-auto px-4 py-6 flex-1">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors mb-6">
          <ChevronLeft className="h-4 w-4" />{t.productDetail.backToHome}
        </Link>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-6">{at.title}</h1>

        <div className="flex gap-2 mb-6 border-b border-border overflow-x-auto">
          {tabs.map((tb) => {
            const Icon = tb.icon;
            const active = tab === tb.id;
            return (
              <button
                key={tb.id}
                onClick={() => setParams({ tab: tb.id })}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
                  active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tb.label}
              </button>
            );
          })}
        </div>

        {(tab === "profile" || tab === "address") && (
          <div className="bg-card rounded-xl border border-border p-5 md:p-6 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {tab === "profile" && (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1.5">{at.fullName}</label>
                    <input type="text" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1.5">{at.phone}</label>
                    <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="+995 5XX XX XX XX"
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-muted-foreground mb-1.5">Email</label>
                    <input type="email" value={user.email || ""} disabled
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm bg-secondary/50 text-muted-foreground" />
                  </div>
                </>
              )}
              {tab === "address" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-foreground mb-1.5">{at.city}</label>
                    <input type="text" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-foreground mb-1.5">{at.address}</label>
                    <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="w-full rounded-lg border border-border px-4 py-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary" />
                  </div>
                </>
              )}
            </div>
            <button onClick={save} disabled={saving}
              className="mt-5 bg-primary text-primary-foreground px-6 py-2.5 rounded-lg font-medium hover:opacity-90 disabled:opacity-50 transition-opacity">
              {saving ? "..." : at.save}
            </button>
          </div>
        )}

        {tab === "loyalty" && (
          <div className="max-w-2xl space-y-4">
            <div className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-xl border border-primary/20 p-6">
              <p className="text-sm text-muted-foreground mb-1">
                {lang === "ka" ? "თქვენი ბალანსი" : "Your balance"}
              </p>
              <p className="text-4xl font-bold text-primary">
                {balance} <span className="text-lg font-medium text-muted-foreground">{lang === "ka" ? "ქულა" : "pts"}</span>
              </p>
              <p className="text-sm text-muted-foreground mt-2">
                ≈ {(balance / POINTS_PER_GEL).toFixed(2)} {t.products.currency}{" "}
                · {lang === "ka"
                  ? `${POINTS_PER_GEL} ქულა = 1 ${t.products.currency}`
                  : `${POINTS_PER_GEL} points = 1 ${t.products.currency}`}
              </p>
              <p className="text-xs text-muted-foreground mt-3">
                {lang === "ka"
                  ? "ყოველ 1 ₾-ზე იღებთ 1 ქულას. ქულები ჩაირიცხება შეკვეთის დადასტურების შემდეგ და შეგიძლიათ გამოიყენოთ შემდეგ შეკვეთაზე."
                  : "You earn 1 point per 1 GEL spent. Points are credited once the order is confirmed and can be spent on your next order."}
              </p>
            </div>

            {loyaltyLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : history.length === 0 ? (
              <div className="text-center py-12 bg-card rounded-xl border border-border">
                <Gift className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">{lang === "ka" ? "ჯერ ქულები არ გაქვთ" : "No points yet"}</p>
              </div>
            ) : (
              <div className="bg-card rounded-xl border border-border divide-y divide-border">
                {history.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {tx.type === "redeem"
                          ? (lang === "ka" ? "ქულების გამოყენება" : "Points redeemed")
                          : (lang === "ka" ? "ქულების დარიცხვა" : "Points earned")}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{tx.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`font-bold ${tx.points >= 0 ? "text-green-600" : "text-destructive"}`}>
                        {tx.points >= 0 ? "+" : ""}{tx.points}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(tx.created_at).toLocaleDateString(lang === "ka" ? "ka-GE" : "en-US")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "orders" && (
          <div>
            {ordersLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : orders.length === 0 ? (
              <div className="text-center py-16 bg-card rounded-xl border border-border">
                <Package className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground">{at.noOrders}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => (
                  <div key={o.id} className="bg-card rounded-xl border border-border p-4 flex flex-wrap items-center gap-4">
                    <div className="flex-1 min-w-[150px]">
                      <p className="text-xs text-muted-foreground">{at.orderNumber}</p>
                      <p className="font-mono font-semibold text-foreground">#{o.order_number}</p>
                    </div>
                    <div className="min-w-[120px]">
                      <p className="text-xs text-muted-foreground">{at.orderDate}</p>
                      <p className="text-sm text-foreground">{new Date(o.created_at).toLocaleDateString(lang === "ka" ? "ka-GE" : "en-US")}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">{at.orderStatus}</p>
                      <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${statusColors[o.status] || "bg-secondary text-muted-foreground border-border"}`}>
                        {o.status}
                      </span>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">{at.orderTotal}</p>
                      <p className="font-bold text-primary">{Number(o.total).toFixed(2)} {t.products.currency}</p>
                    </div>
                    {["pending", "paid", "shipped", "delivered", "completed"].includes(o.status) && (
                      <div className="w-full">
                        <div className="flex gap-2 flex-wrap">
                          {o.status !== "delivered" && o.status !== "completed" && (
                            <button
                              onClick={() => setReqForm(reqForm?.orderId === o.id && reqForm.type === "cancel" ? null : { orderId: o.id, type: "cancel" })}
                              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/10 transition-colors">
                              <XCircle className="h-3.5 w-3.5" />
                              {lang === "ka" ? "გაუქმების მოთხოვნა" : "Request cancellation"}
                            </button>
                          )}
                          {(o.status === "delivered" || o.status === "completed") && (
                            <button
                              onClick={() => setReqForm(reqForm?.orderId === o.id && reqForm.type === "return" ? null : { orderId: o.id, type: "return" })}
                              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-colors">
                              <RotateCcw className="h-3.5 w-3.5" />
                              {lang === "ka" ? "დაბრუნების მოთხოვნა" : "Request return"}
                            </button>
                          )}
                        </div>
                        {reqForm?.orderId === o.id && (
                          <div className="mt-3 bg-secondary/40 rounded-xl p-3 space-y-2">
                            <textarea
                              value={reqReason}
                              onChange={(e) => setReqReason(e.target.value)}
                              rows={2}
                              placeholder={lang === "ka" ? "მიზეზი..." : "Reason..."}
                              className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                            />
                            <div className="flex gap-2">
                              <button onClick={submitRequest} disabled={reqSaving || !reqReason.trim()}
                                className="px-4 py-1.5 text-sm rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90 disabled:opacity-50">
                                {reqSaving ? "..." : (lang === "ka" ? "გაგზავნა" : "Send")}
                              </button>
                              <button onClick={() => { setReqForm(null); setReqReason(""); }}
                                className="px-4 py-1.5 text-sm rounded-lg border border-border text-muted-foreground hover:text-foreground">
                                {lang === "ka" ? "დახურვა" : "Close"}
                              </button>
                            </div>
                          </div>
                        )}
                        {(requests[o.id] || []).map((r) => (
                          <div key={r.id} className="mt-2 text-xs flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full border ${reqStatusCls[r.status]}`}>
                              {r.type === "cancel"
                                ? (lang === "ka" ? "გაუქმება" : "Cancellation")
                                : (lang === "ka" ? "დაბრუნება" : "Return")}
                              {" · "}
                              {r.status === "pending" ? (lang === "ka" ? "მოლოდინში" : "Pending")
                                : r.status === "approved" ? (lang === "ka" ? "დამტკიცებული" : "Approved")
                                : (lang === "ka" ? "უარყოფილი" : "Rejected")}
                            </span>
                            {r.admin_note && <span className="text-muted-foreground">{r.admin_note}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      <div className="mt-auto"><Footer /></div>
      <CartDrawer />
    </div>
  );
};

export default Account;