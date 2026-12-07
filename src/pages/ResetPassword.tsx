import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";

const ResetPassword = () => {
  const { lang } = useLanguage();
  const ka = lang === "ka";
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState(window.location.hash.includes("type=recovery"));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => { if (s.session) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError(ka ? "პაროლი მინიმუმ 6 სიმბოლო უნდა იყოს" : "Password must be at least 6 characters");
    if (password !== confirm) return setError(ka ? "პაროლები არ ემთხვევა" : "Passwords do not match");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(error.message);
    toast.success(ka ? "პაროლი წარმატებით შეიცვალა" : "Password updated");
    navigate("/");
  };

  const input = "w-full rounded-xl border border-border bg-background pl-10 pr-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50";

  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md bg-card rounded-2xl shadow-xl border border-border p-8">
        <h1 className="text-2xl font-bold text-foreground mb-6">{ka ? "ახალი პაროლი" : "New password"}</h1>
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            {ka ? "ბმული არასწორია ან ვადაგასულია. მოითხოვე ახალი ბმული შესვლის ფანჯრიდან." : "This link is invalid or expired. Request a new one from the sign-in window."}
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {[{ v: password, s: setPassword, l: ka ? "ახალი პაროლი" : "New password" }, { v: confirm, s: setConfirm, l: ka ? "გაიმეორე პაროლი" : "Confirm password" }].map((f) => (
              <div key={f.l}>
                <label className="block text-sm font-medium text-foreground mb-1.5">{f.l}</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input type="password" value={f.v} onChange={(e) => f.s(e.target.value)} required minLength={6} className={input} />
                </div>
              </div>
            ))}
            {error && <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</p>}
            <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-foreground text-background font-semibold text-sm hover:opacity-90 disabled:opacity-50">
              {loading ? "..." : ka ? "პაროლის შეცვლა" : "Change password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
};

export default ResetPassword;
