import { createRemoteJWKSet, jwtVerify } from "jose";
import { q } from "./db";
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
export async function userFrom(header?: string) {
  const token = header?.replace("Bearer ", "");
  if (!token) return null;
  try {
    const project = process.env.FIREBASE_PROJECT_ID!;
    const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project });
    const uid = payload.sub!, email = String(payload.email ?? "").toLowerCase();
    await q("INSERT INTO users VALUES(?,?) ON DUPLICATE KEY UPDATE email=VALUES(email)", [uid, email]);
    // email_verified stops anyone registering your address with a password
    const admins = (process.env.ADMIN_EMAIL ?? "").toLowerCase().split(/[,;\s]+/).map((a) => a.replace(/["']/g, ""));
    const isAdmin = payload.email_verified === true && admins.includes(email.trim());
    if (!isAdmin) console.log("Admin check:", JSON.stringify({ email, verified: payload.email_verified, admins }));
    return { uid, email, isAdmin };
  } catch (e) { console.error("Sign-in check failed:", e); return null; }
}
