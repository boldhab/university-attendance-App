import qrcode from "./qrcode.mjs";
import {
  countdown,
  projectionSnapshot,
  projectionValidity,
} from "./projector-state.js";

const byId = (id) => document.getElementById(id);
const status = byId("status");
const hint = byId("hint");
const course = byId("course");
const section = byId("section");
const sessionTime = byId("session-time");
const credentialTime = byId("credential-time");
const timers = byId("timers");
const sync = byId("sync");
const form = byId("pair-form");
const pairing = byId("pairing");
const submit = form.querySelector("button");
const presentation = byId("presentation");
const manual = byId("manual");
const canvas = byId("qr");
const fullscreen = byId("fullscreen");

const labels = {
  connecting: ["Connecting…", "Checking projector access."],
  loading: ["Loading session…", "Checking for the current attendance code."],
  active: [
    "Session active",
    "Open Attendify and scan the code to record your attendance.",
  ],
  refreshing: [
    "Refreshing credential…",
    "Checking for the current attendance code.",
  ],
  projection_missing: [
    "Waiting for authorization",
    "Ask the teacher for a one-time projector code.",
  ],
  projection_invalid: [
    "Pairing code invalid",
    "Ask the teacher for a fresh one-time code.",
  ],
  projection_expired: [
    "Authorization expired",
    "Ask the teacher to pair the projector again.",
  ],
  projection_revoked: [
    "Authorization revoked",
    "Ask the teacher to pair the projector again.",
  ],
  session_closed: ["Session closed", "Attendance has ended."],
  session_expired: ["Session expired", "The attendance window has ended."],
  session_unavailable: [
    "Session unavailable",
    "Check with the teacher before pairing again.",
  ],
  credential_expired: ["Attendance code expired", "Waiting for a fresh code."],
  connection_unavailable: [
    "Connection lost",
    "The code will return after the session is verified.",
  ],
  service_unavailable: [
    "Attendance service unavailable",
    "Trying to reconnect.",
  ],
};
const pairingStates = new Set([
  "projection_missing",
  "projection_invalid",
  "projection_expired",
  "projection_revoked",
  "session_closed",
  "session_expired",
  "session_unavailable",
]);
const retryable = new Set([
  "connection_unavailable",
  "service_unavailable",
  "credential_expired",
]);
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });

let snapshot;
let display;
let controller;
let poll;
let backoff = 1_000;
let state = "connecting";
let stopped = false;
let pairedBefore = false;
let allowReads = true;

function announce(next) {
  state = next;
  const [title, message] = labels[next];
  if (status.textContent !== title) status.textContent = title;
  if (hint.textContent !== message) hint.textContent = message;
  form.hidden = !pairingStates.has(next);
}

function eraseCode() {
  if (display) {
    canvas.width = 0;
    manual.textContent = "";
    presentation.querySelector("details").open = false;
    display = undefined;
  }
  presentation.hidden = true;
}

function showCode(payload) {
  if (display === payload) return;
  const qr = qrcode(0, "M");
  qr.addData(payload);
  qr.make();
  const count = qr.getModuleCount();
  const scale = 12;
  const quiet = 4;
  canvas.width = canvas.height = (count + quiet * 2) * scale;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col))
        context.fillRect(
          (col + quiet) * scale,
          (row + quiet) * scale,
          scale,
          scale,
        );
    }
  }
  manual.textContent = payload;
  display = payload;
  presentation.hidden = false;
}

function resetDetails() {
  snapshot = undefined;
  course.textContent = "Classroom attendance";
  section.textContent = "";
  section.hidden = true;
  timers.hidden = true;
  sync.hidden = true;
}

function stopWith(next) {
  allowReads = false;
  clearTimeout(poll);
  controller?.abort();
  eraseCode();
  resetDetails();
  announce(next);
}

function renderTime() {
  if (!snapshot || document.hidden || stopped) return;
  const now = performance.now();
  sessionTime.textContent = countdown(snapshot.sessionDeadline, now);
  credentialTime.textContent = display
    ? countdown(snapshot.credentialDeadline, now)
    : "–";
  const valid = projectionValidity(snapshot, now);
  if (valid === "active") return;
  eraseCode();
  if (valid === "session_expired" || valid === "projection_expired") {
    stopWith(valid);
  } else if (
    state !== "connection_unavailable" &&
    state !== "service_unavailable"
  ) {
    announce(valid);
  }
}

function schedule(ms) {
  clearTimeout(poll);
  if (!document.hidden && !stopped) poll = setTimeout(read, Math.max(100, ms));
}

function retry(code) {
  eraseCode();
  if (!retryable.has(code)) {
    stopWith(pairingStates.has(code) ? code : "session_unavailable");
    return;
  }
  announce(code);
  schedule(backoff);
  backoff = Math.min(5_000, backoff * 2);
}

async function request(url, current, body) {
  const headers = body ? { "Content-Type": "application/json" } : undefined;
  const response = await fetch(url, {
    method: "POST",
    cache: "no-store",
    signal: current.signal,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  return { ok: response.ok, data };
}

async function read() {
  if (document.hidden || stopped || controller || !allowReads) return;
  const current = new AbortController();
  controller = current;
  const started = performance.now();
  if (display && snapshot.credentialDeadline - started < 1_500)
    announce("refreshing");
  try {
    const { ok, data } = await request("/api/projection/current", current);
    if (current.signal.aborted) return;
    if (!ok) {
      let error = data.error;
      if (error === "projection_missing" && pairedBefore) {
        error =
          snapshot && performance.now() >= snapshot.sessionDeadline
            ? "session_expired"
            : "projection_expired";
      }
      retry(error);
      return;
    }
    const now = performance.now();
    const fresh = projectionSnapshot(data, started, now);
    if (snapshot) {
      fresh.sessionDeadline = Math.min(
        snapshot.sessionDeadline,
        fresh.sessionDeadline,
      );
      fresh.projectionDeadline = Math.min(
        snapshot.projectionDeadline,
        fresh.projectionDeadline,
      );
    }
    const valid = projectionValidity(fresh, now);
    if (valid !== "active") {
      retry(valid);
      return;
    }
    showCode(fresh.payload);
    snapshot = fresh;
    pairedBefore = true;
    course.textContent = fresh.course || "Classroom attendance";
    section.textContent = fresh.section;
    section.hidden = !fresh.section;
    timers.hidden = false;
    sync.textContent = `Last synced ${timeFormat.format(fresh.syncedAt)}`;
    sync.hidden = false;
    backoff = 1_000;
    announce("active");
    renderTime();
    schedule(fresh.nextRefresh - now);
  } catch {
    if (!current.signal.aborted) retry("connection_unavailable");
  } finally {
    if (controller === current) controller = undefined;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (controller) return;
  const code = pairing.value.trim();
  pairing.value = "";
  submit.disabled = true;
  const current = new AbortController();
  controller = current;
  eraseCode();
  announce("connecting");
  try {
    const { ok, data } = await request("/api/projection/pair", current, {
      code,
    });
    if (current.signal.aborted) return;
    if (!ok) {
      stopWith(
        pairingStates.has(data.error) ? data.error : "projection_missing",
      );
      return;
    }
    allowReads = true;
    announce("loading");
    controller = undefined;
    await read();
  } catch {
    if (!current.signal.aborted) stopWith("projection_missing");
  } finally {
    if (controller === current) controller = undefined;
    submit.disabled = false;
  }
});

function suspend() {
  clearTimeout(poll);
  controller?.abort();
  controller = undefined;
  eraseCode();
}

document.addEventListener("visibilitychange", () => {
  suspend();
  if (!document.hidden && allowReads) {
    announce("loading");
    void read();
  }
});
window.addEventListener("offline", () => {
  suspend();
  if (!pairingStates.has(state)) retry("connection_unavailable");
});
window.addEventListener("online", () => {
  suspend();
  if (allowReads) {
    announce("loading");
    void read();
  }
});
window.addEventListener("pagehide", () => {
  stopped = true;
  suspend();
  pairing.value = "";
});
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  stopped = false;
  if (allowReads) {
    announce("loading");
    void read();
  }
});

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    fullscreen.focus();
  }
});
document.addEventListener("fullscreenchange", () => {
  fullscreen.textContent = document.fullscreenElement
    ? "Exit full screen"
    : "Full screen";
});
setInterval(renderTime, 100);
void read();
