
"use strict";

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

let state = {
  points: 100,
  unlocked: 1,
  completed: [],
  puzzles: {}
};

try {
  const saved = JSON.parse(
    localStorage.getItem(KEY)
  );

  if (saved) {
    state = { ...state, ...saved };
  }
} catch {}

let map = Math.ceil(state.unlocked / 50);
let level = 1;
let size = 3;
let order = [];
let tiles = [];
let selected = null;
let finished = false;
let ready = false;
let source = "";
let timer = null;
let seconds = 0;
let previewTimer = null;
let session = 0;

function save() {
  try {
    localStorage.setItem(
      KEY, JSON.stringify(state)
    );
  } catch {}

  $("points").textContent = state.points;
}

function notify(text) {
  $("message").textContent = text;
}

function haptic(ms = 15) {
  if (navigator.vibrate) {
    navigator.vibrate(ms);
  }
}

function renderHome() {
  save();

  $("maps").replaceChildren();

  romans.forEach((name, i) => {
    const button = document.createElement("button");

    button.textContent = name;

    button.disabled =
      i + 1 > Math.ceil(state.unlocked / 50);

    if (map === i + 1) {
      button.className = "active";
    }

    button.onclick = () => {
      map = i + 1;
      renderHome();
    };

    $("maps").appendChild(button);
  });

  $("map-title").textContent = names[map - 1];

  const first = (map - 1) * 50 + 1;
  const last = map * 50;

  const completed = state.completed.filter(
    n => n >= first && n <= last
  ).length;

  $("progress").textContent =
    completed + " / 50 TAMAMLANDI";

  const container = document.createElement("div");

  container.className = "map-path";

  const height = 5600;

  container.style.height = height + "px";

  const positions = [];

  for (let i = 0; i < 50; i++) {
    positions.push({
      x: 50 + Math.sin(i * .9) * 27,
      y: height - 65 - i * 110
    });
  }

  const ns = "http://www.w3.org/2000/svg";

  const svg = document.createElementNS(ns, "svg");

  svg.setAttribute(
    "viewBox", `0 0 100 ${height}`
  );

  svg.setAttribute(
    "preserveAspectRatio", "none"
  );

  let d = "";

  positions.forEach((p, i) => {
    if (!i) {
      d = `M ${p.x} ${p.y}`;
    } else {
      const prev = positions[i - 1];
      const mid = (prev.y + p.y) / 2;

      d += ` C ${prev.x} ${mid},` +
        `${p.x} ${mid},${p.x} ${p.y}`;
    }
  });

  [
    ["#29152f", 24],
    ["#9d713e", 16],
    ["#e8c17d", 8],
    ["#fff0c5", 2]
  ].forEach(([color, width]) => {
    const path = document.createElementNS(
      ns, "path"
    );

    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", width);
    path.setAttribute("stroke-linecap", "round");

    path.setAttribute(
      "vector-effect", "non-scaling-stroke"
    );

    svg.appendChild(path);
  });

  container.appendChild(svg);

  let current = null;

  positions.forEach((p, i) => {
    const id = first + i;
    const button = document.createElement("button");

    button.className = "level";

    button.style.left = p.x + "%";
    button.style.top = p.y + "px";

    button.textContent = id;

    const small = document.createElement("small");

    if (state.completed.includes(id)) {
      button.classList.add("completed");
      small.textContent = "✓";
    } else if (id > state.unlocked) {
      button.disabled = true;
      small.textContent = "🔒";
    } else {
      button.classList.add("current");
      small.textContent = "✦";
      current = button;
    }

    button.appendChild(small);

    button.onclick = () => start(id);

    container.appendChild(button);
  });

  $("level-map").replaceChildren(container);

  requestAnimationFrame(() => {
    const area = $("level-map");

    area.scrollTop = current
      ? current.offsetTop - area.clientHeight * .7
      : area.scrollHeight;
  });

  const target = Math.min(
    last, Math.max(first, state.unlocked)
  );

  $("play").textContent =
    `Seviye ${target} · Oyna ▶`;

  $("play").onclick = () => start(target);
}

function gridSize(id) {
  if (id <= 20) return 3;
  if (id <= 70) return 4;
  if (id <= 120) return 5;
  if (id <= 180) return 6;
  return 8;
}

function shuffle(count) {
  const list = Array.from(
    { length: count }, (_, i) => i
  );

  do {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(
        Math.random() * (i + 1)
      );

      [list[i], list[j]] = [list[j], list[i]];
    }
  } while (list.every((v, i) => v === i));

  return list;
}

function imagePath(id) {
  return "level-" +
    String(id).padStart(3, "0") + ".jpg";
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        const canvas =
          document.createElement("canvas");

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
          w, h
        );

        resolve(canvas.toDataURL(
          "image/jpeg", .94
        ));
      } catch (error) {
        reject(error);
      }
    };

    img.onerror = reject;
    img.src = path;
  });
}

function updateTimer() {
  const minutes = String(
    Math.floor(seconds / 60)
  ).padStart(2, "0");

  const secs = String(
    seconds % 60
  ).padStart(2, "0");

  $("timer").textContent =
    minutes + ":" + secs;
}

function closePreview() {
  clearTimeout(previewTimer);
  $("preview-modal").hidden = true;
}

async function start(id) {
  if (id > state.unlocked || id > 250) return;

  const token = ++session;

  clearInterval(timer);
  closePreview();

  level = id;
  size = gridSize(id);

  selected = null;
  finished = false;
  ready = false;
  seconds = 0;

  $("home").hidden = true;
  $("game").hidden = false;
  $("next").hidden = true;

  $("hint").disabled = true;
  $("preview").disabled = true;

  $("level-title").textContent =
    "Seviye " + id;

  $("board").replaceChildren();

  updateTimer();

  notify("Puzzle hazırlanıyor...");

  try {
    const image = await loadImage(imagePath(id));

    if (token !== session) return;

    source = image;

    const saved = state.puzzles[id];

    const valid = Array.isArray(saved) &&
      saved.length === size * size &&
      new Set(saved).size === saved.length &&
      saved.every(v =>
        Number.isInteger(v) &&
        v >= 0 && v < size * size
      );

    order = valid
      ? saved.slice()
      : shuffle(size * size);

    ready = true;

    $("original-image").src = source;
    $("hint").disabled = false;
    $("preview").disabled = false;

    renderPuzzle();

    state.puzzles[level] = order.slice();
    save();

    notify("Parçaları sürükleyerek birleştir.");

    timer = setInterval(() => {
      seconds++;
      updateTimer();
    }, 1000);

    checkComplete();

  } catch {
    if (token !== session) return;

    notify("Bu seviyenin görseli henüz eklenmedi.");
  }
}

function renderPuzzle() {
  const board = $("board");

  board.replaceChildren();

  tiles = [];

  order.forEach((piece, position) => {
    const tile = document.createElement("button");

    tile.className = "tile";

    tile.style.width = 100 / size + "%";
    tile.style.height = 100 / size + "%";

    tile.style.left =
      (position % size) * 100 / size + "%";

    tile.style.top =
      Math.floor(position / size) *
      100 / size + "%";

    tile.style.backgroundImage =
      `url("${source}")`;

    tile.style.backgroundSize =
      `${size * 100}% ${size * 100}%`;

    tile.style.backgroundPosition =
      `${(piece % size) * 100 / (size - 1)}% ` +
      `${Math.floor(piece / size) *
      100 / (size - 1)}%`;

    if (selected === position) {
      tile.classList.add("selected");
    }

    tile.setAttribute(
      "aria-label", "Parça " + (position + 1)
    );

    tile.onpointerdown = event => {
      drag(event, tile, position);
    };

    tile.onkeydown = event => {
      if (
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        select(position);
      }
    };

    tiles.push(tile);
    board.appendChild(tile);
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
  if (!ready || finished) return;

  event.preventDefault();

  const x = event.clientX;
  const y = event.clientY;
  const pointer = event.pointerId;

  let moved = false;

  tile.setPointerCapture(pointer);

  tile.onpointermove = e => {
    if (e.pointerId !== pointer) return;

    const dx = e.clientX - x;
    const dy = e.clientY - y;

    if (Math.hypot(dx, dy) > 7) {
      moved = true;
    }

    if (moved) {
      tile.classList.add("dragging");

      tile.style.transform =
        `translate(${dx}px, ${dy}px)`;
    }
  };

  function cleanup() {
    tile.style.transform = "";
    tile.classList.remove("dragging");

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

    const rect =
      $("board").getBoundingClientRect();

    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (
      px < 0 || py < 0 ||
      px >= rect.width ||
      py >= rect.height
    ) return;

    const col = Math.floor(
      px / rect.width * size
    );

    const row = Math.floor(
      py / rect.height * size
    );

    swap(from, row * size + col);
  };
}

function swap(a, b) {
  if (!ready || finished || a === b) return;

  [order[a], order[b]] = [order[b], order[a]];

  selected = null;

  state.puzzles[level] = order.slice();

  save();
  haptic();

  renderPuzzle();
  checkComplete();
}

function checkComplete() {
  if (
    !ready || finished ||
    !order.every((v, i) => v === i)
  ) return;

  finished = true;

  clearInterval(timer);
  closePreview();

  let reward = 0;

  if (!state.completed.includes(level)) {
    reward = {
      3: 30,
      4: 50,
      5: 75,
      6: 100,
      8: 150
    }[size];

    if (level % 50 === 0) {
      reward += 500;
    }

    state.completed.push(level);
    state.points += reward;

    state.unlocked = Math.min(
      250,
      Math.max(state.unlocked, level + 1)
    );
  }

  delete state.puzzles[level];

  save();

  tiles.forEach(tile => {
    tile.style.border = "none";
    tile.disabled = true;
  });

  $("hint").disabled = true;
  $("preview").disabled = true;

  notify(
    reward
      ? `✦ Harika! +${reward} BP kazandın.`
      : "✦ Seviye tamamlandı!"
  );

  $("next").hidden = false;

  $("next").textContent = level < 250
    ? "Sonraki Seviye ▶"
    : "Haritaya Dön";

  haptic(80);
}

$("hint").onclick = () => {
  if (!ready || finished) return;

  if (state.points < 25) {
    notify("Yetersiz puan · 25 BP gerekli.");
    return;
  }

  const wrong = order.findIndex(
    (v, i) => v !== i
  );

  if (wrong === -1) return;

  state.points -= 25;

  swap(wrong, order.indexOf(wrong));

  if (!finished) {
    notify("✦ Bir parça doğru yerleştirildi.");
  }
};

$("preview").onclick = () => {
  if (!ready || finished) return;

  if (state.points < 10) {
    notify("Yetersiz puan · 10 BP gerekli.");
    return;
  }

  state.points -= 10;

  save();

  $("preview-modal").hidden = false;

  clearTimeout(previewTimer);

  previewTimer = setTimeout(
    closePreview, 5000
  );
};

$("close-preview").onclick = closePreview;

function home() {
  session++;

  ready = false;

  clearInterval(timer);
  closePreview();

  $("game").hidden = true;
  $("home").hidden = false;

  map = Math.ceil(state.unlocked / 50);

  renderHome();
}

$("back").onclick = home;

$("next").onclick = () => {
  if (!finished) return;

  if (level < 250) {
    start(level + 1);
  } else {
    home();
  }
};

renderHome();

// BLOOM - Sade oyun ekrani

const topbar = document.querySelector(".topbar");
const wallet = document.querySelector(".wallet");
const gameHeader = document.querySelector(".game-header");

const mobileStyle = document.createElement("style");

mobileStyle.textContent = `
  #timer {
    display: none !important;
  }

  #game .wallet {
    font-size: 12px;
    padding: 9px 12px;
    white-space: nowrap;
  }

  #game .game-header {
    min-height: 54px;
  }

  #game #board {
    width: min(100%, 420px, 44dvh);
  }
`;

document.head.appendChild(mobileStyle);

function updateGameLayout() {
  const playing = !$("game").hidden;

  if (playing) {
    gameHeader.appendChild(wallet);
    topbar.hidden = true;
    clearInterval(timer);
  } else {
    topbar.appendChild(wallet);
    topbar.hidden = false;
  }
}

const layoutObserver = new MutationObserver(
  updateGameLayout
);

layoutObserver.observe($("game"), {
  attributes: true,
  attributeFilter: ["hidden"]
});

const originalUpdateTimer = updateTimer;

updateTimer = function () {
  clearInterval(timer);
};

updateGameLayout();


// BLOOM - Otomatik parca birlestirme

function connected(a, b) {
  const ax = a % size;
  const ay = Math.floor(a / size);
  const bx = b % size;
  const by = Math.floor(b / size);

  const dx = bx - ax;
  const dy = by - ay;

  if (Math.abs(dx) + Math.abs(dy) !== 1) {
    return false;
  }

  const p = order[a];
  const q = order[b];

  return (
    q % size - p % size === dx &&
    Math.floor(q / size) -
    Math.floor(p / size) === dy
  );
}

function getGroup(position) {
  const group = new Set([position]);
  const queue = [position];

  while (queue.length) {
    const p = queue.shift();

    const neighbors = [
      p - 1,
      p + 1,
      p - size,
      p + size
    ];

    neighbors.forEach(n => {
      if (
        n >= 0 &&
        n < order.length &&
        !group.has(n) &&
        connected(p, n)
      ) {
        group.add(n);
        queue.push(n);
      }
    });
  }

  return [...group];
}

const baseRenderPuzzle = renderPuzzle;

renderPuzzle = function () {
  baseRenderPuzzle();

  tiles.forEach((tile, p) => {
    tile.style.backgroundOrigin = "border-box";
    tile.style.backgroundClip = "border-box";

    const sides = [
      ["Left", p - 1],
      ["Right", p + 1],
      ["Top", p - size],
      ["Bottom", p + size]
    ];

    sides.forEach(([side, n]) => {
      if (
        n >= 0 &&
        n < order.length &&
        connected(p, n)
      ) {
        tile.style[
          "border" + side + "Color"
        ] = "transparent";
      }
    });
  });
};

function moveGroup(from, to) {
  if (!ready || finished || from === to) return;

  const group = getGroup(from);

  const dx = to % size - from % size;

  const dy = Math.floor(to / size) -
    Math.floor(from / size);

  const targets = [];

  for (const p of group) {
    const x = p % size + dx;
    const y = Math.floor(p / size) + dy;

    if (
      x < 0 || x >= size ||
      y < 0 || y >= size
    ) {
      return;
    }

    targets.push(y * size + x);
  }

  const old = order.slice();
  const next = order.slice();

  const empty = group.filter(
    p => !targets.includes(p)
  );

  const displaced = targets.filter(
    p => !group.includes(p)
  );

  group.forEach((p, i) => {
    next[targets[i]] = old[p];
  });

  empty.forEach((p, i) => {
    next[p] = old[displaced[i]];
  });

  order = next;
  selected = null;

  state.puzzles[level] = order.slice();

  save();
  renderPuzzle();
  haptic(25);

  const newGroup = getGroup(to);

  if (newGroup.length > group.length) {
    newGroup.forEach(p => {
      tiles[p].animate(
        [
          { filter: "brightness(1.4)" },
          { filter: "brightness(1)" }
        ],
        { duration: 350 }
      );
    });

    notify("✦ Parçalar birleşti!");
  }

  checkComplete();
}

select = function (position) {
  if (!ready || finished) return;

  if (selected === null) {
    selected = position;
    renderPuzzle();
  } else if (selected === position) {
    selected = null;
    renderPuzzle();
  } else {
    moveGroup(selected, position);
  }
};

drag = function (event, tile, from) {
  if (!ready || finished) return;

  event.preventDefault();

  const group = getGroup(from);
  const pointer = event.pointerId;
  const x = event.clientX;
  const y = event.clientY;

  let moved = false;

  tile.setPointerCapture(pointer);

  tile.onpointermove = e => {
    if (e.pointerId !== pointer) return;

    const dx = e.clientX - x;
    const dy = e.clientY - y;

    if (Math.hypot(dx, dy) > 7) {
      moved = true;
    }

    if (!moved) return;

    group.forEach(p => {
      tiles[p].classList.add("dragging");

      tiles[p].style.transform =
        `translate(${dx}px, ${dy}px)`;
    });
  };

  function cleanup() {
    group.forEach(p => {
      tiles[p].classList.remove("dragging");
      tiles[p].style.transform = "";
    });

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

    const rect =
      $("board").getBoundingClientRect();

    const dx = Math.round(
      (e.clientX - x) /
      (rect.width / size)
    );

    const dy = Math.round(
      (e.clientY - y) /
      (rect.height / size)
    );

    const col = from % size + dx;

    const row =
      Math.floor(from / size) + dy;

    if (
      col < 0 || col >= size ||
      row < 0 || row >= size
    ) {
      return;
    }

    moveGroup(from, row * size + col);
  };
};
