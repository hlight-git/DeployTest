import pg from "pg";

// DATABASE_URL là "connection string" — chứa cả mật khẩu DB, nên là BÍ MẬT:
//   postgres://USER:PASSWORD@HOST:PORT/DATABASE?sslmode=require
// Chỉ được nằm trong .env (máy bạn) hoặc tab Environment (Render). Không bao giờ trong code/Git.
const { DATABASE_URL } = process.env;

if (!DATABASE_URL) {
  // "Fail fast": thiếu cấu hình thì dừng NGAY với thông báo rõ ràng,
  // thay vì chạy tiếp rồi lỗi khó hiểu ở request đầu tiên.
  console.error("Thieu bien moi truong DATABASE_URL. Xem backend/.env.example");
  process.exit(1);
}

// Pool = "hồ" kết nối dùng chung. Mở kết nối tới DB khá tốn thời gian,
// nên giữ sẵn vài kết nối và cho các request mượn lần lượt.
export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: 5, // DB gói free giới hạn số kết nối — đừng để app mở quá nhiều
});

pool.on("error", (err) => {
  console.error("Loi ket noi database (pool):", err.message);
});

// In ra host DB đang dùng (KHÔNG in mật khẩu) — hữu ích để chắc chắn mình đang nối đúng DB dev/prod.
export function describeDatabase() {
  const url = new URL(DATABASE_URL);
  return `${url.hostname}${url.port ? ":" + url.port : ""}${url.pathname}`;
}
