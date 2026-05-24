const topicBanks = {
  "Street freestyle": ["nocny tramwaj", "ostatni blok", "czerwone swiatlo", "zimny chodnik"],
  "Emocje": ["nieodebrany telefon", "cisza po burzy", "stary numer", "ostatni refren"],
  "Humor": ["zepsuty autotune", "raper w kapciach", "bit z lodowki", "diss na budzik"],
};

const defaultPlayers = [
  "Kuba808",
  "MajaFlow",
  "PixelMike",
  "Nox",
  "RedKick",
  "Luna",
  "Szum",
  "Basior",
];

const lobbyPlayerPresets = {
  "public-red": ["Kuba808", "MajaFlow", "PixelMike", "Nox", "RedKick", "Luna"],
  "code-pink": ["MajaFlow", "PixelMike", "Luna", "Szum"],
  "invite-green": ["Nox", "Basior", "RedKick"],
};

const savedTheme = JSON.parse(localStorage.getItem("songWarsTheme") || "null");
const savedGridOverlay = localStorage.getItem("songWarsGridOverlay");

const state = {
  view: "home",
  phase: "setup",
  connected: false,
  lobbies: [],
  activeUsers: 0,
  theme: savedTheme?.theme || "black-red",
  gridOverlay: savedGridOverlay === null ? true : savedGridOverlay === "true",
  playerName: localStorage.getItem("songWarsNick") || "",
  activeLobbyId: null,
  hostedLobbyId: null,
  showAdvanced: false,
  customColors: savedTheme?.customColors || {
    bg: "#050101",
    main: "#ff3b30",
    text: "#fff8ef",
  },
  players: defaultPlayers.slice(0, 6),
  settings: {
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
  },
  beats: [],
  vocals: [],
  assignments: [],
  ratings: {},
  ratingIndex: 0,
  ratingStage: "idle",
  activeAudioAuthor: null,
  audioContext: null,
  audioNodes: null,
  timer: null,
  phaseEndsAt: 0,
  phaseTotalMs: 0,
};

const app = document.querySelector("#app");
const activePlayers = document.querySelector("#activePlayers");
const themeSelect = document.querySelector("#themeSelect");
const customTheme = document.querySelector("#customTheme");
const customBg = document.querySelector("#customBg");
const customMain = document.querySelector("#customMain");
const customText = document.querySelector("#customText");
const gridOverlay = document.querySelector("#gridOverlay");

function setView(view) {
  state.view = view;
  clearTimer();
  stopPreviewAudio();
  render();
}

function setupThemeControls() {
  themeSelect.value = state.theme;
  customBg.value = state.customColors.bg;
  customMain.value = state.customColors.main;
  customText.value = state.customColors.text;
  gridOverlay.checked = state.gridOverlay;
  applyTheme();

  themeSelect.addEventListener("change", () => {
    state.theme = themeSelect.value;
    applyTheme();
    saveTheme();
  });

  [customBg, customMain, customText].forEach((input) => {
    input.addEventListener("input", () => {
      state.theme = "custom";
      themeSelect.value = "custom";
      state.customColors = {
        bg: customBg.value,
        main: customMain.value,
        text: customText.value,
      };
      applyTheme();
      saveTheme();
    });
  });

  gridOverlay.addEventListener("change", () => {
    state.gridOverlay = gridOverlay.checked;
    applyTheme();
    localStorage.setItem("songWarsGridOverlay", String(state.gridOverlay));
  });
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  document.body.dataset.theme = state.theme;
  document.documentElement.classList.toggle("no-grid", !state.gridOverlay);
  document.body.classList.toggle("no-grid", !state.gridOverlay);
  customTheme.classList.toggle("hidden", state.theme !== "custom");

  const customKeys = [
    "--bg",
    "--ink",
    "--panel",
    "--panel-strong",
    "--red",
    "--red-hot",
    "--cyan",
    "--violet",
    "--pink",
    "--text",
    "--muted",
    "--line",
    "--outer",
    "--grid-major",
    "--grid-minor",
    "--glow-a",
    "--glow-b",
    "--shell-base",
    "--control-bg",
    "--soft-panel",
  ];

  if (state.theme !== "custom") {
    customKeys.forEach((key) => document.documentElement.style.removeProperty(key));
    return;
  }

  const { bg, main, text } = state.customColors;
  const bgRgb = hexToRgb(bg);
  const mainRgb = hexToRgb(main);
  const textRgb = hexToRgb(text);

  document.documentElement.style.setProperty("--bg", bg);
  document.documentElement.style.setProperty("--ink", bg);
  document.documentElement.style.setProperty("--panel", withAlpha(bgRgb, 0.92));
  document.documentElement.style.setProperty("--panel-strong", withAlpha(bgRgb, 0.97));
  document.documentElement.style.setProperty("--red", main);
  document.documentElement.style.setProperty("--red-hot", main);
  document.documentElement.style.setProperty("--cyan", main);
  document.documentElement.style.setProperty("--violet", main);
  document.documentElement.style.setProperty("--pink", main);
  document.documentElement.style.setProperty("--text", text);
  document.documentElement.style.setProperty("--muted", withAlpha(textRgb, 0.68));
  document.documentElement.style.setProperty("--line", withAlpha(mainRgb, 0.42));
  document.documentElement.style.setProperty("--outer", main);
  document.documentElement.style.setProperty("--grid-major", withAlpha(mainRgb, 0.16));
  document.documentElement.style.setProperty("--grid-minor", withAlpha(mainRgb, 0.06));
  document.documentElement.style.setProperty("--glow-a", withAlpha(mainRgb, 0.18));
  document.documentElement.style.setProperty("--glow-b", withAlpha(mainRgb, 0.09));
  document.documentElement.style.setProperty("--shell-base", `linear-gradient(135deg, ${bg}, ${bg})`);
  document.documentElement.style.setProperty("--control-bg", withAlpha(bgRgb, 0.86));
  document.documentElement.style.setProperty("--soft-panel", withAlpha(bgRgb, 0.56));
}

function saveTheme() {
  localStorage.setItem(
    "songWarsTheme",
    JSON.stringify({
      theme: state.theme,
      customColors: state.customColors,
    }),
  );
}

function render() {
  activePlayers.textContent = String(state.activeUsers || state.players.length);

  if (state.view === "home") {
    renderHome();
  }

  if (state.view === "setup") {
    renderSetup();
  }

  if (state.view === "lobbies") {
    renderLobbies();
  }

  if (state.view === "admin") {
    renderAdmin();
  }

  if (state.view === "game") {
    renderGame();
  }
}

function renderHome() {
  app.innerHTML = `
    <section class="home view">
      <span class="pepper" aria-hidden="true">SW</span>
      <h1>SONG WARS</h1>
      <div class="menu-stack">
        <button class="pixel-btn" data-action="setup">
          <span class="menu-title">PLAY</span>
          <span class="menu-subtitle">LOBBY + SONG WARS</span>
        </button>
        <button class="pixel-btn" data-action="admin">
          <span class="menu-title">ADMIN</span>
          <span class="menu-subtitle">KATEGORIE I TYTULY</span>
        </button>
        <button class="pixel-btn">
          <span class="menu-title">LEADERBOARD</span>
          <span class="menu-subtitle">COMING SOON</span>
        </button>
      </div>
    </section>
  `;

  bind("[data-action='setup']", "click", () => setView("lobbies"));
  bind("[data-action='admin']", "click", () => setView("admin"));
}

function renderLobbies() {
  const nickReady = state.playerName.trim().length > 0;
  const lobbies = getVisibleLobbies();

  app.innerHTML = `
    <section class="view panel modal-panel lobby-hub">
      <div class="phase-head">
        <div>
          <h2>LOBBIES</h2>
          <p class="tiny">USTAW NICK, POTEM DOLACZ ALBO STWORZ LOBBY</p>
        </div>
        <button class="pixel-btn ghost" data-action="home">BACK</button>
      </div>

      <div class="nick-strip">
        <label class="field">
          TWOJ NICK
          <input id="nickInput" maxlength="14" placeholder="np. MC Pixel" value="${state.playerName}" />
        </label>
        <button class="pixel-btn primary" data-action="saveNick">SAVE NICK</button>
      </div>

      <div class="lobby-grid">
        <article class="create-lobby-tile">
          <h3>HOST NEW LOBBY</h3>
          <p class="tiny">Ty ustawiasz tryb, dostep i timery.</p>
          <button class="pixel-btn primary" data-action="createLobby" ${nickReady ? "" : "disabled"}>CREATE</button>
        </article>
        ${lobbies.map(lobbyCardTemplate).join("")}
      </div>
    </section>
  `;

  bind("[data-action='home']", "click", () => setView("home"));
  bind("[data-action='saveNick']", "click", saveNickFromHub);
  bind("[data-action='createLobby']", "click", async () => {
    saveNickFromHub(false);
    if (!state.playerName.trim()) return;
    const lobby = await apiRequest("/api/lobbies", {
      method: "POST",
      body: { playerName: state.playerName, settings: state.settings },
    });
    applyLobby(lobby, true);
    setView("setup");
  });
  document.querySelectorAll("[data-join-lobby]").forEach((button) => {
    button.addEventListener("click", async () => {
      saveNickFromHub(false);
      if (!state.playerName.trim()) return;
      const lobby = await apiRequest(`/api/lobbies/${button.dataset.joinLobby}/join`, {
        method: "POST",
        body: { playerName: state.playerName },
      });
      applyLobby(lobby, false);
      setView("setup");
    });
  });
}

function getBuiltInLobbies() {
  return [
    {
      id: "public-red",
      name: "Red Room",
      host: "Kuba808",
      players: 6,
      max: 8,
      access: "PUBLIC",
    },
    {
      id: "code-pink",
      name: "Hook Factory",
      host: "MajaFlow",
      players: 4,
      max: 12,
      access: "CODE",
    },
    {
      id: "invite-green",
      name: "Late Night",
      host: "Nox",
      players: 3,
      max: 6,
      access: "INVITE",
    },
  ];
}

function renderSetup() {
  const isHost = state.activeLobbyId === state.hostedLobbyId;
  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>${isHost ? "CREATE LOBBY" : "LOBBY"}</h2>
          <p class="tiny">${isHost ? "HOST SETTINGS / MAX 16 OSOB" : "DOLACZYLES JAKO " + state.playerName}</p>
        </div>
        <button class="pixel-btn ghost" data-action="lobbies">BACK</button>
      </div>

      <div class="layout">
        <div class="settings-stack">
          <section class="settings-group">
            <div class="section-title">
              <span class="section-kicker">01</span>
              <h3>BASIC</h3>
            </div>
            <div class="form-grid compact">
              <label class="field">
                LOBBY NAME
                <input id="lobbyName" maxlength="22" value="${state.settings.lobbyName}" ${isHost ? "" : "disabled"} />
              </label>
              <label class="field">
                SLOTY W LOBBY
                <input id="maxPlayers" type="number" min="2" max="16" value="${state.settings.maxPlayers}" ${isHost ? "" : "disabled"} />
              </label>
              <label class="field">
                CZAS NA BEAT (MIN)
                <input id="beatMinutes" type="number" min="1" max="180" value="${state.settings.beatMinutes}" ${isHost ? "" : "disabled"} />
              </label>
              <label class="field">
                CZAS NA WOKALE (MIN)
                <input id="vocalMinutes" type="number" min="1" max="180" value="${state.settings.vocalMinutes}" ${isHost ? "" : "disabled"} />
              </label>
              <label class="field">
                ACCESS
                <select id="lobbyAccess" ${isHost ? "" : "disabled"}>
                  <option value="public" ${state.settings.lobbyAccess === "public" ? "selected" : ""}>Public</option>
                  <option value="invite" ${state.settings.lobbyAccess === "invite" ? "selected" : ""}>Invite only</option>
                  <option value="code" ${state.settings.lobbyAccess === "code" ? "selected" : ""}>Code</option>
                </select>
              </label>
            </div>
          </section>

          <section class="settings-group">
            <div class="section-title">
              <span class="section-kicker">02</span>
              <h3>SHUFFLE</h3>
            </div>
            <div class="form-grid compact">
              <label class="field">
                TRYB LOSOWANIA
                <select id="receiveMode" ${isHost ? "" : "disabled"}>
                  <option value="no-own" ${!state.settings.canReceiveOwnBeat ? "selected" : ""}>Bez wlasnego beatu</option>
                  <option value="allow-own" ${state.settings.canReceiveOwnBeat ? "selected" : ""}>Mozna trafic swoj</option>
                </select>
              </label>
              <div class="switch-row">
                <span>
                  <strong>100% INNY ODBIORCA</strong><br />
                  <span class="tiny">Beat autora trafia do innej osoby i bez powtorek.</span>
                </span>
                <input id="forceDifferentReceiver" type="checkbox" ${state.settings.forceDifferentReceiver ? "checked" : ""} ${isHost ? "" : "disabled"} />
              </div>
            </div>
          </section>

          <button class="pixel-btn gear-btn" data-action="toggleAdvanced">${state.showAdvanced ? "GEAR: HIDE ADVANCED" : "GEAR: ADVANCED SETTINGS"}</button>

          <section class="settings-group advanced-settings ${state.showAdvanced ? "" : "hidden"}">
            <div class="section-title">
              <span class="section-kicker">03</span>
              <h3>ADVANCED</h3>
            </div>
            <div class="form-grid compact">
              <label class="field">
                KOD LOBBY
                <input id="lobbyCode" maxlength="6" value="${state.settings.lobbyCode}" ${isHost ? "" : "disabled"} />
              </label>
              <label class="field">
                CZAS NA WYSYLKE (SEK)
                <input id="submitSeconds" type="number" min="15" max="120" value="${state.settings.submitSeconds}" ${isHost ? "" : "disabled"} />
              </label>
            </div>
            <div class="section-title title-subhead">
              <span class="section-kicker">T</span>
              <h3>TYTULY</h3>
            </div>
            <div class="switch-row">
              <span>
                <strong>LOSOWANIE TYTULOW</strong><br />
                <span class="tiny">Kazdy dostaje temat do nawiniecia nuty.</span>
              </span>
              <input id="titleDraw" type="checkbox" ${state.settings.titleDraw ? "checked" : ""} ${isHost ? "" : "disabled"} />
            </div>
            <div class="form-grid compact topic-grid">
              <label class="field">
                KATEGORIA TYTULOW
                <select id="category" ${isHost ? "" : "disabled"}>
                  ${Object.keys(topicBanks)
                    .map((name) => `<option ${name === state.settings.category ? "selected" : ""}>${name}</option>`)
                    .join("")}
                </select>
              </label>
              <label class="field">
                CUSTOM TYTULY W LOBBY
                <textarea id="customTitles" ${isHost ? "" : "disabled"}>${state.settings.customTitles}</textarea>
              </label>
            </div>
          </section>
        </div>

        <aside>
          <h3>PLAYERS</h3>
          <label class="field invite-field">
            INVITE PLAYER
            <input id="playerName" maxlength="14" placeholder="nick gracza" />
          </label>
          <div class="player-list" id="players">
            ${state.players.map(playerTemplate).join("")}
          </div>
          <div class="actions" style="margin-top: 12px">
            <button class="pixel-btn" data-action="addPlayer">ADD PLAYER</button>
            <button class="pixel-btn primary" data-action="startGame">START SONG WARS</button>
          </div>
        </aside>
      </div>
    </section>
  `;

  bind("[data-action='lobbies']", "click", () => setView("lobbies"));
  bind("[data-action='toggleAdvanced']", "click", () => {
    saveSettingsFromForm();
    state.showAdvanced = !state.showAdvanced;
    renderSetup();
  });
  bind("[data-action='addPlayer']", "click", addPlayer);
  bind("[data-action='startGame']", "click", startBeatPhase);
  document.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      state.players = state.players.filter((name) => name !== button.dataset.remove);
      if (state.activeLobbyId === state.hostedLobbyId) publishHostedLobby();
      renderSetup();
    });
  });

  if (isHost) {
    document.querySelectorAll("#lobbyName, #maxPlayers, #beatMinutes, #vocalMinutes, #lobbyAccess, #lobbyCode, #submitSeconds, #category, #customTitles, #titleDraw, #forceDifferentReceiver, #receiveMode").forEach((input) => {
      input.addEventListener("change", saveSettingsFromForm);
    });
  }
}

function renderAdmin() {
  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>ADMIN PANEL</h2>
          <p class="tiny">TYTULY PROSTO ZE STRONY, DOSTEPNE W LOBBY</p>
        </div>
        <button class="pixel-btn ghost" data-action="home">BACK</button>
      </div>
      <div class="admin-list">
        ${Object.entries(topicBanks)
          .map(
            ([category, topics]) => `
              <article class="admin-topic">
                <h3>${category}</h3>
                <p class="tiny">${topics.join(" / ")}</p>
              </article>
            `,
          )
          .join("")}
      </div>
    </section>
  `;

  bind("[data-action='home']", "click", () => setView("home"));
}

function renderGame() {
  if (state.phase === "making") renderMakingBeat();
  if (state.phase === "submitting") renderSubmitting();
  if (state.phase === "shuffling") renderShuffling();
  if (state.phase === "vocalMaking") renderVocalMaking();
  if (state.phase === "vocalSubmitting") renderVocalSubmitting();
  if (state.phase === "assigned") renderAssigned();
  if (state.phase === "rating") renderRating();
  if (state.phase === "results") renderResults();
}

function renderMakingBeat() {
  app.innerHTML = `
    <section class="view panel modal-panel">
      ${phaseHeader("MAKE THE BEAT", "Zrob beat, potem wrzucasz go w lobby.")}
      <div class="progress"><span id="phaseProgress"></span></div>
      <div class="dropzone">
        <div>
          <h3>WORKSTATION MODE</h3>
          <p class="tiny">Symulacja rundy. Po czasie nastapi smooth przejscie do wysylania.</p>
        </div>
      </div>
      <div class="actions" style="margin-top: 16px">
        <button class="pixel-btn primary" data-action="skipToSubmit">SKIP TO UPLOAD</button>
      </div>
    </section>
  `;

  bind("[data-action='skipToSubmit']", "click", startSubmitPhase);
  startCountdown(state.settings.beatMinutes * 60, startSubmitPhase);
}

function renderSubmitting() {
  app.innerHTML = `
    <section class="view panel modal-panel">
      ${phaseHeader("UPLOAD BEATS", "Wrzuc plik beatu. Po komplecie albo po czasie odpalamy shuffle.")}
      <div class="progress"><span id="phaseProgress"></span></div>
      <div class="beat-list" id="beatList">
        ${state.players.map(beatUploadTemplate).join("")}
      </div>
      <div class="actions" style="margin-top: 16px">
        <button class="pixel-btn primary" data-action="submitAll">MARK ALL READY</button>
      </div>
    </section>
  `;

  document.querySelectorAll("[data-beat-file]").forEach((input) => {
    input.addEventListener("change", () => {
      submitBeat(input.dataset.beatFile, input.files?.[0]);
    });
  });
  bind("[data-action='submitAll']", "click", async () => {
    await Promise.all(state.players.map((name) => submitBeat(name, null, false)));
    startShufflePhase();
  });
  startCountdown(state.settings.submitSeconds, startShufflePhase);
}

function renderShuffling() {
  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>SHUFFLING</h2>
          <p class="tiny">Losujemy kto dostaje czyj beat. Bez duplikatow.</p>
        </div>
        <div class="timer" id="timer">00:03</div>
      </div>
      <div class="shuffle-stage">
        ${state.players
          .map(
            (name, index) => `
              <div class="shuffle-token" style="--delay:${index * 80}ms">
                <span>${name}</span>
                <strong>BEAT</strong>
              </div>
            `,
          )
          .join("")}
      </div>
      <div class="progress"><span id="phaseProgress"></span></div>
    </section>
  `;

  startCountdown(3, startVocalMakingPhase);
}

function renderVocalMaking() {
  const visibleAssignments = getPlayerAssignments();
  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>WRITE VOCALS</h2>
          <p class="tiny">Pobierz przydzielony beat, nagraj wokale i przygotuj finalny track.</p>
        </div>
        <div class="timer" id="timer">00:00</div>
      </div>
      <div class="progress"><span id="phaseProgress"></span></div>
      <div class="assignment">
        ${
          visibleAssignments.length
            ? visibleAssignments.map((row) => assignmentTemplate(row, getAssignmentTitle(row))).join("")
            : noAssignmentTemplate()
        }
      </div>
      <div class="actions" style="margin-top: 16px">
        <button class="pixel-btn primary" data-action="skipToVocalUpload">UPLOAD VOCALS</button>
      </div>
    </section>
  `;

  bind("[data-action='skipToVocalUpload']", "click", startVocalSubmitPhase);
  startCountdown(state.settings.vocalMinutes * 60, startVocalSubmitPhase);
}

function renderVocalSubmitting() {
  const visibleAssignments = getPlayerAssignments();
  app.innerHTML = `
    <section class="view panel modal-panel">
      ${phaseHeader("UPLOAD VOCALS", "Wrzuc finalna nute z wokalem. Po komplecie albo po czasie przechodzimy do ocen.")}
      <div class="progress"><span id="phaseProgress"></span></div>
      <div class="beat-list">
        ${visibleAssignments.length ? visibleAssignments.map(vocalUploadTemplate).join("") : noAssignmentTemplate()}
      </div>
      <div class="actions" style="margin-top: 16px">
        <button class="pixel-btn primary" data-action="submitMyVocal" ${visibleAssignments.length ? "" : "disabled"}>MARK MY VOCAL READY</button>
      </div>
    </section>
  `;

  document.querySelectorAll("[data-vocal-file]").forEach((input) => {
    input.addEventListener("change", () => {
      submitVocal(input.dataset.vocalFile, input.files?.[0]);
    });
  });
  bind("[data-action='submitMyVocal']", "click", async () => {
    await Promise.all(visibleAssignments.map((row) => submitVocal(row.receiver, null, false)));
    beginRatingSequence();
  });
  startCountdown(state.settings.submitSeconds, finalizeVocalsAndRate);
}

function renderAssigned() {
  renderVocalMaking();
}

function renderRating() {
  const playableTracks = state.vocals.filter((vocal) => vocal.submitted);
  const beat = playableTracks[state.ratingIndex];
  const score = beat ? state.ratings[beat.author] ?? 3 : 3;

  if (!beat) {
    state.phase = "results";
    renderGame();
    return;
  }

  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>NOW PLAYING</h2>
          <p class="tiny">${state.ratingStage === "bonus" ? "Track skonczony. Masz dodatkowe 10 sekund na rating." : "Track odpala sie automatycznie. Oceniasz tylko aktualna nute."}</p>
        </div>
        <div class="timer" id="timer">00:00</div>
      </div>

      <div class="player-stage">
        <div class="disc ${state.ratingStage === "playing" ? "spinning" : ""}">
          <span>${state.ratingIndex + 1}</span>
        </div>
        <div class="track-info">
          <span class="badge">${state.ratingIndex + 1} / ${playableTracks.length}</span>
          <h3>${beat.title}</h3>
          <p class="tiny">VOCAL: ${beat.author} / BEAT: ${beat.beatAuthor}</p>
        </div>
      </div>

      <div class="progress audio-progress"><span id="phaseProgress"></span></div>

      <article class="single-rating">
        <label for="currentRating">RATE 1-5</label>
        <input id="currentRating" data-rating="${beat.author}" type="range" min="1" max="5" step="1" value="${score}" />
        <strong class="score big-score" data-score="${beat.author}">${score}</strong>
      </article>

      <div class="queue">
        ${playableTracks
          .map(
            (item, index) => `
              <span class="queue-pill ${index === state.ratingIndex ? "active" : ""} ${index < state.ratingIndex ? "done" : ""}">
                ${index + 1}. ${item.author}
              </span>
            `,
          )
          .join("")}
      </div>

      <div class="actions split-actions" style="margin-top: 16px">
        <button class="pixel-btn ghost" data-action="replay">REPLAY PREVIEW</button>
        <button class="pixel-btn primary" data-action="nextTrack">${state.ratingIndex === playableTracks.length - 1 ? "FINISH" : "NEXT TRACK"}</button>
      </div>
    </section>
  `;

  const slider = document.querySelector("[data-rating]");
  slider?.addEventListener("input", () => {
    state.ratings[slider.dataset.rating] = Number(slider.value);
    document.querySelector(`[data-score="${slider.dataset.rating}"]`).textContent = slider.value;
    apiRequest(`/api/lobbies/${state.activeLobbyId}/rating`, {
      method: "POST",
      body: { author: slider.dataset.rating, score: Number(slider.value) },
    }).catch(() => {});
  });
  bind("[data-action='replay']", "click", startRatingPlayback);
  bind("[data-action='nextTrack']", "click", nextRatingTrack);
}

function renderResults() {
  const ranked = state.vocals
    .filter((beat) => beat.submitted)
    .map((beat) => ({ ...beat, score: state.ratings[beat.author] ?? 3 }))
    .sort((a, b) => b.score - a.score);

  app.innerHTML = `
    <section class="view panel modal-panel">
      <div class="phase-head">
        <div>
          <h2>RESULTS</h2>
          <p class="tiny">Koniec gry. Lobby moze odpalic kolejna runde.</p>
        </div>
        <button class="pixel-btn primary" data-action="again">NEW LOBBY</button>
      </div>
      <div class="results-grid">
        ${ranked
          .map(
            (beat, index) => `
              <article class="result-card">
                <strong>#${index + 1}</strong>
                <h3>${beat.title}</h3>
                <p class="tiny">VOCAL: ${beat.author}</p>
                <p class="tiny">BEAT: ${beat.beatAuthor}</p>
                <p class="tiny">SCORE: ${beat.score}/5</p>
              </article>
            `,
          )
          .join("")}
      </div>
    </section>
  `;

  bind("[data-action='again']", "click", () => setView("setup"));
}

function phaseHeader(title, subtitle) {
  return `
    <div class="phase-head">
      <div>
        <h2>${title}</h2>
        <p class="tiny">${subtitle}</p>
      </div>
      <div class="timer" id="timer">00:00</div>
    </div>
  `;
}

function playerTemplate(name, index) {
  return `
    <div class="player">
      <span class="avatar">${index + 1}</span>
      <span>${name}</span>
      <button class="pixel-btn ghost" data-remove="${name}" ${state.players.length <= 2 ? "disabled" : ""}>X</button>
    </div>
  `;
}

function lobbyCardTemplate(lobby) {
  const playerCount = Array.isArray(lobby.playerNames) ? lobby.playerNames.length : lobby.players;
  return `
    <article class="lobby-card">
      <div>
        <span class="badge">${lobby.access}</span>
        <h3>${lobby.name}</h3>
        <p class="tiny">HOST: ${lobby.host}</p>
      </div>
      <div class="lobby-meta">
        <strong>${playerCount}/${lobby.max}</strong>
        <button class="pixel-btn" data-join-lobby="${lobby.id}" ${state.playerName.trim() ? "" : "disabled"}>JOIN</button>
      </div>
    </article>
  `;
}

function beatUploadTemplate(name) {
  const beat = state.beats.find((item) => item.author === name);
  return `
    <article class="beat-card">
      <div class="phase-head" style="margin: 0">
        <div>
          <h3>${name}</h3>
          <p class="tiny">${beat?.submitted ? beat.title : "Czeka na plik beatu"}</p>
        </div>
        <label class="upload-btn ${beat?.submitted ? "ready" : ""}">
          ${beat?.submitted ? "READY" : "UPLOAD FILE"}
          <input data-beat-file="${name}" type="file" accept="audio/*,.wav,.mp3,.ogg" />
        </label>
      </div>
    </article>
  `;
}

function assignmentTemplate(row, title) {
  return `
    <div class="assignment-row">
      <strong>YOUR BEAT</strong>
      <span class="assignment-arrow">FROM</span>
      <div class="assignment-beat">
        <span>${row.beatTitle}</span>
        <span class="badge">by ${row.author}</span>
      </div>
      <a class="pixel-btn primary download-link" href="${row.beatUrl}" download="${row.beatTitle}">DOWNLOAD BEAT</a>
      ${state.settings.titleDraw ? `<span class="tiny assignment-title">TITLE: ${title}</span>` : ""}
    </div>
  `;
}

function noAssignmentTemplate() {
  return `
    <article class="beat-card">
      <h3>NO BEAT ASSIGNED</h3>
      <p class="tiny">Ten nick nie ma aktualnie przydzielonego beatu w tej rundzie.</p>
    </article>
  `;
}

function vocalUploadTemplate(row) {
  const vocal = state.vocals.find((item) => item.author === row.receiver);
  return `
    <article class="beat-card">
      <div class="phase-head" style="margin: 0">
        <div>
          <h3>${row.receiver}</h3>
          <p class="tiny">${vocal?.submitted ? vocal.title : `Final na beacie: ${row.beatTitle}`}</p>
        </div>
        <label class="upload-btn ${vocal?.submitted ? "ready" : ""}">
          ${vocal?.submitted ? "READY" : "UPLOAD VOCAL"}
          <input data-vocal-file="${row.receiver}" type="file" accept="audio/*,.wav,.mp3,.ogg" />
        </label>
      </div>
    </article>
  `;
}

function ratingTemplate(beat) {
  const score = state.ratings[beat.author] ?? 3;
  return `
    <article class="rating-card">
      <div>
        <h3>${beat.title}</h3>
        <p class="tiny">AUTHOR: ${beat.author}</p>
      </div>
      <input data-rating="${beat.author}" type="range" min="1" max="5" step="1" value="${score}" />
      <strong class="score" data-score="${beat.author}">${score}</strong>
    </article>
  `;
}

function beginRatingSequence() {
  clearTimer();
  stopPreviewAudio();
  state.phase = "rating";
  state.ratingIndex = 0;
  state.ratingStage = "playing";
  state.activeAudioAuthor = null;
  renderGame();
  startRatingPlayback();
}

function saveNickFromHub(shouldRender = true) {
  const input = document.querySelector("#nickInput");
  state.playerName = input?.value.trim() || "";
  localStorage.setItem("songWarsNick", state.playerName);
  if (shouldRender) renderLobbies();
}

function addPlayer() {
  saveSettingsFromForm();
  const input = document.querySelector("#playerName");
  const name = input.value.trim() || `Player${state.players.length + 1}`;

  if (state.players.length >= state.settings.maxPlayers || state.players.length >= 16) return;
  if (!state.players.includes(name)) state.players.push(name);
  if (state.activeLobbyId === state.hostedLobbyId) publishHostedLobby();
  renderSetup();
}

function withCurrentPlayer(players) {
  const name = state.playerName.trim();
  const uniquePlayers = players.filter((player, index) => players.indexOf(player) === index);

  if (!name) return uniquePlayers;
  if (uniquePlayers.includes(name)) return uniquePlayers;
  return [name, ...uniquePlayers].slice(0, state.settings.maxPlayers);
}

function getVisibleLobbies() {
  return state.lobbies;
}

function findLobby(lobbyId) {
  return getVisibleLobbies().find((lobby) => lobby.id === lobbyId);
}

async function publishHostedLobby() {
  if (!state.hostedLobbyId) return;
  const lobby = await apiRequest(`/api/lobbies/${state.hostedLobbyId}/settings`, {
    method: "PATCH",
    body: { settings: state.settings, players: state.players },
  });
  applyLobby(lobby, true);
}

function getPlayerAssignments() {
  const name = state.playerName.trim();
  if (!name) return [];
  return state.assignments.filter((row) => row.receiver === name);
}

function getAssignmentTitle(row) {
  const titleIndex = state.assignments.findIndex((assignment) => assignment.receiver === row.receiver);
  const titles = drawTitles();
  return titles[titleIndex] || "freestyle";
}

function saveSettingsFromForm() {
  const maxPlayers = clamp(Number(document.querySelector("#maxPlayers")?.value || 8), 2, 16);
  state.settings.maxPlayers = maxPlayers;
  state.settings.lobbyName = document.querySelector("#lobbyName")?.value.trim() || state.settings.lobbyName;
  state.settings.lobbyAccess = document.querySelector("#lobbyAccess")?.value || state.settings.lobbyAccess;
  state.settings.lobbyCode = normalizeLobbyCode(document.querySelector("#lobbyCode")?.value || state.settings.lobbyCode);
  state.settings.beatMinutes = clamp(Number(document.querySelector("#beatMinutes")?.value || 10), 1, 180);
  state.settings.vocalMinutes = clamp(Number(document.querySelector("#vocalMinutes")?.value || 20), 1, 180);
  state.settings.submitSeconds = clamp(Number(document.querySelector("#submitSeconds")?.value || 120), 15, 120);
  state.settings.category = document.querySelector("#category")?.value || state.settings.category;
  state.settings.customTitles = document.querySelector("#customTitles")?.value || "";
  state.settings.titleDraw = Boolean(document.querySelector("#titleDraw")?.checked);
  state.settings.forceDifferentReceiver = Boolean(document.querySelector("#forceDifferentReceiver")?.checked);
  state.settings.canReceiveOwnBeat = document.querySelector("#receiveMode")?.value === "allow-own";
  state.players = state.players.slice(0, maxPlayers);

  if (state.activeLobbyId === state.hostedLobbyId) {
    publishHostedLobby();
  }
}

async function startBeatPhase() {
  saveSettingsFromForm();
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/start`, {
    method: "POST",
    body: { playerName: state.playerName },
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);
  state.view = "game";
  renderGame();
}

async function startSubmitPhase() {
  clearTimer();
  if (state.activeLobbyId) {
    const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/phase`, {
      method: "POST",
      body: { phase: "submitting" },
    });
    applyLobby(lobby, state.hostedLobbyId === lobby.id);
  } else {
    state.phase = "submitting";
  }
  renderGame();
}

async function submitBeat(author, file = null, shouldRender = true) {
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/beat`, {
    method: "POST",
    body: {
      author,
      fileName: file?.name || `${author}_beat_demo.wav`,
      dataUrl: file ? await fileToDataUrl(file) : "",
    },
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);

  if (state.beats.every((item) => item.submitted)) {
    startShufflePhase();
    return;
  }

  if (shouldRender) renderSubmitting();
}

async function startShufflePhase() {
  clearTimer();
  stopPreviewAudio();
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/shuffle`, {
    method: "POST",
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);
  state.view = "game";
  renderGame();
}

async function startVocalMakingPhase() {
  clearTimer();
  if (state.activeLobbyId) {
    const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/phase`, {
      method: "POST",
      body: { phase: "vocalMaking" },
    });
    applyLobby(lobby, state.hostedLobbyId === lobby.id);
  } else {
    state.phase = "vocalMaking";
  }
  renderGame();
}

async function startVocalSubmitPhase() {
  clearTimer();
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/vocal-phase`, {
    method: "POST",
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);
  renderGame();
}

async function submitVocal(author, file = null, shouldRender = true) {
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/vocal`, {
    method: "POST",
    body: {
      author,
      fileName: file?.name || `${author}_final_vocal.wav`,
      dataUrl: file ? await fileToDataUrl(file) : "",
    },
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);

  if (state.vocals.length && state.vocals.every((item) => item.submitted)) {
    beginRatingSequence();
    return;
  }

  if (shouldRender) renderVocalSubmitting();
}

async function finalizeVocalsAndRate() {
  const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}/finalize-vocals`, {
    method: "POST",
  });
  applyLobby(lobby, state.hostedLobbyId === lobby.id);
  beginRatingSequence();
}

function startRatingPlayback() {
  const playableTracks = state.vocals.filter((vocal) => vocal.submitted);
  const beat = playableTracks[state.ratingIndex];
  if (!beat) return;

  clearTimer();
  stopPreviewAudio();
  state.ratingStage = "playing";
  state.activeAudioAuthor = beat.author;
  renderGame();
  playTrackAudio(beat, 8, () => {
    state.ratingStage = "bonus";
    stopPreviewAudio();
    renderGame();
    startCountdown(10, nextRatingTrack);
  });
}

function nextRatingTrack() {
  const playableTracks = state.vocals.filter((vocal) => vocal.submitted);
  clearTimer();
  stopPreviewAudio();

  if (state.ratingIndex >= playableTracks.length - 1) {
    state.ratingStage = "idle";
    state.phase = "results";
    renderGame();
    return;
  }

  state.ratingIndex += 1;
  state.ratingStage = "playing";
  state.activeAudioAuthor = null;
  renderGame();
  startRatingPlayback();
}

function playTrackAudio(track, fallbackSeconds, onDone) {
  if (!track.url) {
    playPreviewTone(track.author, fallbackSeconds);
    startCountdown(fallbackSeconds, onDone);
    return;
  }

  const audio = new Audio(track.url);
  const finish = () => {
    if (state.audioNodes?.audio !== audio) return;
    onDone();
  };

  audio.addEventListener("ended", finish, { once: true });
  audio.addEventListener("loadedmetadata", () => startAudioElementProgress(audio), { once: true });
  state.audioNodes = { audio };

  audio.play().catch(() => {
    if (state.audioNodes?.audio !== audio) return;
    stopPreviewAudio();
    playPreviewTone(track.author, fallbackSeconds);
    startCountdown(fallbackSeconds, onDone);
  });
}

function startAudioElementProgress(audio) {
  clearTimer();

  const tick = () => {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const remaining = duration ? Math.max(0, duration - audio.currentTime) : 0;
    const timer = document.querySelector("#timer");
    const progress = document.querySelector("#phaseProgress");

    if (timer) timer.textContent = duration ? formatTime(Math.ceil(remaining)) : "LIVE";
    if (progress && duration) progress.style.setProperty("--progress", `${(audio.currentTime / duration) * 100}%`);
  };

  tick();
  state.timer = window.setInterval(tick, 250);
}

function playPreviewTone(author, seconds) {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;

  if (!state.audioContext) state.audioContext = new AudioCtor();
  if (state.audioContext.state === "suspended") state.audioContext.resume();

  const now = state.audioContext.currentTime;
  const hash = [...author].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const base = 120 + (hash % 180);
  const oscillator = state.audioContext.createOscillator();
  const modulator = state.audioContext.createOscillator();
  const modGain = state.audioContext.createGain();
  const gain = state.audioContext.createGain();
  const filter = state.audioContext.createBiquadFilter();

  oscillator.type = "sawtooth";
  oscillator.frequency.setValueAtTime(base, now);
  oscillator.frequency.linearRampToValueAtTime(base * 1.5, now + seconds * 0.55);
  modulator.frequency.setValueAtTime(4 + (hash % 5), now);
  modGain.gain.setValueAtTime(28, now);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900 + (hash % 600), now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);

  modulator.connect(modGain);
  modGain.connect(oscillator.frequency);
  oscillator.connect(filter);
  filter.connect(gain);
  gain.connect(state.audioContext.destination);
  oscillator.start(now);
  modulator.start(now);
  oscillator.stop(now + seconds);
  modulator.stop(now + seconds);
  state.audioNodes = { oscillator, modulator, gain };
}

function stopPreviewAudio() {
  if (!state.audioNodes) return;
  Object.values(state.audioNodes).forEach((node) => {
    if (typeof node.pause === "function") {
      try {
        node.pause();
        node.currentTime = 0;
      } catch (error) {
        // Ignore already-stopped audio elements.
      }
    }
    if (typeof node.stop === "function") {
      try {
        node.stop();
      } catch (error) {
        // The node may already be stopped by its scheduled end.
      }
    }
    if (typeof node.disconnect === "function") {
      try {
        node.disconnect();
      } catch (error) {
        // Ignore already-disconnected audio nodes.
      }
    }
  });
  state.audioNodes = null;
}

function createAssignments() {
  const submitted = state.beats.filter((beat) => beat.submitted);
  let bestRows = [];

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const receivers = shuffle(state.players).slice(0, submitted.length);
    const beats = shuffle(submitted);
    const rows = [];
    const usedAuthors = new Set();

    for (const receiver of receivers) {
      const beat = beats.find((candidate) => {
        const cannotOwn = state.settings.forceDifferentReceiver || !state.settings.canReceiveOwnBeat;
        return !usedAuthors.has(candidate.author) && (!cannotOwn || candidate.author !== receiver);
      });

      if (beat) {
        rows.push({
          receiver,
          author: beat.author,
          beatTitle: beat.title,
          beatUrl: beat.url || makeDemoDownloadUrl(beat.author, "beat"),
        });
        usedAuthors.add(beat.author);
      }
    }

    if (rows.length > bestRows.length) bestRows = rows;
    if (rows.length === submitted.length) return rows;
  }

  return bestRows;
}

function drawTitles() {
  const custom = state.settings.customTitles
    .split("\n")
    .map((title) => title.trim())
    .filter(Boolean);
  const pool = custom.length ? custom : topicBanks[state.settings.category] || [];
  return state.assignments.map((_, index) => pool[index % pool.length] || "freestyle");
}

function startCountdown(seconds, onDone) {
  clearTimer();
  state.phaseTotalMs = seconds * 1000;
  state.phaseEndsAt = Date.now() + state.phaseTotalMs;

  const tick = () => {
    const remaining = Math.max(0, state.phaseEndsAt - Date.now());
    const timer = document.querySelector("#timer");
    const progress = document.querySelector("#phaseProgress");
    const elapsed = state.phaseTotalMs - remaining;

    if (timer) timer.textContent = formatTime(Math.ceil(remaining / 1000));
    if (progress) progress.style.setProperty("--progress", `${(elapsed / state.phaseTotalMs) * 100}%`);

    if (remaining <= 0) {
      clearTimer();
      onDone();
    }
  };

  tick();
  state.timer = window.setInterval(tick, 500);
}

function clearTimer() {
  if (state.timer) window.clearInterval(state.timer);
  state.timer = null;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeLobbyCode(value) {
  const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return clean.padEnd(6, "0");
}

function makeDemoDownloadUrl(author, type) {
  const text = `Song Wars ${type} placeholder for ${author}`;
  return `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function withAlpha(color, alpha) {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

function bind(selector, event, handler) {
  document.querySelector(selector)?.addEventListener(event, handler);
}

async function connectMultiplayer() {
  try {
    const remoteState = await apiRequest("/api/state");
    applyServerState(remoteState);
  } catch (error) {
    state.connected = false;
  }

  const events = new EventSource("/api/events");
  events.onopen = () => {
    state.connected = true;
  };
  events.onmessage = async (event) => {
    applyServerState(JSON.parse(event.data));
    if (state.activeLobbyId) {
      try {
        const lobby = await apiRequest(`/api/lobbies/${state.activeLobbyId}`);
        applyLobby(lobby, state.hostedLobbyId === lobby.id, false);
      } catch (error) {
        state.activeLobbyId = null;
        state.hostedLobbyId = null;
      }
    }
    render();
  };
  events.onerror = () => {
    state.connected = false;
  };
}

function applyServerState(remoteState) {
  state.connected = true;
  state.lobbies = remoteState.lobbies || [];
  state.activeUsers = remoteState.activeUsers || 0;
}

function applyLobby(lobby, isHost = false, shouldRender = true) {
  state.activeLobbyId = lobby.id;
  state.hostedLobbyId = isHost ? lobby.id : state.hostedLobbyId === lobby.id ? state.hostedLobbyId : null;
  state.settings = { ...state.settings, ...lobby.settings };
  state.players = lobby.players || [];
  state.phase = lobby.phase || state.phase;
  state.beats = lobby.beats || [];
  state.vocals = lobby.vocals || [];
  state.assignments = lobby.assignments || [];
  state.ratings = lobby.ratings || {};
  state.ratingIndex = lobby.ratingIndex || 0;
  if (state.phase !== "setup") state.view = "game";
  if (shouldRender) render();
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Request failed");
  return payload;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

setupThemeControls();
connectMultiplayer();
render();
