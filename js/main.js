// js/main.js
// 전체 교체본: 여러 위젯 동시 표시, pointer-based draggable, overlap-avoid placement,
// D-day, todo, 25-min timer, music/CD, deco toggle

document.addEventListener("DOMContentLoaded", () => {
  console.log("[main.js] loaded");

  let zCounter = 1000; // 큰 숫자로 시작해서 충분히 올릴 수 있게

  // 안전한 audio 선택 (playerWidget 내부 우선)
  function getAudioElement() {
    const inPlayer = document.querySelector("#playerWidget audio");
    if (inPlayer) return inPlayer;
    const audios = Array.from(document.querySelectorAll("audio"));
    for (const a of audios) if (a.src) return a;
    return document.getElementById("bgm");
  }

  /* ---------------------------
   * UTIL: 겹침 검사 / 안전 배치
   * ------------------------ */
  function rectFromEl(el) {
    const r = el.getBoundingClientRect();
    return { left: r.left + window.scrollX, top: r.top + window.scrollY, right: r.right + window.scrollX, bottom: r.bottom + window.scrollY, width: r.width, height: r.height };
  }

  function isOverlap(r1, r2) {
    return !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
  }

  // place widget so it doesn't overlap visible widgets; shift diagonally if necessary
  function placeWithoutOverlap(widget, preferredLeft = null, preferredTop = null) {
    const deskRect = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight };
    const visible = Array.from(document.querySelectorAll(".widget.active")).filter(w => w !== widget);

    // compute desired start position
    let left = preferredLeft;
    let top = preferredTop;
    if (left === null || top === null) {
      // try to use inline style left/top; else fallback to center-ish
      const cs = window.getComputedStyle(widget);
      const l = parseFloat(cs.left);
      const t = parseFloat(cs.top);
      if (!isNaN(l) && !isNaN(t)) {
        left = l;
        top = t;
      } else {
        left = Math.round(deskRect.width * 0.1 + Math.random() * 40);
        top = Math.round(deskRect.height * 0.1 + Math.random() * 40);
      }
    }

    // ensure widget size known (temporarily set display block if hidden)
    const prevDisplay = widget.style.display;
    if (getComputedStyle(widget).display === "none") widget.style.display = "block";

    const rectBase = { left, top, width: widget.offsetWidth, height: widget.offsetHeight };
    let trial = { left: rectBase.left, top: rectBase.top, right: rectBase.left + rectBase.width, bottom: rectBase.top + rectBase.height };

    const STEP = 24; // shift step to avoid overlap
    let attempts = 0;
    while (attempts < 40) {
      let conflict = false;
      for (const other of visible) {
        const otherRect = rectFromEl(other);
        const trialRect = { left: trial.left, top: trial.top, right: trial.right, bottom: trial.bottom };
        if (isOverlap(trialRect, otherRect)) {
          conflict = true;
          break;
        }
      }
      // if fits within viewport and no conflict -> place it
      const inViewport = (trial.left >= 0 && trial.top >= 0 && trial.right <= deskRect.right && trial.bottom <= deskRect.bottom);
      if (!conflict && inViewport) break;

      // otherwise shift: try diagonal down-right, if out of bounds wrap around to top-left area
      trial.left += STEP;
      trial.top += STEP;
      trial.right = trial.left + rectBase.width;
      trial.bottom = trial.top + rectBase.height;

      // if out of viewport horizontally, reset left and shift top
      if (trial.right > deskRect.right) {
        trial.left = Math.max(8, Math.round(deskRect.width * 0.05));
      }
      if (trial.bottom > deskRect.bottom) {
        trial.top = Math.max(8, Math.round(deskRect.height * 0.05));
      }

      attempts++;
    }

    // commit position
    widget.style.left = Math.max(8, Math.round(trial.left)) + "px";
    widget.style.top  = Math.max(8, Math.round(trial.top)) + "px";

    // restore display override
    widget.style.display = prevDisplay || "";
  }

  /* ---------------------------
   * DRAGGABLE (pointer events)
   * ------------------------ */
  function initDraggables() {
    const draggables = document.querySelectorAll(".draggable");
    draggables.forEach(makeDraggable);
    console.log("[main.js] draggables initialized:", draggables.length);
  }

  function makeDraggable(widget) {
    const handle = widget.querySelector(".drag-handle") || widget;
    if (!handle) return;

    handle.tabIndex = handle.tabIndex >= 0 ? handle.tabIndex : 0;
    handle.style.touchAction = "none";

    let dragging = false;
    let pointerId = null;
    let startX = 0, startY = 0;
    let origLeft = 0, origTop = 0;

    function computeOrig() {
      const cs = window.getComputedStyle(widget);
      const left = parseFloat(cs.left);
      const top = parseFloat(cs.top);
      if (!isNaN(left) && !isNaN(top)) {
        origLeft = left;
        origTop = top;
      } else {
        const r = widget.getBoundingClientRect();
        origLeft = r.left + window.scrollX;
        origTop  = r.top + window.scrollY;
      }
    }

    const onPointerDown = (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // if clicking a control inside handle, don't start drag
      if (e.target.closest("button, input, a, textarea")) return;

      e.preventDefault();
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      pointerId = e.pointerId;
      dragging = true;

      // bring to front immediately
      zCounter++;
      widget.style.zIndex = zCounter;
      widget.classList.add("dragging");

      startX = e.clientX;
      startY = e.clientY;
      computeOrig();

      // ensure widget visible and not display:none
      if (getComputedStyle(widget).display === "none") widget.style.display = "block";

      widget.style.willChange = "left, top";
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      widget.style.left = Math.round(origLeft + dx) + "px";
      widget.style.top  = Math.round(origTop + dy) + "px";
    };

    const endDrag = (e) => {
      if (!dragging) return;
      // if pointerId present, ensure same pointer
      if (pointerId !== null && e && e.pointerId !== undefined && e.pointerId !== pointerId) return;

      dragging = false;
      try { handle.releasePointerCapture(pointerId); } catch (err) {}
      pointerId = null;
      widget.classList.remove("dragging");
      widget.style.willChange = "";
    };

    handle.addEventListener("pointerdown", onPointerDown, { passive: false });
    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);
  }

  /* ---------------------------
   * TABS (allow multiple widgets open)
   * ------------------------ */
  function initTabs() {
    const tabs = document.querySelectorAll(".tab-area");
    const allWidgets = document.querySelectorAll(".widget");

    tabs.forEach(tab => {
      tab.addEventListener("click", (e) => {
        const id = tab.dataset.target;
        const target = document.getElementById(id);
        if (!target) return;

        // toggle only this widget - keep others as they are
        const willOpen = !target.classList.contains("active");
        if (willOpen) {
          target.classList.add("active");
          tab.classList.add("active");

          // place without overlap relative to current widgets
          placeWithoutOverlap(target);

          // bring to front
          zCounter++;
          target.style.zIndex = zCounter;
        } else {
          // close widget (hide)
          target.classList.remove("active");
          tab.classList.remove("active");
        }
      });
    });

    // click outside closes none (we want multiple open), so don't auto-close here.
    // but keep a document click that removes 'active' from tab visual if its widget is closed elsewhere
    document.addEventListener("click", (e) => {
      // ensure tab active class matches widget active state
      tabs.forEach(tab => {
        const id = tab.dataset.target;
        const w = document.getElementById(id);
        if (!w) return;
        if (!w.classList.contains("active")) tab.classList.remove("active");
      });
    });
  }

  /* ---------------------------
   * D-DAY
   * ------------------------ */
  function initDday() {
    const ddate = document.getElementById("ddate");
    const ddayDisplay = document.getElementById("ddayDisplay");
    if (!ddate || !ddayDisplay) return;
    const DDAY_KEY = "study_dday";

    function updateDday(val) {
      if (!val) {
        ddayDisplay.textContent = "No date set";
        return;
      }
      const target = new Date(val + "T00:00:00");
      const now = new Date();
      const nowMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const diff = Math.ceil((target - nowMid) / (1000*60*60*24));
      if (diff > 0) ddayDisplay.textContent = `D-${diff}`;
      else if (diff === 0) ddayDisplay.textContent = "D-Day";
      else ddayDisplay.textContent = `D+${Math.abs(diff)}`;
    }

    const saved = localStorage.getItem(DDAY_KEY);
    if (saved) {
      ddate.value = saved;
      updateDday(saved);
    } else updateDday(null);

    ddate.addEventListener("change", (e) => {
      const val = e.target.value;
      localStorage.setItem(DDAY_KEY, val);
      updateDday(val);
    });
  }

  /* ---------------------------
   * TODO LIST
   * ------------------------ */
  function initTodo() {
    const todoForm = document.getElementById("todoForm");
    const todoInput = document.getElementById("todoInput");
    const todoList = document.getElementById("todoList");
    if (!todoForm || !todoInput || !todoList) return;
    const TODO_KEY = "study_todo";
    let todos = JSON.parse(localStorage.getItem(TODO_KEY) || "[]");

    function escapeHtml(str) {
      return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function render() {
      todoList.innerHTML = "";
      todos.forEach((t, i) => {
        const li = document.createElement("li");
        li.innerHTML = `<span>${escapeHtml(t)}</span><button aria-label="delete" data-i="${i}">✕</button>`;
        todoList.appendChild(li);
      });
    }

    render();

    todoForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = todoInput.value.trim();
      if (!v) return;
      todos.push(v);
      todoInput.value = "";
      localStorage.setItem(TODO_KEY, JSON.stringify(todos));
      render();
    });

    todoList.addEventListener("click", (e) => {
      if (!e.target.matches("button")) return;
      const i = Number(e.target.dataset.i);
      if (!Number.isFinite(i)) return;
      todos.splice(i, 1);
      localStorage.setItem(TODO_KEY, JSON.stringify(todos));
      render();
    });
  }

  /* ---------------------------
   * TIMER
   * ------------------------ */
  function initTimer() {
    const timerDisplay = document.getElementById("timerDisplay");
    const startBtn = document.getElementById("startTimer");
    const stopBtn = document.getElementById("stopTimer");
    const resetBtn = document.getElementById("resetTimer");
    if (!timerDisplay || !startBtn || !stopBtn || !resetBtn) return;

    const totalSeconds = 25 * 60;
    let remaining = totalSeconds;
    let timerId = null;

    function formatTime(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    function updateDisplay() { timerDisplay.textContent = formatTime(remaining); }
    updateDisplay();

    startBtn.addEventListener("click", () => {
      if (timerId) return;
      timerId = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
          remaining = 0;
          clearInterval(timerId);
          timerId = null;
        }
        updateDisplay();
      }, 1000);
    });

    stopBtn.addEventListener("click", () => {
      if (!timerId) return;
      clearInterval(timerId);
      timerId = null;
    });

    resetBtn.addEventListener("click", () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      remaining = totalSeconds;
      updateDisplay();
    });
  }

  /* ---------------------------
   * MUSIC + CD
   * ------------------------ */
  function initMusic() {
    const bgm = getAudioElement();
    const playBtn = document.getElementById("playBtn");
    const cd = document.getElementById("cd");
    if (!bgm || !playBtn || !cd) {
      console.warn("[main.js] music: missing elements", { bgm, playBtn, cd });
      return;
    }

    let isPlaying = !bgm.paused && !bgm.ended;
    let spinSpeed = 0;
    let spinAngle = 0;
    let spinReq = null;

    function spinLoop() {
      if (spinReq) cancelAnimationFrame(spinReq);
      const step = () => {
        if (isPlaying) {
          spinSpeed = Math.max(spinSpeed, 8);
          cd.style.transition = "none";
        } else {
          spinSpeed *= 0.94;
          cd.style.transition = "transform 2s ease-out";
        }
        spinAngle += spinSpeed;
        cd.style.transform = `rotate(${spinAngle}deg)`;
        if (spinSpeed > 0.05 || isPlaying) {
          spinReq = requestAnimationFrame(step);
        } else {
          spinReq = null;
        }
      };
      step();
    }

    playBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        if (bgm.paused) await bgm.play();
        else bgm.pause();
      } catch (err) {
        console.warn("[main.js] audio play failed:", err);
      }
    });

    bgm.addEventListener("play", () => { isPlaying = true; spinSpeed = 8; spinLoop(); playBtn.classList.add("pulled"); });
    bgm.addEventListener("pause", () => { isPlaying = false; spinLoop(); playBtn.classList.remove("pulled"); });
    bgm.addEventListener("ended", () => { isPlaying = false; spinLoop(); playBtn.classList.remove("pulled"); });

    if (!bgm.paused) { isPlaying = true; spinSpeed = 8; spinLoop(); playBtn.classList.add("pulled"); }
  }

  /* ---------------------------
   * DECO
   * ------------------------ */
  function initDeco() {
    const decoToggle = document.getElementById("decoToggle");
    const bgOn = document.getElementById("bg-on");
    const bgOff = document.getElementById("bg-off");
    if (!decoToggle || !bgOn || !bgOff) return;

    let decoOn = bgOn.classList.contains("active");

    function updateBg() {
      if (decoOn) { bgOn.classList.add("active"); bgOff.classList.remove("active"); }
      else { bgOff.classList.add("active"); bgOn.classList.remove("active"); }
    }

    updateBg();
    decoToggle.addEventListener("click", () => { decoOn = !decoOn; updateBg(); });
  }

  // initialize everything
  initDraggables();
  initTabs();
  initDday();
  initTodo();
  initTimer();
  initMusic();
  initDeco();

  console.log("[main.js] initialized");
});

