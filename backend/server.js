import express from "express";
import { pool, describeDatabase } from "./db.js";

// ─── Cấu hình: đọc từ BIẾN MÔI TRƯỜNG, không viết cứng trong code ───────────
// Trên máy bạn: lấy từ file .env (qua `npm run dev`) hoặc gõ trước lệnh: PORT=4000 npm start
// Trên Render:  lấy từ tab Environment của service.
const PORT = Number(process.env.PORT) || 3000; // Render tự đặt PORT, nên PHẢI đọc biến này
const HOST = process.env.HOST || "0.0.0.0"; // 0.0.0.0 = nhận kết nối từ mọi nơi, không chỉ từ chính máy này
const APP_MESSAGE = process.env.APP_MESSAGE || "Xin chao tu Notes API";
const ENABLE_CRASH_ROUTE = process.env.ENABLE_CRASH_ROUTE === "true";

const app = express();
app.use(express.json()); // đọc body JSON của request POST

// ─── Log mỗi request: trên server, console.log chính là "log" bạn sẽ đọc ─────
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});

// ─── Dữ liệu giờ nằm trong PostgreSQL (giai đoạn 3) ─────────────────────────
// Server crash/restart/deploy lại thì dữ liệu VẪN CÒN, vì nó nằm ở DB chứ không ở RAM của tiến trình.
// Server trở thành "stateless": có thể giết và tạo lại bất cứ lúc nào.
const startedAt = new Date();

// Chuyển dòng từ DB (snake_case) sang JSON trả cho client (camelCase) — giữ API như cũ.
const toNote = (row) => ({ id: row.id, text: row.text, createdAt: row.created_at });

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    message: APP_MESSAGE,
    endpoints: ["GET /health", "GET /api/notes", "POST /api/notes", "DELETE /api/notes/:id"],
  });
});

// Health check: nền tảng gọi định kỳ để biết app còn sống không
// Giờ health check kiểm tra cả DB: app sống mà DB chết thì vẫn là "không khoẻ" (503).
app.get("/health", async (req, res) => {
  const base = {
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: startedAt.toISOString(),
    node: process.version,
  };
  try {
    const { rows } = await pool.query("SELECT count(*)::int AS count FROM notes");
    res.json({ status: "ok", database: "ok", notesInDatabase: rows[0].count, ...base });
  } catch (err) {
    console.error("Health check: database loi:", err.message);
    res.status(503).json({ status: "error", database: "unreachable", ...base });
  }
});

app.get("/api/notes", async (req, res) => {
  const { rows } = await pool.query(
    "SELECT id, text, created_at FROM notes ORDER BY created_at DESC, id DESC LIMIT 200"
  );
  res.json(rows.map(toNote));
});

app.post("/api/notes", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) {
    return res.status(400).json({ error: "Thieu truong 'text'" });
  }
  if (text.length > 500) {
    return res.status(400).json({ error: "Ghi chu toi da 500 ky tu" });
  }
  // $1 = "tham số": pg tự xử lý an toàn, chống SQL injection.
  // TUYỆT ĐỐI không ghép chuỗi kiểu `... VALUES ('${text}')`.
  const { rows } = await pool.query(
    "INSERT INTO notes (text) VALUES ($1) RETURNING id, text, created_at",
    [text]
  );
  res.status(201).json(toNote(rows[0]));
});

app.delete("/api/notes/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "id khong hop le" });
  }
  const { rowCount } = await pool.query("DELETE FROM notes WHERE id = $1", [id]);
  if (rowCount === 0) {
    return res.status(404).json({ error: "Khong tim thay ghi chu" });
  }
  res.status(204).end();
});

// Route để TẬP xem server crash trông thế nào trong log.
// Chỉ bật khi đặt ENABLE_CRASH_ROUTE=true — một ví dụ dùng biến môi trường để bật/tắt tính năng.
if (ENABLE_CRASH_ROUTE) {
  app.post("/debug/crash", (req, res) => {
    res.json({ message: "Server se crash sau 100ms..." });
    setTimeout(() => {
      throw new Error("Crash co chu dich de tap doc log!");
    }, 100);
  });
}

// 404 cho mọi đường dẫn khác
app.use((req, res) => {
  res.status(404).json({ error: `Khong co ${req.method} ${req.path}` });
});

// Lỗi không lường trước (vd: DB mất kết nối giữa chừng): ghi log chi tiết cho BẠN đọc,
// nhưng chỉ trả thông báo chung cho client — không lộ chi tiết nội bộ ra ngoài.
app.use((err, req, res, next) => {
  console.error(`Loi khi xu ly ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: "Loi may chu" });
});

// ─── Khởi động server ───────────────────────────────────────────────────────
const server = app.listen(PORT, HOST, () => {
  console.log(`Notes API dang chay tai http://${HOST}:${PORT}`);
  console.log(`Database: ${describeDatabase()}`);
});

server.on("error", (err) => {
  console.error(`Khong the khoi dong server: ${err.code} - ${err.message}`);
  process.exit(1);
});

// Khi nền tảng tắt server (deploy bản mới, restart), nó gửi tín hiệu SIGTERM.
// Bắt tín hiệu để đóng gọn gàng thay vì bị "giật điện".
process.on("SIGTERM", () => {
  console.log("Nhan SIGTERM, dang tat server...");
  server.close(async () => {
    await pool.end(); // trả lại các kết nối DB trước khi thoát
    process.exit(0);
  });
});
