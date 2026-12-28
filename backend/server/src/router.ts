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
const admin = authed.use(({ ctx, next }) => {
  if (!ctx.user.isAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "Admin only." });
  return next();
});
const fail = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const credits = async (uid: string) => {
  const [r] = await q(`SELECT (SELECT COUNT(*) FROM payments WHERE uid=? AND status='paid')*10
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
    status: l.status as string, open, photos: await photoUrls(l.id, open),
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
      await c.beginTransaction();
      await c.query("SELECT uid FROM users WHERE uid=? FOR UPDATE", [ctx.user.uid]); // one unlock at a time per user
      const [[l]] = await c.query<any[]>("SELECT id FROM listings WHERE id=? AND status='approved'", [input]);
      if (!l) throw fail("That house is no longer available.");
      const [[r]] = await c.query<any[]>(`SELECT (SELECT COUNT(*) FROM payments WHERE uid=? AND status='paid' LOCK IN SHARE MODE)*10
        - (SELECT COUNT(*) FROM unlocks WHERE uid=? LOCK IN SHARE MODE) AS n`, [ctx.user.uid, ctx.user.uid]);
      if (Number(r.n) < 1) throw fail("Pay $1 to view 10 houses.");
      await c.query("INSERT IGNORE INTO unlocks VALUES(?,?)", [ctx.user.uid, input]);
      await c.commit();
    } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
  }),
  pay: authed.input(z.object({ method: z.enum(["ecocash", "onemoney", "innbucks"]), phone: z.string().regex(/^07[1378]\d{7}$/, "Use the format 0771234567") }))
    .mutation(async ({ ctx, input }) => {
      const id = randomUUID();
      await q("INSERT INTO payments(id,uid,method) VALUES(?,?,?)", [id, ctx.user.uid, input.method]);
      try {
        const r = await startPayment(id, ctx.user.email, input.phone, input.method);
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

  apply: authed.input(z.object({ name: z.string().min(2).max(120), phone: z.string().regex(/^(\+263|0)7\d{8}$/, "Enter a Zimbabwe mobile number") }))
    .mutation(({ ctx, input }) => q(`INSERT INTO landlords(uid,name,phone) VALUES(?,?,?)
      ON DUPLICATE KEY UPDATE name=VALUES(name), phone=VALUES(phone), status=IF(status='rejected','pending',status)`, [ctx.user.uid, input.name, input.phone])),
  addListing: authed.input(z.object({
    title: z.string().min(5).max(120), area: z.string().min(2).max(80), address: z.string().min(5).max(255),
    description: z.string().min(20).max(3000), price: z.number().int().min(1).max(10000), roomType: z.enum(["Single", "Shared", "Self-contained"]),
    lat: z.number().min(-22.5).max(-15.5), lng: z.number().min(25).max(33.1),
    photos: z.array(z.string().max(1_500_000)).min(1).max(4),
  })).mutation(async ({ ctx, input: i }) => {
    const [l] = await q("SELECT status FROM landlords WHERE uid=?", [ctx.user.uid]);
    if (l?.status !== "approved") throw fail("Your landlord account is not approved yet.");
    const id = randomUUID();
    for (const [n, p] of i.photos.entries()) await q("INSERT INTO photos VALUES(?,?,?,?)", [randomUUID(), id, n, Buffer.from(p, "base64")]);
    await q("INSERT INTO listings(id,uid,title,area,address,description,price,roomType,lat,lng) VALUES(?,?,?,?,?,?,?,?,?,?)",
      [id, ctx.user.uid, i.title, i.area, i.address, i.description, i.price, i.roomType, i.lat, i.lng]);
  }),
  myListings: authed.query(({ ctx }) => q<{ id: string; title: string; status: string }>("SELECT id,title,status FROM listings WHERE uid=?", [ctx.user.uid])),

  queue: admin.query(async () => ({
    landlords: await q(`SELECT l.*, u.email FROM landlords l JOIN users u USING(uid) WHERE status<>'rejected' ORDER BY status DESC`),
    listings: await Promise.all((await q("SELECT * FROM listings WHERE status<>'rejected' ORDER BY status DESC, created DESC")).map((l) => view(l, true))),
    revenue: Number((await q("SELECT COUNT(*) n FROM payments WHERE status='paid'"))[0].n),
  })),
  review: admin.input(z.object({ kind: z.enum(["landlords", "listings"]), id: z.string(), status: z.enum(["approved", "rejected"]) }))
    .mutation(async ({ input }) => {
      await q(`UPDATE ${input.kind} SET status=? WHERE ${input.kind === "landlords" ? "uid" : "id"}=?`, [input.status, input.id]);
      if (input.kind === "landlords" && input.status === "rejected") await q("UPDATE listings SET status='rejected' WHERE uid=?", [input.id]);
    }),
});
export type AppRouter = typeof appRouter;
