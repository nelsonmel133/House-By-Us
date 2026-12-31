import { initTRPC, TRPCError } from "@trpc/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { pool, q } from "./db";
import { refresh, startPayment } from "./paynow";

export type Ctx = { user: { uid: string; email: string; isAdmin: boolean } | null };
const t = initTRPC.context<Ctx>().create();
const authed = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  return next({ ctx: { user: ctx.user } });
});
const fail = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const credits = async (uid: string) => {
  const [r] = await q(`SELECT (SELECT COALESCE(SUM(houses),0) FROM payments WHERE uid=? AND status='paid')
    - (SELECT COUNT(*) FROM unlocks WHERE uid=?) AS n`, [uid, uid]);
  return Number(r.n);
};
const photoUrls = async (id: string, all: boolean) =>
  (await q(`SELECT id FROM photos WHERE listingId=? ${all ? "" : "AND inside=1"} ORDER BY idx`, [id])).map((p) => `/img/${p.id}`);

/** Locked houses never send address, description, contacts or exact position to the browser. */
async function view(l: any, open: boolean) {
  const [owner] = open ? await q("SELECT l.name, l.phone, u.email FROM landlords l JOIN users u USING(uid) WHERE l.uid=?", [l.uid]) : [];
  return {
    id: l.id as string, area: l.area as string, price: l.price as number, roomType: l.roomType as string,
    maxPrice: Math.max(l.price, l.maxPrice ?? 0) as number,
    rooms: (l.rooms ? JSON.parse(l.rooms) : []) as { type: string; price: number; count: number }[],
    status: l.status as string, near: String(l.near ?? "").split("|").filter(Boolean), services: String(l.services ?? "").split("|").filter(Boolean), open, photos: await photoUrls(l.id, open),
    lat: open ? (l.lat as number) : Math.round(l.lat * 200) / 200,
    lng: open ? (l.lng as number) : Math.round(l.lng * 200) / 200,
    details: open ? { title: l.title as string, address: l.address as string, description: l.description as string,
      landlord: (owner?.name ?? "") as string, phone: (owner?.phone ?? "") as string, email: (owner?.email ?? "") as string } : null,
  };
}

/** A chat belongs to one student who opened the house, and that house's landlord. Returns the student's uid. */
async function member(uid: string, listingId: string, studentUid?: string) {
  const [house] = await q("SELECT uid FROM listings WHERE id=?", [listingId]);
  const student = house?.uid === uid ? studentUid : uid;
  const [ok] = student ? await q("SELECT 1 FROM unlocks WHERE uid=? AND listingId=?", [student, listingId]) : [];
  if (!house || !ok) throw fail("View this house first to chat with the landlord.");
  return student!;
}

export const appRouter = t.router({
  /** Public advert: inside photos and services only. No price, address, map or contacts. */
  showcase: t.procedure.query(async () => {
    const rows = await q(`SELECT id, roomType, services FROM listings h WHERE status='approved'
      AND EXISTS (SELECT 1 FROM photos p WHERE p.listingId=h.id AND p.inside=1) ORDER BY created DESC LIMIT 6`);
    return Promise.all(rows.map(async (l) => ({ id: l.id as string, roomType: l.roomType as string,
      services: String(l.services).split("|").filter(Boolean), photo: (await photoUrls(l.id, false))[0] })));
  }),
  me: authed.query(async ({ ctx }) => {
    const [l] = await q("SELECT status FROM landlords WHERE uid=?", [ctx.user.uid]);
    return { isAdmin: ctx.user.isAdmin, landlord: (l?.status ?? null) as string | null, credits: await credits(ctx.user.uid) };
  }),
  houses: authed.query(async ({ ctx }) => {
    const rows = await q("SELECT * FROM listings WHERE status='approved' ORDER BY created DESC LIMIT 200");
    const mine = new Set((await q("SELECT listingId FROM unlocks WHERE uid=?", [ctx.user.uid])).map((u) => u.listingId));
    return Promise.all(rows.map((l) => view(l, mine.has(l.id) || ctx.user.isAdmin)));
  }),
  unlock: authed.input(z.string().uuid()).mutation(async ({ ctx, input }) => {
    const c = await pool.getConnection();
    try {
      await c.query("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED");
      await c.beginTransaction();
      await c.query("SELECT uid FROM users WHERE uid=? FOR UPDATE", [ctx.user.uid]); // one unlock at a time per user
      const [[l]] = await c.query<any[]>("SELECT id FROM listings WHERE id=? AND status='approved'", [input]);
      if (!l) throw fail("That house is no longer available.");
      const [[r]] = await c.query<any[]>(`SELECT (SELECT COALESCE(SUM(houses),0) FROM payments WHERE uid=? AND status='paid')
        - (SELECT COUNT(*) FROM unlocks WHERE uid=?) AS n`, [ctx.user.uid, ctx.user.uid]);
      if (Number(r.n) < 1) throw fail("Make a deposit to view more houses.");
      await c.query("INSERT IGNORE INTO unlocks VALUES(?,?)", [ctx.user.uid, input]);
      await c.commit();
    } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
  }),
  pay: authed.input(z.object({ method: z.enum(["ecocash", "onemoney", "innbucks"]), amount: z.number().int().min(1).max(1000), phone: z.string().regex(/^07[1378]\d{7}$/, "Enter your mobile money number like 0771234567.") }))
    .mutation(async ({ ctx, input }) => {
      const id = randomUUID();
      await q("INSERT INTO payments(id,uid,method,amount,houses) VALUES(?,?,?,?,?)", [id, ctx.user.uid, input.method, input.amount, input.amount * 10]);
      try {
        const r = await startPayment(id, ctx.user.email, input.phone, input.method, input.amount);
        await q("UPDATE payments SET pollUrl=? WHERE id=?", [r.get("pollurl"), id]);
        return { id, code: r.get("authorizationcode"), instructions: r.get("instructions") };
      } catch (e) {
        console.error(e);
        throw fail("Your deposit could not start. Check your number and try again, or call support.");
      }
    }),
  payStatus: authed.input(z.string().uuid()).query(async ({ ctx, input }) => {
    const [p] = await q("SELECT id FROM payments WHERE id=? AND uid=?", [input, ctx.user.uid]);
    return p ? refresh(input) : "failed";
  }),
  /** Re-checks payments the student closed the page on. */
  recheck: authed.mutation(async ({ ctx }) => {
    for (const p of await q("SELECT id FROM payments WHERE uid=? AND status='pending' ORDER BY created DESC LIMIT 5", [ctx.user.uid]))
      await refresh(p.id).catch(console.error);
  }),

  addListing: authed.input(z.object({
    name: z.string().min(2).max(120), phone: z.string().regex(/^(\+263|0)7\d{8}$/, "Enter a Zimbabwe mobile number"),
    title: z.string().min(5).max(120), area: z.string().min(2).max(80), address: z.string().min(5).max(255),
    description: z.string().min(20).max(3000), rooms: z.array(z.object({ type: z.enum(["Single", "2 sharing", "3 sharing", "Self-contained", "Cottage"]), price: z.number().int().min(1).max(10000), count: z.number().int().min(1).max(50) })).min(1).max(10),
    lat: z.number().min(-22.5).max(-15.5), lng: z.number().min(25).max(33.1),
    near: z.array(z.string().min(2).max(100).regex(/^[^|]+$/)).min(1).max(6),
    photos: z.array(z.string().max(1_500_000)).min(1).max(4),
    outsidePhotos: z.array(z.string().max(1_500_000)).max(2).default([]),
    services: z.array(z.string().max(40).regex(/^[^|]+$/)).max(12).default([]),
  })).mutation(async ({ ctx, input: i }) => {
    const [l] = await q("SELECT status FROM landlords WHERE uid=?", [ctx.user.uid]);
    if (l?.status === "rejected") throw fail("This account is blocked. Contact support.");
    await q("INSERT INTO landlords(uid,name,phone,status) VALUES(?,?,?,'approved') ON DUPLICATE KEY UPDATE name=VALUES(name), phone=VALUES(phone)", [ctx.user.uid, i.name, i.phone]);
    const id = randomUUID();
    const prices = i.rooms.map((x) => x.price);
    const types = [...new Set(i.rooms.map((x) => x.type))];
    for (const [n, p] of [...i.photos, ...i.outsidePhotos].entries())
      await q("INSERT INTO photos(id,listingId,idx,data,inside) VALUES(?,?,?,?,?)", [randomUUID(), id, n, Buffer.from(p, "base64"), n < i.photos.length ? 1 : 0]);
    await q("INSERT INTO listings(id,uid,title,area,address,description,price,roomType,lat,lng,near,services,maxPrice,rooms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [id, ctx.user.uid, i.title, i.area, i.address, i.description, Math.min(...prices), types.length === 1 ? types[0] : "Mixed", i.lat, i.lng, i.near.join("|"), i.services.join("|"), Math.max(...prices), JSON.stringify(i.rooms)]);
  }),
  myListings: authed.query(({ ctx }) => q<{ id: string; title: string; status: string; note: string }>("SELECT id,title,status,note FROM listings WHERE uid=?", [ctx.user.uid])),

  threads: authed.query(({ ctx }) => q<{ listingId: string; studentUid: string; title: string; student: string }>(
    `SELECT m.listingId, m.studentUid, h.title, SUBSTRING_INDEX(u.email,'@',1) AS student, MAX(m.created) AS last
     FROM messages m JOIN listings h ON h.id=m.listingId JOIN users u ON u.uid=m.studentUid
     WHERE m.studentUid=? OR h.uid=? GROUP BY m.listingId, m.studentUid, h.title, u.email ORDER BY last DESC`, [ctx.user.uid, ctx.user.uid])),
  thread: authed.input(z.object({ listingId: z.string().uuid(), studentUid: z.string().max(128).optional() })).query(async ({ ctx, input }) => {
    const student = await member(ctx.user.uid, input.listingId, input.studentUid);
    const rows = await q("SELECT id, senderUid, body FROM messages WHERE listingId=? AND studentUid=? ORDER BY created LIMIT 500", [input.listingId, student]);
    return rows.map((m) => ({ id: m.id as string, body: m.body as string, mine: m.senderUid === ctx.user.uid }));
  }),
  send: authed.input(z.object({ listingId: z.string().uuid(), studentUid: z.string().max(128).optional(), body: z.string().trim().min(1).max(1000) })).mutation(async ({ ctx, input }) => {
    const student = await member(ctx.user.uid, input.listingId, input.studentUid);
    await q("INSERT INTO messages(id,listingId,studentUid,senderUid,body) VALUES(?,?,?,?,?)", [randomUUID(), input.listingId, student, ctx.user.uid, input.body]);
  }),
});
export type AppRouter = typeof appRouter;
