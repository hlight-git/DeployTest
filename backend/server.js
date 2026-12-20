import express from "express";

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

// ─── "Database" tạm: một mảng trong RAM ─────────────────────────────────────
// Server tắt/khởi động lại là MẤT HẾT. Đây là chủ ý để bạn thấy vì sao cần database (giai đoạn 3).
let notes = [];
let nextId = 1;
const startedAt = new Date();

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    message: APP_MESSAGE,
    endpoints: ["GET /health", "GET /api/notes", "POST /api/notes", "DELETE /api/notes/:id"],
  });
});

// Health check: nền tảng gọi định kỳ để biết app còn sống không
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: startedAt.toISOString(),
    notesInMemory: notes.length,
    node: process.version,
  });
});

app.get("/api/notes", (req, res) => {
  res.json(notes);
});

app.post("/api/notes", (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) {
    return res.status(400).json({ error: "Thieu truong 'text'" });
  }
  if (text.length > 500) {
    return res.status(400).json({ error: "Ghi chu toi da 500 ky tu" });
  }
  const note = { id: nextId++, text, createdAt: new Date().toISOString() };
  notes.unshift(note);
  res.status(201).json(note);
});

app.delete("/api/notes/:id", (req, res) => {
  const id = Number(req.params.id);
  const before = notes.length;
  notes = notes.filter((n) => n.id !== id);
  if (notes.length === before) {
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

// ─── Khởi động server ───────────────────────────────────────────────────────
const server = app.listen(PORT, HOST, () => {
  console.log(`Notes API dang chay tai http://${HOST}:${PORT}`);
});

server.on("error", (err) => {
  console.error(`Khong the khoi dong server: ${err.code} - ${err.message}`);
  process.exit(1);
});

// Khi nền tảng tắt server (deploy bản mới, restart), nó gửi tín hiệu SIGTERM.
// Bắt tín hiệu để đóng gọn gàng thay vì bị "giật điện".
process.on("SIGTERM", () => {
  console.log("Nhan SIGTERM, dang tat server...");
  server.close(() => process.exit(0));
});
