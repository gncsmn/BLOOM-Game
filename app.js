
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
  points: 100,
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

