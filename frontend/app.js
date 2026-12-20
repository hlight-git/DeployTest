// Giai đoạn 1: ghi chú lưu trong localStorage của trình duyệt.
// Nghĩa là mỗi trình duyệt/máy có danh sách riêng — sẽ thay bằng API thật ở giai đoạn 4.

const STORAGE_KEY = "notes";

const form = document.getElementById("note-form");
const input = document.getElementById("note-input");
const list = document.getElementById("note-list");
const empty = document.getElementById("empty");

function loadNotes() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
}

function saveNotes(notes) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

function render() {
  const notes = loadNotes();
  list.innerHTML = "";

  notes.forEach((note) => {
    const li = document.createElement("li");

    const text = document.createElement("span");
    text.className = "text";
    text.textContent = note.text; // textContent (không phải innerHTML) để tránh chèn mã độc

    const del = document.createElement("button");
    del.className = "delete";
    del.textContent = "Xoá";
    del.addEventListener("click", () => {
      saveNotes(loadNotes().filter((n) => n.id !== note.id));
      render();
    });

    li.append(text, del);
    list.appendChild(li);
  });

  empty.classList.toggle("hidden", notes.length > 0);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  const notes = loadNotes();
  notes.unshift({ id: Date.now(), text });
  saveNotes(notes);

  input.value = "";
  render();
});

render();
