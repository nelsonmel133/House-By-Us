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
  (await q(`SELECT id FROM photos WHERE listingId=? ${all ? "" : "AND idx=0"} ORDER BY idx`, [id])).map((p) => `/img/${p.id}`);

/** Locked houses never send address, description, contacts or exact position to the browser. */
async function view(l: any, open: boolean) {
  const [owner] = open ? await q("SELECT name, phone FROM landlords WHERE uid=?", [l.uid]) : [];
  return {
    id: l.id as string, area: l.area as string, price: l.price as number, roomType: l.roomType as string,
    status: l.status as string, near: String(l.near ?? "").split("|").filter(Boolean), open, photos: await photoUrls(l.id, open),
    lat: open ? (l.lat as number) : Math.round(l.lat * 200) / 200,
    lng: open ? (l.lng as number) : Math.round(l.lng * 200) / 200,
    details: open ? { title: l.title as string, address: l.address as string, description: l.description as string,
      landlord: (owner?.name ?? "") as string, phone: (owner?.phone ?? "") as string } : null,
  };
}

export const appRouter = t.router({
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
      await c.query("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED");
      await c.beginTransaction();
      await c.query("SELECT uid FROM users WHERE uid=? FOR UPDATE", [ctx.user.uid]); // one unlock at a time per user
      const [[l]] = await c.query<any[]>("SELECT id FROM listings WHERE id=? AND status='approved'", [input]);
      if (!l) throw fail("That house is no longer available.");
      const [[r]] = await c.query<any[]>(`SELECT (SELECT COALESCE(SUM(houses),0) FROM payments WHERE uid=? AND status='paid')
        - (SELECT COUNT(*) FROM unlocks WHERE uid=?) AS n`, [ctx.user.uid, ctx.user.uid]);
      if (Number(r.n) < 1) throw fail("Pay to open more houses.");
      await c.query("INSERT IGNORE INTO unlocks VALUES(?,?)", [ctx.user.uid, input]);
      await c.commit();
    } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
  }),
  pay: authed.input(z.object({ method: z.enum(["ecocash", "onemoney", "innbucks"]), amount: z.number().int().min(1).max(20), phone: z.string().regex(/^07[1378]\d{7}$/, "Use the format 0771234567") }))
    .mutation(async ({ ctx, input }) => {
      const id = randomUUID();
      await q("INSERT INTO payments(id,uid,method,amount,houses) VALUES(?,?,?,?,?)", [id, ctx.user.uid, input.method, input.amount, input.amount * 10]);
      try {
        const r = await startPayment(id, ctx.user.email, input.phone, input.method, input.amount);
        await q("UPDATE payments SET pollUrl=? WHERE id=?", [r.get("pollurl"), id]);
        return { id, code: r.get("authorizationcode"), instructions: r.get("instructions") };
      } catch (e) {
        console.error(e);
        throw fail(e instanceof Error ? e.message : "Payment could not start.");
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

  applyLandlord: authed.input(z.object({ name: z.string().min(2).max(120), phone: z.string().regex(/^(\+263|0)7\d{8}$/, "Enter a Zimbabwe mobile number") }))
    .mutation(({ ctx, input }) => q(`INSERT INTO landlords(uid,name,phone) VALUES(?,?,?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), phone=VALUES(phone), status=IF(status='rejected','pending',status)`, [ctx.user.uid, input.name, input.phone])),
  addListing: authed.input(z.object({
    title: z.string().min(5).max(120), area: z.string().min(2).max(80), address: z.string().min(5).max(255),
    description: z.string().min(20).max(3000), price: z.number().int().min(1).max(10000), roomType: z.enum(["Single", "Shared", "Self-contained"]),
    lat: z.number().min(-22.5).max(-15.5), lng: z.number().min(25).max(33.1),
    near: z.array(z.string().min(2).max(100).regex(/^[^|]+$/)).min(1).max(6),
    photos: z.array(z.string().max(1_500_000)).min(1).max(4),
  })).mutation(async ({ ctx, input: i }) => {
    const [l] = await q("SELECT status FROM landlords WHERE uid=?", [ctx.user.uid]);
    if (l?.status !== "approved") throw fail("Your landlord account is not approved yet.");
    const id = randomUUID();
    for (const [n, p] of i.photos.entries()) await q("INSERT INTO photos VALUES(?,?,?,?)", [randomUUID(), id, n, Buffer.from(p, "base64")]);
    await q("INSERT INTO listings(id,uid,title,area,address,description,price,roomType,lat,lng,near) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      [id, ctx.user.uid, i.title, i.area, i.address, i.description, i.price, i.roomType, i.lat, i.lng, i.near.join("|")]);
  }),
  myListings: authed.query(({ ctx }) => q<{ id: string; title: string; status: string; note: string }>("SELECT id,title,status,note FROM listings WHERE uid=?", [ctx.user.uid])),

});
export type AppRouter = typeof appRouter;
