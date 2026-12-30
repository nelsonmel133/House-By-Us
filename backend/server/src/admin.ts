/** Admin microservice: its own URL and process. Every call requires the admin's verified Google account. */
import express from "express";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { initTRPC, TRPCError } from "@trpc/server";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { z } from "zod";
import { userFrom } from "./auth";
import { migrate, q } from "./db";
import { refresh } from "./paynow";

const t = initTRPC.context<{ user: Awaited<ReturnType<typeof userFrom>> }>().create();
const admin = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user?.isAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "This account is not the admin." });
  return next();
});

export const adminRouter = t.router({
  overview: admin.query(async () => ({
    landlords: await q(`SELECT l.uid, l.name, l.phone, l.status, u.email FROM landlords l JOIN users u USING(uid) ORDER BY l.status='pending' DESC`),
    listings: await Promise.all((await q(`SELECT * FROM listings ORDER BY status='pending' DESC, created DESC`)).map(async (l) => ({
      ...l, photos: (await q("SELECT id FROM photos WHERE listingId=? ORDER BY idx", [l.id])).map((p) => `/img/${p.id}`),
    }))),
    students: await q(`SELECT u.uid, u.email,
      (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.uid=u.uid AND p.status='paid') AS paid,
      (SELECT COALESCE(SUM(houses),0) FROM payments p WHERE p.uid=u.uid AND p.status='paid')
        - (SELECT COUNT(*) FROM unlocks x WHERE x.uid=u.uid) AS credits FROM users u`),
    payments: await q(`SELECT p.id, u.email, p.method, p.amount, p.houses, p.status, p.created FROM payments p JOIN users u USING(uid) ORDER BY p.created DESC LIMIT 500`),
    messages: await q(`SELECT m.id, u.email, h.title, m.body FROM messages m JOIN users u ON u.uid=m.senderUid JOIN listings h ON h.id=m.listingId ORDER BY m.created DESC LIMIT 300`),
    revenue: Number((await q("SELECT COALESCE(SUM(amount),0) n FROM payments WHERE status='paid'"))[0].n),
  })),
  review: admin.input(z.object({ kind: z.enum(["landlords", "listings"]), id: z.string(), status: z.enum(["approved", "rejected"]), note: z.string().max(255).default("") }))
    .mutation(async ({ input: i }) => {
      if (i.kind === "landlords") {
        await q("UPDATE landlords SET status=? WHERE uid=?", [i.status, i.id]);
        if (i.status === "rejected") await q("UPDATE listings SET status='rejected' WHERE uid=?", [i.id]);
        return;
      }
      if (i.status === "approved") {
        const [ok] = await q("SELECT 1 FROM listings h JOIN landlords l USING(uid) WHERE h.id=? AND l.status='approved'", [i.id]);
        if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: "This landlord is blocked. Unblock them first." });
      }
      await q("UPDATE listings SET status=?, note=? WHERE id=?", [i.status, i.note, i.id]);
    }),
  remove: admin.input(z.string().uuid()).mutation(async ({ input }) => {
    for (const s of ["DELETE FROM photos WHERE listingId=?", "DELETE FROM listings WHERE id=?"]) await q(s, [input]);
  }),
  grant: admin.input(z.object({ uid: z.string(), houses: z.number().int().min(1).max(200) })).mutation(({ input }) =>
    q("INSERT INTO payments(id,uid,method,status,amount,houses) VALUES(?,?,'grant','paid',0,?)", [randomUUID(), input.uid, input.houses])),
  recheck: admin.input(z.string().uuid()).mutation(({ input }) => refresh(input)),
});
export type AdminRouter = typeof adminRouter;

const app = express();
app.use("/trpc", createExpressMiddleware({ router: adminRouter, createContext: async ({ req }) => ({ user: await userFrom(req.headers.authorization) }) }));
app.get("/img/:id", async (req, res) => {
  const [p] = await q("SELECT data FROM photos WHERE id=?", [req.params.id]);
  p ? res.type("image/jpeg").send(p.data) : res.sendStatus(404);
});
const dist = path.resolve(import.meta.dirname, "../../../client/dist-admin");
app.use(express.static(dist, { index: false }));
app.get("*", (_q, res) => res.sendFile(path.join(dist, "admin.html")));
for (const k of ["DATABASE_URL", "FIREBASE_PROJECT_ID", "ADMIN_EMAIL"]) if (!process.env[k]) throw new Error(`Missing ${k}`);
migrate().then(() => app.listen(Number(process.env.PORT ?? 4100), () => console.log("Admin service running")));
