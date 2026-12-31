import { useEffect, useState, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import { LogIn, LogOut } from "lucide-react";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from "firebase/auth";
import { createTRPCReact, httpBatchLink } from "@trpc/react-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdminRouter } from "../../backend/server/src/admin";
import { auth, googleProvider } from "@/lib/firebase";
import "./index.css";

const api = createTRPCReact<AdminRouter>();
const queryClient = new QueryClient();
const client = api.createClient({ links: [httpBatchLink({ url: "/trpc", async headers() {
  const token = await auth.currentUser?.getIdToken();
  return token ? { authorization: `Bearer ${token}` } : {};
} })] });
const btn = "rounded-md bg-clay-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40";
const card = "rounded-xl border border-ink-900/10 bg-white p-4 text-sm";
const CHECKS = ["I spoke to the landlord", "The location is correct", "The photos are of this house", "Public photos show only the inside"];

function House({ h, review, remove }: { h: any; review: (status: "approved" | "rejected", note: string) => void; remove: () => void }) {
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className={card}>
      <p className="font-semibold">{h.title}, ${h.price}{h.maxPrice > h.price ? ` to $${h.maxPrice}` : ""} a month ({h.status})</p>
      <p>{h.address}. Near {String(h.near).split("|").join(", ")}</p><p className="whitespace-pre-line">{h.description}</p>{h.rooms && JSON.parse(h.rooms).map((r: any, n: number) => <p key={n}>{r.type}: ${r.price} ({r.count})</p>)}<p>Services: {String(h.services).split("|").join(", ")}</p>
      <div className="my-2 flex gap-2 overflow-x-auto">{h.photos.map((s: string) => <a key={s} href={s} target="_blank"><img src={s} alt="" className="h-24 rounded" /></a>)}</div>
      <a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${h.lat}&mlon=${h.lng}#map=17/${h.lat}/${h.lng}`}>Check location</a>
      {h.status !== "approved" && CHECKS.map((c) => <label key={c} className="flex gap-2"><input type="checkbox" checked={done.includes(c)} onChange={(e) => setDone(e.target.checked ? [...done, c] : done.filter((x) => x !== c))} />{c}</label>)}
      <div className="mt-2 flex flex-wrap gap-3">
        {h.status !== "approved" && <button className={btn} disabled={done.length < CHECKS.length} onClick={() => review("approved", "")}>Approve</button>}
        <button className="underline" onClick={() => { const note = prompt("Reason shown to the landlord"); if (note !== null) review("rejected", note); }}>Reject</button>
        <button className="underline" onClick={() => confirm("Delete this house for good?") && remove()}>Delete</button>
      </div>
    </div>
  );
}

function Panel() {
  const utils = api.useUtils();
  const data = api.overview.useQuery(undefined, { refetchInterval: 30000 });
  const done = { onSuccess: () => utils.overview.invalidate(), onError: (e: { message: string }) => alert(e.message) };
  const review = api.review.useMutation(done), remove = api.remove.useMutation(done), grant = api.grant.useMutation(done), recheck = api.recheck.useMutation(done);
  const [tab, setTab] = useState("Houses");
  const d = data.data;
  if (!d) return <p>{data.error?.message ?? "Loading…"}</p>;
  const views: Record<string, ReactNode> = {
    Houses: d.listings.map((h: any) => <House key={h.id} h={h} review={(status, note) => review.mutate({ kind: "listings", id: h.id, status, note })} remove={() => remove.mutate(h.id)} />),
    Landlords: d.landlords.map((l: any) => (
      <div key={l.uid} className={card}><p>{l.name}, <a className="underline" href={`tel:${l.phone}`}>{l.phone}</a>, {l.email} ({l.status})</p>
        <div className="mt-2 flex gap-3">
          {l.status !== "approved" && <button className={btn} onClick={() => review.mutate({ kind: "landlords", id: l.uid, status: "approved" })}>{l.status === "rejected" ? "Unblock" : "Approve"}</button>}
          <button className="underline" onClick={() => confirm("Block this landlord and hide all their houses?") && review.mutate({ kind: "landlords", id: l.uid, status: "rejected" })}>Block</button>
        </div></div>)),
    Students: d.students.map((s: any) => (
      <div key={s.uid} className={card}><p>{s.email}: paid ${String(s.paid)}, {String(s.credits)} houses left</p>
        <button className="underline" onClick={() => { const n = Number(prompt("How many free houses?", "10")); if (n) grant.mutate({ uid: s.uid, houses: n }); }}>Give houses</button></div>)),
    Messages: d.messages.map((m: any) => <div key={m.id} className={card}><p className="font-semibold">{m.email} about {m.title}</p><p>{m.body}</p></div>),
    Payments: d.payments.map((p: any) => (
      <div key={p.id} className={card}><p>{p.email}: ${p.amount}, {p.houses} houses, {p.method} ({p.status})</p>
        {p.status !== "paid" && p.method !== "grant" && <button className="underline" onClick={() => recheck.mutate(p.id)}>Check with Paynow</button>}</div>)),
  };
  return (
    <>
      <p className="mb-3 font-semibold">Total collected: ${d.revenue} before Paynow fees</p>
      <nav className="mb-3 flex gap-2">{Object.keys(views).map((v) => <button key={v} className={v === tab ? btn : "px-3 py-1.5 text-sm"} onClick={() => setTab(v)}>{v}</button>)}</nav>
      <div className="space-y-3">{views[tab]}</div>
    </>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const run = (task: () => Promise<unknown>, ok = "") => task().then(() => setMsg(ok)).catch((e) => setMsg(e.code ?? e.message));
  const field = "w-full rounded-md border border-ink-900/20 bg-white px-3 py-2 text-sm";
  return (
    <form className={`${card} max-w-sm space-y-3`} onSubmit={(e) => { e.preventDefault(); run(() => signInWithEmailAndPassword(auth, email, password)); }}>
      <input className={field} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className={field} type={show ? "text" : "password"} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <label className="flex gap-2"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
      <div className="flex flex-wrap gap-3">
        <button className={`${btn} inline-flex items-center gap-2`}><LogIn className="h-4 w-4" />Sign in</button>
        <button type="button" className="underline" onClick={() => run(async () => sendEmailVerification((await createUserWithEmailAndPassword(auth, email, password)).user), "Check your email, click the link, then reload this page.")}>Create account</button>
        <button type="button" className="underline" onClick={() => run(() => sendPasswordResetEmail(auth, email), "If the account exists, a reset email was sent. Check spam too.")}>Forgot password?</button>
      </div>
      <button type="button" onClick={() => run(() => signInWithPopup(auth, googleProvider))}><span className="inline-flex items-center gap-2 rounded-full border-2 border-[#4285F4] bg-white px-4 py-2 font-semibold"><img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="h-5 w-5" />Sign in with Google</span></button>
      <p role="status">{msg}</p>
    </form>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  // refresh the token so a just-verified email is recognised
  useEffect(() => onAuthStateChanged(auth, async (u) => { if (u) { await u.reload().catch(() => {}); await u.getIdToken(true).catch(() => {}); } queryClient.clear(); setUser(u); }), []);
  return (
    <main className="mx-auto max-w-3xl p-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold"><img src="/icon.png" alt="" className="h-10 w-10" />House-By-Us admin</h1>
        {user && <button className="inline-flex items-center gap-2 text-sm underline" onClick={() => signOut(auth)}><LogOut className="h-4 w-4" />Sign out</button>}
      </header>
      {!user ? <Login /> : user.emailVerified ? <Panel key={user.uid} /> : <p className={card}>Open the verification email sent to {user.email}, click the link, then reload this page.</p>}
    </main>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <api.Provider client={client} queryClient={queryClient}><QueryClientProvider client={queryClient}><App /></QueryClientProvider></api.Provider>
);
