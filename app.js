
"use strict";

// BLOOM 2.0 — Game Engine

const $ = id => document.getElementById(id);

const KEY = "bloom_originals_v1";

const names = [
  "Altın Yolculuk",
  "Gizemli Ufuklar",
  "Saklı Güzellikler",
  "Sonsuz Keşif",
  "Büyük Final"
];

const romans = ["I", "II", "III", "IV", "V"];

const artNames = {
  1: "Tavus Kuşu",
  2: "Gece Yarısı Garajı",
  3: "Antika Kütüphane"
};

let state = {
  points: 500,
  unlocked: 1,
  completed: [],
  puzzles: {}
};

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) state = {...state, ...saved};
} catch (e) {}

let map = Math.min(5, Math.ceil(state.unlocked / 50));
let level = 1;
let size = 3;
let order = [];
let tiles = [];
let selected = null;
let finished = false;
let ready = false;
let source = "";
let session = 0;
let previewTimer = null;
let dragging = false;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {}

  $("points").textContent = state.points;
  $("game-points").textContent = state.points;
}

function number(n) {
  return String(n).padStart(2, "0");
}

function imagePath(n) {
  return "level-" + String(n).padStart(3, "0") + ".jpg";
}

function artName(n) {
  return artNames[n] || "Sanat Eseri " + number(n);
}

function isBoss(n) {
  return n % 10 === 0;
}

function isFinal(n) {
  return n % 50 === 0;
}

function gridSize(n) {
  if (isBoss(n)) {
    if (n <= 50) return 8;
    if (n <= 150) return 9;
    return 10;
  }

  if (n <= 2) return 3;
  if (n <= 5) return 4;
  if (n <= 7) return 5;
  if (n <= 20) return 6;
  if (n <= 50) return 7;
  if (n <= 60) return 6;
  if (n <= 110) return 7;
  if (n <= 160) return 8;
  return 9;
}

function reward(n) {
  if (isBoss(n)) {
    const rewards = [250, 350, 450, 600, 750];

    return rewards[Math.floor((n - 1) / 50)]
      + (isFinal(n) ? 500 : 0);
  }

  return {
    3: 30,
    4: 50,
    5: 75,
    6: 100,
    7: 125,
    8: 150,
    9: 200
  }[gridSize(n)] || 200;
}

function notify(message) {
  $("message").textContent = message;
}

// KOLEKSIYON SISTEMI

function renderHome() {
  save();

  const selector = $("collection-selector");
  selector.innerHTML = "";

  for (let i = 1; i <= 5; i++) {
    const btn = document.createElement("button");

    btn.textContent = romans[i - 1];
    btn.disabled = state.unlocked < (i - 1) * 50 + 1;
    btn.classList.toggle("active", i === map);

    btn.onclick = () => {
      map = i;
      renderHome();
    };

    selector.appendChild(btn);
  }

  const first = (map - 1) * 50 + 1;
  const last = map * 50;

  const completed = state.completed.filter(
    n => n >= first && n <= last
  ).length;

  $("collection-number").textContent =
    "KOLEKSİYON " + number(map);

  $("map-title").textContent = names[map - 1];

  $("map-progress").textContent =
    completed + " / 50 eser";

  $("progress-percent").textContent =
    "%" + completed * 2;

  $("progress-fill").style.width =
    completed * 2 + "%";

  const cover = $("collection-cover");

  cover.style.backgroundImage =
    `url("${imagePath(first)}"), url("map.jpg")`;

  const grid = $("level-grid");
  grid.innerHTML = "";

  for (let n = first; n <= last; n++) {
    const done = state.completed.includes(n);
    const locked = n > state.unlocked;

    const card = document.createElement("button");

    card.className = "level-card";

    if (locked) card.classList.add("locked");
    if (isBoss(n)) card.classList.add("boss");

    if (!done && n === state.unlocked) {
      card.classList.add("current");
    }

    card.disabled = locked;

    card.setAttribute(
      "aria-label",
      "Seviye " + n + (locked ? ", kilitli" : "")
    );

    if (locked) {
      card.innerHTML = `
        <div class="locked-content">
          <span>${isBoss(n) ? "♛" : "◇"}</span>
          <strong>${number(n)}</strong>
          <small>🔒 KEŞFEDİLMEDİ</small>
        </div>
      `;
    } else {
      card.innerHTML = `
        <img src="${imagePath(n)}" alt=""
             loading="lazy">
        <div class="card-overlay">
          <span class="card-number">
            ${isBoss(n) ? "♛ " : ""}${number(n)}
          </span>
          <span class="card-status">
            ${done ? "✓" : "▶"}
          </span>
        </div>
      `;

      card.querySelector("img").onerror = function() {
        this.style.visibility = "hidden";
      };

      card.onclick = () => start(n);
    }

    grid.appendChild(card);
  }

  const target = Math.min(
    last,
    Math.max(first, state.unlocked)
  );

  $("play").onclick = () => start(target);

  renderGallery();
  renderAchievements();
}

// GALERI

function renderGallery() {
  const grid = $("gallery-grid");
  grid.innerHTML = "";

  const completed = [...state.completed].sort(
    (a, b) => a - b
  );

  $("gallery-empty").hidden = completed.length > 0;

  completed.forEach(n => {
    const card = document.createElement("button");

    card.className = "gallery-card";

    card.innerHTML = `
      <img src="${imagePath(n)}"
           alt="${artName(n)}"
           loading="lazy">
      <div class="card-overlay">
        <span class="card-number">${number(n)}</span>
        <span class="card-status">✓</span>
      </div>
    `;

    card.onclick = () => {
      $("art-image").src = imagePath(n);
      $("art-title").textContent = artName(n);
      $("art-modal").hidden = false;
    };

    grid.appendChild(card);
  });
}

// BASARILAR

function renderAchievements() {
  const count = state.completed.length;

  const achievements = [
    ["✦", "İlk Keşif", "İlk eserini tamamla", count >= 1],
    ["◇", "Sanat Tutkunu", "5 eser tamamla", count >= 5],
    ["♛", "İlk Zafer", "10. seviyeyi tamamla",
      state.completed.includes(10)],
    ["◈", "Koleksiyoner", "25 eser tamamla", count >= 25],
    ["★", "İlk Koleksiyon", "50 eser tamamla", count >= 50],
    ["✧", "Sanat Ustası", "100 eser tamamla", count >= 100],
    ["♛", "BLOOM Efsanesi", "250 eser tamamla", count >= 250]
  ];

  $("achievement-list").innerHTML = achievements.map(
    ([icon, title, description, done]) => `
      <article class="achievement-card ${done ? "" : "locked"}">
        <span class="achievement-icon">${icon}</span>
        <div style="flex:1">
          <strong>${title}</strong>
          <p>${description}</p>
        </div>
        <span>${done ? "✓" : "🔒"}</span>
      </article>
    `
  ).join("");
}

function showPage(page) {
  ["collections", "gallery", "achievements"].forEach(name => {
    $(name + "-view").hidden = name !== page;
  });

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.page === page);
  });

  window.scrollTo(0, 0);
}

document.querySelectorAll(".nav-item").forEach(btn => {
  btn.onclick = () => showPage(btn.dataset.page);
});

// PUZZLE MOTORU

function shuffle(n) {
  const result = Array.from({length:n}, (_, i) => i);

  do {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));

      [result[i], result[j]] = [result[j], result[i]];
    }
  } while (result.every((v, i) => v === i));

  return result;
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement("canvas");

      canvas.width = 900;
      canvas.height = 1200;

      const ctx = canvas.getContext("2d");

      const scale = Math.max(
        900 / img.width,
        1200 / img.height
      );

      const w = img.width * scale;
      const h = img.height * scale;

      ctx.drawImage(
        img,
        (900 - w) / 2,
        (1200 - h) / 2,
        w,
        h
      );

      resolve(canvas.toDataURL("image/jpeg", .95));
    };

    img.onerror = reject;
    img.src = path;
  });
}

async function start(n) {
  if (n > state.unlocked || n > 250) return;

  const currentSession = ++session;

  level = n;
  size = gridSize(n);
  ready = false;
  finished = false;
  dragging = false;
  selected = null;

  $("home").hidden = true;
  $("game").hidden = false;
  $("success-modal").hidden = true;
  $("art-modal").hidden = true;

  clearTimeout(previewTimer);

  $("level").textContent = number(n);
  $("boss-indicator").hidden = !isBoss(n);

  $("board").innerHTML = "";
  $("next").hidden = true;
  $("hint").disabled = true;
  $("preview").disabled = true;

  notify("Eser yükleniyor...");

  window.scrollTo(0, 0);

  try {
    const loaded = await loadImage(imagePath(n));

    if (currentSession !== session) return;

    source = loaded;
  } catch (e) {
    if (currentSession !== session) return;

    notify("Bu eser henüz koleksiyona eklenmedi.");
    return;
  }

  const saved = state.puzzles[n];

  const valid = Array.isArray(saved)
    && saved.length === size * size
    && new Set(saved).size === size * size
    && saved.every(v =>
      Number.isInteger(v) && v >= 0 && v < size * size
    )
    && !saved.every((v, i) => v === i);

  order = valid ? saved.slice() : shuffle(size * size);

  ready = true;

  $("hint").disabled = false;
  $("preview").disabled = false;

  notify("Parçaları sürükleyerek yer değiştir.");

  renderPuzzle();

  state.puzzles[level] = order.slice();
  save();
}

function renderPuzzle() {
  const board = $("board");

  board.innerHTML = "";
  tiles = [];

  order.forEach((piece, position) => {
    const tile = document.createElement("button");

    tile.className = "tile";

    tile.style.width = 100 / size + "%";
    tile.style.height = 100 / size + "%";

    tile.style.left = position % size * 100 / size + "%";

    tile.style.top =
      Math.floor(position / size) * 100 / size + "%";

    tile.style.backgroundImage = `url("${source}")`;

    tile.style.backgroundSize =
      `${size * 100}% ${size * 100}%`;

    tile.style.backgroundPosition =
      `${piece % size * 100 / (size - 1)}% ` +
      `${Math.floor(piece / size) * 100 / (size - 1)}%`;

    tile.setAttribute("aria-label", "Parça " + (piece + 1));

    if (selected === position) {
      tile.classList.add("selected");
    }

    tile.onpointerdown = e => drag(e, tile, position);

    tile.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select(position);
      }
    };

    board.appendChild(tile);
    tiles.push(tile);
  });
}

function select(position) {
  if (!ready || finished) return;

  if (selected === null) {
    selected = position;
    renderPuzzle();
  } else if (selected === position) {
    selected = null;
    renderPuzzle();
  } else {
    swap(selected, position);
  }
}

function drag(event, tile, from) {
  if (!ready || finished || dragging) return;

  event.preventDefault();

  dragging = true;

  const pointer = event.pointerId;
  const x = event.clientX;
  const y = event.clientY;

  let moved = false;

  tile.setPointerCapture(pointer);

  tile.onpointermove = e => {
    if (e.pointerId !== pointer) return;

    const dx = e.clientX - x;
    const dy = e.clientY - y;

    if (Math.hypot(dx, dy) > 6) moved = true;

    if (!moved) return;

    tile.classList.add("dragging");

    tile.style.transform = `translate(${dx}px,${dy}px)`;
  };

  function cleanup() {
    dragging = false;

    tile.classList.remove("dragging");
    tile.style.transform = "";

    tile.onpointermove = null;
    tile.onpointerup = null;
    tile.onpointercancel = null;

    if (tile.hasPointerCapture(pointer)) {
      tile.releasePointerCapture(pointer);
    }
  }

  tile.onpointercancel = cleanup;

  tile.onpointerup = e => {
    if (e.pointerId !== pointer) return;

    cleanup();

    if (!moved) {
      select(from);
      return;
    }

    const rect = $("board").getBoundingClientRect();

    const col = Math.floor(
      (e.clientX - rect.left) / (rect.width / size)
    );

    const row = Math.floor(
      (e.clientY - rect.top) / (rect.height / size)
    );

    if (col < 0 || col >= size ||
        row < 0 || row >= size) return;

    swap(from, row * size + col);
  };
}

function swap(a, b) {
  if (!ready || finished || a === b) return;

  [order[a], order[b]] = [order[b], order[a]];

  selected = null;

  state.puzzles[level] = order.slice();

  save();
  renderPuzzle();

  if (order.every((v, i) => v === i)) {
    checkComplete();
  } else if (order[a] === a || order[b] === b) {
    bloomSound("correct");
  } else {
    bloomSound("move");
  }
}

// TAMAMLAMA VE ODULLER

function checkComplete() {
  if (finished || !order.every((v, i) => v === i)) return;

  finished = true;
  ready = false;

  const first = !state.completed.includes(level);

  let earned = 0;

  if (first) {
    earned = reward(level);

    state.points += earned;
    state.completed.push(level);

    state.unlocked = Math.min(
      250,
      Math.max(state.unlocked, level + 1)
    );
  }

  delete state.puzzles[level];

  save();

  tiles.forEach(tile => {
    tile.disabled = true;
    tile.style.borderColor = "transparent";
  });

  $("hint").disabled = true;
  $("preview").disabled = true;

  notify("Eser tamamlandı!");

  bloomSound(isBoss(level) ? "boss" : "win");

  $("success-symbol").textContent =
    isBoss(level) ? "♛" : "✦";

  $("success-title").textContent =
    isFinal(level) ? "Koleksiyon Tamamlandı!" : "Muhteşem!";

  $("success-image").src = source;

  $("success-reward").textContent =
    first ? "+" + earned + " BP" : "Tekrar tamamlandı";

  $("success-next").hidden = level === 250;

  $("success-modal").querySelector("p").textContent =
    first ? "Eser koleksiyonuna eklendi."
          : "Bu eser zaten koleksiyonunda.";

  const currentSession = session;

  setTimeout(() => {
    if (session === currentSession && finished) {
      $("success-modal").hidden = false;
    }
  }, 450);
}

// IPUCU VE GORSEL

$("hint").onclick = () => {
  if (!ready || finished || dragging) return;

  if (state.points < 25) {
    notify("Yeterli BP bulunmuyor.");
    return;
  }

  const wrong = order.findIndex((v, i) => v !== i);

  if (wrong === -1) return;

  state.points -= 25;
  save();

  bloomSound("hint");

  swap(wrong, order.indexOf(wrong));
};

$("preview").onclick = () => {
  if (!ready || finished || dragging) return;

  if (state.points < 10) {
    notify("Yeterli BP bulunmuyor.");
    return;
  }

  state.points -= 10;
  save();

  bloomSound("hint");

  $("art-image").src = source;
  $("art-title").textContent = "5 saniyelik önizleme";
  $("art-modal").hidden = false;

  clearTimeout(previewTimer);

  previewTimer = setTimeout(() => {
    $("art-modal").hidden = true;
  }, 5000);
};

$("close-art").onclick = () => {
  clearTimeout(previewTimer);
  $("art-modal").hidden = true;
};

function home() {
  session++;

  ready = false;
  dragging = false;

  clearTimeout(previewTimer);

  $("game").hidden = true;
  $("success-modal").hidden = true;
  $("art-modal").hidden = true;
  $("settings-modal").hidden = true;
  $("home").hidden = false;

  map = Math.min(5, Math.ceil(state.unlocked / 50));

  renderHome();
  showPage("collections");
}

$("back").onclick = home;
$("success-home").onclick = home;

function nextLevel() {
  $("success-modal").hidden = true;

  if (level < 250) start(level + 1);
  else home();
}

$("next").onclick = nextLevel;
$("success-next").onclick = nextLevel;

// SES MOTORU

let bloomAudio = null;
let bloomEffects = true;
let bloomMusic = true;
let bloomMusicTimer = null;
let bloomMusicStep = 0;
let musicBus = null;

try {
  bloomMusic = localStorage.getItem("bloom_music") !== "off";

  bloomEffects =
    localStorage.getItem("bloom_effects") !== "off";
} catch (e) {}

function initBloomAudio() {
  try {
    if (!bloomAudio) {
      const Audio = window.AudioContext ||
                    window.webkitAudioContext;

      bloomAudio = new Audio();

      musicBus = bloomAudio.createGain();
      musicBus.gain.value = bloomMusic ? 1 : 0;
      musicBus.connect(bloomAudio.destination);
    }

    if (bloomAudio.state === "suspended") {
      bloomAudio.resume().catch(() => {});
    }
  } catch (e) {}
}

function bloomTone(freq, duration, volume, delay = 0,
                   type = "sine", music = false) {

  if (!bloomAudio || (music ? !bloomMusic : !bloomEffects)) {
    return;
  }

  const t = bloomAudio.currentTime + delay;

  const osc = bloomAudio.createOscillator();
  const gain = bloomAudio.createGain();

  osc.type = type;
  osc.frequency.value = freq;

  gain.gain.setValueAtTime(.001, t);

  gain.gain.exponentialRampToValueAtTime(
    volume, t + (music ? .08 : .015)
  );

  gain.gain.exponentialRampToValueAtTime(
    .001, t + duration
  );

  osc.connect(gain);

  gain.connect(music ? musicBus : bloomAudio.destination);

  osc.start(t);
  osc.stop(t + duration + .02);
}

function bloomSound(name) {
  if (name === "tap") bloomTone(880, .08, .035);

  if (name === "pick") bloomTone(440, .08, .025);

  if (name === "move") {
    bloomTone(330, .10, .05, 0, "triangle");
  }

  if (name === "correct") {
    bloomTone(659.25, .20, .06);
    bloomTone(987.77, .25, .04, .08);
  }

  if (name === "hint") {
    [523.25,659.25,783.99,1046.50].forEach((f,i) => {
      bloomTone(f,.30,.04,i * .07);
    });
  }

  if (name === "win") {
    [523.25,659.25,783.99,1046.50].forEach((f,i) => {
      bloomTone(f,.55,.07,i * .15);
    });
  }

  if (name === "boss") {
    [392,523.25,659.25,783.99,1046.50,1318.51]
      .forEach((f,i) => {
        bloomTone(f,.75,.06,i * .13);
      });
  }
}

const bloomMelody = [
  261.63,329.63,392,493.88,
  220,329.63,440,493.88,
  174.61,261.63,349.23,440,
  196,293.66,392,493.88
];

function startBloomMusic() {
  if (!bloomMusic || bloomMusicTimer !== null ||
      !bloomAudio || document.hidden) return;

  bloomMusicTimer = setInterval(() => {
    if (!bloomMusic || document.hidden ||
        bloomAudio.state !== "running") return;

    const freq =
      bloomMelody[bloomMusicStep % bloomMelody.length];

    bloomTone(freq,2.8,.018,0,"sine",true);

    if (bloomMusicStep % 4 === 0) {
      bloomTone(freq / 2,2.8,.018,0,"sine",true);
    }

    bloomMusicStep++;
  },950);
}

function stopBloomMusic() {
  clearInterval(bloomMusicTimer);
  bloomMusicTimer = null;
}

document.addEventListener("pointerdown", e => {
  initBloomAudio();
  startBloomMusic();

  if (e.target.closest(".tile")) {
    bloomSound("pick");
  } else if (e.target.closest("button:not(:disabled)")) {
    bloomSound("tap");
  }
}, true);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopBloomMusic();

    if (musicBus) musicBus.gain.value = 0;
  } else {
    if (musicBus) musicBus.gain.value = bloomMusic ? 1 : 0;

    startBloomMusic();
  }
});

// SES AYARLARI

function refreshSettings() {
  $("music-toggle").setAttribute(
    "aria-pressed", String(bloomMusic)
  );

  $("effects-toggle").setAttribute(
    "aria-pressed", String(bloomEffects)
  );
}

function openSettings() {
  refreshSettings();
  $("settings-modal").hidden = false;
}

$("settings").onclick = openSettings;
$("game-settings").onclick = openSettings;

$("close-settings").onclick = () => {
  $("settings-modal").hidden = true;
};

$("music-toggle").onclick = () => {
  bloomMusic = !bloomMusic;

  try {
    localStorage.setItem(
      "bloom_music", bloomMusic ? "on" : "off"
    );
  } catch (e) {}

  if (musicBus) {
    musicBus.gain.value = bloomMusic ? 1 : 0;
  }

  if (bloomMusic) {
    initBloomAudio();
    startBloomMusic();
  } else {
    stopBloomMusic();
  }

  refreshSettings();
};

$("effects-toggle").onclick = () => {
  bloomEffects = !bloomEffects;

  try {
    localStorage.setItem(
      "bloom_effects", bloomEffects ? "on" : "off"
    );
  } catch (e) {}

  refreshSettings();
};

$("settings-modal").onclick = e => {
  if (e.target === $("settings-modal")) {
    $("settings-modal").hidden = true;
  }
};

// BLOOM BASLAT

refreshSettings();
renderHome();
showPage("collections");
save();

// BLOOM — Premium açılış ekranı

(function createWelcomeScreen() {

  const style = document.createElement("style");

  style.textContent = `
    #bloom-welcome {
      position: fixed;
      inset: 0;
      z-index: 9999;
      background: #190d24;
      display: flex;
      justify-content: center;
      align-items: center;
      overflow: hidden;
      touch-action: manipulation;
      transition: opacity .65s ease;
    }

    #welcome-art {
      position: relative;
      width: min(100vw, 46.17dvh);
      aspect-ratio: 832 / 1802;
      flex-shrink: 0;
      background: url("welcome.jpg")
        center / 100% 100% no-repeat;
      box-shadow: 0 0 60px #8b237b44;
    }

    #welcome-play {
      position: absolute;
      left: 17%;
      top: 78.7%;
      width: 66%;
      height: 8%;
      padding: 0;
      border: none;
      border-radius: 60px;
      background: transparent;
      box-shadow: 0 0 22px #ffcb6266;
      animation: welcomeGlow 2.8s infinite;
    }

    @keyframes welcomeGlow {
      0%, 100% {
        box-shadow: 0 0 10px #ffbc5044;
      }
      50% {
        box-shadow: 0 0 30px #ffcb6299;
      }
    }

    .welcome-petal {
      position: absolute;
      top: -30px;
      width: 13px;
      height: 20px;
      border-radius: 80% 15% 80% 15%;
      background: linear-gradient(
        135deg,#ff79ce,#c52b93,#651353
      );
      pointer-events: none;
      opacity: .75;
      animation: welcomeFall linear infinite;
    }

    @keyframes welcomeFall {
      from {
        transform: translate(0,-30px) rotate(0deg);
      }
      to {
        transform: translate(65px,110dvh) rotate(420deg);
      }
    }

    .continue-area {
      display: none !important;
    }

    @media (prefers-reduced-motion: reduce) {
      .welcome-petal {
        display: none;
      }

      #welcome-play {
        animation: none;
      }
    }
  `;

  document.head.appendChild(style);

  const welcome = document.createElement("section");

  welcome.id = "bloom-welcome";

  welcome.innerHTML = `
    <div id="welcome-art">
      <button id="welcome-play"
              aria-label="BLOOM Oyna">
      </button>
    </div>
  `;

  document.body.appendChild(welcome);

  $("app").hidden = true;

  for (let i = 0; i < 12; i++) {

    const petal = document.createElement("span");

    petal.className = "welcome-petal";

    petal.style.left = Math.random() * 100 + "%";

    petal.style.animationDuration =
      9 + Math.random() * 9 + "s";

    petal.style.animationDelay =
      -Math.random() * 15 + "s";

    welcome.appendChild(petal);
  }

  $("welcome-play").onclick = () => {

    $("welcome-play").disabled = true;

    initBloomAudio();
    startBloomMusic();

    $("app").hidden = false;

    welcome.style.opacity = "0";
    welcome.style.pointerEvents = "none";

    setTimeout(() => {
      welcome.remove();
      window.scrollTo(0, 0);
    }, 650);
  };

})();

// BLOOM — Dinamik koleksiyon kapağı

const originalRenderHome = renderHome;

renderHome = function() {

  originalRenderHome();

  const first = (map - 1) * 50 + 1;
  const last = map * 50;

  const currentLevel = Math.min(
    last,
    Math.max(first, state.unlocked)
  );

  const cover = $("collection-cover");

  cover.style.backgroundImage =
    `url("${imagePath(currentLevel)}"), url("map.jpg")`;

};

renderHome();

// BLOOM — Premium Victory Animation

(function installVictoryEffects() {

  const style = document.createElement("style");

  style.textContent = `
    .bloom-victory-flash {
      animation: bloomVictoryFlash 1.2s ease;
    }

    @keyframes bloomVictoryFlash {
      0%,100% {
        filter: brightness(1);
      }
      40% {
        filter: brightness(1.35);
        box-shadow:
          0 0 25px #ffd780,
          0 0 55px #ffb84499;
      }
    }

    #bloom-confetti {
      position: fixed;
      inset: 0;
      z-index: 500;
      pointer-events: none;
      overflow: hidden;
    }

    .bloom-confetti-piece {
      position: absolute;
      top: -30px;
      animation: bloomConfettiFall
        var(--duration) ease-out forwards;
    }

    @keyframes bloomConfettiFall {
      0% {
        transform: translateY(-30px) rotate(0deg);
        opacity: 1;
      }
      85% {
        opacity: 1;
      }
      100% {
        transform:
          translate(var(--drift),110dvh)
          rotate(720deg);
        opacity: 0;
      }
    }

    .success-panel {
      border: 2px solid #edc37d;
      background:
        radial-gradient(
          ellipse at top,
          #713477,
          transparent 60%
        ),
        linear-gradient(
          145deg,#38184e,#180d28
        );
      box-shadow:
        0 0 35px #e9ad4c44,
        0 20px 60px #0009;
    }

    #success-symbol {
      font-size: 65px;
      color: #ffdc91;
      animation: bloomCrown 1.8s ease-in-out infinite;
    }

    @keyframes bloomCrown {
      0%,100% {
        transform: scale(1);
        text-shadow: 0 0 15px #ffb94c66;
      }
      50% {
        transform: scale(1.12);
        text-shadow: 0 0 35px #ffce70;
      }
    }

    #success-title {
      font-family: Georgia, serif;
      color: #fff0cc;
    }

    #success-image {
      border: 2px solid #e8bc73;
      box-shadow: 0 0 18px #e8bc7344;
    }

    #success-reward {
      font-family: Georgia, serif;
      font-size: 36px;
      color: #ffdb8e;
      text-shadow: 0 0 15px #ffb94c66;
    }

    @media (prefers-reduced-motion: reduce) {
      #bloom-confetti {
        display: none;
      }

      #success-symbol,
      .bloom-victory-flash {
        animation: none;
      }
    }
  `;

  document.head.appendChild(style);

  function celebrate(boss) {

    const old = document.getElementById("bloom-confetti");

    if (old) old.remove();

    const layer = document.createElement("div");

    layer.id = "bloom-confetti";

    document.body.appendChild(layer);

    const colors = [
      "#ffd780",
      "#ffb347",
      "#dc65f0",
      "#ff70b5",
      "#55d6b4",
      "#75aaff"
    ];

    const count = boss ? 110 : 65;

    for (let i = 0; i < count; i++) {

      const piece = document.createElement("span");

      piece.className = "bloom-confetti-piece";

      piece.textContent =
        i % 4 === 0 ? "✦" : "◆";

      piece.style.left =
        Math.random() * 100 + "%";

      piece.style.color =
        colors[i % colors.length];

      piece.style.fontSize =
        7 + Math.random() * 13 + "px";

      piece.style.animationDelay =
        Math.random() * 1.2 + "s";

      piece.style.setProperty(
        "--duration",
        2.2 + Math.random() * 2 + "s"
      );

      piece.style.setProperty(
        "--drift",
        Math.random() * 160 - 80 + "px"
      );

      layer.appendChild(piece);
    }

    setTimeout(() => layer.remove(), 6000);
  }

  const oldComplete = checkComplete;

  checkComplete = function() {

    const wasFinished = finished;
    const oldPoints = state.points;

    oldComplete();

    if (!wasFinished && finished) {

      const board = $("board");

      board.classList.add("bloom-victory-flash");

      setTimeout(() => {
        board.classList.remove("bloom-victory-flash");
      }, 1200);

      celebrate(isBoss(level));

      const earned = state.points - oldPoints;

      if (earned > 0) {

        const currentSession = session;
        const begin = performance.now();

        function animateReward(now) {

          if (session !== currentSession) return;

          const progress = Math.min(
            (now - begin) / 1100, 1
          );

          $("success-reward").textContent =
            "+" + Math.round(earned * progress) + " BP";

          if (progress < 1) {
            requestAnimationFrame(animateReward);
          }
        }

        requestAnimationFrame(animateReward);
      }
    }
  };

})();

// BLOOM — Etkileşimli koleksiyon kapağı

(function installCoverPlay() {

  const style = document.createElement("style");

  style.textContent = `
    #collection-cover {
      cursor: pointer;
      transition: filter .2s ease;
    }

    #collection-cover:active {
      filter: brightness(1.15);
    }

    .cover-play-icon {
      position: absolute;
      top: 14px;
      right: 14px;
      width: 46px;
      height: 46px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      color: #ffe5ad;
      font-size: 19px;
      background: linear-gradient(
        145deg,
        #ac42c6,
        #651579,
        #350d45
      );
      border: 1.5px solid #f4cf85;
      box-shadow:
        inset 0 1px 3px #ffffff55,
        0 0 15px #e9b65d55,
        0 5px 12px #0007;
    }
  `;

  document.head.appendChild(style);

  const cover = $("collection-cover");

  const playIcon = document.createElement("span");

  playIcon.className = "cover-play-icon";
  playIcon.textContent = "▶";
  playIcon.setAttribute("aria-hidden", "true");

  cover.appendChild(playIcon);

  cover.setAttribute("role", "button");
  cover.setAttribute("tabindex", "0");
  cover.setAttribute(
    "aria-label",
    "Koleksiyondaki aktif eseri oyna"
  );

  function playCurrentArt() {

    const first = (map - 1) * 50 + 1;
    const last = map * 50;

    const target = Math.min(
      last,
      Math.max(first, state.unlocked)
    );

    start(target);
  }

  cover.onclick = playCurrentArt;

  cover.onkeydown = event => {
    if (event.key === "Enter" ||
        event.key === " ") {
      event.preventDefault();
      playCurrentArt();
    }
  };

})();

// BLOOM — İlk yayın: 50 seviye

(function installReleaseLimit() {

  const RELEASE_LIMIT = 50;

  const previousStart = start;

  start = function(n) {
    if (n > RELEASE_LIMIT) return;
    return previousStart(n);
  };

  const previousRender = renderHome;

  renderHome = function() {

    map = Math.min(
      map,
      Math.ceil(RELEASE_LIMIT / 50)
    );

    previousRender();

    const tabs =
      $("collection-selector").children;

    Array.from(tabs).forEach((tab, i) => {

      if (i * 50 + 1 > RELEASE_LIMIT) {

        tab.disabled = true;

        tab.style.opacity = "0.55";

        tab.innerHTML = `
          <span>${romans[i]}</span>
          <small style="
            display:block;
            font-size:8px;
            margin-top:4px;
            letter-spacing:.5px;
            color:#e8bd7c;
          ">YAKINDA</small>
        `;
      }
    });
  };

  const previousComplete = checkComplete;

  checkComplete = function() {

    previousComplete();

    if (finished && level === RELEASE_LIMIT) {

      $("success-next").hidden = true;

      $("next").hidden = true;

      $("success-home").textContent =
        "Koleksiyonuma Dön";

    }
  };

  const previousNext = nextLevel;

  nextLevel = function() {

    if (level >= RELEASE_LIMIT) {
      home();
      return;
    }

    previousNext();
  };

  renderHome();

})();


// BLOOM — Premium Store V1

(function installBloomStore() {

  const style = document.createElement("style");

  style.textContent = `
    .bloom-store-plus {
      width: 27px;
      height: 27px;
      margin-left: 7px;
      border: 1px solid #edc37d;
      border-radius: 8px;
      background: linear-gradient(
        145deg,#a651bc,#63217e
      );
      color: #ffe6b0;
      font-size: 21px;
      font-weight: bold;
      vertical-align: middle;
      cursor: pointer;
    }

    #bloom-store {
      position: fixed;
      inset: 0;
      z-index: 9000;
      overflow-y: auto;
      overscroll-behavior: contain;
      background:
        radial-gradient(
          ellipse at top,
          #59236d,
          transparent 55%
        ),
        #190e29;
      color: #fff0dc;
      padding:
        max(20px,env(safe-area-inset-top))
        18px
        max(30px,env(safe-area-inset-bottom));
    }

    #bloom-store[hidden] {
      display: none !important;
    }

    .store-inner {
      max-width: 500px;
      margin: auto;
    }

    .store-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 24px;
    }

    .store-header h2 {
      font-family: Georgia,serif;
      color: #f0cb89;
      font-size: 24px;
      letter-spacing: 2px;
      margin: 0;
    }

    .store-close {
      background: #41204f;
      border: 1px solid #b78b57;
      border-radius: 12px;
      color: #ffe0ac;
      width: 40px;
      height: 40px;
      font-size: 22px;
    }

    .store-balance {
      text-align: center;
      padding: 20px;
      margin-bottom: 22px;
      background: #ffffff08;
      border: 1px solid #c99c6344;
      border-radius: 18px;
    }

    #store-bp {
      display: block;
      font-family: Georgia,serif;
      font-size: 36px;
      color: #ffdc91;
      margin-top: 7px;
    }

    .store-section-title {
      color: #edc78c;
      font-family: Georgia,serif;
      font-size: 19px;
      margin: 24px 0 12px;
    }

    .store-product {
      display: flex;
      align-items: center;
      gap: 13px;
      padding: 16px 12px;
      margin-bottom: 12px;
      border: 1px solid #bd925a88;
      border-radius: 16px;
      background: linear-gradient(
        145deg,#462253,#2b173b
      );
    }

    .store-product-icon {
      font-size: 30px;
      color: #ffda8c;
      text-shadow: 0 0 12px #ffc65a55;
    }

    .store-product-info {
      flex: 1;
    }

    .store-product-info strong {
      display: block;
      color: #ffe0a4;
      font-size: 21px;
    }

    .store-product-info small {
      display: block;
      color: #c9afd8;
      margin-top: 5px;
      font-size: 12px;
    }

    .store-price {
      background: linear-gradient(
        145deg,#9146ac,#5b2075
      );
      color: #fff2dc;
      border: 1px solid #d5a968;
      border-radius: 10px;
      padding: 12px 10px;
      font-size: 13px;
      font-weight: bold;
    }

    .store-premium {
      padding: 22px 16px;
      text-align: center;
      border: 2px solid #edc37d;
      border-radius: 20px;
      background:
        radial-gradient(
          ellipse at top,
          #783f85,
          transparent
        ),
        #351844;
      box-shadow: 0 0 22px #e9b65d22;
      margin-bottom: 20px;
    }

    .store-premium h2 {
      color: #ffdb94;
      font-family: Georgia,serif;
      margin: 10px 0;
    }

    .store-premium p {
      font-size: 13px;
      color: #e3cce9;
      line-height: 1.7;
    }

    .store-wide-button {
      width: 100%;
      padding: 15px;
      margin-top: 10px;
      border: 1px solid #edc37d;
      border-radius: 12px;
      color: #fff1d5;
      background: linear-gradient(
        145deg,#9146ac,#63247e
      );
      font-size: 14px;
      font-weight: bold;
    }

    .store-free {
      background: linear-gradient(
        145deg,#22584d,#17382f
      );
    }

    .store-restore {
      display: block;
      margin: 24px auto 12px;
      background: transparent;
      border: none;
      color: #c9b1d8;
      font-size: 13px;
      text-decoration: underline;
    }

    #store-status {
      text-align: center;
      color: #f1cc8b;
      font-size: 12px;
      line-height: 1.6;
      min-height: 24px;
      margin-top: 15px;
    }
  `;

  document.head.appendChild(style);

  const store = document.createElement("section");

  store.id = "bloom-store";
  store.hidden = true;

  store.innerHTML = `
    <div class="store-inner">

      <div class="store-header">
        <h2>✦ BLOOM STORE</h2>
        <button class="store-close"
          id="store-close"
          aria-label="Mağazayı kapat">✕</button>
      </div>

      <div class="store-balance">
        Mevcut bakiyen
        <strong id="store-bp">0 BP</strong>
      </div>

      <div class="store-section-title">
        BP Paketleri
      </div>

      ${[
        [250,"49,99","10","✦"],
        [750,"99,99","30","✦"],
        [2000,"199,99","80","◆"],
        [5000,"399,99","200","◆"]
      ].map(([bp,price,hints,icon]) => `
        <div class="store-product">
          <span class="store-product-icon">
            ${icon}
          </span>
          <div class="store-product-info">
            <strong>
              ${bp.toLocaleString("tr-TR")} BP
            </strong>
            <small>${hints} ipucu hakkı</small>
          </div>
          <button class="store-price"
            data-store-action="purchase">
            ₺${price}
          </button>
        </div>
      `).join("")}

      <div class="store-section-title">
        Ayrıcalıklı Deneyim
      </div>

      <div class="store-premium">
        <div style="font-size:52px">♛</div>
        <h2>BLOOM PREMIUM</h2>
        <p>
          Kalıcı reklamsız oyun<br>
          500 BP hediye<br>
          Tek seferlik ödeme
        </p>
        <button class="store-wide-button"
          data-store-action="premium">
          PREMIUM'A GEÇ · ₺149,99
        </button>
      </div>

      <div class="store-section-title">
        Ücretsiz BP
      </div>

      <button class="store-wide-button store-free"
        data-store-action="reward">
        ▶ REKLAM İZLE · +25 BP
      </button>

      <button class="store-restore"
        data-store-action="restore">
        Satın alımları geri yükle
      </button>

      <div id="store-status">
        Mağaza ön izleme sürümü.
        Ödeme ve reklamlar henüz aktif değil.
      </div>

    </div>
  `;

  document.body.appendChild(store);

  function openStore() {

    $("store-bp").textContent =
      state.points.toLocaleString("tr-TR") + " BP";

    $("store-status").textContent =
      "Mağaza ön izleme sürümü. " +
      "Ödeme ve reklamlar henüz aktif değil.";

    store.hidden = false;
    store.scrollTop = 0;
  }

  $("store-close").onclick = () => {
    store.hidden = true;
  };

  ["points","game-points"].forEach(id => {

    const balance = $(id);

    if (!balance) return;

    const button = document.createElement("button");

    button.className = "bloom-store-plus";
    button.textContent = "+";
    button.setAttribute("aria-label","BP mağazası");

    button.onclick = event => {
      event.stopPropagation();
      openStore();
    };

    balance.insertAdjacentElement(
      "afterend",
      button
    );
  });

  store.querySelectorAll(
    "[data-store-action]"
  ).forEach(button => {

    button.onclick = () => {

      const action = button.dataset.storeAction;

      $("store-status").textContent =
        action === "reward"
          ? "Ödüllü reklam sistemi henüz aktif değil."
          : "Satın alma sistemi henüz aktif değil.";

    };
  });

})();
// BLOOM — Developer Test Mode

(function installDeveloperMode() {

  const isWebTest =
    location.hostname === "gncsmn.github.io" &&
    new URLSearchParams(location.search)
      .get("developer") === "1";

  if (!isWebTest) return;

  // Normal oyuncu kayıtlarını koru.
  state = {
    points: 999999,
    unlocked: 250,
    completed: [],
    puzzles: {}
  };

  save = function() {
    $("points").textContent = "∞";
    $("game-points").textContent = "∞";
  };

  const style = document.createElement("style");

  style.textContent = `
    #bloom-dev-button {
      position: fixed;
      right: 12px;
      bottom: 100px;
      z-index: 9500;
      padding: 12px 16px;
      border: 1px solid #eac58a;
      border-radius: 14px;
      background: #321743;
      color: #ffdc91;
      font-weight: bold;
      box-shadow: 0 4px 20px #0008;
    }

    #bloom-dev-panel {
      position: fixed;
      inset: 0;
      z-index: 9800;
      background: #12091eeF;
      padding: 25px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    #bloom-dev-panel[hidden] {
      display: none !important;
    }

    .dev-inner {
      width: 100%;
      max-width: 400px;
      padding: 24px;
      border: 1px solid #eac58a;
      border-radius: 22px;
      background: linear-gradient(
        145deg,#49265d,#21102f
      );
      color: #fff0dc;
      box-sizing: border-box;
    }

    .dev-inner h2 {
      color: #ffdc91;
      font-family: Georgia,serif;
      text-align: center;
      font-size: 23px;
    }

    .dev-inner p {
      line-height: 1.8;
      font-size: 14px;
    }

    #dev-level {
      width: 100%;
      padding: 15px;
      margin: 12px 0;
      border: 1px solid #d9b578;
      border-radius: 12px;
      background: #21102f;
      color: #ffdc91;
      font-size: 20px;
      box-sizing: border-box;
    }

    .dev-inner button {
      width: 100%;
      padding: 14px;
      margin-top: 10px;
      border: 1px solid #eac58a;
      border-radius: 12px;
      background: #d9b578;
      color: #24132f;
      font-weight: bold;
    }
  `;

  document.head.appendChild(style);

  const button = document.createElement("button");

  button.id = "bloom-dev-button";
  button.textContent = "DEV";

  document.body.appendChild(button);

  const panel = document.createElement("section");

  panel.id = "bloom-dev-panel";
  panel.hidden = true;

  panel.innerHTML = `
    <div class="dev-inner">
      <h2>BLOOM DEVELOPER</h2>

      <p>
        ✓ Sınırsız BP<br>
        ✓ Sınırsız ipucu<br>
        ✓ Sınırsız görsel<br>
        ✓ 250 bölüme erişim<br>
        ✓ Normal kayıtlar korunuyor
      </p>

      <label for="dev-level">
        Test edilecek bölüm
      </label>

      <input id="dev-level"
        type="number"
        min="1"
        max="250"
        value="1">

      <button id="dev-start">
        BÖLÜMÜ BAŞLAT
      </button>

      <button id="dev-restart">
        BÖLÜMÜ SIFIRLA
      </button>

      <button id="dev-close">
        PANELİ KAPAT
      </button>

      <button id="dev-exit">
        TEST MODUNDAN ÇIK
      </button>
    </div>
  `;

  document.body.appendChild(panel);

  // İlk yayın sınırını sadece web testinde kaldır.
  // Orijinal motoru koruyarak test bölümü yükle.

  start = async function(n) {

    if (!Number.isInteger(n) ||
        n < 1 || n > 250) return;

    const currentSession = ++session;

    level = n;
    size = gridSize(n);

    ready = false;
    finished = false;
    dragging = false;
    selected = null;

    state.points = 999999;

    $("home").hidden = true;
    $("game").hidden = false;
    $("success-modal").hidden = true;
    $("art-modal").hidden = true;

    clearTimeout(previewTimer);

    $("level").textContent = number(n);
    $("boss-indicator").hidden = !isBoss(n);

    $("board").innerHTML = "";
    $("next").hidden = true;
    $("hint").disabled = true;
    $("preview").disabled = true;

    notify("Test eseri yükleniyor...");

    window.scrollTo(0, 0);

    try {

      const loaded = await loadImage(imagePath(n));

      if (currentSession !== session) return;

      source = loaded;

    } catch (e) {

      if (currentSession !== session) return;

      notify("Bu bölümün görseli henüz yüklenmedi.");
      return;
    }

    const saved = state.puzzles[n];

    order = Array.isArray(saved) &&
      saved.length === size * size
      ? saved.slice()
      : shuffle(size * size);

    ready = true;

    $("hint").disabled = false;
    $("preview").disabled = false;

    renderPuzzle();

    state.puzzles[n] = order.slice();

    save();

    notify("Geliştirici modu aktif.");
  };

  renderHome = function() {
    originalRenderHome();
    save();
  };

  const oldHint = $("hint").onclick;
  const oldPreview = $("preview").onclick;

  $("hint").onclick = function() {
    state.points = 999999;
    oldHint();
    save();
  };

  $("preview").onclick = function() {
    state.points = 999999;
    oldPreview();
    save();
  };

  function devNext() {
    if (level < 250) start(level + 1);
    else home();
  }

  $("next").onclick = devNext;
  $("success-next").onclick = devNext;

  const devComplete = checkComplete;

  checkComplete = function() {
    devComplete();

    if (finished) {
      $("success-next").hidden = level >= 250;
    }
  };

  button.onclick = () => {
    $("dev-level").value = level;
    panel.hidden = false;
  };

  $("dev-close").onclick = () => {
    panel.hidden = true;
  };

  $("dev-start").onclick = () => {

    const n = Number($("dev-level").value);

    if (!Number.isInteger(n) ||
        n < 1 || n > 250) return;

    panel.hidden = true;
    start(n);
  };

  $("dev-restart").onclick = () => {

    const n = Number($("dev-level").value);

    if (!Number.isInteger(n) ||
        n < 1 || n > 250) return;

    delete state.puzzles[n];

    panel.hidden = true;
    start(n);
  };

  $("dev-exit").onclick = () => {

    const url = new URL(location.href);

    url.searchParams.delete("developer");

    location.replace(url.href);
  };

  map = 1;

  renderHome();
  save();

})();
// BLOOM — iOS Audio & Touch Recovery

(function installLifecycleRecovery() {

  let needsRecovery = false;
  let recoveryFrame = null;

  // SES MOTORUNU YENIDEN ETKINLESTIR

  initBloomAudio = function() {

    try {

      if (!bloomAudio ||
          bloomAudio.state === "closed") {

        stopBloomMusic();

        const Audio = window.AudioContext ||
                      window.webkitAudioContext;

        if (!Audio) return;

        bloomAudio = new Audio();

        musicBus = bloomAudio.createGain();

        musicBus.connect(
          bloomAudio.destination
        );
      }

      if (musicBus) {
        musicBus.gain.value =
          bloomMusic && !document.hidden ? 1 : 0;
      }

      if (bloomAudio.state !== "running" &&
          !document.hidden) {

        bloomAudio.resume()
          .then(() => {
            if (!document.hidden) {
              startBloomMusic();
            }
          })
          .catch(() => {});
      }

    } catch (e) {}

  };

  // YARIM KALAN DOKUNMALARI TEMIZLE

  function resetTouchState() {

    dragging = false;
    selected = null;

    tiles.forEach(tile => {

      tile.onpointermove = null;
      tile.onpointerup = null;
      tile.onpointercancel = null;
      tile.onlostpointercapture = null;

      tile.classList.remove(
        "dragging",
        "selected"
      );

      tile.style.transform = "";
      tile.style.zIndex = "";

    });

  }

  // OYUN TAHTASINI YENILE

  function refreshBoard() {

    resetTouchState();

    if (!$("game").hidden &&
        ready &&
        !finished &&
        order.length === size * size) {

      renderPuzzle();

    }

  }

  // UYGULAMA ARKA PLANA GECTIGINDE

  function suspendBloom() {

    needsRecovery = true;

    if (recoveryFrame !== null) {
      cancelAnimationFrame(recoveryFrame);
      recoveryFrame = null;
    }

    stopBloomMusic();

    if (musicBus) {
      musicBus.gain.value = 0;
    }

    resetTouchState();

  }

  // UYGULAMAYA GERI DONULDUGUNDE

  function resumeBloom() {

    if (document.hidden) return;

    initBloomAudio();
    startBloomMusic();

    if (!needsRecovery) return;

    refreshBoard();

    if (recoveryFrame !== null) {
      cancelAnimationFrame(recoveryFrame);
    }

    recoveryFrame = requestAnimationFrame(() => {

      recoveryFrame = null;

      if (!document.hidden) {
        $("board").getBoundingClientRect();
        needsRecovery = false;
      }

    });

  }

  document.addEventListener(
    "visibilitychange",
    () => {

      if (document.hidden) {
        suspendBloom();
      } else {
        resumeBloom();
      }

    }
  );

  window.addEventListener(
    "pagehide",
    suspendBloom
  );

  window.addEventListener(
    "pageshow",
    resumeBloom
  );

  window.addEventListener(
    "blur",
    suspendBloom
  );

  window.addEventListener(
    "focus",
    resumeBloom
  );

  // ILK DOKUNUSTA SESI KURTAR

  document.addEventListener(
    "pointerdown",
    () => {

      if (document.hidden) return;

      if (recoveryFrame !== null) {
        cancelAnimationFrame(recoveryFrame);
        recoveryFrame = null;
      }

      needsRecovery = false;

      initBloomAudio();
      startBloomMusic();

    },
    true
  );

  // KAYBOLAN POINTER CAPTURE KONTROLU

  document.addEventListener(
    "lostpointercapture",
    event => {

      if (!event.target.closest(".tile")) return;

      if (dragging) {
        refreshBoard();
      }

    },
    true
  );

  document.addEventListener(
    "pointercancel",
    event => {

      if (!event.target.closest(".tile")) return;

      if (dragging) {
        refreshBoard();
      }

    },
    true
  );

  // MOBIL DOKUNMATIK OPTIMIZASYONU

  const style = document.createElement("style");

  style.textContent = `
    #board {
      touch-action: none;
      overscroll-behavior: contain;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
    }

    #board .tile {
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
    }
  `;

  document.head.appendChild(style);

})();
// BLOOM — Premium Puzzle Introduction

(function installPuzzleIntro() {

  const style = document.createElement("style");

  style.textContent = `
    #board.bloom-intro {
      pointer-events: none;
      overflow: hidden;
    }

    .bloom-intro-image {
      position: absolute;
      inset: 0;
      z-index: 100;
      background-size: 100% 100%;
      background-position: center;
      pointer-events: none;
      transition: opacity .5s ease;
    }

    #board.bloom-intro .tile {
      transition:
        left 1s cubic-bezier(.22,.61,.36,1),
        top 1s cubic-bezier(.22,.61,.36,1),
        border-color .5s ease;
      border-color: #e8c17c;
    }

    @media (prefers-reduced-motion: reduce) {
      #board.bloom-intro .tile {
        transition: none;
      }

      .bloom-intro-image {
        transition: none;
      }
    }
  `;

  document.head.appendChild(style);

  const previousStart = start;

  function wait(ms) {
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  }

  start = async function(n) {

    const saved = state.puzzles[n];

    const count = gridSize(n) ** 2;

    const hasSavedPuzzle =
      Array.isArray(saved) &&
      saved.length === count &&
      new Set(saved).size === count &&
      saved.every(v =>
        Number.isInteger(v) &&
        v >= 0 && v < count
      ) &&
      !saved.every((v, i) => v === i);

    const board = $("board");

    board.classList.remove("bloom-intro");

    const loading = previousStart(n);
    const currentSession = session;

    await loading;

    if (session !== currentSession ||
        level !== n ||
        !ready ||
        finished ||
        hasSavedPuzzle ||
        $("game").hidden) return;

    const shuffledOrder = order.slice();

    ready = false;
    selected = null;
    dragging = false;

    $("hint").disabled = true;
    $("preview").disabled = true;

    board.classList.add("bloom-intro");

    // Resmi tamamlanmış haliyle oluştur.

    order = Array.from(
      {length: size * size},
      (_, i) => i
    );

    renderPuzzle();

    const fullImage =
      document.createElement("div");

    fullImage.className = "bloom-intro-image";

    fullImage.style.backgroundImage =
      `url("${source}")`;

    board.appendChild(fullImage);

    notify("Eseri dikkatlice incele...");

    function active() {
      return session === currentSession &&
        !$("game").hidden;
    }

    function cleanup() {
      fullImage.remove();

      if (session === currentSession) {
        board.classList.remove("bloom-intro");
      }
    }

    // 3 saniye ücretsiz tam görsel.

    await wait(3000);

    if (!active()) {
      cleanup();
      return;
    }

    // Altın çizgilerle parçalara ayrılma.

    notify("Eser parçalara ayrılıyor...");

    fullImage.style.opacity = "0";

    bloomTone(523.25, .4, .035);
    bloomTone(783.99, .4, .025, .15);

    await wait(500);

    if (!active()) {
      cleanup();
      return;
    }

    fullImage.remove();

    // Parçaları yeni konumlarına taşı.

    notify("Parçalar karıştırılıyor...");

    board.getBoundingClientRect();

    tiles.forEach((tile, piece) => {

      const position =
        shuffledOrder.indexOf(piece);

      tile.style.left =
        position % size * 100 / size + "%";

      tile.style.top =
        Math.floor(position / size) *
        100 / size + "%";

    });

    [392, 523.25, 659.25, 783.99]
      .forEach((freq, i) => {

        bloomTone(
          freq, .3, .025, i * .15
        );

      });

    await wait(1050);

    if (!active()) {
      cleanup();
      return;
    }

    // Gerçek oyun tahtasını etkinleştir.

    order = shuffledOrder.slice();

    board.classList.remove("bloom-intro");

    renderPuzzle();

    state.puzzles[level] = order.slice();

    ready = true;

    $("hint").disabled = false;
    $("preview").disabled = false;

    save();

    notify("Parçaları sürükleyerek yer değiştir.");

    bloomTone(1046.50, .35, .035);

  };

  // Ana ekrana dönülürse animasyonu temizle.

  const previousHome = home;

  home = function() {

    $("board").classList.remove("bloom-intro");

    const image = document.querySelector(
      ".bloom-intro-image"
    );

    if (image) image.remove();

    previousHome();

  };

  $("back").onclick = home;
  $("success-home").onclick = home;

})();
// BLOOM — Premium Animated Hint

(function installAnimatedHint() {

  const HINT_COST = 75;

  const developerMode =
    location.hostname === "gncsmn.github.io" &&
    new URLSearchParams(location.search)
      .get("developer") === "1";

  let hintActive = false;

  const style = document.createElement("style");

  style.textContent = `
    #board.bloom-hint-active {
      pointer-events: none;
      overflow: hidden;
    }

    #board .hint-source {
      z-index: 25 !important;
      animation: bloomHintGlow .65s
        ease-in-out infinite alternate;
      outline: 3px solid #ffe19a;
      outline-offset: -3px;
    }

    #board .hint-target {
      z-index: 24 !important;
      outline: 3px solid #ffffff;
      outline-offset: -3px;
      box-shadow: inset 0 0 20px #ffda8099;
    }

    #board .hint-moving {
      transition:
        left .8s cubic-bezier(.22,.61,.36,1),
        top .8s cubic-bezier(.22,.61,.36,1);
    }

    #board .hint-arrived {
      z-index: 25 !important;
      animation: bloomHintArrival 1s ease;
    }

    @keyframes bloomHintGlow {
      from {
        filter: brightness(1.05);
        box-shadow: 0 0 8px #ffcf70;
      }

      to {
        filter: brightness(1.4);
        box-shadow: 0 0 25px #ffdf91;
      }
    }

    @keyframes bloomHintArrival {
      0%,100% {
        filter: brightness(1);
      }

      50% {
        filter: brightness(1.4);
        box-shadow: inset 0 0 20px #ffdf91;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      #board .hint-source,
      #board .hint-arrived {
        animation: none;
      }

      #board .hint-moving {
        transition: none;
      }
    }
  `;

  document.head.appendChild(style);

  function wait(ms) {
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  }

  function moveTile(tile, position) {

    tile.style.left =
      position % size * 100 / size + "%";

    tile.style.top =
      Math.floor(position / size) *
      100 / size + "%";

  }

  $("hint").onclick = async function() {

    if (!ready || finished ||
        dragging || hintActive) return;

    if (!developerMode &&
        state.points < HINT_COST) {

      notify("İpucu için 75 BP gerekiyor.");
      return;

    }

    const target = order.findIndex(
      (piece, position) => piece !== position
    );

    if (target === -1) return;

    const from = order.indexOf(target);

    if (from === -1) return;

    const currentSession = session;

    const board = $("board");

    hintActive = true;
    ready = false;
    selected = null;

    renderPuzzle();

    $("hint").disabled = true;
    $("preview").disabled = true;

    board.classList.add("bloom-hint-active");

    const sourceTile = tiles[from];
    const targetTile = tiles[target];

    function active() {
      return session === currentSession &&
        !$("game").hidden;
    }

    try {

      // 1. Aranan parçayı göster.

      sourceTile.classList.add("hint-source");

      notify("Aradığın parça burada...");

      bloomTone(659.25, .35, .045);

      await wait(800);

      if (!active()) return;

      // 2. Doğru konumu aydınlat.

      targetTile.classList.add("hint-target");

      notify("Parçanın doğru konumu...");

      bloomTone(783.99, .35, .035);

      await wait(500);

      if (!active()) return;

      // 3. İki parçayı yavaşça yer değiştir.

      sourceTile.classList.add("hint-moving");
      targetTile.classList.add("hint-moving");

      board.getBoundingClientRect();

      moveTile(sourceTile, target);
      moveTile(targetTile, from);

      notify("Parça doğru yerine taşınıyor...");

      await wait(850);

      if (!active()) return;

      // 4. Hamleyi kaydet ve BP düş.

      if (!developerMode) {
        state.points -= HINT_COST;
      }

      [order[from], order[target]] =
        [order[target], order[from]];

      state.puzzles[level] = order.slice();

      save();
      renderPuzzle();

      tiles[target].classList.add(
        "hint-arrived"
      );

      notify("Doğru konum bulundu!");

      bloomSound("correct");

      await wait(1000);

      if (!active()) return;

      tiles[target].classList.remove(
        "hint-arrived"
      );

      ready = true;

      if (order.every((v, i) => v === i)) {

        checkComplete();

      } else {

        notify(
          "Parçaları sürükleyerek yer değiştir."
        );

      }

    } finally {

      hintActive = false;

      if (active()) {

        board.classList.remove(
          "bloom-hint-active"
        );

        if (!finished) {

          ready = true;

          $("hint").disabled = false;
          $("preview").disabled = false;

        }

      }

    }

  };

  const previousHome = home;

  home = function() {

    hintActive = false;

    $("board").classList.remove(
      "bloom-hint-active"
    );

    previousHome();

  };

  $("back").onclick = home;
  $("success-home").onclick = home;

})();
// BLOOM — Economy & Animation Update

(function updateBloomExperience() {

  const developerMode =
    location.hostname === "gncsmn.github.io" &&
    new URLSearchParams(location.search)
      .get("developer") === "1";

  const COST = 50;

  // GORSEL ONIZLEME — 50 BP

  $("preview").onclick = function() {

    if (!ready || finished || dragging) return;

    if (!developerMode && state.points < COST) {
      notify("Görsele bakmak için 50 BP gerekiyor.");
      return;
    }

    if (!developerMode) {
      state.points -= COST;
    }

    save();
    bloomSound("hint");

    $("art-image").src = source;
    $("art-title").textContent = "5 saniyelik önizleme";
    $("art-modal").hidden = false;

    clearTimeout(previewTimer);

    previewTimer = setTimeout(() => {
      $("art-modal").hidden = true;
    }, 5000);

  };

  // ANIMASYONLU IPUCU — 50 BP

  let hintRunning = false;

  const wait = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  $("hint").onclick = async function() {

    if (!ready || finished ||
        dragging || hintRunning) return;

    if (!developerMode && state.points < COST) {
      notify("İpucu için 50 BP gerekiyor.");
      return;
    }

    const target = order.findIndex(
      (piece, position) => piece !== position
    );

    if (target === -1) return;

    const from = order.indexOf(target);
    if (from === -1) return;

    const currentSession = session;
    const board = $("board");

    hintRunning = true;
    ready = false;
    selected = null;

    renderPuzzle();

    $("hint").disabled = true;
    $("preview").disabled = true;

    board.classList.add("bloom-hint-active");

    const sourceTile = tiles[from];
    const targetTile = tiles[target];

    const active = () =>
      session === currentSession &&
      !$("game").hidden;

    function moveTile(tile, position) {

      tile.style.left =
        position % size * 100 / size + "%";

      tile.style.top =
        Math.floor(position / size) *
        100 / size + "%";

    }

    try {

      sourceTile.classList.add("hint-source");

      notify("Aradığın parça burada...");

      bloomTone(659.25, .35, .045);

      await wait(800);
      if (!active()) return;

      targetTile.classList.add("hint-target");

      notify("Parçanın doğru konumu...");

      bloomTone(783.99, .35, .035);

      await wait(500);
      if (!active()) return;

      sourceTile.classList.add("hint-moving");
      targetTile.classList.add("hint-moving");

      board.getBoundingClientRect();

      moveTile(sourceTile, target);
      moveTile(targetTile, from);

      notify("Parça doğru yerine taşınıyor...");

      await wait(850);
      if (!active()) return;

      if (!developerMode) {
        state.points -= COST;
      }

      [order[from], order[target]] =
        [order[target], order[from]];

      state.puzzles[level] = order.slice();

      save();
      renderPuzzle();

      tiles[target].classList.add("hint-arrived");

      notify("Doğru konum bulundu!");

      bloomSound("correct");

      await wait(1000);
      if (!active()) return;

      tiles[target].classList.remove("hint-arrived");

      ready = true;

      if (order.every((v, i) => v === i)) {
        checkComplete();
      } else {
        notify("Parçaları sürükleyerek yer değiştir.");
      }

    } finally {

      hintRunning = false;

      if (active()) {

        board.classList.remove("bloom-hint-active");

        if (!finished) {
          ready = true;
          $("hint").disabled = false;
          $("preview").disabled = false;
        }

      }

    }

  };

  // YENI ANIMASYON SURELERI

  const style = document.createElement("style");

  style.textContent = `
    #board.bloom-intro .tile {
      transition:
        left .5s cubic-bezier(.22,.61,.36,1),
        top .5s cubic-bezier(.22,.61,.36,1),
        border-color .5s ease;
    }

    @media (prefers-reduced-motion: reduce) {
      #board.bloom-intro .tile {
        transition: none;
      }
    }
  `;

  document.head.appendChild(style);

  const originalStart = start;

  start = function(n) {

    const originalTimeout = window.setTimeout;

    window.setTimeout = function(fn, delay, ...args) {

      if (delay === 3000) delay = 1500;
      if (delay === 1050) delay = 500;

      return originalTimeout.call(
        window, fn, delay, ...args
      );

    };

    let result;

    try {

      result = originalStart(n);

    } catch (error) {

      window.setTimeout = originalTimeout;
      throw error;

    }

    return Promise.resolve(result).finally(() => {

      window.setTimeout = originalTimeout;

    });

  };

  // MARKET PAKETLERINI GUNCELLE

  const hintCounts = [5, 15, 40, 100];

  document.querySelectorAll(
    ".store-product-info small"
  ).forEach((element, i) => {

    if (i < hintCounts.length) {
      element.textContent =
        hintCounts[i] + " ipucu hakkı";
    }

  });

  // BUTON UCRETLERINI GUNCELLE

  ["hint", "preview"].forEach(id => {

    const button = $(id);

    if (!button) return;

    const walker = document.createTreeWalker(
      button, NodeFilter.SHOW_TEXT
    );

    let node;

    while ((node = walker.nextNode())) {

      node.nodeValue = node.nodeValue.replace(
        /\b(10|25|75)(?=\s*BP\b)/gi,
        "50"
      );

    }

  });

})();
// BLOOM — Premium Welcome Menu

(function installWelcomeMenu() {

  const style = document.createElement("style");

  style.textContent = `
    #bloom-welcome {
      z-index: 9999;
    }

    #bloom-store {
      z-index: 11000 !important;
      box-sizing: border-box;
    }

    .welcome-menu {
      position: absolute;
      top: 88%;
      left: 7%;
      width: 86%;
      display: grid;
      grid-template-columns: 1fr 1.5fr;
      gap: 8px;
      z-index: 20;
    }

    .welcome-menu button {
      min-height: 40px;
      padding: 10px 4px;
      border-radius: 12px;
      font-family: Georgia, serif;
      font-size: clamp(10px, 2.8vw, 14px);
      font-weight: bold;
      letter-spacing: .4px;
      cursor: pointer;
      touch-action: manipulation;
    }

    #welcome-market {
      color: #ffe1a6;
      border: 1.5px solid #eac27e;
      background: linear-gradient(
        145deg,
        #763b8c,
        #32133f
      );
      box-shadow:
        inset 0 1px 2px #ffffff33,
        0 4px 12px #0008;
    }

    #welcome-premium {
      color: #39203a;
      border: 1.5px solid #fff0b5;
      background: linear-gradient(
        145deg,
        #fff0b5,
        #e1b15d,
        #ba8036
      );
      box-shadow:
        inset 0 1px 3px #ffffff99,
        0 0 15px #ffce6555,
        0 4px 12px #0008;
    }

    .welcome-menu button:active {
      transform: scale(.97);
      filter: brightness(1.15);
    }
  `;

  document.head.appendChild(style);

  const art = $("welcome-art");

  if (!art) return;

  const menu = document.createElement("div");

  menu.className = "welcome-menu";

  menu.innerHTML = `
    <button id="welcome-market">
      ✦ MARKET
    </button>

    <button id="welcome-premium">
      REKLAMSIZ OYNA
    </button>
  `;

  art.appendChild(menu);

  function openWelcomeStore(premium) {

    initBloomAudio();
    startBloomMusic();

    const store = $("bloom-store");

    if (!store) return;

    const balance = $("store-bp");

    if (balance) {
      balance.textContent =
        state.points.toLocaleString("tr-TR") + " BP";
    }

    $("store-status").textContent =
      "Mağaza ön izleme sürümü. " +
      "Ödeme sistemi henüz aktif değil.";

    store.hidden = false;
    store.scrollTop = 0;

    if (premium) {

      requestAnimationFrame(() => {

        const section = store.querySelector(
          ".store-premium"
        );

        if (section) {
          section.scrollIntoView({
            behavior: "smooth",
            block: "center"
          });
        }

      });

    }

  }

  $("welcome-market").onclick = () => {
    openWelcomeStore(false);
  };

  $("welcome-premium").onclick = () => {
    openWelcomeStore(true);
  };

})();
// BLOOM — Luxury Market V2

(function installLuxuryMarket() {

  const style = document.createElement("style");

  style.textContent = `
    #bloom-store {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 !important;
      background: #190d24 !important;
      overflow: hidden;
      z-index: 12000 !important;
    }

    #bloom-store[hidden] {
      display: none !important;
    }

    #luxury-market-art {
      position: relative;
      width: min(100vw, 66.6667dvh);
      aspect-ratio: 1024 / 1536;
      flex-shrink: 0;
      background: url("market.jpg")
        center / 100% 100% no-repeat;
    }

    .luxury-market-button {
      position: absolute;
      padding: 0;
      border: none;
      border-radius: 18px;
      background: transparent;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
    }

    .luxury-market-button:active {
      background: #ffffff22;
      box-shadow: 0 0 20px #ffcf7088;
    }

    #luxury-market-status {
      position: absolute;
      bottom: 3%;
      left: 8%;
      width: 84%;
      padding: 12px;
      box-sizing: border-box;
      border: 1px solid #e8c17c;
      border-radius: 12px;
      background: #21102fee;
      color: #ffe0a4;
      font-size: 12px;
      text-align: center;
      z-index: 30;
    }

    #luxury-market-status[hidden] {
      display: none;
    }
  `;

  document.head.appendChild(style);

  const store = $("bloom-store");

  if (!store) return;

  store.innerHTML = `
    <div id="luxury-market-art">

      <button
        class="luxury-market-button"
        id="store-close"
        aria-label="Market'i kapat"
        style="left:87%;top:1%;width:12%;height:8%">
      </button>

      <button
        class="luxury-market-button"
        data-product="premium"
        aria-label="BLOOM Premium"
        style="left:48%;top:37%;width:37%;height:7%">
      </button>

      <button
        class="luxury-market-button"
        data-product="no_ads"
        aria-label="Reklamsız oyun"
        style="left:27%;top:55.5%;width:21%;height:5.5%">
      </button>

      <button
        class="luxury-market-button"
        data-product="unlimited_preview"
        aria-label="Sınırsız görsel"
        style="left:73%;top:55.5%;width:21%;height:5.5%">
      </button>

      <button
        class="luxury-market-button"
        data-product="bp250"
        aria-label="250 BP"
        style="left:5%;top:68%;width:21%;height:18%">
      </button>

      <button
        class="luxury-market-button"
        data-product="bp750"
        aria-label="750 BP"
        style="left:28%;top:68%;width:21%;height:18%">
      </button>

      <button
        class="luxury-market-button"
        data-product="bp2000"
        aria-label="2000 BP"
        style="left:51%;top:68%;width:21%;height:18%">
      </button>

      <button
        class="luxury-market-button"
        data-product="bp5000"
        aria-label="5000 BP"
        style="left:74%;top:68%;width:21%;height:18%">
      </button>

      <button
        class="luxury-market-button"
        id="luxury-restore"
        aria-label="Satın alımları geri yükle"
        style="left:29%;top:87%;width:43%;height:6%">
      </button>

      <div id="luxury-market-status"
        role="status" hidden>
      </div>

      <span id="store-bp" hidden></span>
      <span id="store-status" hidden></span>

    </div>
  `;

  let statusTimer;

  function marketMessage(message) {

    const status = $("luxury-market-status");

    clearTimeout(statusTimer);

    status.textContent = message;
    status.hidden = false;

    setTimeout(() => {
      status.hidden = true;
    }, 3000);

  }

  function openMarket() {

    initBloomAudio();
    startBloomMusic();

    $("luxury-market-status").hidden = true;

    store.hidden = false;

  }

  $("store-close").onclick = () => {

    store.hidden = true;

    $("luxury-market-status").hidden = true;

  };

  store.querySelectorAll(
    "[data-product]"
  ).forEach(button => {

    button.onclick = () => {

      marketMessage(
        "Satın alma sistemi yakında aktif olacak."
      );

    };

  });

  $("luxury-restore").onclick = () => {

    marketMessage(
      "Satın alma sistemi henüz aktif değil."
    );

  };

  document.querySelectorAll(
    ".bloom-store-plus"
  ).forEach(button => {

    button.onclick = event => {

      event.stopPropagation();

      openMarket();

    };

  });

  if ($("welcome-market")) {
    $("welcome-market").onclick = openMarket;
  }

  if ($("welcome-premium")) {
    $("welcome-premium").onclick = openMarket;
  }

})();
// BLOOM — Rewarded Video Button

(function installRewardedVideo() {

  const REWARD_BP = 250;

  const style = document.createElement("style");

  style.textContent = `
    #bloom-reward-video {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 37px;
      height: 37px;
      padding: 3px;
      margin-left: 6px;
      vertical-align: middle;
      border: 1px solid #e8c17c;
      border-radius: 9px;
      background: linear-gradient(
        145deg,#633478,#2c153b
      );
      color: #ffdc91;
      box-shadow:
        inset 0 1px 2px #ffffff33,
        0 0 8px #e8c17c33;
      cursor: pointer;
      touch-action: manipulation;
    }

    #bloom-reward-video svg {
      width: 19px;
      height: 19px;
      flex-shrink: 0;
    }

    #bloom-reward-video span {
      font-size: 9px;
      font-weight: bold;
      line-height: 11px;
    }

    #bloom-reward-video:active {
      transform: scale(.94);
      filter: brightness(1.2);
    }

    #bloom-reward-modal {
      position: fixed;
      inset: 0;
      z-index: 12500;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 25px;
      background: #100819cc;
    }

    #bloom-reward-modal[hidden] {
      display: none !important;
    }

    .bloom-reward-panel {
      width: 100%;
      max-width: 340px;
      box-sizing: border-box;
      padding: 28px 22px;
      border: 1.5px solid #e8c17c;
      border-radius: 24px;
      text-align: center;
      background: radial-gradient(
        ellipse at top,#673577,#21102f
      );
      color: #fff0dc;
      box-shadow: 0 0 35px #e8c17c33;
    }

    .bloom-reward-panel h2 {
      font-family: Georgia,serif;
      color: #ffdc91;
      font-size: 24px;
    }

    .bloom-reward-amount {
      font-family: Georgia,serif;
      font-size: 48px;
      color: #ffdc91;
      text-shadow: 0 0 15px #ffc65a55;
    }

    .bloom-reward-panel p {
      font-size: 14px;
      line-height: 1.6;
      color: #e5d0eb;
    }

    #bloom-watch-ad {
      width: 100%;
      padding: 15px;
      margin-top: 12px;
      border: 1px solid #fff0b5;
      border-radius: 12px;
      background: linear-gradient(
        145deg,#fff0b5,#c18b42
      );
      color: #32183c;
      font-weight: bold;
    }

    #bloom-reward-close {
      margin-top: 16px;
      padding: 10px;
      border: none;
      background: transparent;
      color: #dbc3e4;
    }

    #bloom-reward-status {
      font-size: 12px;
      color: #ffdc91;
      margin-top: 12px;
    }
  `;

  document.head.appendChild(style);

  const balance = $("game-points");

  if (!balance) return;

  const button = document.createElement("button");

  button.id = "bloom-reward-video";

  button.setAttribute(
    "aria-label",
    "Reklam izle 250 BP kazan"
  );

  button.innerHTML = `
    <svg viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6">
      <rect x="3" y="5"
        width="18" height="14" rx="3"/>
      <path d="M10 9 L16 12 L10 15 Z"
        fill="currentColor" stroke="none"/>
    </svg>
    <span>+250</span>
  `;

  const plus = balance.parentElement
    .querySelector(".bloom-store-plus");

  (plus || balance).insertAdjacentElement(
    "afterend", button
  );

  const modal = document.createElement("section");

  modal.id = "bloom-reward-modal";
  modal.hidden = true;

  modal.innerHTML = `
    <div class="bloom-reward-panel">

      <h2>ÜCRETSİZ BP</h2>

      <div class="bloom-reward-amount">
        +${REWARD_BP} BP
      </div>

      <p>
        Kısa bir reklam izle,<br>
        keşfine kaldığın yerden devam et.
      </p>

      <button id="bloom-watch-ad">
        REKLAM İZLE
      </button>

      <div id="bloom-reward-status"></div>

      <button id="bloom-reward-close">
        Şimdi değil
      </button>

    </div>
  `;

  document.body.appendChild(modal);

  button.onclick = event => {

    event.stopPropagation();

    $("bloom-reward-status").textContent = "";

    modal.hidden = false;

  };

  $("bloom-reward-close").onclick = () => {

    modal.hidden = true;

  };

  $("bloom-watch-ad").onclick = () => {

    $("bloom-reward-status").textContent =
      "Ödüllü reklam sistemi yakında aktif olacak.";

  };

})();
// BLOOM — Royal Collections V3

(function installRoyalCollections() {

  const style = document.createElement("style");

  style.textContent = `

    #home {
      background:
        radial-gradient(
          ellipse at 0% 0%,
          #7c245c44, transparent 35%
        ),
        radial-gradient(
          ellipse at 100% 45%,
          #71216c33, transparent 45%
        ),
        linear-gradient(
          160deg,#260d29,#190b22 55%,#290e30
        );

      padding-bottom:
        calc(85px + env(safe-area-inset-bottom));
    }

    #home .topbar {
      min-height: 60px !important;
      padding: 8px 16px !important;
      padding-top:
        max(8px,env(safe-area-inset-top)) !important;
      background: #210d29ee;
      border-bottom: 1px solid #d6a65c44;
      box-shadow: none;
    }

    #home .brand {
      width: 64px;
      height: 48px;
      font-size: 0 !important;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    #home .brand svg {
      width: 58px;
      height: 46px;
      filter: drop-shadow(0 0 8px #ffc66a55);
    }

    #home .wallet {
      padding: 5px 9px;
      min-height: 40px;
      border-radius: 30px;
      border: 1.5px solid #efc77d;
      background: linear-gradient(
        160deg,#65304f,#29102f 65%,#190b22
      );
      color: #fff0d2;
    }

    #home .bloom-store-plus {
      border-radius: 50% !important;
      background: linear-gradient(
        145deg,#b842cc,#6b117e
      ) !important;
      border: 1px solid #f4cd8a !important;
    }

    #home .topbar .icon-button {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      border: 1.5px solid #eac27c;
      background: linear-gradient(
        145deg,#683450,#29102f
      );
    }

    #home .page {
      padding: 12px 12px 20px;
    }

    #home .section-heading:not(.compact) {
      margin: 4px 0 16px;
      text-align: center;
    }

    #home .section-heading .eyebrow {
      display: none;
    }

    #home h1 {
      font-family: Georgia,serif;
      font-size: clamp(28px,8vw,42px);
      font-weight: 400;
      font-style: italic;
      letter-spacing: -1px;
      color: #f5d49a;
      margin: 0;
      text-shadow: 0 2px 8px #0008;
    }

    #home .collection-selector {
      gap: 6px;
      margin-bottom: 15px;
    }

    #home .collection-selector button {
      min-height: 49px;
      border-radius: 16px 16px 12px 12px;
      font-family: Georgia,serif;
      font-size: 23px;
      color: #e9c58e;
      border: 1px solid #b68b56;
      background: linear-gradient(
        160deg,#48203c,#210d29
      );
      box-shadow:
        inset 0 1px 2px #ffe2ad22,
        0 4px 8px #0005;
    }

    #home .collection-selector button.active {
      color: #fff0bb;
      border: 2px solid #ffda91;
      background: linear-gradient(
        160deg,#e663eb,#8d1b9e 35%,#390b48
      );
      box-shadow:
        inset 0 2px 3px #ffffff44,
        0 0 13px #ffc66a66;
    }

    #home .collection-selector button:disabled {
      opacity: .65;
    }

    #home .collection-cover {
      min-height: clamp(190px,55vw,320px);
      border-radius: 23px;
      border: 2px solid #ffda91;
      box-shadow:
        0 0 0 2px #9d663c66,
        0 0 18px #f3b75844,
        0 8px 22px #0007;
    }

    #home .cover-shade {
      background: linear-gradient(
        180deg,
        transparent 10%,
        #210b2b22 35%,
        #210b2bdd 85%,
        #210b2bf5
      );
    }

    #home .collection-details {
      left: 16px;
      right: 16px;
      bottom: 16px;
    }

    #home .collection-details .eyebrow {
      color: #f3c982;
      font-size: 9px;
      letter-spacing: 2px;
    }

    #home .collection-details h2 {
      font-family: Georgia,serif;
      font-size: clamp(24px,7vw,38px);
      font-style: italic;
      color: #ffe1a6;
      margin: 6px 0 12px;
    }

    #home .progress-details {
      color: #f0d9c7;
      font-size: 11px;
    }

    #home .progress-track {
      height: 8px;
      border: 1px solid #d9ad67;
      background: #17091eaa;
    }

    #home #progress-fill {
      background: linear-gradient(
        90deg,#b72cdb,#f981d7,#ffe1a0
      );
    }

    #home .section-heading.compact {
      margin: 19px 0 12px;
      gap: 10px;
    }

    #home .section-heading.compact h2 {
      font-family: Georgia,serif;
      font-size: 25px;
      font-style: italic;
      color: #f6d49b;
    }

    #home .section-heading.compact span {
      color: #e5c7b4;
      font-size: 11px;
    }

    #home .level-grid {
      grid-template-columns:
        repeat(3,minmax(0,1fr));
      gap: 9px;
    }

    #home .level-card {
      aspect-ratio: 3 / 4;
      border-radius: 14px;
      border: 1.5px solid #dcb477;
      box-shadow: 0 5px 12px #0006;
    }

    #home .level-card.current {
      border: 2px solid #ffdf9b;
      box-shadow: 0 0 14px #ffbe6366;
    }

    #home .card-overlay {
      padding: 16px 5px 5px;
      background: linear-gradient(
        transparent,#190a22aa
      );
    }

    #home .card-number {
      font-family: Georgia,serif;
      font-size: 17px;
      color: #ffe3ae;
      border: 1px solid #e8bd7c;
      border-radius: 10px;
      padding: 4px 7px;
      background: linear-gradient(
        145deg,#65304f,#2a102f
      );
    }

    #home .card-status {
      width: 22px;
      height: 22px;
      font-size: 11px;
    }

    #home .locked-content strong {
      font-size: 23px;
      color: #d9b982;
    }

    #home .locked-content small {
      font-size: 8px;
    }

    #home .bottom-navigation {
      width: min(calc(100% - 24px),626px);
      bottom: max(8px,env(safe-area-inset-bottom));
      padding: 4px;
      gap: 4px;
      border: 1.5px solid #d9ae69;
      border-radius: 35px;
      background: linear-gradient(
        160deg,#48203f,#210d29
      );
      box-shadow:
        0 5px 20px #0008,
        inset 0 1px 2px #ffe0a522;
    }

    #home .nav-item {
      min-height: 52px;
      border-radius: 28px;
      padding: 6px 2px;
      gap: 4px;
      font-size: 10px;
      color: #e2c8b0;
    }

    #home .nav-item svg {
      width: 25px;
      height: 25px;
      color: #efc77d;
    }

    #home .nav-item.active {
      border: 1.5px solid #ffda91;
      background: linear-gradient(
        160deg,#c14fbd,#731b79,#3c1046
      );
      box-shadow:
        inset 0 1px 3px #ffffff44,
        0 0 10px #e6ad5b44;
    }

    .welcome-menu {
      top: auto !important;
      bottom: 1% !important;
    }

    @media (max-width:360px) {
      #home .level-grid {
        gap: 6px;
      }

      #home .card-number {
        font-size: 14px;
        padding: 3px 5px;
      }

      #home .card-status {
        width: 19px;
        height: 19px;
      }
    }

  `;

  document.head.appendChild(style);

  // Altin lotus logosu

  const brand = document.querySelector(
    "#home .brand"
  );

  if (brand) {

    brand.setAttribute("aria-label","BLOOM");

    brand.innerHTML = `
      <svg viewBox="0 0 100 75"
        fill="none"
        aria-hidden="true">

        <defs>
          <linearGradient id="royalLotusGold"
            x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"
              stop-color="#fff1b9"/>
            <stop offset="50%"
              stop-color="#eac477"/>
            <stop offset="100%"
              stop-color="#b77a32"/>
          </linearGradient>
        </defs>

        <g stroke="url(#royalLotusGold)"
          stroke-width="2.5"
          stroke-linejoin="round">

          <path d="M50 7
            C25 31 30 48 50 61
            C70 48 75 31 50 7Z"/>

          <path d="M50 61
            C22 58 15 39 17 21
            C35 24 47 39 50 61Z"/>

          <path d="M50 61
            C78 58 85 39 83 21
            C65 24 53 39 50 61Z"/>

          <path d="M50 61
            C26 73 9 57 3 44
            C24 39 39 48 50 61Z"/>

          <path d="M50 61
            C74 73 91 57 97 44
            C76 39 61 48 50 61Z"/>

          <path d="M24 69 Q50 74 76 69"/>

        </g>
      </svg>
    `;

  }

  // Galerim — altin tablo cercevesi

  document.querySelectorAll(
    "#home .nav-item"
  ).forEach(item => {

    if (!item.textContent.includes("Galerim")) {
      return;
    }

    const oldIcon = item.querySelector("svg");

    if (oldIcon) {

      oldIcon.outerHTML = `
        <svg viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
          aria-hidden="true">

          <rect x="3" y="3"
            width="26" height="26" rx="3"/>

          <rect x="6" y="6"
            width="20" height="20" rx="1"/>

          <path d="M3 9 Q9 9 9 3
                   M23 3 Q23 9 29 9
                   M3 23 Q9 23 9 29
                   M23 29 Q23 23 29 23"/>

          <circle cx="20" cy="12" r="2.5"/>

          <path d="M7 24 L13 15
                   L18 21 L22 17 L25 24Z"
            fill="currentColor"
            stroke="none"/>

          <path d="M12 3 L16 1 L20 3
                   M12 29 L16 31 L20 29"/>

        </svg>
      `;

    }

  });

  // Sanat Eserleri yerine Kesifler

  function updateCollectionLabels() {

    document.querySelectorAll(
      "#home .section-heading.compact"
    ).forEach(section => {

      const heading = section.querySelector("h2");

      if (
        heading &&
        heading.textContent.trim() === "Sanat Eserleri"
      ) {

        heading.textContent = "Keşifler";

      }

      if (
        heading &&
        heading.textContent.trim() === "Keşifler"
      ) {

        section.querySelectorAll("span").forEach(span => {

          const text = span.textContent;

          if (text.includes("eser")) {
            span.textContent = text.replace(
              "eser","bölüm"
            );
          }

        });

      }

    });

  }

  updateCollectionLabels();

  const home = $("home");

  if (home) {

    const observer = new MutationObserver(
      updateCollectionLabels
    );

    observer.observe(home,{
      childList: true,
      subtree: true,
      characterData: true
    });

  }

})();
// BLOOM — Bottom Navigation Fix

(function fixBloomNavigation() {

  const style = document.createElement("style");

  style.textContent = `

    #home {
      padding-bottom:
        calc(90px + env(safe-area-inset-bottom))
        !important;
    }

    #home .bottom-navigation {
      position: fixed !important;
      bottom: 0 !important;
      left: 50% !important;
      transform: translateX(-50%) !important;

      width: min(100%,650px) !important;

      padding: 7px 12px !important;
      padding-bottom:
        calc(7px + env(safe-area-inset-bottom))
        !important;

      gap: 8px !important;

      border: none !important;
      border-top: 1px solid #d9ae69 !important;
      border-radius: 0 !important;

      background: linear-gradient(
        180deg,
        #32163d,
        #210d29 55%,
        #190b22
      ) !important;

      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;

      box-shadow:
        0 -8px 20px #16091f88 !important;

      z-index: 50 !important;
    }

    #home .nav-item {
      min-height: 48px !important;
      padding: 6px 3px !important;
      border-radius: 17px !important;
      gap: 4px !important;
      font-size: 10px !important;
    }

    #home .nav-item svg {
      width: 23px !important;
      height: 23px !important;
    }

    #home .nav-item.active {
      background: linear-gradient(
        155deg,
        #a63ca7,
        #671773,
        #391044
      ) !important;

      border: 1px solid #eac27c !important;

      box-shadow:
        inset 0 1px 2px #ffffff33 !important;
    }

  `;

  document.head.appendChild(style);

})();
// BLOOM — Insufficient BP Panel

(function installInsufficientBP() {

  const COST = 50;

  const style = document.createElement("style");

  style.textContent = `

    #bloom-low-bp {
      position: fixed;
      inset: 0;
      z-index: 12600;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: #100619cc;
      backdrop-filter: blur(8px);
    }

    #bloom-low-bp[hidden] {
      display: none !important;
    }

    .low-bp-panel {
      width: 100%;
      max-width: 350px;
      padding: 26px 20px;
      border: 1.5px solid #edc47f;
      border-radius: 25px;
      background: radial-gradient(
        ellipse at top,
        #68304f,
        #32143f 45%,
        #1b0b25
      );
      color: #fff0dc;
      text-align: center;
      box-shadow:
        0 0 30px #e8bd7c33,
        0 20px 50px #0008;
    }

    .low-bp-gem {
      width: 62px;
      height: 62px;
      margin: 0 auto 15px;
      filter: drop-shadow(
        0 0 12px #ffc86c88
      );
    }

    .low-bp-panel h2 {
      font-family: Georgia,serif;
      font-size: 25px;
      font-weight: 400;
      color: #ffe0a2;
      margin-bottom: 12px;
    }

    .low-bp-panel p {
      color: #e2cbe6;
      font-size: 13px;
      line-height: 1.6;
    }

    .low-bp-balance {
      margin: 20px 0;
      padding: 14px;
      border: 1px solid #d9ae6966;
      border-radius: 14px;
      background: #17091e88;
    }

    .low-bp-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 7px 0;
      font-size: 13px;
      color: #e4cce7;
    }

    .low-bp-row strong {
      color: #ffdda0;
      font-size: 16px;
    }

    #low-bp-ad,
    #low-bp-market {
      width: 100%;
      min-height: 48px;
      margin-bottom: 10px;
      border-radius: 13px;
      font-size: 13px;
      font-weight: bold;
      letter-spacing: .3px;
    }

    #low-bp-ad {
      color: #35152d;
      border: 1.5px solid #fff0b5;
      background: linear-gradient(
        155deg,
        #fff0b5,
        #e5bd79,
        #bc843a
      );
      box-shadow: 0 0 14px #e8bd7c33;
    }

    #low-bp-market {
      color: #ffe1a6;
      border: 1px solid #e8bd7c;
      background: linear-gradient(
        155deg,
        #923ca0,
        #541362,
        #30103c
      );
    }

    #low-bp-close {
      width: 100%;
      min-height: 40px;
      background: transparent;
      color: #d7bddd;
      font-size: 13px;
    }

  `;

  document.head.appendChild(style);

  const modal = document.createElement("section");

  modal.id = "bloom-low-bp";
  modal.hidden = true;

  modal.setAttribute("role","dialog");
  modal.setAttribute("aria-modal","true");
  modal.setAttribute(
    "aria-label",
    "Yetersiz BP"
  );

  modal.innerHTML = `

    <div class="low-bp-panel">

      <svg class="low-bp-gem"
        viewBox="0 0 64 64">

        <polygon
          points="32,3 60,30 32,61 4,30"
          fill="#dca64e"
          stroke="#ffe8b0"
          stroke-width="2"/>

        <polygon
          points="32,3 32,30 4,30"
          fill="#fff0ba"/>

        <polygon
          points="32,3 60,30 32,30"
          fill="#edc478"/>

        <polygon
          points="32,30 60,30 32,61"
          fill="#b7792d"/>

        <polygon
          points="4,30 32,30 32,61"
          fill="#e9b968"/>

      </svg>

      <h2>Keşfin Yarım Kalmasın</h2>

      <p>
        Bu yardım için yeterli BP'n
        bulunmuyor.
      </p>

      <div class="low-bp-balance">

        <div class="low-bp-row">
          <span>Mevcut bakiye</span>
          <strong id="low-bp-current">
            0 BP
          </strong>
        </div>

        <div class="low-bp-row">
          <span>Gerekli bakiye</span>
          <strong>50 BP</strong>
        </div>

      </div>

      <button id="low-bp-ad">
        REKLAM İZLE · +250 BP
      </button>

      <button id="low-bp-market">
        MARKET'E GİT
      </button>

      <button id="low-bp-close">
        Yardımsız devam et
      </button>

    </div>

  `;

  document.body.appendChild(modal);

  function openLowBP() {

    $("low-bp-current").textContent =
      state.points.toLocaleString("tr-TR")
      + " BP";

    modal.hidden = false;

  }

  ["hint","preview"].forEach(id => {

    const button = $(id);

    if (!button) return;

    button.addEventListener(
      "click",
      event => {

        const developer =
          location.hostname === "gncsmn.github.io"
          && new URLSearchParams(
            location.search
          ).get("developer") === "1";

        if (developer) return;

        if (state.points < COST) {

          event.preventDefault();
          event.stopImmediatePropagation();

          openLowBP();

        }

      },
      true
    );

  });

  $("low-bp-close").onclick = () => {

    modal.hidden = true;

  };

  $("low-bp-ad").onclick = () => {

    const rewardButton =
      $("bloom-reward-video");

    if (rewardButton) {

      modal.hidden = true;
      rewardButton.click();

    }

  };

  $("low-bp-market").onclick = () => {

    const storeButton =
      document.querySelector(
        ".bloom-store-plus"
      );

    if (storeButton) {

      modal.hidden = true;
      storeButton.click();

    }

  };

})();
// BLOOM — Royal Achievements

(function installRoyalAchievements() {

  const milestones = [
    {name:"İlk Keşif",goal:1,x:25.5,y:38},
    {name:"Sanat Tutkusu",goal:10,x:50,y:38},
    {name:"Koleksiyon Ustası",goal:50,x:74.5,y:38},
    {name:"Büyük Kaşif",goal:100,x:25.5,y:62.5},
    {name:"Sanat Uzmanı",goal:200,x:50,y:62.5},
    {name:"BLOOM Efsanesi",goal:250,x:74.5,y:62.5}
  ];

  const style = document.createElement("style");

  style.textContent = `

    #bloom-achievements {
      padding: 18px 12px 24px;
      color: #ffe1a6;
      background:
        radial-gradient(
          ellipse at top,
          #78304f66,
          transparent 55%
        );
    }

    #bloom-achievements h1 {
      text-align: center;
      font-family: Georgia,serif;
      font-style: italic;
      font-size: 36px;
      color: #ffe1a6;
      margin: 0 0 8px;
    }

    .royal-ach-subtitle {
      text-align: center;
      color: #e5c8b7;
      font-family: Georgia,serif;
      font-style: italic;
      font-size: 15px;
      margin-bottom: 22px;
    }

    .royal-ach-progress {
      padding: 17px;
      border: 1.5px solid #e8bc76;
      border-radius: 20px;
      background: linear-gradient(
        145deg,#53203e,#210d29
      );
      box-shadow: 0 0 16px #e8bc7622;
      margin-bottom: 24px;
    }

    .royal-ach-progress-label {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      margin: 9px 0;
    }

    .royal-ach-track {
      height: 10px;
      border-radius: 20px;
      border: 1px solid #d9ae69;
      background: #18091f;
      overflow: hidden;
    }

    .royal-ach-fill {
      height: 100%;
      border-radius: 20px;
      background: linear-gradient(
        90deg,#a51dd1,#ed72cd,#ffe0a0
      );
      box-shadow: 0 0 12px #ffcf79;
      transition: width .7s ease;
    }

    .royal-ach-grid {
      display: grid;
      grid-template-columns:
        repeat(3,minmax(0,1fr));
      gap: 10px;
    }

    .royal-ach-card {
      position: relative;
      min-width: 0;
      padding: 9px 5px 14px;
      border: 1.5px solid #a27a50;
      border-radius: 18px;
      text-align: center;
      background: linear-gradient(
        150deg,#51263f,#240e30
      );
      box-shadow: 0 5px 14px #0006;
    }

    .royal-ach-medal {
      position: relative;
      width: 100%;
      aspect-ratio: 1;
      border-radius: 50%;
      background-image:
        url("achievements.jpg");
      background-repeat: no-repeat;
      background-size: 580% auto;
      filter: grayscale(.8)
        brightness(.65);
    }

    .royal-ach-card.earned {
      border-color: #ffdc8e;
      box-shadow:
        0 0 15px #ffc66a66,
        inset 0 0 12px #ffc66a22;
    }

    .royal-ach-card.earned
    .royal-ach-medal {
      filter: brightness(1.12)
        drop-shadow(0 0 7px #ffc66a88);
    }

    .royal-ach-card h3 {
      font-family: Georgia,serif;
      font-style: italic;
      font-weight: 400;
      font-size: clamp(12px,3.5vw,17px);
      color: #ffe0a0;
      margin: 10px 0 7px;
    }

    .royal-ach-card p {
      font-size: 10px;
      color: #d9c0d5;
      margin: 0;
    }

    .royal-ach-status {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 25px;
      height: 25px;
      margin: -13px 4px 0 auto;
      position: relative;
      border: 1px solid #d9ae69;
      border-radius: 50%;
      background: #3d1b43;
      font-size: 12px;
      z-index: 2;
    }

    .earned .royal-ach-status {
      color: #fff1bd;
      background: linear-gradient(
        145deg,#d5a044,#80501d
      );
    }

    .royal-ach-footer {
      text-align: center;
      color: #d9ae69;
      font-size: 23px;
      margin: 25px 0 5px;
    }

  `;

  document.head.appendChild(style);

  function renderRoyalAchievements(page) {

    const count = new Set(
      state.completed || []
    ).size;

    const earned = milestones.filter(
      item => count >= item.goal
    ).length;

    const percent = Math.round(
      earned / milestones.length * 100
    );

    let panel = page.querySelector(
      "#bloom-achievements"
    );

    if (!panel) {

      page.innerHTML = "";

      panel = document.createElement("div");
      panel.id = "bloom-achievements";

      page.appendChild(panel);

    }

    panel.innerHTML = `

      <h1>Başarılar</h1>

      <div class="royal-ach-subtitle">
        Her keşif, yeni bir zafer.
      </div>

      <div class="royal-ach-progress">

        <strong>♛ Başarı İlerlemesi</strong>

        <div class="royal-ach-progress-label">
          <span>
            ${earned} / 6 Tamamlandı
          </span>
          <span>%${percent}</span>
        </div>

        <div class="royal-ach-track">
          <div class="royal-ach-fill"
            style="width:${percent}%">
          </div>
        </div>

      </div>

      <div class="royal-ach-grid">

        ${milestones.map(item => {

          const unlocked =
            count >= item.goal;

          return `

            <article class="royal-ach-card
              ${unlocked ? "earned" : ""}">

              <div class="royal-ach-medal"
                style="
                  background-position:
                  ${item.x}% ${item.y}%;
                ">
              </div>

              <div class="royal-ach-status">
                ${unlocked ? "✓" : "🔒"}
              </div>

              <h3>${item.name}</h3>

              <p>
                ${Math.min(count,item.goal)}
                / ${item.goal} bölüm
              </p>

            </article>

          `;

        }).join("")}

      </div>

      <div class="royal-ach-footer">
        ─── ❖ ───
      </div>

    `;

  }

  function updateAchievements() {

    const home = $("home");

    if (!home) return;

    const active = home.querySelector(
      ".nav-item.active"
    );

    if (
      !active ||
      !active.textContent.includes("Başarılar")
    ) return;

    const pages = Array.from(
      home.querySelectorAll(".page")
    );

    const page = pages.find(element =>
      !element.hidden &&
      getComputedStyle(element).display
        !== "none" &&
      element.getClientRects().length > 0
    );

    if (page) {
      renderRoyalAchievements(page);
    }

  }

  document.querySelectorAll(
    "#home .nav-item"
  ).forEach(button => {

    button.addEventListener("click",() => {

      setTimeout(updateAchievements,100);

    });

  });

})();
// BLOOM — Royal Medal Upgrade

(function upgradeRoyalMedals() {

  const style = document.createElement("style");

  style.textContent = `

    #bloom-achievements {
      padding: 16px 8px 24px !important;
      background:
        radial-gradient(
          ellipse at top,
          #81345b55,
          transparent 65%
        );
    }

    #home #bloom-achievements h1 {
      display: block !important;
      visibility: visible !important;
      position: relative !important;
      font-family: Georgia,serif;
      font-size: 36px !important;
      font-style: italic;
      text-align: center;
      color: #ffe0a2;
      margin: 0 0 8px !important;
    }

    #bloom-achievements h1::before,
    #bloom-achievements h1::after {
      content: "❧";
      display: inline-block;
      font-size: 24px;
      color: #e7b86d;
      margin: 0 9px;
    }

    #bloom-achievements h1::after {
      transform: scaleX(-1);
    }

    .royal-ach-subtitle {
      display: block !important;
      visibility: visible !important;
      margin-bottom: 18px !important;
      color: #efd5b4 !important;
    }

    .royal-ach-progress {
      border: 1.5px solid #edc47e !important;
      border-radius: 20px !important;
      background: linear-gradient(
        145deg,
        #65304f,
        #32132f,
        #210d29
      ) !important;
      box-shadow:
        inset 0 1px 4px #ffe1a633,
        0 5px 18px #0005 !important;
      margin-bottom: 20px !important;
    }

    .royal-ach-grid {
      gap: 9px !important;
    }

    .royal-ach-card {
      padding: 9px 4px 12px !important;
      border-radius: 18px !important;
      border: 1.5px solid #c89c61 !important;
      background: radial-gradient(
        ellipse at top,
        #67304e,
        #35142f 55%,
        #230e2d
      ) !important;
      box-shadow:
        inset 0 1px 3px #ffe0a222,
        0 5px 12px #0006 !important;
    }

    .royal-ach-medal {
      width: 100% !important;
      aspect-ratio: 1 !important;
      border-radius: 0 !important;
      background-image:
        url("bloom-medals.png") !important;
      background-size: 300% 200% !important;
      background-repeat: no-repeat !important;
      filter:
        saturate(.8)
        brightness(.85) !important;
    }

    .royal-ach-card:nth-child(1)
    .royal-ach-medal {
      background-position: 0% 0% !important;
    }

    .royal-ach-card:nth-child(2)
    .royal-ach-medal {
      background-position: 50% 0% !important;
    }

    .royal-ach-card:nth-child(3)
    .royal-ach-medal {
      background-position: 100% 0% !important;
    }

    .royal-ach-card:nth-child(4)
    .royal-ach-medal {
      background-position: 0% 100% !important;
    }

    .royal-ach-card:nth-child(5)
    .royal-ach-medal {
      background-position: 50% 100% !important;
    }

    .royal-ach-card:nth-child(6)
    .royal-ach-medal {
      background-position: 100% 100% !important;
    }

    .royal-ach-card.earned {
      border-color: #ffe1a0 !important;
      box-shadow:
        0 0 17px #ffc66a66,
        inset 0 0 14px #ffc66a22 !important;
    }

    .royal-ach-card.earned
    .royal-ach-medal {
      filter:
        brightness(1.1)
        saturate(1.15)
        drop-shadow(
          0 0 7px #ffc66a99
        ) !important;
    }

    .royal-ach-card h3 {
      min-height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: clamp(
        12px,3.6vw,17px
      ) !important;
      line-height: 1.15;
      margin: 7px 0 !important;
    }

    .royal-ach-card p {
      font-size: 11px !important;
      color: #e6cfc5 !important;
    }

    .royal-ach-status {
      width: 24px !important;
      height: 24px !important;
      border: 1.5px solid #e6bd7b !important;
      background: #3b193e;
      font-size: 11px !important;
    }

    .royal-ach-footer {
      color: #e7bd7a !important;
      margin: 20px 0 5px !important;
    }

  `;

  document.head.appendChild(style);

})();
// BLOOM — Royal Garden Achievements

(function installRoyalGarden() {

  const style = document.createElement("style");

  style.textContent = `

    #home #bloom-achievements {

      position: relative;
      isolation: isolate;
      padding: 20px 12px 18px !important;
      border-radius: 0;

      background:
        linear-gradient(
          90deg,
          #210d2922,
          #210d29bb 18%,
          #210d29dd 50%,
          #210d29bb 82%,
          #210d2922
        ),
        url("bloom-background.jpg")
        center center / cover no-repeat
        !important;

    }

    #bloom-achievements::before {

      content: "❧  Başarılar  ❧";
      display: block;
      text-align: center;
      font-family: Georgia,serif;
      font-style: italic;
      font-size: clamp(26px,8vw,40px);
      color: #ffe0a0;
      text-shadow:
        0 2px 5px #18091f,
        0 0 15px #ffc66a55;
      margin: 0 0 7px;

    }

    #bloom-achievements h1 {
      display: none !important;
    }

    #bloom-achievements
    .royal-ach-subtitle {

      display: none !important;

    }

    .royal-ach-progress::before {

      content: "Her keşif, yeni bir zafer.";
      display: block;
      text-align: center;
      font-family: Georgia,serif;
      font-style: italic;
      font-size: 13px;
      color: #efd5b4;
      margin-bottom: 13px;

    }

    #bloom-achievements
    .royal-ach-progress {

      padding: 13px !important;
      margin-bottom: 14px !important;

      background: linear-gradient(
        145deg,
        #65304fee,
        #32132ff5,
        #210d29f5
      ) !important;

      border: 1.5px solid #ffda91 !important;

      box-shadow:
        0 0 14px #ffc66a33,
        inset 0 1px 4px #ffe0a244
        !important;

    }

    #bloom-achievements
    .royal-ach-grid {

      gap: 8px !important;

    }

    #bloom-achievements
    .royal-ach-card {

      padding: 6px 4px 10px !important;
      border-radius: 17px !important;

      background: radial-gradient(
        ellipse at top,
        #67304ef5,
        #35142ff5 55%,
        #230e2df5
      ) !important;

      border: 1.5px solid #dfb16e !important;

    }

    #bloom-achievements
    .royal-ach-medal {

      width: 94% !important;
      margin: 0 auto !important;

    }

    #bloom-achievements
    .royal-ach-status {

      position: absolute !important;
      top: 43%;
      right: 7px;
      margin: 0 !important;
      width: 22px !important;
      height: 22px !important;

    }

    #bloom-achievements
    .royal-ach-card h3 {

      min-height: 32px !important;
      margin: 5px 0 !important;
      font-size: clamp(
        12px,3.5vw,17px
      ) !important;

    }

    #bloom-achievements
    .royal-ach-card p {

      margin: 0 !important;
      font-size: 11px !important;

    }

    #bloom-achievements
    .royal-ach-card.earned {

      border-color: #ffe3a4 !important;

      animation:
        bloomMedalGlow 3s ease-in-out
        infinite;

    }

    @keyframes bloomMedalGlow {

      0%,100% {

        box-shadow:
          0 0 8px #ffc66a44,
          inset 0 0 8px #ffc66a22;

      }

      50% {

        box-shadow:
          0 0 19px #ffc66a88,
          inset 0 0 15px #ffc66a44;

      }

    }

    #bloom-achievements
    .royal-ach-footer {

      margin: 15px 0 0 !important;
      color: #ffda91 !important;
      text-shadow: 0 0 10px #ffc66a;

    }

    @media (prefers-reduced-motion: reduce) {

      #bloom-achievements
      .royal-ach-card.earned {

        animation: none !important;

      }

    }

  `;

  document.head.appendChild(style);

})();
// BLOOM — Final Achievements Layout

(function fixRoyalAchievementsLayout() {

  const style = document.createElement("style");

  style.textContent = `

    #home #bloom-achievements h1 {
      display: none !important;
    }

    #home #bloom-achievements {

      width: calc(100% + 24px) !important;
      margin: -12px -12px 0 !important;
      box-sizing: border-box !important;
      padding: 12px 14px 14px !important;

      background:
        linear-gradient(
          90deg,
          #210d2922,
          #210d29bb 22%,
          #210d29dd 50%,
          #210d29bb 78%,
          #210d2922
        ),
        url("bloom-background.jpg")
        center / 100% 100% no-repeat
        !important;

    }

    #home #bloom-achievements::before {

      content: "❧  Başarılar  ❧";
      font-size: clamp(24px,7.5vw,36px);
      margin: 0 0 10px !important;
      line-height: 1.2;

    }

    #home #bloom-achievements
    .royal-ach-progress {

      padding: 10px 12px !important;
      margin-bottom: 12px !important;

    }

    #home #bloom-achievements
    .royal-ach-progress::before {

      margin-bottom: 8px !important;
      font-size: 12px !important;

    }

    #home #bloom-achievements
    .royal-ach-progress-label {

      margin: 6px 0 !important;
      font-size: 12px !important;

    }

    #home #bloom-achievements
    .royal-ach-track {

      height: 7px !important;

    }

    #home #bloom-achievements
    .royal-ach-grid {

      gap: 8px !important;

    }

    #home #bloom-achievements
    .royal-ach-card {

      padding: 5px 4px 9px !important;
      min-height: 0 !important;
      height: auto !important;
      aspect-ratio: auto !important;

    }

    #home #bloom-achievements
    .royal-ach-medal {

      width: 84% !important;
      margin: 0 auto !important;

    }

    #home #bloom-achievements
    .royal-ach-status {

      top: auto !important;
      bottom: 53px !important;
      right: 5px !important;
      width: 19px !important;
      height: 19px !important;
      font-size: 10px !important;

    }

    #home #bloom-achievements
    .royal-ach-card h3 {

      min-height: 29px !important;
      margin: 3px 0 !important;
      font-size: clamp(
        12px,3.4vw,16px
      ) !important;

    }

    #home #bloom-achievements
    .royal-ach-card p {

      font-size: 10px !important;
      line-height: 1.3 !important;

    }

    #home #bloom-achievements
    .royal-ach-footer {

      margin: 9px 0 0 !important;
      font-size: 17px !important;

    }

  `;

  document.head.appendChild(style);

})();
// BLOOM — Royal Garden Collection Theme

(function installRoyalGardenTheme() {

  const style = document.createElement("style");

  style.textContent = `

    #home.bloom-garden-theme {

      background:

        linear-gradient(
          90deg,
          #210d2933,
          #210d29bb 22%,
          #210d29dd 50%,
          #210d29bb 78%,
          #210d2933
        ),

        url("bloom-background.jpg")
        center top / cover no-repeat

        !important;

      background-attachment: fixed !important;

    }

    #home.bloom-garden-theme .page {

      background: transparent !important;

    }

    #home.bloom-garden-theme .topbar {

      background: linear-gradient(
        145deg,
        #32152f,
        #210d29
      ) !important;

    }

    #home.bloom-garden-theme
    .section-heading:not(.compact) h1 {

      text-shadow:
        0 2px 5px #18091f,
        0 0 15px #ffc66a55;

    }

    #home.bloom-garden-theme
    .section-heading:not(.compact) h1::before {

      content: "❧";
      display: inline-block;
      color: #e8bd7c;
      font-size: .55em;
      margin-right: 8px;

    }

    #home.bloom-garden-theme
    .section-heading:not(.compact) h1::after {

      content: "❧";
      display: inline-block;
      color: #e8bd7c;
      font-size: .55em;
      margin-left: 8px;
      transform: scaleX(-1);

    }

    #home.bloom-garden-theme
    .level-card.locked {

      background: radial-gradient(
        ellipse at top,
        #59304bf5,
        #32152ff5,
        #230e2df5
      ) !important;

      border-color: #cba36b !important;

    }

    #home.bloom-garden-theme
    .section-heading.compact {

      padding: 8px 0;

      border-bottom:
        1px solid #e8bd7c55;

      text-shadow: 0 2px 5px #18091f;

    }

    #home.bloom-garden-theme
    .gallery-card {

      border: 1.5px solid #e8bd7c !important;
      border-radius: 16px !important;

      box-shadow:
        0 0 0 2px #a8753b44,
        0 5px 15px #0007 !important;

    }

    #home.bloom-garden-theme
    .collection-selector button {

      background: linear-gradient(
        160deg,
        #48203cf5,
        #210d29f5
      );

    }

    #home.bloom-garden-theme
    .collection-selector button.active {

      background: linear-gradient(
        160deg,
        #e663eb,
        #8d1b9e 35%,
        #390b48
      );

    }

  `;

  document.head.appendChild(style);

  const home = document.getElementById("home");

  if (!home) return;

  function updateGardenTheme() {

    const active = home.querySelector(
      ".nav-item.active"
    );

    const label = active
      ? active.textContent.trim()
      : "";

    home.classList.toggle(
      "bloom-garden-theme",
      !label.includes("Başarılar")
    );

  }

  updateGardenTheme();

  home.querySelectorAll(
    ".nav-item"
  ).forEach(button => {

    button.addEventListener(
      "click",
      () => {

        setTimeout(updateGardenTheme,100);

      }
    );

  });

})();
// BLOOM — Premium Settings

(function installPremiumSettings() {

  const SETTINGS_KEY = "bloom_settings_v1";

  let preferences = {
    music: true,
    sound: true,
    vibration: true
  };

  try {
    preferences = {
      ...preferences,
      ...JSON.parse(
        localStorage.getItem(SETTINGS_KEY)
        || "{}"
      )
    };
  } catch (error) {}

  const style = document.createElement("style");

  style.textContent = `

    #bloom-settings {
      position: fixed;
      inset: 0;
      z-index: 11900;
      overflow-y: auto;
      padding: 20px 16px;
      padding-top: max(
        20px,env(safe-area-inset-top)
      );
      padding-bottom: max(
        24px,env(safe-area-inset-bottom)
      );
      background:
        linear-gradient(
          #210d2999,
          #210d29dd,
          #190b22ee
        ),
        url("bloom-background.jpg")
        center / cover no-repeat;
      color: #ffe0a6;
    }

    #bloom-settings[hidden] {
      display: none !important;
    }

    .bloom-settings-inner {
      max-width: 480px;
      margin: auto;
    }

    .bloom-settings-header {
      position: relative;
      text-align: center;
      padding: 10px 0 20px;
    }

    .bloom-settings-header h2 {
      font-family: Georgia,serif;
      font-style: italic;
      font-weight: 400;
      font-size: 36px;
      margin: 0;
      color: #ffe0a2;
    }

    #bloom-settings-close {
      position: absolute;
      right: 0;
      top: 5px;
      width: 38px;
      height: 38px;
      border: 1px solid #e8bd7c;
      border-radius: 50%;
      background: linear-gradient(
        145deg,#68304f,#29102f
      );
      color: #ffe0a2;
      font-size: 24px;
    }

    .bloom-settings-group {
      padding: 5px 14px;
      margin-bottom: 17px;
      border: 1.5px solid #d9ae69;
      border-radius: 20px;
      background: linear-gradient(
        145deg,#53203ef5,#210d29f5
      );
      box-shadow: 0 5px 18px #0005;
    }

    .bloom-settings-label {
      font-size: 10px;
      letter-spacing: 2px;
      color: #e8bd7c;
      margin: 15px 5px 10px;
    }

    .bloom-setting-row {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 55px;
      border-bottom: 1px solid #e8bd7c22;
      font-size: 14px;
      color: #ffe5c5;
    }

    .bloom-setting-row:last-child {
      border-bottom: none;
    }

    .bloom-setting-icon {
      width: 25px;
      text-align: center;
      font-size: 22px;
      color: #efc77d;
    }

    .bloom-setting-name {
      flex: 1;
    }

    .bloom-setting-switch {
      position: relative;
      width: 46px;
      height: 26px;
      flex-shrink: 0;
      border-radius: 30px;
      border: 1px solid #b68b56;
      background: #25112f;
      transition: background .2s;
    }

    .bloom-setting-switch::after {
      content: "";
      position: absolute;
      top: 3px;
      left: 3px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #b39bba;
      transition: transform .2s;
    }

    .bloom-setting-switch.on {
      background: linear-gradient(
        145deg,#c14fbd,#731b79
      );
    }

    .bloom-setting-switch.on::after {
      transform: translateX(20px);
      background: #ffe0a2;
    }

    .bloom-setting-link {
      width: 100%;
      background: transparent;
      text-align: left;
      padding: 0;
    }

    .bloom-setting-arrow {
      color: #e8bd7c;
      font-size: 23px;
    }

    .bloom-settings-brand {
      text-align: center;
      margin: 26px 0 12px;
    }

    .bloom-settings-brand svg {
      width: 75px;
      height: 60px;
      margin-bottom: 8px;
    }

    .bloom-settings-brand strong {
      display: block;
      font-family: Georgia,serif;
      font-size: 26px;
      letter-spacing: 8px;
      font-weight: 400;
    }

    .bloom-settings-brand small {
      display: block;
      font-size: 10px;
      letter-spacing: 3px;
      margin-top: 6px;
      color: #d9ae69;
    }

    .bloom-settings-version {
      font-size: 11px;
      color: #bfa7c5;
      margin-top: 18px;
    }

    #bloom-settings-status {
      text-align: center;
      font-size: 12px;
      color: #ffe0a2;
      padding: 8px;
    }

  `;

  document.head.appendChild(style);

  const panel = document.createElement("section");

  panel.id = "bloom-settings";
  panel.hidden = true;

  panel.setAttribute("role","dialog");
  panel.setAttribute("aria-modal","true");
  panel.setAttribute("aria-label","Ayarlar");

  const brand = document.querySelector(
    "#home .brand"
  );

  const logo = brand
    ? brand.innerHTML
    : "✧";

  panel.innerHTML = `

    <div class="bloom-settings-inner">

      <div class="bloom-settings-header">

        <h2>❧ Ayarlar ❧</h2>

        <button id="bloom-settings-close"
          aria-label="Kapat">×</button>

      </div>

      <div class="bloom-settings-label">
        SES VE DENEYİM
      </div>

      <div class="bloom-settings-group">

        ${[
          ["music","♫","Oyun Müziği"],
          ["sound","♪","Ses Efektleri"],
          ["vibration","◈","Titreşim"]
        ].map(([key,icon,name]) => `

          <div class="bloom-setting-row">

            <span class="bloom-setting-icon">
              ${icon}
            </span>

            <span class="bloom-setting-name">
              ${name}
            </span>

            <button
              class="bloom-setting-switch"
              data-setting="${key}"
              role="switch"
              aria-label="${name}">
            </button>

          </div>

        `).join("")}

      </div>

      <div class="bloom-settings-label">
        PREMIUM VE DESTEK
      </div>

      <div class="bloom-settings-group">

        ${[
          ["premium","♛","BLOOM Premium"],
          ["restore","↻","Satın Alımları Geri Yükle"],
          ["privacy","◇","Gizlilik Politikası"],
          ["terms","▤","Kullanım Koşulları"],
          ["contact","✉","Bize Ulaşın"]
        ].map(([key,icon,name]) => `

          <button
            class="bloom-setting-row bloom-setting-link"
            data-action="${key}">

            <span class="bloom-setting-icon">
              ${icon}
            </span>

            <span class="bloom-setting-name">
              ${name}
            </span>

            <span class="bloom-setting-arrow">
              ›
            </span>

          </button>

        `).join("")}

      </div>

      <div id="bloom-settings-status"
        role="status"></div>

      <div class="bloom-settings-brand">

        ${logo}

        <strong>BLOOM</strong>
        <small>ORIGINALS</small>

        <div class="bloom-settings-version">
          Versiyon 1.0
        </div>

      </div>

    </div>

  `;

  document.body.appendChild(panel);

  function updateSwitches() {

    panel.querySelectorAll(
      "[data-setting]"
    ).forEach(button => {

      const enabled =
        !!preferences[button.dataset.setting];

      button.classList.toggle(
        "on",enabled
      );

      button.setAttribute(
        "aria-checked",String(enabled)
      );

    });

  }

  panel.querySelectorAll(
    "[data-setting]"
  ).forEach(button => {

    button.onclick = () => {

      const key = button.dataset.setting;

      preferences[key] = !preferences[key];

      try {
        localStorage.setItem(
          SETTINGS_KEY,
          JSON.stringify(preferences)
        );
      } catch (error) {}

      updateSwitches();

    };

  });

  function openSettings() {

    updateSwitches();

    document.getElementById(
      "bloom-settings-status"
    ).textContent = "";

    panel.hidden = false;
    panel.scrollTop = 0;

  }

  document.getElementById(
    "bloom-settings-close"
  ).onclick = () => {

    panel.hidden = true;

  };

  const settingsButton =
    document.querySelector(
      "#home .topbar .icon-button"
    );

  if (settingsButton) {

    settingsButton.addEventListener(
      "click",
      event => {

        event.preventDefault();
        event.stopImmediatePropagation();

        openSettings();

      },
      true
    );

  }

  panel.querySelectorAll(
    "[data-action]"
  ).forEach(button => {

    button.onclick = () => {

      const action = button.dataset.action;

      const status = document.getElementById(
        "bloom-settings-status"
      );

      if (action === "premium") {

        const storeButton =
          document.querySelector(
            ".bloom-store-plus"
          );

        if (storeButton) {
          panel.hidden = true;
          storeButton.click();
        }

        return;

      }

      const messages = {
        restore:
          "Satın alma sistemi henüz etkin değil.",
        privacy:
          "Gizlilik politikası hazırlanıyor.",
        terms:
          "Kullanım koşulları hazırlanıyor.",
        contact:
          "Destek bağlantısı hazırlanıyor."
      };

      status.textContent =
        messages[action] || "";

    };

  });

  updateSwitches();

})();
// BLOOM — Audio Preferences

(function connectBloomAudioSettings() {

  const SETTINGS_KEY = "bloom_settings_v1";

  function getPreferences() {

    try {

      return {
        music: true,
        sound: true,
        vibration: true,
        ...JSON.parse(
          localStorage.getItem(SETTINGS_KEY)
          || "{}"
        )
      };

    } catch (error) {

      return {
        music: true,
        sound: true,
        vibration: true
      };

    }

  }

  let musicDepth = 0;

  const musicTimers = new Set();

  if (typeof bloomTone === "function") {

    const originalTone = bloomTone;

    bloomTone = function(...args) {

      const settings = getPreferences();

      if (musicDepth > 0) {

        if (!settings.music) return;

      } else {

        if (!settings.sound) return;

      }

      return originalTone.apply(this,args);

    };

  }

  if (typeof bloomSound === "function") {

    const originalSound = bloomSound;

    bloomSound = function(...args) {

      if (!getPreferences().sound) return;

      return originalSound.apply(this,args);

    };

  }

  function stopTrackedMusic() {

    musicTimers.forEach(timer => {

      clearInterval(timer);

    });

    musicTimers.clear();

  }

  if (typeof startBloomMusic === "function") {

    const originalStartMusic = startBloomMusic;

    startBloomMusic = function(...args) {

      if (!getPreferences().music) return;

      const originalInterval =
        window.setInterval;

      window.setInterval = function(
        callback,delay,...params
      ) {

        if (typeof callback !== "function") {

          return originalInterval.call(
            window,callback,delay,...params
          );

        }

        const timer = originalInterval.call(

          window,

          function(...values) {

            if (!getPreferences().music) {
              return;
            }

            musicDepth++;

            try {

              return callback.apply(
                this,values
              );

            } finally {

              musicDepth--;

            }

          },

          delay,
          ...params

        );

        musicTimers.add(timer);

        return timer;

      };

      musicDepth++;

      try {

        return originalStartMusic.apply(
          this,args
        );

      } finally {

        musicDepth--;

        window.setInterval =
          originalInterval;

      }

    };

  }

  function applyAudioPreferences() {

    const settings = getPreferences();

    if (settings.music) {

      if (
        typeof startBloomMusic === "function"
      ) {

        startBloomMusic();

      }

    }

  }

  const panel = document.getElementById(
    "bloom-settings"
  );

  if (panel) {

    panel.querySelectorAll(
      "[data-setting]"
    ).forEach(button => {

      button.addEventListener(
        "click",
        () => {

          if (
            button.dataset.setting === "music"
          ) {

            setTimeout(
              applyAudioPreferences,0
            );

          }

        }
      );

    });

  }

  document.addEventListener(
    "visibilitychange",
    () => {

      if (!document.hidden) {

        applyAudioPreferences();

      }

    }
  );

})();
// BLOOM — Native Haptic Feedback

(function installBloomHaptics() {

  function vibrationEnabled() {

    try {

      const settings = JSON.parse(
        localStorage.getItem(
          "bloom_settings_v1"
        ) || "{}"
      );

      return settings.vibration !== false;

    } catch (error) {

      return true;

    }

  }

  function feedback(type = "light") {

    if (!vibrationEnabled()) return;

    const capacitor = window.Capacitor;

    if (!capacitor?.isNativePlatform?.()) {
      return;
    }

    const haptics = capacitor.Plugins?.Haptics;

    if (!haptics) return;

    try {

      let result;

      if (type === "success") {

        result = haptics.notification({
          type: "SUCCESS"
        });

      } else if (type === "warning") {

        result = haptics.notification({
          type: "WARNING"
        });

      } else {

        result = haptics.impact({
          style: "LIGHT"
        });

      }

      Promise.resolve(result).catch(() => {});

    } catch (error) {}

  }

  window.bloomHaptic = feedback;

  let previousCompleted = new Set(
    state.completed || []
  ).size;

  let previousPuzzle = JSON.stringify(
    state.puzzles || {}
  );

  const originalSave = save;

  save = function(...args) {

    const result = originalSave.apply(
      this,args
    );

    const completed = new Set(
      state.completed || []
    ).size;

    const puzzle = JSON.stringify(
      state.puzzles || {}
    );

    if (completed > previousCompleted) {

      feedback("success");

    } else if (puzzle !== previousPuzzle) {

      const game = document.getElementById(
        "game"
      );

      if (
        game &&
        !game.hidden &&
        getComputedStyle(game).display
          !== "none" &&
        !document.querySelector(
          "#board.bloom-intro"
        )
      ) {

        feedback("light");

      }

    }

    previousCompleted = completed;
    previousPuzzle = puzzle;

    return result;

  };

  const lowBP = document.getElementById(
    "bloom-low-bp"
  );

  if (lowBP) {

    new MutationObserver(() => {

      if (!lowBP.hidden) {

        feedback("warning");

      }

    }).observe(lowBP, {

      attributes: true,
      attributeFilter: ["hidden"]

    });

  }

  const vibrationSwitch =
    document.querySelector(
      '#bloom-settings [data-setting="vibration"]'
    );

  if (vibrationSwitch) {

    vibrationSwitch.addEventListener(
      "click",
      () => {

        if (vibrationEnabled()) {

          feedback("light");

        }

      }
    );

  }

})();
// BLOOM — Legal and Support Links

(function connectBloomLegalPages() {

  const base =
    "https://gncsmn.github.io/BLOOM-Game/";

  const links = {

    privacy: base + "privacy.html",

    terms: base + "terms.html",

    contact:
      "mailto:aligncsmn@icloud.com"
      + "?subject=BLOOM%20Destek"

  };

  const panel = document.getElementById(
    "bloom-settings"
  );

  if (!panel) return;

  async function openExternal(url) {

    try {

      const capacitor = window.Capacitor;

      const browser =
        capacitor?.Plugins?.Browser;

      if (
        browser &&
        url.startsWith("https://")
      ) {

        await browser.open({url});

        return;

      }

      if (url.startsWith("mailto:")) {

        window.location.href = url;

        return;

      }

      window.open(url,"_blank");

    } catch (error) {

      const status =
        document.getElementById(
          "bloom-settings-status"
        );

      if (status) {

        status.textContent =
          "Bağlantı açılamadı. "
          + "aligncsmn@icloud.com";

      }

    }

  }

  panel.querySelectorAll(
    "[data-action]"
  ).forEach(button => {

    const action = button.dataset.action;

    if (!links[action]) return;

    button.onclick = () => {

      openExternal(links[action]);

    };

  });

  const supportButton =
    document.createElement("button");

  supportButton.className =
    "bloom-setting-row bloom-setting-link";

  supportButton.innerHTML = `

    <span class="bloom-setting-icon">
      ♧
    </span>

    <span class="bloom-setting-name">
      Destek Merkezi
    </span>

    <span class="bloom-setting-arrow">
      ›
    </span>

  `;

  supportButton.onclick = () => {

    openExternal(base + "support.html");

  };

  const contactButton =
    panel.querySelector(
      '[data-action="contact"]'
    );

  if (contactButton) {

    contactButton.after(supportButton);

  }

})();
