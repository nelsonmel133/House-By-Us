import { createHash } from "node:crypto";
import { q } from "./db";
const hash = (values: string[]) =>
  createHash("sha512").update(values.join("") + process.env.PAYNOW_INTEGRATION_KEY).digest("hex").toUpperCase();

async function post(url: string, body?: URLSearchParams) {
  const res = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(20000) });
  const data = new URLSearchParams(await res.text());
  if (data.get("status")?.toLowerCase() === "error") throw new Error(data.get("error") ?? "Paynow error");
  const signed = [...data].filter(([k]) => k.toLowerCase() !== "hash").map(([, v]) => v);
  if (hash(signed) !== data.get("hash")?.toUpperCase()) throw new Error("Paynow response failed verification");
  return data;
}

export async function startPayment(id: string, email: string, phone: string, method: string, amount: number) {
  const base = process.env.APP_URL!;
  const fields: Record<string, string> = {
    resulturl: `${base}/paynow/result?ref=${id}`, returnurl: base, reference: id, amount: amount.toFixed(2),
    id: process.env.PAYNOW_INTEGRATION_ID!, additionalinfo: `View ${amount * 10} houses`,
    authemail: process.env.PAYNOW_AUTH_EMAIL || email, phone, method, status: "Message",
  };
  fields.hash = hash(Object.values(fields));
  return post("https://www.paynow.co.zw/interface/remotetransaction", new URLSearchParams(fields));
}

/** Asks Paynow directly, so a forged webhook can never grant access. */
export async function refresh(id: string): Promise<string> {
  const [p] = await q("SELECT * FROM payments WHERE id=?", [id]);
  if (!p || p.status !== "pending" || !p.pollUrl) return p?.status ?? "failed";
  const data = await post(p.pollUrl);
  const s = (data.get("status") ?? "").toLowerCase();
  const paid = ["paid", "awaiting delivery", "delivered"].includes(s)
    && data.get("reference") === id && Number(data.get("amount")) >= p.amount;
  const status = paid ? "paid" : ["cancelled", "failed"].includes(s) ? "failed" : "pending";
  await q("UPDATE payments SET status=? WHERE id=?", [status, id]);
  return status;
}
