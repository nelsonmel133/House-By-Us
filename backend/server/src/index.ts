import express from "express";
import path from "node:path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { userFrom } from "./auth";
import { migrate, q } from "./db";
import { refresh } from "./paynow";
import { appRouter } from "./router";

for (const k of ["DATABASE_URL", "FIREBASE_PROJECT_ID", "ADMIN_EMAIL", "APP_URL", "PAYNOW_INTEGRATION_ID", "PAYNOW_INTEGRATION_KEY"])
  if (!process.env[k]) throw new Error(`Missing environment variable ${k}`);
const app = express();
app.use(express.json({ limit: "8mb" }));
app.use("/trpc", createExpressMiddleware({
  router: appRouter,
  createContext: async ({ req }) => ({ user: await userFrom(req.headers.authorization) }),
}));
app.post("/paynow/result", async (req, res) => { await refresh(String(req.query.ref)).catch(console.error); res.sendStatus(200); });
app.get("/img/:id", async (req, res) => {
  const [p] = await q("SELECT data FROM photos WHERE id=?", [req.params.id]);
  p ? res.type("image/jpeg").send(p.data) : res.sendStatus(404);
});
app.get("/health", (_q, res) => { res.send("ok"); });
const dist = path.resolve(import.meta.dirname, "../../../client/dist");
app.use(express.static(dist));
app.get("*", (_q, res) => res.sendFile(path.join(dist, "index.html")));
// Confirms payments even when the student has closed the page
let busy = false;
setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    for (const p of await q("SELECT id FROM payments WHERE status='pending' AND pollUrl IS NOT NULL AND created > NOW() - INTERVAL 1 DAY ORDER BY created DESC LIMIT 50"))
      await refresh(p.id).catch(console.error);
  } catch (e) { console.error(e); } finally { busy = false; }
}, 60_000);
migrate().then(() => app.listen(Number(process.env.PORT ?? 4000), () => console.log("House-By-Us running")));
