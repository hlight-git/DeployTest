// Chạy migration: áp dụng lần lượt các file migrations/*.sql CHƯA được chạy.
//
// Ý tưởng: bảng schema_migrations ghi lại file nào đã chạy rồi.
// Nhờ vậy chạy lại bao nhiêu lần cũng an toàn — file cũ được bỏ qua, chỉ file mới được áp dụng.
// Mọi thay đổi cấu trúc DB (thêm bảng, thêm cột...) đều đi qua một file mới, có số thứ tự,
// được commit vào Git → DB ở máy bạn và DB production luôn có cấu trúc giống nhau.

import { readdir, readFile } from "node:fs/promises";
import { pool, describeDatabase } from "./db.js";

const MIGRATIONS_DIR = new URL("./migrations/", import.meta.url);

async function migrate() {
  console.log(`[migrate] Database: ${describeDatabase()}`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await pool.query("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((r) => r.name));

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  const pending = files.filter((f) => !applied.has(f));

  if (pending.length === 0) {
    console.log("[migrate] Khong co migration moi.");
    return;
  }

  for (const file of pending) {
    const sql = await readFile(new URL(file, MIGRATIONS_DIR), "utf8");
    const client = await pool.connect();
    try {
      // Transaction: hoặc chạy TRỌN VẸN cả file, hoặc không thay đổi gì (nếu lỗi giữa chừng).
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`[migrate] Da ap dung: ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${file} that bai: ${err.message}`);
    } finally {
      client.release();
    }
  }
}

try {
  await migrate();
} catch (err) {
  console.error(`[migrate] ${err.message}`);
  process.exitCode = 1; // exit code khác 0 → Render biết deploy thất bại, KHÔNG chạy server
} finally {
  await pool.end();
}
