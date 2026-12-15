const $ = id => document.getElementById(id);
const key = "margen-notas-v1";
const folders = { Personal: "personal", Trabajo: "trabajo", Ideas: "ideas" };

const sample = [
  ["Plan de la semana", "Tres prioridades y un poco de aire.", "Personal", 17, true],
  ["Ideas para el estudio", "Referencias, materiales y bocetos.", "Ideas", 16, false],
  ["Reunión de proyecto", "Acuerdos y próximos pasos del equipo.", "Trabajo", 16, true],
  ["Lecturas pendientes", "Ensayos, novelas y un par de revistas.", "Personal", 14, false],
  ["Borrador del boletín", "Notas sueltas para la próxima edición.", "Trabajo", 12, false],
  ["Paseos por la ciudad", "Lugares que quiero visitar sin prisa.", "Ideas", 10, false]
];

const firstBody = `
  <p class="intro">Tres prioridades y un poco de aire.</p>
  <hr>
  <h2>Lo importante</h2>
  <p class="task"><input type="checkbox" checked aria-label="Completar tarea">Reservar tiempo para avanzar en el proyecto.</p>
  <p class="task"><input type="checkbox" aria-label="Completar tarea">Revisar el borrador del boletín.</p>
  <p class="task"><input type="checkbox" aria-label="Completar tarea">Preparar la reunión del jueves.</p>
  <h2>Ideas sueltas</h2>
  <p>Dejar el viernes por la tarde libre para repasar la semana y elegir una primera tarea para el lunes.</p>
  <p class="callout">Recordatorio: no todo tiene que quedar resuelto esta semana.</p>`;

const seed = sample.map(([title, preview, folder, day, favorite], i) => ({
  id: `nota-${i + 1}`,
  title, folder, favorite, archived: false,
  body: i === 0 ? firstBody : `<p>${preview}</p>`,
  created: new Date(2024, 5, day, 9, 42 - i).toISOString(),
  updated: new Date(2024, 5, day, 9, 42 - i).toISOString()
}));

let notes = seed;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(stored)) notes = stored;
} catch {
  // Si el almacenamiento no está disponible, se muestran las notas de ejemplo.
}

let view = "all";
let selected = notes.find(note => !note.archived)?.id;
let caret = null;
let saved = true;

const dateFormat = new Intl.DateTimeFormat("es", {
  weekday: "long", day: "numeric", month: "long"
});
const shortDate = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" });
const clock = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" });

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Conserva solo los elementos de formato que usa el editor.
function safeContent(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const allowed = new Set(["P", "DIV", "BR", "H2", "HR", "B", "STRONG",
    "I", "EM", "UL", "OL", "LI", "INPUT"]);
  const classes = new Set(["intro", "task", "callout"]);

  function clean(node) {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
    if (["SCRIPT", "STYLE", "TEMPLATE"].includes(node.tagName)) {
      return document.createDocumentFragment();
    }
    const result = allowed.has(node.tagName)
      ? document.createElement(node.tagName.toLowerCase())
      : document.createDocumentFragment();

    if (node.tagName === "INPUT") {
      if (node.getAttribute("type") !== "checkbox") return document.createDocumentFragment();
      result.type = "checkbox";
      result.toggleAttribute("checked", node.hasAttribute("checked"));
      result.setAttribute("aria-label", "Completar tarea");
    } else {
      if (result.nodeType === Node.ELEMENT_NODE && classes.has(node.className)) {
        result.className = node.className;
      }
      for (const child of node.childNodes) result.append(clean(child));
    }
    return result;
  }

  const result = document.createDocumentFragment();
  for (const child of template.content.childNodes) result.append(clean(child));
  return result;
}

const current = () => notes.find(note => note.id === selected);
const titleOf = note => note.title.trim() || "Sin título";
const normalize = value => value.toLocaleLowerCase("es")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "");

function noteText(note) {
  const holder = element("div");
  holder.append(safeContent(note.body));
  return [...holder.childNodes].map(node => node.textContent).join(" ").trim();
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(notes));
    saved = true;
  } catch {
    saved = false;
  }
}

function visibleNotes() {
  const query = normalize($("search").value.trim());
  return notes.filter(note => {
    if (view === "archived" ? !note.archived : note.archived) return false;
    if (view === "favorites" && !note.favorite) return false;
    if (view in folders && note.folder !== view) return false;
    return !query || normalize(`${titleOf(note)} ${noteText(note)}`).includes(query);
  }).sort((a, b) => {
    if ($("sort").value === "title") return titleOf(a).localeCompare(titleOf(b), "es");
    const order = $("sort").value === "oldest" ? 1 : -1;
    return order * a.updated.localeCompare(b.updated);
  });
}

function renderList() {
  const items = visibleNotes();
  $("library-title").textContent = ({
    all: "Todas las notas", favorites: "Favoritas", archived: "Archivadas"
  })[view] ?? view;

  $("list-count").textContent = `${items.length} ${items.length === 1 ? "nota" : "notas"}`;
  $("all-count").textContent = notes.filter(note => !note.archived).length;
  $("favorite-count").textContent = notes.filter(note => !note.archived && note.favorite).length;

  for (const button of $("navigation").querySelectorAll("[data-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  }

  const cards = items.map(note => {
    const card = element("button", "note-card");
    card.type = "button";
    card.dataset.id = note.id;
    card.setAttribute("aria-current", String(note.id === selected));

    const heading = element("strong", "card-title", titleOf(note));
    if (note.favorite) {
      const star = element("span", "", "☆");
      star.setAttribute("aria-label", "Favorita");
      heading.append(star);
    }
    const text = noteText(note);
    const preview = element("span", "card-preview",
      text.length > 65 ? `${text.slice(0, 65)}…` : text || "Nota vacía");
    const meta = element("span", "card-meta");
    const time = element("time", "", shortDate.format(new Date(note.updated)));
    time.dateTime = note.updated;
    meta.append(element("i", `dot ${folders[note.folder] ?? "personal"}`),
      element("span", "", note.folder), time);
    card.append(heading, preview, meta);
    card.addEventListener("click", () => {
      selected = note.id;
      renderEditor();
      renderList();
      [...$("note-list").children].find(item => item.dataset.id === selected)?.focus();
    });
    return card;
  });

  $("note-list").replaceChildren(...(cards.length
    ? cards
    : [element("p", "empty", "No hay notas en esta vista.")]));
}

function updateEditorLabels() {
  const note = current();
  if (!note) return;
  $("breadcrumb").textContent = `${note.folder} › ${titleOf(note)}`;
  $("status").textContent = saved ? "✓ Guardado" : "No se pudo guardar";
  $("favorite").textContent = note.favorite ? "★" : "☆";
  $("favorite").setAttribute("aria-pressed", String(note.favorite));
  $("favorite").setAttribute("aria-label",
    note.favorite ? "Quitar de favoritas" : "Marcar como favorita");
  $("archive").textContent = note.archived ? "Restaurar" : "Archivar";

  const words = `${note.title} ${noteText(note)}`.match(
    /[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu
  )?.length ?? 0;
  $("word-count").textContent = `${words} ${words === 1 ? "palabra" : "palabras"}`;
  const updated = new Date(note.updated);
  $("edited").textContent = `Editado el ${shortDate.format(updated)} a las ${clock.format(updated)}`;
}

function renderEditor() {
  const note = current();
  caret = null;
  $("editor").hidden = !note;
  $("empty-editor").hidden = Boolean(note);
  if (!note) return;

  $("title").value = note.title;
  $("folder").value = note.folder;
  $("date").dateTime = note.created;
  $("date").textContent = dateFormat.format(new Date(note.created));
  $("body").replaceChildren(safeContent(note.body));
  updateEditorLabels();
}

function persistEdits() {
  const note = current();
  if (!note) return;
  const content = element("div");
  content.append(safeContent($("body").innerHTML));
  note.title = $("title").value;
  note.folder = $("folder").value;
  note.body = content.innerHTML;
  note.updated = new Date().toISOString();
  save();
  updateEditorLabels();
  renderList();
}

function syncView() {
  const items = visibleNotes();
  if (!items.some(note => note.id === selected)) {
    selected = items[0]?.id;
    renderEditor();
  }
  renderList();
}

$("navigation").addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (button) {
    view = button.dataset.view;
    syncView();
  }
});
$("search").addEventListener("input", syncView);
$("sort").addEventListener("change", renderList);

$("new-note").addEventListener("click", () => {
  const now = new Date().toISOString();
  const folder = view in folders ? view : "Personal";
  selected = globalThis.crypto?.randomUUID?.() ?? `nota-${Date.now()}`;
  notes.unshift({
    id: selected, title: "", body: "", folder, favorite: false,
    archived: false, created: now, updated: now
  });
  $("search").value = "";
  if (!(view in folders)) view = "all";
  save();
  renderEditor();
  renderList();
  $("title").focus();
});

$("favorite").addEventListener("click", () => {
  const note = current();
  if (!note) return;
  note.favorite = !note.favorite;
  save();
  updateEditorLabels();
  syncView();
});

$("archive").addEventListener("click", () => {
  const note = current();
  if (!note) return;
  note.archived = !note.archived;
  save();
  syncView();
});

$("title").addEventListener("input", persistEdits);
$("folder").addEventListener("change", () => {
  persistEdits();
  syncView();
});
$("body").addEventListener("input", persistEdits);
$("body").addEventListener("change", event => {
  if (event.target.matches('input[type="checkbox"]')) {
    event.target.toggleAttribute("checked", event.target.checked);
    persistEdits();
  }
});

// Guarda la selección al pasar del texto a la barra de formato.
document.addEventListener("selectionchange", () => {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if ($("body").contains(range.commonAncestorContainer)) caret = range.cloneRange();
});

function restoreCaret() {
  $("body").focus();
  const selection = window.getSelection();
  if (!selection) return;
  const range = caret && $("body").contains(caret.commonAncestorContainer)
    ? caret : document.createRange();
  if (range !== caret) {
    range.selectNodeContents($("body"));
    range.collapse(false);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

const toolbar = document.querySelector(".toolbar");
toolbar.addEventListener("mousedown", event => {
  if (event.target.closest("button")) event.preventDefault();
});
toolbar.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || !current()) return;
  restoreCaret();

  if (button.id === "add-task") {
    document.execCommand("insertHTML", false,
      '<p class="task"><input type="checkbox" aria-label="Completar tarea">Nueva tarea</p>');
  } else if (button.dataset.command) {
    document.execCommand(button.dataset.command, false, button.dataset.value ?? null);
  }
  persistEdits();
});

// Pega texto plano para no introducir estilos ni elementos externos.
$("body").addEventListener("paste", event => {
  event.preventDefault();
  document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
  persistEdits();
});
$("body").addEventListener("drop", event => event.preventDefault());

renderEditor();
renderList();
