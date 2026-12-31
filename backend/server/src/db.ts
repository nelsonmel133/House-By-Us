import mysql from "mysql2/promise";
export const pool = mysql.createPool({ uri: process.env.DATABASE_URL!, connectionLimit: 10,
  // hosted MySQL such as Aiven needs TLS: paste its CA certificate into DB_CA
  ...(process.env.DB_CA ? { ssl: { ca: process.env.DB_CA } } : {}) });
export async function q<T = any>(sql: string, args: unknown[] = []) {
  const [rows] = await pool.query(sql, args);
  return rows as T[];
}
export async function migrate() {
  for (const s of [
    `users(uid VARCHAR(128) PRIMARY KEY, email VARCHAR(255) NOT NULL)`,
    `landlords(uid VARCHAR(128) PRIMARY KEY, name VARCHAR(120), phone VARCHAR(20), status VARCHAR(10) NOT NULL DEFAULT 'pending')`,
    `listings(id CHAR(36) PRIMARY KEY, uid VARCHAR(128), title VARCHAR(120), area VARCHAR(80), address VARCHAR(255), description TEXT, price INT, roomType VARCHAR(30), lat DOUBLE, lng DOUBLE, near VARCHAR(700) NOT NULL DEFAULT '', status VARCHAR(10) NOT NULL DEFAULT 'pending', created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `photos(id CHAR(36) PRIMARY KEY, listingId CHAR(36), idx INT, data MEDIUMBLOB)`,
    `payments(id CHAR(36) PRIMARY KEY, uid VARCHAR(128), method VARCHAR(10), pollUrl TEXT, amount INT NOT NULL DEFAULT 1, houses INT NOT NULL DEFAULT 10, status VARCHAR(10) NOT NULL DEFAULT 'pending', created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`,
    `unlocks(uid VARCHAR(128), listingId CHAR(36), PRIMARY KEY(uid, listingId))`,
    `messages(id CHAR(36) PRIMARY KEY, listingId CHAR(36), studentUid VARCHAR(128), senderUid VARCHAR(128), body VARCHAR(1000), created TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3), KEY thread(listingId, studentUid))`,
  ]) await q(`CREATE TABLE IF NOT EXISTS ${s}`);
  // landlords no longer wait for approval: only houses are reviewed
  await q("UPDATE landlords SET status='approved' WHERE status='pending'");
  for (const col of ["listings ADD COLUMN maxPrice INT NOT NULL DEFAULT 0", "listings ADD COLUMN rooms VARCHAR(2000) NOT NULL DEFAULT ''", "listings ADD COLUMN services VARCHAR(500) NOT NULL DEFAULT ''", "photos ADD COLUMN inside TINYINT NOT NULL DEFAULT 0", "payments ADD COLUMN amount INT NOT NULL DEFAULT 1", "payments ADD COLUMN houses INT NOT NULL DEFAULT 10", "listings ADD COLUMN note VARCHAR(255) NOT NULL DEFAULT ''"])
    await q(`ALTER TABLE ${col}`).catch((e) => { if (e.code !== "ER_DUP_FIELDNAME") throw e; });
  // databases created before institutions were added
  await q("ALTER TABLE listings ADD COLUMN near VARCHAR(700) NOT NULL DEFAULT ''").catch((e) => { if (e.code !== "ER_DUP_FIELDNAME") throw e; });
}
