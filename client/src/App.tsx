import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Route, Switch, Link } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { trpc, trpcClient, queryClient } from "@/lib/trpc";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { LogIn, LogOut } from "lucide-react";
import { HouseMap } from "./Map";
import { INSTITUTIONS } from "./institutions";

const btn = "inline-block rounded-full bg-clay-500 px-4 py-2 text-sm font-semibold text-white hover:bg-clay-600 disabled:opacity-50";
const input = "w-full rounded-md border border-ink-900/20 bg-white px-3 py-2 text-sm";
const card = "rounded-2xl border border-ink-900/10 bg-white p-4 shadow-card";


const PHONES = ["0774497837", "0781482977"];
const EMAILS = ["vimbaidhoro@gmail.com", "crisswellmathe@gmail.com"];
const SERVICES = ["WiFi", "Backup power", "Geyser", "Gas stoves", "Kitchen", "Wardrobe", "Study desk", "Gazebo", "Security", "Laundry", "Maids", "Parking", "Transport"];
const ROOM_TYPES = ["Single", "2 sharing", "3 sharing", "Self-contained", "Cottage"];
const rent = (h: { price: number; maxPrice: number }) => (h.maxPrice > h.price ? `$${h.price} to $${h.maxPrice}` : `$${h.price}`);
const roomName = (t: string) => (t === "Mixed" ? "Rooms" : `${t} room`);
const intl = (p: string) => p.replace(/^0/, "263").replace("+", "");

function Gallery() {
  const rooms = trpc.showcase.useQuery();
  if (!rooms.data?.length) return null;
  return (
    <section className="mt-10">
      <h2 className="font-display text-3xl font-bold text-forest-500">Inside our rooms</h2>
      <div className="weave my-3" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.data.map((r) => (
          <figure key={r.id} className={`${card} overflow-hidden p-0`}>
            <img src={r.photo} alt={`Inside a ${r.roomType.toLowerCase()} room`} loading="lazy" className="h-56 w-full object-cover" />
            <figcaption className="p-4 text-sm"><b>{roomName(r.roomType)}</b><p>{r.services.join(" · ")}</p></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Home({ start }: { start: () => void }) {
  const steps = [["Sign in", "A free account with Google or email."], ["Browse", "Filter by your institution and rent, on a list or map."], ["Deposit and view", "The more you deposit, the more houses you can view, with landlord contacts."]];
  return (
    <>
      <section className="brand-bg overflow-hidden rounded-3xl px-6 py-12 text-white md:grid md:grid-cols-[1.4fr_1fr] md:items-center md:px-12 md:py-16">
        <div>
          <h1 className="font-display text-4xl font-bold leading-tight md:text-6xl">Your room near campus starts here</h1>
          <p className="my-5 max-w-md text-lg">Boarding houses near universities and colleges across Zimbabwe, checked before they appear.</p>
          <button className={btn} onClick={start}>Find a house</button>
          <Link href="/landlord" onClick={start} className="ml-3 inline-block rounded-full border border-white px-4 py-2 text-sm font-semibold">List your house</Link>
        </div>
        <img src="/icon.png" alt="House-By-Us" className="mx-auto mt-8 w-56 drop-shadow-2xl md:mt-0 md:w-72" />
      </section>
      <div className="weave my-6" />
      <section className="grid gap-4 md:grid-cols-3">
        {steps.map(([title, text], n) => <div key={title} className={card}><p className="font-display text-3xl font-bold text-clay-500">{n + 1}</p><h2 className="font-display text-xl font-bold text-forest-500">{title}</h2><p className="text-sm">{text}</p></div>)}
      </section>
      <section className="mt-6 rounded-3xl bg-forest-500 p-8 text-center text-white">
        <h2 className="font-display text-3xl font-bold">Have rooms to let?</h2>
        <p className="my-3">Add your house straight away. It goes live once we confirm it is genuine.</p>
        <Link href="/landlord" onClick={start} className={btn}>Add your house</Link>
      </section>
      <Gallery />
    </>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { user, loading, requireAuth, signOut } = useAuth();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-ink-900/10 bg-white">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3 text-sm font-semibold text-forest-500">
          <Link href="/" className="mr-auto flex items-center gap-2 font-display text-xl font-bold"><img src="/icon.png" alt="" className="h-10 w-10" />House-By-Us</Link>
          <Link href="/" onClick={() => requireAuth(() => {})}>Find a house</Link>
          <Link href="/landlord" onClick={() => requireAuth(() => {})}>For landlords</Link>
          {user ? <><Link href="/messages">Messages</Link><button onClick={signOut} className="inline-flex items-center gap-1"><LogOut className="h-4 w-4" />Sign out</button></> : <button className={`${btn} inline-flex items-center gap-2`} onClick={() => requireAuth(() => {})}><LogIn className="h-4 w-4" />Sign in</button>}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {loading ? <p>Loading…</p> : user ? children : <Home start={() => requireAuth(() => {})} />}
      </main>
      <footer className="bg-forest-700 text-sm text-white">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-8 sm:grid-cols-3">
          <div className="flex items-center gap-3"><img src="/icon.png" alt="" className="h-12 w-12" /><p>Student housing across Zimbabwe.</p></div>
          <div><p className="font-bold">Support and contact</p>{PHONES.map((p) => <p key={p}><a href={`tel:+${intl(p)}`}>{p}</a></p>)}{EMAILS.map((e) => <p key={e}><a href={`mailto:${e}`}>{e}</a></p>)}</div>
          <p>Messages sent on House-By-Us may be reviewed by our admins for safety.</p>
        </div>
      </footer>
    </div>
  );
}

function Messages() {
  const utils = trpc.useUtils();
  const threads = trpc.threads.useQuery(undefined, { refetchInterval: 10000 });
  const start = new URLSearchParams(window.location.search).get("house");
  const [open, setOpen] = useState<{ listingId: string; studentUid?: string } | null>(start ? { listingId: start } : null);
  const chat = trpc.thread.useQuery(open ?? { listingId: "" }, { enabled: !!open, refetchInterval: 5000 });
  const [body, setBody] = useState("");
  const send = trpc.send.useMutation({ onSuccess: () => { setBody(""); utils.thread.invalidate(); utils.threads.invalidate(); } });
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-forest-500">Messages</h1>
        {threads.data && !threads.data.length && <p className="text-sm">No messages yet.</p>}
        {threads.data?.map((t) => <button key={t.listingId + t.studentUid} className={`${card} block w-full text-left text-sm`} onClick={() => setOpen({ listingId: t.listingId, studentUid: t.studentUid })}><b>{t.title}</b><br />{t.student}</button>)}
      </div>
      {open && (
        <div className={card}>
          <div className="mb-3 max-h-[55vh] space-y-2 overflow-y-auto">
            {chat.data?.map((m) => <p key={m.id} className={`w-fit max-w-[80%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${m.mine ? "ml-auto bg-forest-500 text-white" : "bg-sand-200"}`}>{m.body}</p>)}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) send.mutate({ ...open, body }); }}>
            <input className={input} value={body} maxLength={1000} placeholder="Write a message" onChange={(e) => setBody(e.target.value)} />
            <button className={btn} disabled={send.isPending}>Send</button>
          </form>
          <p role="alert" className="text-sm">{chat.error?.message ?? send.error?.message}</p>
        </div>
      )}
    </div>
  );
}

function Pay({ onPaid }: { onPaid: () => void }) {
  const [method, setMethod] = useState<"" | "ecocash" | "onemoney" | "innbucks">("");
  const [problem, setProblem] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const pay = trpc.pay.useMutation();
  const status = trpc.payStatus.useQuery(pay.data?.id ?? "", { enabled: !!pay.data, refetchInterval: (q) => (q.state.data === "paid" || q.state.data === "failed" ? false : 4000) });
  useEffect(() => { if (status.data === "paid") { onPaid(); pay.reset(); } }, [status.data]);
  const waiting = !!pay.data && status.data !== "failed";
  return (
    <form className={`${card} mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]`} noValidate onSubmit={(e) => {
      e.preventDefault(); pay.reset();
      const number = phone.replace(/\s/g, "");
      const value = Number(amount);
      if (!amount) return setProblem("Fill in the amount you want to deposit before proceeding.");
      if (!Number.isInteger(value) || value < 1 || value > 1000) return setProblem("Enter a whole amount in US dollars, up to 1000.");
      if (!method) return setProblem("Choose EcoCash, OneMoney or InnBucks before proceeding.");
      if (!number) return setProblem("Fill in your phone number before proceeding.");
      if (!/^07[1378]\d{7}$/.test(number)) return setProblem("Your phone number should have 10 digits, like 0771234567.");
      setProblem(""); pay.mutate({ method, phone: number, amount: value });
    }}>
      <input className={input} type="number" inputMode="numeric" min={1} step={1} placeholder="Amount to deposit (USD)" aria-label="Amount to deposit in US dollars" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <select className={input} value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
        <option value="">Payment method</option><option value="ecocash">EcoCash</option><option value="onemoney">OneMoney</option><option value="innbucks">InnBucks</option>
      </select>
      <input className={input} placeholder="0771234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button className={btn} disabled={pay.isPending || waiting}>Deposit</button>
      <p className="text-sm sm:col-span-4" role="status">
        {Number(amount) >= 1 && !problem && <span>This lets you view {Math.floor(Number(amount)) * 10} houses. </span>}
        {problem && <b className="text-clay-700">{problem}</b>}
        {pay.error && <b className="text-clay-700">{pay.error.data?.code === "BAD_REQUEST" && !pay.error.message.startsWith("[") ? pay.error.message : "Something went wrong. Please try again."}</b>}
        {status.data === "failed" && "Your deposit was not completed. Check your balance and PIN, then try again."}
        {waiting && (pay.data?.code
          ? <>Enter code <b>{pay.data.code}</b> in InnBucks, or <a className="underline" href={`com.innbucks.customer://purchase?paymentToken=${pay.data.code}`}>open the app</a>.</>
          : "Approve the prompt on your phone with your PIN. Waiting for confirmation…")}
      </p>
      <p className="text-sm text-ink-600 sm:col-span-4">Problem with your deposit? Use the support contacts at the bottom of the page.</p>
    </form>
  );
}

function Browse() {
  const utils = trpc.useUtils();
  const me = trpc.me.useQuery();
  const houses = trpc.houses.useQuery();
  const [max, setMax] = useState("");
  const [school, setSchool] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [wanted, setWanted] = useState("");
  const refresh = () => utils.invalidate();
  const unlock = trpc.unlock.useMutation({ onSuccess: refresh });
  const recheck = trpc.recheck.useMutation({ onSuccess: refresh });
  useEffect(() => { recheck.mutate(); }, []);
  // opens the chosen house as soon as the payment is confirmed
  useEffect(() => { if (wanted && (me.data?.credits ?? 0) > 0) { unlock.mutate(wanted); setWanted(""); } }, [wanted, me.data?.credits]);
  useEffect(() => { const t = setInterval(() => wanted && refresh(), 10000); return () => clearInterval(t); }, [wanted]);
  const list = (houses.data ?? []).filter((h) => (!max || h.price <= Number(max)) && (!school || h.near.includes(school)));
  const credits = me.data?.credits ?? 0;
  return (
    <>
      <div className="brand-bg mb-4 flex items-center gap-4 rounded-3xl p-5 text-white">
        <img src="/icon.png" alt="" className="h-16 w-16" />
        <div><h1 className="font-display text-2xl font-bold">Find your room near campus</h1><p>Houses you can still view: {credits}</p></div>
      </div>
      {wanted && credits < 1 && <p className="mb-2">Make a deposit below and the house you chose opens by itself.</p>}
      <div id="pay"><Pay onPaid={refresh} /></div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <select className={input} value={school} onChange={(e) => setSchool(e.target.value)} aria-label="Institution">
          <option value="">All institutions</option>
          {Object.entries(INSTITUTIONS).map(([group, names]) => <optgroup key={group} label={group}>{names.map((n) => <option key={n}>{n}</option>)}</optgroup>)}
        </select>
        <input className={input} type="number" placeholder="Highest rent per month (USD)" value={max} onChange={(e) => setMax(e.target.value)} />
        <button className={`${btn} md:hidden`} onClick={() => setShowMap(!showMap)}>{showMap ? "List" : "Map"}</button>
      </div>
      {(houses.error || unlock.error) && <p role="alert" className="mb-3">{houses.error?.message ?? unlock.error?.message}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${showMap ? "block" : "hidden"} relative z-0 h-[70vh] md:sticky md:top-4 md:order-2 md:block`}>
          <HouseMap points={list.map((h) => ({ ...h, label: rent(h) }))} onSelect={(id) => { setShowMap(false); setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })); }} />
        </div>
        <div className={`${showMap ? "hidden md:block" : ""} space-y-4`}>
          {houses.data && !list.length && <p>No houses match yet. Try another institution or a higher rent.</p>}
          {list.map((h) => (
            <article key={h.id} id={h.id} className={card}>
              <div className="flex gap-2 overflow-x-auto">{h.photos.map((s) => <img key={s} src={s} alt={`${roomName(h.roomType)} in ${h.area}`} className="h-56 w-full shrink-0 rounded-xl object-cover" />)}</div>
              <h2 className="mt-2 font-display text-lg font-bold">{h.details?.title ?? `${roomName(h.roomType)} in ${h.area}`}</h2>
              <p className="text-sm font-semibold">{rent(h)} a month, {h.area}</p>
              {h.rooms.length > 0 && <ul className="my-1 text-sm">{h.rooms.map((r, n) => <li key={n}>{r.type}: ${r.price} a month ({r.count} {r.count === 1 ? "room" : "rooms"})</li>)}</ul>}
              <p className="text-sm text-ink-600">Near {h.near.join(", ")}</p>
              <p className="text-sm">{h.services.join(" · ")}</p>
              {h.details ? (
                <div className="mt-2 text-sm">
                  <p>{h.details.address}</p><p className="my-2 whitespace-pre-line">{h.details.description}</p>
                  <p className="font-semibold">{h.details.landlord}: {h.details.phone}</p>
                  <p>{h.details.email}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a className={btn} href={`tel:${h.details.phone}`}>Call</a>
                    <a className={btn} href={`https://wa.me/${intl(h.details.phone)}`} target="_blank" rel="noreferrer">WhatsApp</a>
                    <Link className={btn} href={`/messages?house=${h.id}`}>Message</Link>
                  </div>
                </div>
              ) : (
                <button className={`${btn} mt-2`} disabled={unlock.isPending} onClick={() => { if (credits > 0) unlock.mutate(h.id); else { setWanted(h.id); document.getElementById("pay")?.scrollIntoView({ behavior: "smooth" }); } }}>View full house</button>
              )}
            </article>
          ))}
        </div>
      </div>
      <Gallery />
    </>
  );
}

/** Shrinks photos in the browser so uploads work on mobile data. */
async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: img.width * k, height: img.height * k });
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75).split(",")[1];
}

function Landlord() {
  const utils = trpc.useUtils();
  const me = trpc.me.useQuery();
  const mine = trpc.myListings.useQuery();
  const add = trpc.addListing.useMutation({ onSuccess: () => utils.myListings.invalidate() });
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [outside, setOutside] = useState<File[]>([]);
  const [services, setServices] = useState<string[]>([]);
  const [rooms, setRooms] = useState([{ type: "Single", price: "", count: "1" }]);
  const setRoom = (n: number, change: Partial<(typeof rooms)[number]>) => setRooms(rooms.map((r, i) => (i === n ? { ...r, ...change } : r)));
  const [near, setNear] = useState<string[]>([]);
  const fields = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
  if (me.data?.landlord === "rejected") return <p className={card}>This account is blocked. Contact support.</p>;
  return (
    <form className="mx-auto max-w-xl space-y-3" onSubmit={async (e) => {
      const f = fields(e);
      if (!pos) return alert("Tap the map to mark where the house is.");
      if (!near.length) return alert("Choose at least one nearby institution.");
      add.mutate({ name: f.name, phone: f.phone, title: f.title, area: f.area, address: f.address, description: f.description, rooms: rooms.map((r) => ({ type: r.type as "Single", price: Number(r.price), count: Number(r.count) })), ...pos, near, services, photos: await Promise.all(files.map(shrink)), outsidePhotos: await Promise.all(outside.map(shrink)) });
    }}>
      {mine.data?.map((l) => <p key={l.id} className={card}>{l.title}: {l.status}{l.status === "rejected" && l.note ? `. ${l.note}` : ""}</p>)}
      <h1 className="font-display text-2xl font-bold">Add a house</h1>
      <input name="name" className={input} placeholder="Your full name" minLength={2} required />
      <input name="phone" className={input} placeholder="Your phone or WhatsApp, e.g. 0771234567" required />
      <input name="title" className={input} placeholder="Title" minLength={5} required />
      <input name="area" className={input} placeholder="Suburb, e.g. Mount Pleasant" required />
      <input name="address" className={input} placeholder="Street address" minLength={5} required />
      <fieldset className={`${card} space-y-2`}>
        <legend className="text-sm font-semibold">Your rooms and their monthly rent</legend>
        {rooms.map((r, n) => (
          <div key={n} className="grid grid-cols-[2fr_1fr_1fr_auto] items-end gap-2 text-xs">
            <label>Type<select className={input} value={r.type} onChange={(e) => setRoom(n, { type: e.target.value })}>{ROOM_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Rent (USD)<input className={input} type="number" min={1} required value={r.price} onChange={(e) => setRoom(n, { price: e.target.value })} /></label>
            <label>Rooms<input className={input} type="number" min={1} max={50} required value={r.count} onChange={(e) => setRoom(n, { count: e.target.value })} /></label>
            <button type="button" className="pb-2 underline disabled:opacity-30" disabled={rooms.length === 1} onClick={() => setRooms(rooms.filter((_, i) => i !== n))}>Remove</button>
          </div>
        ))}
        {rooms.length < 10 && <button type="button" className="text-sm font-semibold underline" onClick={() => setRooms([...rooms, { type: "Single", price: "", count: "1" }])}>Add another room type</button>}
        <p className="text-xs">Students see your rent range automatically.</p>
      </fieldset>
      
      <fieldset className={`${card} max-h-56 overflow-y-auto text-sm`}>
        <legend>Nearby institutions (up to 6)</legend>
        {Object.values(INSTITUTIONS).flat().map((n) => (
          <label key={n} className="flex gap-2 py-1">
            <input type="checkbox" checked={near.includes(n)} disabled={!near.includes(n) && near.length >= 6} onChange={(e) => setNear(e.target.checked ? [...near, n] : near.filter((x) => x !== n))} />{n}
          </label>
        ))}
      </fieldset>
      <textarea name="description" className={input} placeholder="Description (at least 20 characters)" minLength={20} required />
      <fieldset className={`${card} grid grid-cols-2 text-sm`}>
        <legend>Services you provide</legend>
        {SERVICES.map((n) => <label key={n} className="flex gap-2 py-1"><input type="checkbox" checked={services.includes(n)} onChange={(e) => setServices(e.target.checked ? [...services, n] : services.filter((x) => x !== n))} />{n}</label>)}
      </fieldset>
      <label className="block text-sm">Inside photos, up to 4 (shown to everyone as adverts)<input type="file" accept="image/*" multiple required onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 4))} /></label>
      <label className="block text-sm">Outside photos, up to 2 (shown only after a deposit)<input type="file" accept="image/*" multiple onChange={(e) => setOutside([...(e.target.files ?? [])].slice(0, 2))} /></label>
      <p className="text-sm">Tap the map where the house is.</p>
      <div className="relative z-0 h-72"><HouseMap points={pos ? [{ id: "pick", ...pos, label: "Here" }] : []} onPick={(lat, lng) => setPos({ lat, lng })} /></div>
      <button className={btn} disabled={add.isPending}>Send for approval</button>
      <p role="status">{add.isSuccess ? "Sent. It appears to students once approved." : add.error?.message}</p>
    </form>
  );
}

export default function App() {
  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Shell>
            <Switch>
              <Route path="/landlord" component={Landlord} />
              <Route path="/messages" component={Messages} />
              <Route component={Browse} />
            </Switch>
          </Shell>
        </AuthProvider>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
