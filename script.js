const STORAGE_KEYS = {
  markdownNotes: "summerPlanner_markdownNotes",
  codeNotes: "summerPlanner_codeNotes",
  galleryImages: "summerPlanner_galleryImages",
  stats: "summerPlanner_stats"
};

const state = {
  editingMarkdownId: null,
  editingCodeId: null,
  selectedImageData: null,
  timer: {
    interval: null,
    remaining: 25 * 60,
    initial: 25 * 60,
    running: false
  },
  pomodoro: {
    interval: null,
    mode: "focus",
    remaining: 25 * 60,
    running: false,
    completedInCycle: 0
  }
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

function loadData(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch (error) {
    console.error("저장 데이터를 불러오지 못했습니다.", error);
    return fallback;
  }
}

function saveData(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function getStats() {
  return loadData(STORAGE_KEYS.stats, {
    focusSeconds: 0,
    pomodoroCount: 0
  });
}

function setStats(stats) {
  saveData(STORAGE_KEYS.stats, stats);
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDate(dateValue = new Date()) {
  const date = new Date(dateValue);
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function switchSection(sectionId) {
  $$(".section").forEach((section) => section.classList.remove("active-section"));
  $(`#${sectionId}`).classList.add("active-section");

  $$(".nav-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.section === sectionId);
  });

  $("#sidebar").classList.remove("open");
}

function initNavigation() {
  $$(".nav-btn").forEach((button) => {
    button.addEventListener("click", () => switchSection(button.dataset.section));
  });

  $("#menuToggle").addEventListener("click", () => {
    $("#sidebar").classList.toggle("open");
  });
}

function initDate() {
  const today = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  }).format(new Date());
  $("#todayText").textContent = `${today} · 오늘도 시원하게 집중해요 ☀️`;
}

function initTimer() {
  const input = $("#customMinutes");
  const display = $("#timerDisplay");

  function refreshFromInput() {
    const minutes = Math.max(1, Number(input.value) || 25);
    state.timer.initial = minutes * 60;
    state.timer.remaining = state.timer.initial;
    display.textContent = formatTime(state.timer.remaining);
  }

  input.addEventListener("change", () => {
    if (!state.timer.running) refreshFromInput();
  });

  $("#startTimerBtn").addEventListener("click", () => {
    if (state.timer.running) return;

    if (state.timer.remaining <= 0) refreshFromInput();
    state.timer.running = true;

    state.timer.interval = setInterval(() => {
      state.timer.remaining -= 1;
      display.textContent = formatTime(state.timer.remaining);

      if (state.timer.remaining <= 0) {
        clearInterval(state.timer.interval);
        state.timer.running = false;
        const stats = getStats();
        stats.focusSeconds += state.timer.initial;
        setStats(stats);
        refreshDashboard();
        showToast("타이머가 완료되었습니다! 🌊");
      }
    }, 1000);
  });

  $("#pauseTimerBtn").addEventListener("click", () => {
    clearInterval(state.timer.interval);
    state.timer.running = false;
    showToast("타이머를 일시정지했습니다.");
  });

  $("#resetTimerBtn").addEventListener("click", () => {
    clearInterval(state.timer.interval);
    state.timer.running = false;
    refreshFromInput();
    showToast("타이머를 초기화했습니다.");
  });

  refreshFromInput();
}

function initPomodoro() {
  const display = $("#pomodoroDisplay");
  const modeLabel = $("#pomodoroMode");
  const roundText = $("#pomodoroRound");

  function durations() {
    return {
      focus: Math.max(1, Number($("#focusInput").value) || 25) * 60,
      shortBreak: Math.max(1, Number($("#shortBreakInput").value) || 5) * 60,
      longBreak: Math.max(1, Number($("#longBreakInput").value) || 15) * 60
    };
  }

  function modeName(mode) {
    if (mode === "focus") return "집중 시간";
    if (mode === "shortBreak") return "짧은 휴식";
    return "긴 휴식";
  }

  function updatePomodoroDisplay() {
    display.textContent = formatTime(state.pomodoro.remaining);
    modeLabel.textContent = modeName(state.pomodoro.mode);
    roundText.textContent = `완료한 집중: ${state.pomodoro.completedInCycle} / 4`;
  }

  function resetPomodoro() {
    clearInterval(state.pomodoro.interval);
    state.pomodoro.running = false;
    state.pomodoro.mode = "focus";
    state.pomodoro.completedInCycle = 0;
    state.pomodoro.remaining = durations().focus;
    updatePomodoroDisplay();
  }

  function switchMode() {
    const time = durations();

    if (state.pomodoro.mode === "focus") {
      const stats = getStats();
      stats.focusSeconds += time.focus;
      stats.pomodoroCount += 1;
      setStats(stats);

      state.pomodoro.completedInCycle += 1;
      const needsLongBreak = state.pomodoro.completedInCycle >= 4;
      state.pomodoro.mode = needsLongBreak ? "longBreak" : "shortBreak";
      state.pomodoro.remaining = needsLongBreak ? time.longBreak : time.shortBreak;
      if (needsLongBreak) state.pomodoro.completedInCycle = 0;
      refreshDashboard();
      showToast("집중 완료! 휴식 시간입니다. 🏖️");
    } else {
      state.pomodoro.mode = "focus";
      state.pomodoro.remaining = time.focus;
      showToast("휴식 완료! 다시 집중해요. 🌴");
    }

    updatePomodoroDisplay();
  }

  $("#startPomodoroBtn").addEventListener("click", () => {
    if (state.pomodoro.running) return;
    state.pomodoro.running = true;

    state.pomodoro.interval = setInterval(() => {
      state.pomodoro.remaining -= 1;

      if (state.pomodoro.remaining <= 0) {
        switchMode();
      }

      updatePomodoroDisplay();
    }, 1000);
  });

  $("#pausePomodoroBtn").addEventListener("click", () => {
    clearInterval(state.pomodoro.interval);
    state.pomodoro.running = false;
    showToast("포모도로를 일시정지했습니다.");
  });

  $("#resetPomodoroBtn").addEventListener("click", () => {
    resetPomodoro();
    showToast("포모도로를 초기화했습니다.");
  });

  ["#focusInput", "#shortBreakInput", "#longBreakInput"].forEach((selector) => {
    $(selector).addEventListener("change", () => {
      if (!state.pomodoro.running) resetPomodoro();
    });
  });

  resetPomodoro();
}

function markdownToHtml(markdown) {
  const escaped = escapeHtml(markdown);
  const lines = escaped.split("\n");
  let html = "";
  let inList = false;
  let inCodeBlock = false;
  let codeBuffer = [];

  function closeList() {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  }

  lines.forEach((line) => {
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        html += `<pre><code>${codeBuffer.join("\n")}</code></pre>`;
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        closeList();
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      return;
    }

    if (line.startsWith("### ")) {
      closeList();
      html += `<h3>${inlineMarkdown(line.slice(4))}</h3>`;
    } else if (line.startsWith("## ")) {
      closeList();
      html += `<h2>${inlineMarkdown(line.slice(3))}</h2>`;
    } else if (line.startsWith("# ")) {
      closeList();
      html += `<h1>${inlineMarkdown(line.slice(2))}</h1>`;
    } else if (line.startsWith("- ")) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${inlineMarkdown(line.slice(2))}</li>`;
    } else if (line.trim() === "") {
      closeList();
      html += "<br>";
    } else {
      closeList();
      html += `<p>${inlineMarkdown(line)}</p>`;
    }
  });

  closeList();
  return html;
}

function inlineMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function initMarkdownNotes() {
  const titleInput = $("#markdownTitle");
  const contentInput = $("#markdownContent");
  const preview = $("#markdownPreview");
  const searchInput = $("#markdownSearch");

  function updatePreview() {
    preview.innerHTML = contentInput.value.trim()
      ? markdownToHtml(contentInput.value)
      : "미리보기가 여기에 표시됩니다.";
  }

  contentInput.addEventListener("input", updatePreview);
  searchInput.addEventListener("input", renderMarkdownNotes);

  $("#saveMarkdownBtn").addEventListener("click", () => {
    const title = titleInput.value.trim();
    const content = contentInput.value.trim();

    if (!title || !content) {
      showToast("노트 제목과 내용을 입력하세요.");
      return;
    }

    const notes = loadData(STORAGE_KEYS.markdownNotes, []);
    const now = new Date().toISOString();

    if (state.editingMarkdownId) {
      const index = notes.findIndex((note) => note.id === state.editingMarkdownId);
      if (index >= 0) {
        notes[index] = { ...notes[index], title, content, updatedAt: now };
      }
      state.editingMarkdownId = null;
    } else {
      notes.unshift({ id: createId("note"), title, content, createdAt: now, updatedAt: now });
    }

    saveData(STORAGE_KEYS.markdownNotes, notes);
    clearMarkdownForm();
    renderMarkdownNotes();
    refreshDashboard();
    showToast("마크다운 노트를 저장했습니다. 📝");
  });

  $("#clearMarkdownBtn").addEventListener("click", clearMarkdownForm);

  function clearMarkdownForm() {
    titleInput.value = "";
    contentInput.value = "";
    state.editingMarkdownId = null;
    updatePreview();
  }

  window.editMarkdownNote = function editMarkdownNote(id) {
    const note = loadData(STORAGE_KEYS.markdownNotes, []).find((item) => item.id === id);
    if (!note) return;
    titleInput.value = note.title;
    contentInput.value = note.content;
    state.editingMarkdownId = id;
    updatePreview();
    switchSection("markdown");
    titleInput.focus();
  };

  window.deleteMarkdownNote = function deleteMarkdownNote(id) {
    const notes = loadData(STORAGE_KEYS.markdownNotes, []).filter((note) => note.id !== id);
    saveData(STORAGE_KEYS.markdownNotes, notes);
    renderMarkdownNotes();
    refreshDashboard();
    showToast("노트를 삭제했습니다.");
  };

  updatePreview();
  renderMarkdownNotes();
}

function renderMarkdownNotes() {
  const list = $("#markdownList");
  const keyword = $("#markdownSearch")?.value.trim().toLowerCase() || "";
  const notes = loadData(STORAGE_KEYS.markdownNotes, [])
    .filter((note) => `${note.title} ${note.content}`.toLowerCase().includes(keyword));

  if (notes.length === 0) {
    list.innerHTML = `<div class="empty-box">저장된 노트가 없습니다.</div>`;
    return;
  }

  list.innerHTML = notes.map((note) => `
    <article class="item-card">
      <header>
        <div>
          <h4>${escapeHtml(note.title)}</h4>
          <p class="meta">수정: ${formatDate(note.updatedAt)}</p>
        </div>
      </header>
      <p>${escapeHtml(note.content.slice(0, 140))}${note.content.length > 140 ? "..." : ""}</p>
      <div class="item-actions">
        <button class="small-btn" onclick="editMarkdownNote('${note.id}')">수정</button>
        <button class="danger-btn" onclick="deleteMarkdownNote('${note.id}')">삭제</button>
      </div>
    </article>
  `).join("");
}

function initCodeNotes() {
  const titleInput = $("#codeTitle");
  const languageInput = $("#codeLanguage");
  const contentInput = $("#codeContent");
  const searchInput = $("#codeSearch");

  searchInput.addEventListener("input", renderCodeNotes);

  $("#saveCodeBtn").addEventListener("click", () => {
    const title = titleInput.value.trim();
    const language = languageInput.value;
    const code = contentInput.value.trim();

    if (!title || !code) {
      showToast("코드 제목과 내용을 입력하세요.");
      return;
    }

    const notes = loadData(STORAGE_KEYS.codeNotes, []);
    const now = new Date().toISOString();

    if (state.editingCodeId) {
      const index = notes.findIndex((note) => note.id === state.editingCodeId);
      if (index >= 0) {
        notes[index] = { ...notes[index], title, language, code, updatedAt: now };
      }
      state.editingCodeId = null;
    } else {
      notes.unshift({ id: createId("code"), title, language, code, createdAt: now, updatedAt: now });
    }

    saveData(STORAGE_KEYS.codeNotes, notes);
    clearCodeForm();
    renderCodeNotes();
    refreshDashboard();
    showToast("코드 노트를 저장했습니다. 💻");
  });

  $("#clearCodeBtn").addEventListener("click", clearCodeForm);

  function clearCodeForm() {
    titleInput.value = "";
    languageInput.value = "HTML";
    contentInput.value = "";
    state.editingCodeId = null;
  }

  window.editCodeNote = function editCodeNote(id) {
    const note = loadData(STORAGE_KEYS.codeNotes, []).find((item) => item.id === id);
    if (!note) return;
    titleInput.value = note.title;
    languageInput.value = note.language;
    contentInput.value = note.code;
    state.editingCodeId = id;
    switchSection("code");
    titleInput.focus();
  };

  window.deleteCodeNote = function deleteCodeNote(id) {
    const notes = loadData(STORAGE_KEYS.codeNotes, []).filter((note) => note.id !== id);
    saveData(STORAGE_KEYS.codeNotes, notes);
    renderCodeNotes();
    refreshDashboard();
    showToast("코드 노트를 삭제했습니다.");
  };

  window.copyCodeNote = async function copyCodeNote(id) {
    const note = loadData(STORAGE_KEYS.codeNotes, []).find((item) => item.id === id);
    if (!note) return;
    try {
      await navigator.clipboard.writeText(note.code);
      showToast("코드를 클립보드에 복사했습니다.");
    } catch (error) {
      showToast("복사에 실패했습니다. 브라우저 권한을 확인하세요.");
    }
  };

  renderCodeNotes();
}

function renderCodeNotes() {
  const list = $("#codeList");
  const keyword = $("#codeSearch")?.value.trim().toLowerCase() || "";
  const notes = loadData(STORAGE_KEYS.codeNotes, [])
    .filter((note) => `${note.title} ${note.language} ${note.code}`.toLowerCase().includes(keyword));

  if (notes.length === 0) {
    list.innerHTML = `<div class="empty-box">저장된 코드 노트가 없습니다.</div>`;
    return;
  }

  list.innerHTML = notes.map((note) => `
    <article class="item-card">
      <header>
        <div>
          <h4>${escapeHtml(note.title)}</h4>
          <p class="meta">${escapeHtml(note.language)} · 수정: ${formatDate(note.updatedAt)}</p>
        </div>
      </header>
      <pre class="code-block"><code>${escapeHtml(note.code)}</code></pre>
      <div class="item-actions">
        <button class="small-btn" onclick="copyCodeNote('${note.id}')">복사</button>
        <button class="small-btn" onclick="editCodeNote('${note.id}')">수정</button>
        <button class="danger-btn" onclick="deleteCodeNote('${note.id}')">삭제</button>
      </div>
    </article>
  `).join("");
}

function initGallery() {
  const imageInput = $("#imageInput");
  const previewWrap = $("#imagePreviewWrap");
  const preview = $("#imagePreview");

  imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showToast("이미지 파일만 첨부할 수 있습니다.");
      imageInput.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      state.selectedImageData = reader.result;
      preview.src = state.selectedImageData;
      previewWrap.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  });

  $("#saveImageBtn").addEventListener("click", () => {
    const title = $("#imageTitle").value.trim();
    const description = $("#imageDescription").value.trim();

    if (!title || !state.selectedImageData) {
      showToast("이미지 제목과 파일을 선택하세요.");
      return;
    }

    const images = loadData(STORAGE_KEYS.galleryImages, []);
    images.unshift({
      id: createId("img"),
      title,
      description,
      imageData: state.selectedImageData,
      createdAt: new Date().toISOString()
    });

    try {
      saveData(STORAGE_KEYS.galleryImages, images);
    } catch (error) {
      showToast("이미지 저장 공간이 부족할 수 있습니다. 작은 이미지를 사용하세요.");
      return;
    }

    clearImageForm();
    renderGallery();
    refreshDashboard();
    showToast("이미지를 갤러리에 추가했습니다. 🖼");
  });

  $("#clearImageBtn").addEventListener("click", clearImageForm);

  function clearImageForm() {
    $("#imageTitle").value = "";
    $("#imageDescription").value = "";
    imageInput.value = "";
    state.selectedImageData = null;
    preview.src = "";
    previewWrap.classList.add("hidden");
  }

  window.deleteGalleryImage = function deleteGalleryImage(id) {
    const images = loadData(STORAGE_KEYS.galleryImages, []).filter((image) => image.id !== id);
    saveData(STORAGE_KEYS.galleryImages, images);
    renderGallery();
    refreshDashboard();
    showToast("이미지를 삭제했습니다.");
  };

  window.openGalleryImage = function openGalleryImage(id) {
    const image = loadData(STORAGE_KEYS.galleryImages, []).find((item) => item.id === id);
    if (!image) return;
    $("#modalImage").src = image.imageData;
    $("#modalTitle").textContent = image.title;
    $("#modalDescription").textContent = image.description || "설명이 없습니다.";
    $("#imageModal").classList.remove("hidden");
  };

  $("#closeModalBtn").addEventListener("click", closeImageModal);
  $("#imageModal").addEventListener("click", (event) => {
    if (event.target.id === "imageModal") closeImageModal();
  });

  function closeImageModal() {
    $("#imageModal").classList.add("hidden");
  }

  renderGallery();
}

function renderGallery() {
  const grid = $("#galleryGrid");
  const images = loadData(STORAGE_KEYS.galleryImages, []);

  if (images.length === 0) {
    grid.innerHTML = `<div class="empty-box">저장된 이미지가 없습니다.</div>`;
    return;
  }

  grid.innerHTML = images.map((image) => `
    <article class="gallery-card">
      <img src="${image.imageData}" alt="${escapeHtml(image.title)}" onclick="openGalleryImage('${image.id}')" />
      <div class="gallery-body">
        <h4>${escapeHtml(image.title)}</h4>
        <p class="meta">${formatDate(image.createdAt)}</p>
        <p>${escapeHtml(image.description || "설명이 없습니다.")}</p>
        <div class="item-actions">
          <button class="danger-btn" onclick="deleteGalleryImage('${image.id}')">삭제</button>
        </div>
      </div>
    </article>
  `).join("");
}

function refreshDashboard() {
  const markdownNotes = loadData(STORAGE_KEYS.markdownNotes, []);
  const codeNotes = loadData(STORAGE_KEYS.codeNotes, []);
  const galleryImages = loadData(STORAGE_KEYS.galleryImages, []);
  const stats = getStats();

  $("#focusMinutesStat").textContent = `${Math.floor(stats.focusSeconds / 60)}분`;
  $("#pomodoroStat").textContent = `${stats.pomodoroCount}회`;
  $("#noteStat").textContent = `${markdownNotes.length}개`;
  $("#codeStat").textContent = `${codeNotes.length}개`;

  const recentItems = [
    ...markdownNotes.map((item) => ({ type: "📝 노트", title: item.title, date: item.updatedAt })),
    ...codeNotes.map((item) => ({ type: "💻 코드", title: item.title, date: item.updatedAt })),
    ...galleryImages.map((item) => ({ type: "🖼 이미지", title: item.title, date: item.createdAt }))
  ]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);

  const recentList = $("#recentList");
  if (recentItems.length === 0) {
    recentList.className = "recent-list empty-box";
    recentList.textContent = "아직 저장된 자료가 없습니다.";
    return;
  }

  recentList.className = "recent-list";
  recentList.innerHTML = recentItems.map((item) => `
    <div class="recent-row">
      <strong>${item.type} · ${escapeHtml(item.title)}</strong>
      <span class="meta">${formatDate(item.date)}</span>
    </div>
  `).join("");
}

function initApp() {
  initDate();
  initNavigation();
  initTimer();
  initPomodoro();
  initMarkdownNotes();
  initCodeNotes();
  initGallery();
  refreshDashboard();
}

document.addEventListener("DOMContentLoaded", initApp);
