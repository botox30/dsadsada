const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const root = __dirname;
const uploadsDir = path.join(root, "uploads");
const port = Number(process.env.PORT || 4173);

const defaultSettings = {
  maxPlayers: 8,
  beatMinutes: 10,
  vocalMinutes: 20,
  submitSeconds: 120,
  canReceiveOwnBeat: false,
  forceDifferentReceiver: true,
  lobbyName: "Red Room",
  lobbyAccess: "public",
  lobbyCode: "SW8080",
  titleDraw: true,
  category: "Street freestyle",
  customTitles: "ostatnia noc\nmiasto bez snu\nczerwony neon",
};

const lobbies = new Map();
const eventClients = new Set();

fs.mkdirSync(uploadsDir, { recursive: true });

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname === "/api/events") return handleEvents(req, res);
    if (url.pathname === "/api/state" && req.method === "GET") return sendJson(res, publicState());
    if (url.pathname === "/api/lobbies" && req.method === "POST") return createLobby(req, res);
    if (url.pathname.startsWith("/api/lobbies/")) return handleLobbyRoute(req, res, url);

    return serveStatic(url, res);
  } catch (error) {
    console.error(error);
    sendJson(res, { error: "Server error" }, 500);
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Song Wars multiplayer server: http://localhost:${port}`);
});

function handleEvents(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });
  res.write(`data: ${JSON.stringify(publicState())}\n\n`);
  eventClients.add(res);
  req.on("close", () => eventClients.delete(res));
}

async function handleLobbyRoute(req, res, url) {
  const [, , , lobbyId, action] = url.pathname.split("/");
  const lobby = lobbies.get(lobbyId);
  if (!lobby) return sendJson(res, { error: "Lobby not found" }, 404);

  if (!action && req.method === "GET") return sendJson(res, publicLobby(lobby));
  if (action === "join" && req.method === "POST") return joinLobby(req, res, lobby);
  if (action === "settings" && req.method === "PATCH") return updateLobbySettings(req, res, lobby);
  if (action === "start" && req.method === "POST") return startGame(req, res, lobby);
  if (action === "phase" && req.method === "POST") return updatePhase(req, res, lobby);
  if (action === "beat" && req.method === "POST") return submitBeat(req, res, lobby);
  if (action === "shuffle" && req.method === "POST") return shuffleLobby(req, res, lobby);
  if (action === "vocal-phase" && req.method === "POST") return startVocalSubmit(req, res, lobby);
  if (action === "vocal" && req.method === "POST") return submitVocal(req, res, lobby);
  if (action === "finalize-vocals" && req.method === "POST") return finalizeVocals(req, res, lobby);
  if (action === "rating" && req.method === "POST") return updateRating(req, res, lobby);

  return sendJson(res, { error: "Not found" }, 404);
}

async function createLobby(req, res) {
  const body = await readJson(req);
  const host = cleanName(body.playerName) || "Host";
  const settings = normalizeSettings({ ...defaultSettings, ...body.settings, lobbyName: `${host}'s Room` });
  const id = `lobby-${crypto.randomBytes(4).toString("hex")}`;
  const lobby = {
    id,
    host,
    settings,
    players: [host],
    phase: "setup",
    beats: [],
    vocals: [],
    assignments: [],
    ratings: {},
    ratingIndex: 0,
    createdAt: Date.now(),
  };

  lobbies.set(id, lobby);
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function joinLobby(req, res, lobby) {
  const body = await readJson(req);
  const player = cleanName(body.playerName);
  if (!player) return sendJson(res, { error: "Nick is required" }, 400);
  if (lobby.players.length >= lobby.settings.maxPlayers && !lobby.players.includes(player)) {
    return sendJson(res, { error: "Lobby is full" }, 400);
  }
  if (!lobby.players.includes(player)) lobby.players.push(player);
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function updateLobbySettings(req, res, lobby) {
  const body = await readJson(req);
  lobby.settings = normalizeSettings({ ...lobby.settings, ...body.settings });
  if (Array.isArray(body.players)) {
    lobby.players = unique(body.players.map(cleanName).filter(Boolean));
  }
  lobby.players = unique(lobby.players).slice(0, lobby.settings.maxPlayers);
  if (lobby.settings.lobbyAccess !== "public") {
    lobbies.delete(lobby.id);
  }
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function startGame(req, res, lobby) {
  lobby.phase = "making";
  lobby.beats = lobby.players.map((author) => ({
    author,
    title: `${author}_beat.wav`,
    fileName: "",
    url: "",
    submitted: false,
  }));
  lobby.vocals = [];
  lobby.assignments = [];
  lobby.ratings = {};
  lobby.ratingIndex = 0;
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function updatePhase(req, res, lobby) {
  const body = await readJson(req);
  lobby.phase = body.phase || lobby.phase;
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function submitBeat(req, res, lobby) {
  const body = await readJson(req);
  const author = cleanName(body.author);
  const beat = lobby.beats.find((item) => item.author === author);
  if (!beat) return sendJson(res, { error: "Beat slot not found" }, 404);

  beat.submitted = true;
  beat.fileName = body.fileName || `${author}_beat_demo.wav`;
  beat.title = beat.fileName;
  beat.url = body.dataUrl ? await saveDataUrl(body.dataUrl, beat.fileName, "beat") : demoDownloadUrl(author, "beat");

  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function shuffleLobby(req, res, lobby) {
  fillMissingBeats(lobby);
  lobby.assignments = createAssignments(lobby);
  lobby.phase = "shuffling";
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function startVocalSubmit(req, res, lobby) {
  lobby.phase = "vocalSubmitting";
  lobby.vocals = lobby.assignments.map((row) => {
    const existing = lobby.vocals.find((item) => item.author === row.receiver);
    return (
      existing || {
        author: row.receiver,
        beatAuthor: row.author,
        beatTitle: row.beatTitle,
        title: `${row.receiver}_vocals.wav`,
        url: "",
        submitted: false,
      }
    );
  });
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function submitVocal(req, res, lobby) {
  const body = await readJson(req);
  const author = cleanName(body.author);
  const row = lobby.assignments.find((item) => item.receiver === author);
  if (!row) return sendJson(res, { error: "Vocal slot not found" }, 404);

  let vocal = lobby.vocals.find((item) => item.author === author);
  if (!vocal) {
    vocal = {
      author,
      beatAuthor: row.author,
      beatTitle: row.beatTitle,
      title: "",
      url: "",
      submitted: false,
    };
    lobby.vocals.push(vocal);
  }

  vocal.submitted = true;
  vocal.title = body.fileName || `${author}_final_vocal.wav`;
  vocal.url = body.dataUrl ? await saveDataUrl(body.dataUrl, vocal.title, "vocal") : "";

  if (lobby.vocals.length && lobby.vocals.every((item) => item.submitted)) {
    lobby.phase = "rating";
  }

  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function finalizeVocals(req, res, lobby) {
  lobby.assignments.forEach((row) => {
    let vocal = lobby.vocals.find((item) => item.author === row.receiver);
    if (!vocal) {
      vocal = {
        author: row.receiver,
        beatAuthor: row.author,
        beatTitle: row.beatTitle,
        title: `${row.receiver}_final_vocal.wav`,
        url: "",
        submitted: true,
      };
      lobby.vocals.push(vocal);
    }
    vocal.submitted = true;
  });
  lobby.phase = "rating";
  broadcast();
  sendJson(res, publicLobby(lobby));
}

async function updateRating(req, res, lobby) {
  const body = await readJson(req);
  const author = cleanName(body.author);
  const score = Math.max(1, Math.min(5, Number(body.score || 3)));
  if (author) lobby.ratings[author] = score;
  broadcast();
  sendJson(res, publicLobby(lobby));
}

function publicState() {
  return {
    activeUsers: Math.max(0, eventClients.size),
    lobbies: [...lobbies.values()]
      .filter((lobby) => lobby.settings.lobbyAccess === "public")
      .map((lobby) => ({
        id: lobby.id,
        name: lobby.settings.lobbyName,
        host: lobby.host,
        players: lobby.players.length,
        max: lobby.settings.maxPlayers,
        access: "PUBLIC",
        phase: lobby.phase,
      })),
  };
}

function publicLobby(lobby) {
  return {
    id: lobby.id,
    host: lobby.host,
    settings: lobby.settings,
    players: lobby.players,
    phase: lobby.phase,
    beats: lobby.beats,
    vocals: lobby.vocals,
    assignments: lobby.assignments,
    ratings: lobby.ratings,
    ratingIndex: lobby.ratingIndex,
  };
}

function broadcast() {
  const payload = JSON.stringify(publicState());
  for (const client of eventClients) {
    client.write(`data: ${payload}\n\n`);
  }
}

function fillMissingBeats(lobby) {
  if (!lobby.beats.length) {
    lobby.beats = lobby.players.map((author) => ({
      author,
      title: `${author}_beat_demo.wav`,
      fileName: `${author}_beat_demo.wav`,
      url: demoDownloadUrl(author, "beat"),
      submitted: true,
    }));
  }

  lobby.beats.forEach((beat) => {
    if (!beat.submitted) {
      beat.submitted = true;
      beat.fileName = `${beat.author}_late_demo.wav`;
      beat.title = beat.fileName;
      beat.url = demoDownloadUrl(beat.author, "beat");
    }
  });
}

function createAssignments(lobby) {
  const submitted = lobby.beats.filter((beat) => beat.submitted);
  let bestRows = [];

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const receivers = shuffle(lobby.players).slice(0, submitted.length);
    const beats = shuffle(submitted);
    const rows = [];
    const usedAuthors = new Set();

    for (const receiver of receivers) {
      const beat = beats.find((candidate) => {
        const cannotOwn = lobby.settings.forceDifferentReceiver || !lobby.settings.canReceiveOwnBeat;
        return !usedAuthors.has(candidate.author) && (!cannotOwn || candidate.author !== receiver);
      });

      if (beat) {
        rows.push({
          receiver,
          author: beat.author,
          beatTitle: beat.title,
          beatUrl: beat.url || demoDownloadUrl(beat.author, "beat"),
        });
        usedAuthors.add(beat.author);
      }
    }

    if (rows.length > bestRows.length) bestRows = rows;
    if (rows.length === submitted.length) return rows;
  }

  return bestRows;
}

async function saveDataUrl(dataUrl, originalName, prefix) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return "";
  const mime = match[1];
  const extension = extensionForMime(mime, originalName);
  const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${extension}`;
  const target = path.join(uploadsDir, fileName);
  await fsp.writeFile(target, Buffer.from(match[2], "base64"));
  return `/uploads/${fileName}`;
}

function extensionForMime(mime, originalName = "") {
  const fromName = path.extname(originalName).replace(/[^.\w-]/g, "");
  if (fromName) return fromName;
  if (mime.includes("mpeg")) return ".mp3";
  if (mime.includes("wav")) return ".wav";
  if (mime.includes("ogg")) return ".ogg";
  if (mime.includes("mp4")) return ".m4a";
  return ".bin";
}

function demoDownloadUrl(author, type) {
  const text = `Song Wars ${type} placeholder for ${author}`;
  return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
}

async function serveStatic(url, res) {
  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(root, pathname));
  if (!filePath.startsWith(root)) return sendJson(res, { error: "Forbidden" }, 403);

  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw new Error("Not a file");
    res.writeHead(200, { "Content-Type": contentType(filePath) });
    fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    sendJson(res, { error: "Not found" }, 404);
  }
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return (
    {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".mp3": "audio/mpeg",
      ".wav": "audio/wav",
      ".ogg": "audio/ogg",
      ".m4a": "audio/mp4",
    }[ext] || "application/octet-stream"
  );
}

function sendJson(res, payload, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 60 * 1024 * 1024) {
        req.destroy();
        reject(new Error("Request too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function normalizeSettings(settings) {
  return {
    ...defaultSettings,
    ...settings,
    maxPlayers: clamp(Number(settings.maxPlayers || 8), 2, 16),
    beatMinutes: clamp(Number(settings.beatMinutes || 10), 1, 180),
    vocalMinutes: clamp(Number(settings.vocalMinutes || 20), 1, 180),
    submitSeconds: clamp(Number(settings.submitSeconds || 120), 15, 120),
    lobbyName: String(settings.lobbyName || "Song Wars Room").slice(0, 22),
    lobbyAccess: settings.lobbyAccess || "public",
    lobbyCode: normalizeLobbyCode(settings.lobbyCode || "SW8080"),
    titleDraw: Boolean(settings.titleDraw),
    forceDifferentReceiver: Boolean(settings.forceDifferentReceiver),
    canReceiveOwnBeat: Boolean(settings.canReceiveOwnBeat),
    category: String(settings.category || "Street freestyle"),
    customTitles: String(settings.customTitles || ""),
  };
}

function cleanName(value) {
  return String(value || "").trim().slice(0, 14);
}

function normalizeLobbyCode(value) {
  const clean = String(value).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return clean.padEnd(6, "0");
}

function unique(items) {
  return items.filter((item, index) => items.indexOf(item) === index);
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
