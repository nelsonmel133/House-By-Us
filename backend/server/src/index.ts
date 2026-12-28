import express from "express";
import path from "node:path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { migrate, q } from "./db";
import { refresh } from "./paynow";
import { appRouter } from "./router";

for (const k of ["DATABASE_URL", "FIREBASE_PROJECT_ID", "ADMIN_EMAIL", "APP_URL", "PAYNOW_INTEGRATION_ID", "PAYNOW_INTEGRATION_KEY"])
  if (!process.env[k]) throw new Error(`Missing environment variable ${k}`);
const project = process.env.FIREBASE_PROJECT_ID!;
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const app = express();
app.use(express.json({ limit: "8mb" }));
app.use("/trpc", createExpressMiddleware({
  router: appRouter,
  async createContext({ req }) {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token) return { user: null };
    try {
      const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project });
      const uid = payload.sub!, email = String(payload.email ?? "").toLowerCase();
      await q("INSERT INTO users VALUES(?,?) ON DUPLICATE KEY UPDATE email=VALUES(email)", [uid, email]);
      // email_verified stops anyone registering your address with a password
      return { user: { uid, email, isAdmin: payload.email_verified === true && email === process.env.ADMIN_EMAIL!.toLowerCase() } };
    } catch { return { user: null }; }
  },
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
migrate().then(() => app.listen(Number(process.env.PORT ?? 4000), () => console.log("House-By-Us running")));
