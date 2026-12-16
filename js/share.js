// "Share your rank": draws a 1080 × 1080 card of one person's standing on a <canvas>, entirely in
// the browser. Nothing is uploaded. The text helpers are kept free of the DOM so they can be tested.

export const CARD_SIZE = 1080;

const COLORS = {
  ink: "#f3f5f4",
  mute: "#a7b2b9",
  navy: "#15263a",
  line: "rgba(255, 255, 255, 0.16)",
};

// Same medal colours as the podium
const MEDALS = ["#f7d070", "#ced9e9", "#efad83"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return n + (["th", "st", "nd", "rd"][n % 10] ?? "th");
}

// "28 Dec 2026" in IST, the sprint's own time zone, whatever the reader's clock says
export function formatCardDate(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const ist = new Date(t + 5.5 * 3600_000);
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
}

// Everything the card says about a person, as plain strings.
// `person` is a row from rankBoard(); `context` says which board and which snapshot it came from.
export function shareCardText(person, { board = "all", final = false, generatedAt } = {}) {
  const solved = person.solved ?? {};
  const easy = Number(solved.easy) || 0;
  const medium = Number(solved.medium) || 0;
  const hard = Number(solved.hard) || 0;
  const date = generatedAt ? formatCardDate(generatedAt) : "";
  return {
    handle: String(person.handle),
    rank: person.rank ? `#${person.rank}` : null,
    place: person.rank ? `${ordinal(person.rank)} place` : "Not ranked yet",
    board: board === "first" ? "1st-year board" : "Overall board",
    points: plural(Number(person.points) || 0, "point"),
    issues: plural(easy + medium + hard, "issue") + " solved",
    tiers: [
      ["Easy", easy],
      ["Medium", medium],
      ["Hard", hard],
    ],
    stamp: final ? "Final standings" : date ? `Live standings · ${date}` : "Live standings",
    medal: person.rank && person.rank <= 3 ? MEDALS[person.rank - 1] : MEDALS[0],
  };
}

// Picks the largest font size from maxSize down to minSize at which `text` fits `maxWidth`, and
// shortens it with an ellipsis if even minSize is too wide. `measure(text, size)` returns a width.
export function fitText(measure, text, maxWidth, maxSize, minSize) {
  for (let size = maxSize; size >= minSize; size -= 2) {
    if (measure(text, size) <= maxWidth) return { text, size };
  }
  let cut = text;
  while (cut.length > 1 && measure(`${cut}…`, minSize) > maxWidth) cut = cut.slice(0, -1);
  return { text: `${cut}…`, size: minSize };
}

// The fonts the page already loads. The card waits for them so it never falls back to a system font.
const FONTS = [
  '700 40px "Poppins"',
  '600 40px "Poppins"',
  '500 40px "Inter"',
  '500 40px "JetBrains Mono"',
];

export async function fontsReady(doc = document) {
  if (!doc.fonts) return;
  await Promise.all(FONTS.map((f) => doc.fonts.load(f).catch(() => null)));
}

// avatars.githubusercontent.com answers with `Access-Control-Allow-Origin: *`, so with
// crossOrigin set the avatar doesn't taint the canvas. github.com/<handle>.png redirects without
// that header, which is why it isn't used here. A missing avatar resolves to null.
export function loadAvatar(handle, { timeoutMs = 4000 } = {}) {
  return new Promise((resolve) => {
    const img = new Image();
    const done = (value) => {
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    img.crossOrigin = "anonymous";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = `https://avatars.githubusercontent.com/${encodeURIComponent(handle)}?size=320`;
  });
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawBackground(ctx, S) {
  const base = ctx.createLinearGradient(0, 0, S * 0.6, S);
  base.addColorStop(0, "#1c2a37");
  base.addColorStop(0.55, "#111f30");
  base.addColorStop(1, "#0d1a2a");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  // The same warm haze as the page background
  for (const [x, y, r, color] of [
    [0.16, 0.44, 0.42, "rgba(120, 118, 82, 0.5)"],
    [0.7, 0.3, 0.36, "rgba(110, 108, 78, 0.38)"],
    [0.88, 0.82, 0.4, "rgba(70, 82, 90, 0.45)"],
  ]) {
    const g = ctx.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  // Grid, fading out from the top right
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 1;
  const fade = ctx.createRadialGradient(S * 0.82, S * 0.18, 0, S * 0.82, S * 0.18, S * 0.5);
  fade.addColorStop(0, "rgba(255, 255, 255, 0.09)");
  fade.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.strokeStyle = fade;
  for (let p = 0; p <= S; p += 40) {
    ctx.beginPath();
    ctx.moveTo(p + 0.5, 0);
    ctx.lineTo(p + 0.5, S);
    ctx.moveTo(0, p + 0.5);
    ctx.lineTo(S, p + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // Dot screen
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  for (let y = 6; y < S; y += 14) {
    for (let x = 6; x < S; x += 14) ctx.fillRect(x, y, 1.5, 1.5);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawAvatar(ctx, avatar, handle, cx, cy, r, ring) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.strokeStyle = ring;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = COLORS.navy;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (avatar) {
    ctx.drawImage(avatar, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 ${Math.round(r * 0.9)}px Poppins, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(handle.charAt(0).toUpperCase(), cx, cy + r * 0.05);
  }
  ctx.restore();
}

// Draws the card. `avatar` and `logo` are loaded images or null.
export function drawShareCard(canvas, text, { avatar = null, logo = null } = {}) {
  const S = CARD_SIZE;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  const M = 88; // outer margin
  drawBackground(ctx, S);

  // Header: logo and event name, board on the right
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (logo) ctx.drawImage(logo, M, M - 4, 66, 56);
  ctx.fillStyle = COLORS.ink;
  ctx.font = "600 38px Poppins, sans-serif";
  ctx.fillText("MergeFest 2026", M + (logo ? 86 : 0), M + 40);
  ctx.textAlign = "right";
  ctx.fillStyle = COLORS.mute;
  ctx.font = "500 30px Inter, sans-serif";
  ctx.fillText(text.board, S - M, M + 38);

  // Avatar and handle
  const cy = 340;
  drawAvatar(ctx, avatar, text.handle, S / 2, cy, 112, text.medal);
  const measure = (t, size) => {
    ctx.font = `500 ${size}px "JetBrains Mono", monospace`;
    return ctx.measureText(t).width;
  };
  const handle = fitText(measure, `@${text.handle}`, S - 2 * M, 56, 30);
  ctx.textAlign = "center";
  ctx.fillStyle = COLORS.ink;
  ctx.font = `500 ${handle.size}px "JetBrains Mono", monospace`;
  ctx.fillText(handle.text, S / 2, cy + 112 + 84);

  // Rank: the biggest thing on the card. People on 0 points have none, so they get words instead.
  if (text.rank) {
    ctx.fillStyle = text.medal;
    ctx.font = "700 190px Poppins, sans-serif";
    ctx.fillText(text.rank, S / 2, 745);
  } else {
    ctx.fillStyle = COLORS.ink;
    ctx.font = "600 84px Poppins, sans-serif";
    ctx.fillText(text.place, S / 2, 715);
  }
  ctx.fillStyle = COLORS.mute;
  ctx.font = "500 34px Inter, sans-serif";
  ctx.fillText(`${text.points} · ${text.issues}`, S / 2, 805);

  // Easy / medium / hard chips
  const chipW = 220;
  const chipH = 72;
  const gap = 24;
  let x = S / 2 - (chipW * 3 + gap * 2) / 2;
  for (const [label, n] of text.tiers) {
    roundRect(ctx, x, 850, chipW, chipH, 18);
    ctx.fillStyle = "rgba(12, 24, 38, 0.62)";
    ctx.fill();
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.ink;
    ctx.font = "600 32px Poppins, sans-serif";
    ctx.fillText(`${n} ${label}`, x + chipW / 2, 850 + 47);
    x += chipW + gap;
  }

  // Footer
  ctx.font = "500 26px Inter, sans-serif";
  ctx.fillStyle = COLORS.mute;
  ctx.textAlign = "left";
  ctx.fillText(text.stamp, M, S - 64);
  ctx.textAlign = "right";
  ctx.fillText("mergefest.channeli.in/leaderboard", S - M, S - 64);
}

const avatars = new Map();
let logoPromise = null;

// Loads what a card needs: the avatar (none for mock handles, which aren't real accounts), the
// logo and the fonts. Avatars are cached, so retyping a handle doesn't fetch it again.
export async function loadCardAssets(handle, { mock = false, logoUrl = "assets/mg.png" } = {}) {
  const key = handle.toLowerCase();
  if (!mock && !avatars.has(key)) avatars.set(key, loadAvatar(handle));
  logoPromise ??= loadImage(logoUrl);
  const [avatar, logo] = await Promise.all([
    mock ? null : avatars.get(key),
    logoPromise,
    fontsReady(),
  ]);
  return { avatar, logo };
}

export function cardFileName(handle) {
  return `mergefest-2026-${String(handle).replace(/[^\w-]/g, "")}.png`;
}

// Finds the person a typed handle means: an exact match, ignoring case and a leading "@".
export function findPerson(people, typed) {
  const handle = String(typed ?? "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  if (!handle) return null;
  return people.find((p) => p.handle.toLowerCase() === handle) ?? null;
}

function canShareFiles() {
  try {
    const probe = new File([""], "probe.png", { type: "image/png" });
    return (
      typeof navigator.share === "function" && navigator.canShare?.({ files: [probe] }) === true
    );
  } catch {
    return false;
  }
}

// Wires up the "Share your rank" button and its dialog.
// `current()` returns { people, board, final, generatedAt } for the board on screen, or null.
// `query()` returns what's typed in the search box, to fill the handle in for the reader.
export function setupShare({ current, query, mock }) {
  const $ = (id) => document.getElementById(id);
  const open = $("shareOpen");
  const dialog = $("shareDialog");
  const input = $("shareHandle");
  const list = $("shareHandles");
  const hint = $("shareHint");
  const canvas = $("shareCanvas");
  const send = $("shareSend");
  const download = $("shareDownload");
  if (!open || !dialog || typeof dialog.showModal !== "function") {
    open?.remove();
    return;
  }

  const sharing = canShareFiles();
  send.hidden = !sharing;
  let token = 0;
  let blob = null;
  let fileName = "";
  let url = "";
  let timer = 0;

  function setReady(ready) {
    canvas.hidden = !ready;
    send.disabled = !ready;
    download.hidden = !ready;
    if (!ready && url) {
      URL.revokeObjectURL(url);
      url = "";
      download.removeAttribute("href");
    }
  }

  async function update() {
    const mine = ++token;
    const state = current();
    const typed = input.value.trim();
    const person = state ? findPerson(state.people, typed) : null;
    setReady(false);
    blob = null;
    if (!state) {
      hint.textContent = "The standings haven't loaded yet.";
      return;
    }
    if (!typed) {
      hint.textContent = "Type your GitHub handle to make your image.";
      return;
    }
    if (!person) {
      hint.textContent =
        state.board === "first"
          ? `No one called "${typed}" on the 1st-year board. 2nd years can switch to Overall.`
          : `No one called "${typed}" on this board.`;
      return;
    }
    hint.textContent = "Making your image…";
    const text = shareCardText(person, state);
    const assets = await loadCardAssets(person.handle, { mock });
    if (mine !== token) return;
    drawShareCard(canvas, text, assets);
    canvas.setAttribute(
      "aria-label",
      `${text.handle}: ${text.rank ?? text.place} on the ${text.board}, ${text.points}, ${text.issues}. ${text.stamp}.`,
    );
    const made = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (mine !== token || !made) return;
    blob = made;
    fileName = cardFileName(person.handle);
    url = URL.createObjectURL(blob);
    download.href = url;
    download.download = fileName;
    hint.textContent = sharing ? "Ready. Share it or save it." : "Ready. Download it to share.";
    setReady(true);
  }

  function scheduleUpdate() {
    clearTimeout(timer);
    timer = setTimeout(update, 150);
  }

  open.addEventListener("click", () => {
    const state = current();
    list.innerHTML = "";
    for (const p of state?.people ?? []) {
      const option = document.createElement("option");
      option.value = p.handle;
      list.append(option);
    }
    // Searching for yourself first fills the handle in
    const typed = query().trim();
    const exact = state && findPerson(state.people, typed);
    const matches = state
      ? state.people.filter((p) => p.handle.toLowerCase().includes(typed.toLowerCase()))
      : [];
    const guess = exact ?? (typed && matches.length === 1 ? matches[0] : null);
    if (guess) input.value = guess.handle;
    dialog.showModal();
    update();
  });

  input.addEventListener("input", scheduleUpdate);

  send.addEventListener("click", async () => {
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    try {
      await navigator.share({ files: [file], title: "My MergeFest 2026 rank" });
    } catch (e) {
      // Closing the share sheet isn't an error; anything else falls back to the download
      if (e?.name !== "AbortError") download.click();
    }
  });

  dialog.addEventListener("close", () => {
    token++;
    setReady(false);
  });
}
