-- Migration đầu tiên: tạo bảng notes.
-- KHÔNG sửa file này sau khi đã chạy trên production. Muốn đổi cấu trúc → tạo file 002_..., 003_...

CREATE TABLE notes (
  id         SERIAL PRIMARY KEY,                 -- số tự tăng: 1, 2, 3...
  text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()  -- DB tự điền thời gian tạo
);
