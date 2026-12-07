"use strict";
const $ = (id) => document.getElementById(id);
const token = document.querySelector('meta[name="mk8-token"]').content;

const main = $("launcher-main");
const scrollTrack = $("main-scrollbar");
const scrollThumb = $("main-scroll-thumb");
let scrollGrabOffset = 0;
function drawMainScrollbar() {
  const range = main.scrollHeight - main.clientHeight;
  scrollTrack.hidden = range <= 0;
  if (scrollTrack.hidden) return;
  const trackHeight = scrollTrack.clientHeight;
  const thumbHeight = Math.min(trackHeight, Math.max(28, trackHeight * main.clientHeight / main.scrollHeight));
  scrollThumb.style.height = `${thumbHeight}px`;
  scrollThumb.style.transform = `translateY(${(trackHeight - thumbHeight) * main.scrollTop / range}px)`;
}
function dragMainScrollbar(event) {
  const travel = scrollTrack.clientHeight - scrollThumb.offsetHeight;
  if (travel <= 0) return;
  const position = event.clientY - scrollTrack.getBoundingClientRect().top - scrollGrabOffset;
  main.scrollTop = position / travel * (main.scrollHeight - main.clientHeight);
}
scrollTrack.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  event.preventDefault();
  scrollGrabOffset = event.target === scrollThumb
    ? event.clientY - scrollThumb.getBoundingClientRect().top
    : scrollThumb.offsetHeight / 2;
  scrollTrack.setPointerCapture(event.pointerId);
  dragMainScrollbar(event);
});
scrollTrack.addEventListener("pointermove", event => {
  if (scrollTrack.hasPointerCapture(event.pointerId)) dragMainScrollbar(event);
});
scrollTrack.addEventListener("wheel", event => {
  if (event.ctrlKey) return;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? main.clientHeight
    : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
  main.scrollTop += event.deltaY * unit;
  event.preventDefault();
}, { passive: false });
main.addEventListener("scroll", drawMainScrollbar, { passive: true });
const scrollObserver = new ResizeObserver(drawMainScrollbar);
scrollObserver.observe(main);
for (const section of main.children) scrollObserver.observe(section);

// Only package and key paths are edited here; the other paths (ExeFS, RomFS, fonts…) are found by the launcher.
const fieldNames = ["base_package", "update_package", "prod_keys"];
let savedConfig = {};
let installationFilesDirty = false;
let pendingGameFileSave = false;
let busy = false;
async function api(path, body) {
  const response = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-MK8-Token": token, "X-MK8-Language": i18n.language, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const value = await response.json();
  if (!value.ok) throw Error(value.error || "Operation failed");
  return value.data;
}
let noticeTimer;
function notice(text, error = false) {
  clearTimeout(noticeTimer);
  $("notice").dataset.message = text;
  const popup = $("notice-popup");
  popup.getAnimations().forEach((animation) => animation.cancel());
  popup.hidden = !text;
  i18n.text($("notice"), text);
  $("notice").classList.toggle("error", error);
  popup.classList.toggle("error", error);
  if (text) noticeTimer = setTimeout(() => notice(""), 10000);
  if (text && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    popup.animate([
      { opacity: 0, transform: "translate(-50%, -24px)" },
      { opacity: 1, transform: "translate(-50%, 0)" },
    ], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
}
$("notice-close").onclick = () => notice("");
let firstMissingField;
document.addEventListener("invalid", event => {
  const field = event.target;
  if (!field.validity.valueMissing) return;
  event.preventDefault();
  field.classList.add("missing-field");
  field.setAttribute("aria-invalid", "true");
  if (firstMissingField) return;
  firstMissingField = field;
  setTimeout(() => {
    const missing = firstMissingField;
    firstMissingField = null;
    notice("Please fill the missing field(s).", true);
    missing.focus();
  }, 0);
}, true);
for (const event of ["input", "change"]) {
  document.addEventListener(event, ({target}) => {
    if (target.classList.contains("missing-field") && !target.validity.valueMissing) {
      target.classList.remove("missing-field");
      target.removeAttribute("aria-invalid");
    }
  });
}
const viewOnly = Symbol("viewOnly");
async function action(fn) {
  if (busy) return;
  busy = true;
  try {
    const result = await fn();
    if (result?.message) notice(result.message);
    if (result !== viewOnly) await refresh();
  } catch (error) {
    notice(error.message, true);
  } finally {
    busy = false;
    if (pendingGameFileSave) saveChangedGameFiles();
  }
}

let pendingPilotPlay;
function clearPilotPlay() {
  pendingPilotPlay = null;
  $("mii-play-prompt").hidden = true;
}
async function withPilot(tab, start) {
  if (await api("mii/active")) return start();
  pendingPilotPlay = { tab, start };
  showTab("miis");
  $("mii-play-prompt").hidden = false;
  $("mii-name").focus();
  return viewOnly;
}
$("mii-play-cancel").onclick = () => {
  const tab = pendingPilotPlay?.tab;
  clearPilotPlay();
  if (tab) showTab(tab);
};
window.addEventListener("launchertabchange", event => {
  if (event.detail !== "miis") clearPilotPlay();
});
window.addEventListener("miireadytoplay", () => {
  if (!pendingPilotPlay) return;
  const { tab, start } = pendingPilotPlay;
  clearPilotPlay();
  showTab(tab);
  action(start);
});
const joinSteam = (lobby, players = 1) => withPilot("session", () => api("steam/join", { lobby, players }));
function config() {
  return {
    ...savedConfig,
    ...Object.fromEntries(fieldNames.map((key) => [key, $(key).value.trim()])),
  };
}
async function saveGameFileConfig() {
  const snapshot = config();
  const result = await api("config", snapshot);
  if (fieldNames.every(key => $(key).value.trim() === snapshot[key])) installationFilesDirty = false;
  return result;
}
function showTab(name) {
  if ($(name).hidden) main.scrollTop = 0;
  document.querySelectorAll("[data-tab]").forEach((item) => {
    const selected = item.dataset.tab === name;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-selected", String(selected));
    $(item.dataset.tab).hidden = !selected;
  });
  if (name === "play") {
    revealPlayBanner();
    updatePlayBanner();
  } else {
    playBanner.classList.remove("revealing");
  }
  window.dispatchEvent(new CustomEvent('launchertabchange', {detail:name}));
  if (name === "settings") return Promise.all([loadGameSettings(), loadGraphics()])
    .catch((error) => notice(error.message, true));
}
document.querySelectorAll("#play .play-shortcuts button").forEach(button => {
  button.onclick = () => {
    const section = button.getAttribute("aria-controls");
    const expand = $(section).hidden;
    for (const option of document.querySelectorAll("#play .play-shortcuts button")) {
      const visible = expand && option === button;
      option.setAttribute("aria-expanded", String(visible));
      $(option.getAttribute("aria-controls")).hidden = !visible;
    }
    if (expand && section === "play-content-panel" && !$("play-mods").hidden) refreshRomfsMods();
  };
});
document
  .querySelectorAll("[data-tab]")
  .forEach((button) =>
    button.addEventListener("click", () => showTab(button.dataset.tab)),
  );
document
  .querySelectorAll("[data-goto]")
  .forEach((el) => (el.onclick = async () => {
    await showTab(el.dataset.goto);
    if (el.dataset.anchor) {
      const target = $(el.dataset.anchor);
      target?.scrollIntoView({ block: "center" });
      if (target?.matches("select")) target.focus({ preventScroll: true });
    }
  }));

/* ---------- Installation ---------- */
let graphicsCaps, graphicsBusy = false, graphicsTimer = 0, graphicsRequest = 0;
let graphicsTermsVendor = "", graphicsReadVendor = "", graphicsResult = "";
const vendorModes = {fsr3: "amd", fsr4: "amd", dlss: "nvidia"};
function graphicsReady(mode) {
  const caps = graphicsCaps;
  if (!vendorModes[mode]) return true;
  if (!caps) return false;
  if (mode === "dlss") return caps.rtx && caps.nvidia;
  return caps.amd && (mode !== "fsr4" || caps.rdna4) && caps.versions.includes(mode === "fsr3" ? "3.1.6" : "4.1.2");
}
async function loadGraphics() {
  clearTimeout(graphicsTimer);
  const request = ++graphicsRequest;
  const data = await api("graphics");
  if (request !== graphicsRequest) return;
  graphicsBusy = data.running;
  if (data.caps) graphicsCaps = data.caps;
  if (data.error) notice(data.error, true);
  updateGraphics();
  updateSettingsLock();
  if (graphicsBusy) graphicsTimer = setTimeout(() => loadGraphics().catch(e => notice(e.message, true)), 1200);
}
// The temporal upscalers only work below the display resolution (runtime: "display is smaller than render").
const temporalUpscalers = new Set(["fsr3", "fsr4", "dlss"]);
function upscaleHint(mode, resolution, screenHeight) {
  if (!temporalUpscalers.has(mode)) return "";
  if (resolution === "match") return "With the internal resolution matching the display, upscaling only smooths edges. For better performance, use 50% or 75%.";
  const multiple = Number(resolution);
  if (Number.isInteger(multiple) && multiple >= 1 && 1080 * multiple >= screenHeight)
    return `The internal resolution (${1080 * multiple}p) is equal to or greater than the screen resolution (${screenHeight}p), so upscaling has no effect. Use 50% or 75%.`;
  return "";
}
function updateUpscaleHint() {
  const hint = $("upscale-hint");
  if (!hint) return;
  const mode = document.querySelector('[data-key="upscaler"]')?.value;
  const resolution = document.querySelector('[data-key="resolution"]')?.value;
  const message = upscaleHint(mode, resolution, Math.round(screen.height * (window.devicePixelRatio || 1)));
  hint.hidden = !message;
  if (message) i18n.text(hint, message);
}
document.addEventListener("change", (event) => {
  if (["upscaler", "resolution"].includes(event.target?.dataset?.key)) updateUpscaleHint();
});
function updateGraphics() {
  updateUpscaleHint();
  const scaler = document.querySelector('[data-key="upscaler"]'), panel = $("graphics-components");
  if (!panel || !scaler) return;
  $("graphics-linux-fsr").hidden = window.mk8Platform !== "linux";
  if (window.mk8Platform === "linux") {
    for (const option of scaler.options) if (vendorModes[option.value]) option.hidden = option.disabled = true;
    panel.hidden = true;
    return;
  }
  const mode = scaler.value, vendor = vendorModes[mode], caps = graphicsCaps;
  for (const option of scaler.options) {
    if (!vendorModes[option.value]) continue;
    option.disabled = !caps?.gpu || (option.value === "fsr4" && !caps.rdna4) || (option.value === "dlss" && !caps.rtx);
  }
  const unsupported = scaler.selectedOptions[0]?.disabled;
  const missingVersion = vendor === "amd" && caps?.amd && !graphicsReady(mode);
  const needed = !!vendor && !graphicsReady(mode) && !unsupported && !missingVersion;
  $("graphics-install-row").hidden = !needed;
  if (graphicsTermsVendor !== vendor) {
    graphicsTermsVendor = vendor; graphicsReadVendor = "";
    $("graphics-consent").checked = false; $("graphics-license-text").hidden = true;
  }
  const described = mode === "fsr4" && !caps?.rdna4 ? "FSR 4 requires a compatible AMD RDNA 4 GPU." :
    mode === "dlss" && !caps?.rtx ? "DLSS requires a compatible RTX GPU." :
    missingVersion ? "The AMD library does not offer this version." :
    needed ? "Install the optional component to use this upscaler." : "";
  const info = [caps?.gpu, i18n.t(described)];
  if (caps?.gpu && !caps.rdna4 && !caps.rtx && !described) info.push(i18n.t("FSR 4 requires RDNA 4. DLSS requires RTX."));
  $("graphics-gpu").textContent = info.filter(Boolean).join(" · ");
  $("graphics-consent").disabled = graphicsBusy || !vendor || graphicsReadVendor !== vendor;
  $("graphics-install").disabled = graphicsBusy || !$("graphics-consent").checked || graphicsReadVendor !== vendor;
  i18n.text($("graphics-install"), graphicsBusy ? "Installing…" : "Install component");
  $("graphics-active").textContent = graphicsResult;
}
let settingsLoaded = false;
let settingsRequest = 0;
let settingsDirty = false;
let settingsBlocked = false;
let settingsSaving = false;
let settingsSyncPending = false;
let settingsBaseline = {};
let fontsLoaded = false;
let fontsSaving = false;
async function loadFontSettings() {
  const data = await api("fonts");
  $("font-mode").disabled = !data.imported;
  $("font-mode").checked = data.enabled;
  fontsLoaded = true;
  updateSettingsLock();
}
async function saveFonts(body) {
  fontsSaving = true;
  updateSettingsLock();
  try { return await api("fonts", body); }
  finally {
    try { await loadFontSettings(); }
    finally { fontsSaving = false; updateSettingsLock(); }
  }
}
$("font-import").onclick = () => action(() => saveFonts({directory: $("font-folder").value.trim()}));
$("font-mode").onchange = () => action(() => saveFonts({enabled: $("font-mode").checked}));
function settingsLocked() {
  return settingsBlocked || settingsSaving || settingsSyncPending || Boolean(gamePid || launchPending);
}
function updateSettingsLock() {
  $("font-fields").disabled = settingsBlocked || fontsSaving || !fontsLoaded;
  const locked = settingsLocked();
  const fields = $("settings-fields");
  const disabled = locked || !settingsLoaded;
  if (fields.disabled !== disabled) fields.disabled = disabled;
  const mode = document.querySelector('[data-key="upscaler"]')?.value;
  const pendingProvider = mode && mode !== settingsBaseline.upscaler && !graphicsReady(mode);
  $("settings-save").disabled = locked || !settingsLoaded || !settingsDirty || pendingProvider;
  const pending = gamePid ? "Close the game to change settings."
    : settingsSyncPending ? "Syncing settings…"
    : settingsDirty ? "Unsaved changes." : "";
  if ($("settings-pending").textContent !== i18n.t(pending)) i18n.text($("settings-pending"), pending);
}
function updateRangeValue(input) {
  const percentage = input.value + "%";
  input.nextElementSibling.textContent = percentage;
  input.setAttribute("aria-valuetext", percentage);
}

function markSettingsDirty() {
  settingsDirty = true;
  updateSettingsLock();
}
function changedGameSettings() {
  const patch = {};
  for (const input of $("settings-groups").querySelectorAll("[data-key]")) {
    const { key, kind } = input.dataset;
    const previous = settingsBaseline[key];
    if (kind === "volume") {
      if (Number(input.value) !== Math.round(Number(previous) * 100))
        patch[key] = String(Number(input.value) / 100);
      continue;
    }
    const value = input.type === "checkbox" ? input.checked ? "1" : "0"
      : input.type === "number" ? String(input.valueAsNumber) : input.value;
    if (value !== previous) patch[key] = value;
  }
  return patch;
}
async function loadGameSettings(force = false) {
  const syncing = settingsSyncPending && !force;
  if (!force && (settingsSaving || (settingsLoaded && !syncing && (settingsDirty || gamePid)))) return;
  const request = ++settingsRequest;
  const loadedForPid = gamePid;
  const data = await api("settings");
  if (request !== settingsRequest || loadedForPid !== gamePid) return;
  if (!force && (settingsSaving || (!syncing && settingsDirty))) return;
  const drafts = syncing && settingsDirty ? changedGameSettings() : {};
  if (!settingsLoaded) {
    for (const group of data.groups) {
      const card = document.createElement(group.binding ? "details" : "article");
      card.className = "card settings-group";
      const title = document.createElement(group.binding ? "summary" : "h2");
      i18n.text(title, group.title);
      card.append(title);
      if (group.fields.some((field) => field.key === "split_screen_60fps")) {
        const note = document.createElement("p");
        note.id = "video-runtime-upgrade";
        note.className = "hint";
        i18n.text(note, "Update the game build you play with to adjust 60 FPS split-screen.");
        card.append(note);
      }
      if (group.fields.some((field) => field.key === "bloom")) {
        const note = document.createElement("p");
        note.id = "bloom-runtime-upgrade";
        note.className = "hint";
        i18n.text(note, "Update the game runtime to adjust bloom.");
        card.append(note);
      }
      if (group.fields.some((field) => field.key === "course_music")) {
        const note = document.createElement("p");
        note.id = "music-runtime-upgrade";
        note.className = "hint";
        i18n.text(note, "Update the game build to turn off course music.");
        card.append(note);
      }
      if (group.fields.some((field) => field.key === "stick_deadzone")) {
        const note = document.createElement("p");
        note.id = "deadzone-runtime-upgrade";
        note.className = "hint";
        i18n.text(note, "Update the game build to adjust the stick dead zone.");
        card.append(note);
      }
      if (group.fields.some((field) => field.key === "rumble_intensity")) {
        const note = document.createElement("p");
        note.id = "vibration-runtime-upgrade";
        note.className = "hint";
        i18n.text(note, "Update the game build to adjust rumble intensity.");
        card.append(note);
      }
      if (group.binding) {
        const reset = document.createElement("button");
        reset.type = "button";
        reset.className = "link";
        i18n.text(reset, "Restore default bindings");
        reset.onclick = () => {
          for (const field of group.fields) {
            const input = document.querySelector('[data-key="' + field.key + '"]');
            input.value = field.default;
            input.dataset.previous = input.value;
          }
          markSettingsDirty();
          window.dispatchEvent(new Event("gamesettingsloaded"));
        };
        card.append(reset);
      }
      const grid = document.createElement("div");
      grid.className = "settings-grid";
      for (const field of group.fields) {
        const label = document.createElement("label");
        const caption = document.createElement("span");
        i18n.text(caption, field.label);
        const input = document.createElement(field.kind === "select" ? "select" : "input");
        input.dataset.key = field.key;
        input.dataset.kind = field.kind;
        input.dataset.choices = field.choices || "";
        if (field.kind === "select") {
          for (const [value, text] of field.options || data.choices[field.choices]) {
            const option = document.createElement("option");
            option.value = value;
            if (field.choices === "keyboard" && value !== "none") option.textContent = text;
            else i18n.text(option, text);
            input.append(option);
          }
        } else if (field.kind === "bool") {
          input.type = "checkbox";
          label.className = "settings-check";
        } else if (field.kind === "percentage" || field.kind === "volume") {
          input.type = "range";
          input.min = "0"; input.max = field.kind === "volume" ? "200" : "100"; input.step = "1";
        } else if (field.kind === "camera_distance") {
          input.type = "number";
          input.min = "75"; input.max = "150"; input.step = "1";
          input.required = true;
        } else if (field.kind === "stick_deadzone") {
          input.type = "number";
          input.min = "0"; input.max = "50"; input.step = "1";
          input.required = true;
        }
        input.oninput = () => {
          if (input.type === "range") updateRangeValue(input);
          markSettingsDirty();
        };
        input.onchange = () => {
          if (field.choices && input.value !== "none") {
            const other = Array.from(grid.querySelectorAll("[data-key]")).find(
              (item) => item !== input && item.value === input.value);
            if (other) {
              other.value = input.dataset.previous;
              other.dataset.previous = other.value;
            }
          }
          input.dataset.previous = input.value;
          updateGraphics();
          markSettingsDirty();
        };
        label.prepend(caption);
        if (field.kind === "camera_distance") {
          const row = document.createElement("div");
          const controls = document.createElement("div");
          controls.className = "camera-distance-controls";
          i18n.html(controls, '<button type="button" aria-label="Decrease camera distance">◀</button><button type="button" aria-label="Increase camera distance">▶</button>');
          const [decrease, increase] = controls.children;
          const jump = (delta) => {
            const current = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(field.default);
            input.value = Math.min(Number(input.max), Math.max(Number(input.min), Math.round(current) + delta));
            input.dispatchEvent(new Event("input", {bubbles: true}));
          };
          decrease.onclick = () => jump(-10);
          increase.onclick = () => jump(10);
          input.onkeydown = (event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              jump(event.key === "ArrowUp" ? 10 : -10);
            }
          };
          input.id = "config-field-camera_distance";
          label.htmlFor = input.id;
          controls.insertBefore(input, increase);
          row.append(label, controls);
          grid.append(row);
        } else if (input.type === "range") {
          const range = document.createElement("span");
          range.className = "settings-range";
          const value = document.createElement("output");
          value.setAttribute("aria-hidden", "true");
          range.append(input, value);
          label.append(range);
          grid.append(label);
        } else {
          label.append(input);
          grid.append(label);
        }
        if (field.key === "upscaler") {
          const linuxFsr = document.createElement("button");
          linuxFsr.id = "graphics-linux-fsr";
          linuxFsr.type = "button";
          linuxFsr.className = "graphics-components link";
          linuxFsr.hidden = true;
          i18n.text(linuxFsr, "Configure FSR 3 or FSR 4 on the FSR page");
          linuxFsr.onclick = () => showTab("fsr");
          grid.append(linuxFsr);
          const panel = document.createElement("div");
          panel.id = "graphics-components"; panel.className = "graphics-components";
          i18n.html(panel, `<small id="graphics-gpu"></small><small id="graphics-active" role="status"></small>
            <small id="upscale-hint" class="upscale-hint" role="status" hidden></small>
            <div id="graphics-install-row" hidden>
              <button id="graphics-license" type="button" class="link">Read license</button>
              <pre id="graphics-license-text" hidden tabindex="0"></pre>
              <label><input id="graphics-consent" type="checkbox" disabled> I accept the component license</label>
              <button id="graphics-install" type="button" disabled>Install component</button>
            </div>`);
          grid.append(panel);
          panel.querySelector("#graphics-license").onclick = async () => {
            const vendor = vendorModes[input.value];
            try {
              const result = await api("graphics/license", {vendor});
              if (vendor !== vendorModes[input.value]) return;
              $("graphics-license-text").textContent = result.text;
              $("graphics-license-text").hidden = false;
              graphicsReadVendor = vendor; updateGraphics();
            } catch (e) { notice(e.message, true); }
          };
          panel.querySelector("#graphics-consent").onchange = updateGraphics;
          panel.querySelector("#graphics-install").onclick = () => action(async () => {
            await api("graphics/install", {vendor: vendorModes[input.value], accept_terms: $("graphics-consent").checked});
            await loadGraphics();
          });
        }
      }
      card.append(grid);
      $("settings-groups").append(card);
    }
    settingsLoaded = true;
  }
  const previousSettings = settingsBaseline;
  settingsBaseline = data.values;
  const splitUnsupported = data.split_screen_60fps_supported === false;
  $("video-runtime-upgrade").hidden = !splitUnsupported;
  const bloomUnsupported = data.bloom_supported === false;
  $("bloom-runtime-upgrade").hidden = !bloomUnsupported;
  const vibrationUnsupported = data.rumble_intensity_supported === false;
  const vibrationUpgrade = $("vibration-runtime-upgrade");
  if (vibrationUpgrade) vibrationUpgrade.hidden = !vibrationUnsupported;
  const deadzoneUnsupported = data.stick_deadzone_supported === false;
  const deadzoneUpgrade = $("deadzone-runtime-upgrade");
  if (deadzoneUpgrade) deadzoneUpgrade.hidden = !deadzoneUnsupported;
  const musicUnsupported = data.course_music_supported === false;
  const musicUpgrade = $("music-runtime-upgrade");
  if (musicUpgrade) musicUpgrade.hidden = !musicUnsupported;
  let keptDraft = false;
  for (const input of $("settings-groups").querySelectorAll("[data-key]")) {
    if (input.dataset.key === "split_screen_60fps") input.disabled = splitUnsupported;
    else if (input.dataset.key === "bloom") input.disabled = bloomUnsupported;
    else if (input.dataset.key === "rumble_intensity") input.disabled = vibrationUnsupported;
    else if (input.dataset.key === "course_music") input.disabled = musicUnsupported;
    else if (input.dataset.key === "stick_deadzone") input.disabled = deadzoneUnsupported;
    const value = data.values[input.dataset.key];
    if (!input.disabled && input.dataset.key in drafts && value === previousSettings[input.dataset.key]) {
      keptDraft = true;
      continue;
    }
    if (input.type === "checkbox") input.checked = value !== "0";
    else {
      if (input.tagName === "SELECT" && !Array.from(input.options).some((option) => option.value === value)) {
        const option = document.createElement("option");
        option.value = value; option.textContent = value;
        input.append(option);
      }
      input.value = input.dataset.kind === "volume" ? Number(value) * 100 : value;
      input.dataset.previous = input.value;
      if (input.type === "range") updateRangeValue(input);
    }
  }
  settingsDirty = keptDraft;
  if (syncing) settingsSyncPending = false;
  updateGraphics();
  updateSettingsLock();
  window.dispatchEvent(new Event("gamesettingsloaded"));
}
$("game-settings").onsubmit = (event) => {
  event.preventDefault();
  if (!settingsLoaded || settingsLocked()) return;
  action(async () => {
    const patch = changedGameSettings();
    settingsSaving = true;
    updateSettingsLock();
    try {
      const result = await api("settings", patch);
      await loadGameSettings(true);
      return result;
    } finally {
      settingsSaving = false;
      updateSettingsLock();
    }
  });
};
const steps = ["step-tools", "step-files", "step-build"];
const userOpened = new Set();
function openStep(id, open) {
  const step = $(id);
  step.classList.toggle("open", open);
  step.querySelector(".step-head").setAttribute("aria-expanded", String(open));
}
steps.forEach((id) => {
  $(id).querySelector(".step-head").onclick = () => {
    const open = !$(id).classList.contains("open");
    if (open) userOpened.add(id);
    else userOpened.delete(id);
    openStep(id, open);
  };
});
document.querySelectorAll(".stepper li").forEach((item) => {
  item.onclick = () => {
    userOpened.add(item.dataset.step);
    openStep(item.dataset.step, true);
    $(item.dataset.step).scrollIntoView({ behavior: "smooth", block: "start" });
  };
});
document.querySelectorAll("[data-log]").forEach((button) => {
  button.onclick = () => {
    const log = $(button.dataset.log);
    log.hidden = !log.hidden;
    i18n.text(button, log.hidden ? "Show log" : "Hide log");
    if (!log.hidden) log.scrollTop = log.scrollHeight;
  };
});
function setStep(stage, pill, state, text) {
  if (stage && $(stage)) $(stage).dataset.state = state;
  i18n.text($(pill), text);
}
function percentText(value) {
  return Math.floor(value) + "%";
}
function clock(seconds) {
  seconds = Math.max(0, Math.round(seconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n) => String(n).padStart(2, "0");
  return (h ? h + ":" + two(m) : two(m)) + ":" + two(s);
}
function minutes(seconds) {
  if (seconds < 60) return i18n.t("less than 1 min");
  const m = Math.round(seconds / 60);
  return m < 60 ? "~" + m + " min" : "~" + Math.floor(m / 60) + " h " + (m % 60) + " min";
}

$("setup-start").onclick = () => action(() => api("setup", {}));
$("setup-cancel").onclick = () => action(() => api("setup/cancel", {}));
function saveChangedGameFiles() {
  pendingGameFileSave = busy;
  return action(async () => {
    await i18n.ready;
    if (usingFolder()) {
      return $("game-folder").value.trim() ? selectGameFolder() : viewOnly;
    }
    await saveGameFileConfig();
    return { message: "Files saved." };
  });
}
function gameFilesEdited() {
  installationFilesDirty = true;
  $("folder-checks").hidden = true;
  window.dispatchEvent(new Event("installationfileschange"));
}
function showGameSource() {
  const folder = usingFolder();
  $("package-files").hidden = folder;
  $("folder-mode").hidden = !folder;
  $("tile-keys").hidden = folder && !$("prepare-dlc-package").value.trim();
}
for (const key of [...fieldNames, "game-folder"]) {
  $(key).addEventListener("change", saveChangedGameFiles);
  $(key).addEventListener("input", gameFilesEdited);
}
for (const key of ["source-packages", "source-folder"]) {
  $(key).addEventListener("change", () => {
    showGameSource();
    gameFilesEdited();
    saveChangedGameFiles();
  });
}
$("prepare-dlc-package").addEventListener("input", showGameSource);
document.querySelectorAll("[data-browse]").forEach((button) => {
  button.onclick = () =>
    action(async () => {
      const input = $(button.dataset.browse);
      const result = await api("browse", {
        kind: button.dataset.kind,
        language: i18n.language,
        title: button.getAttribute("aria-label"),
        current: input.value.trim(),
      });
      if (!result.path) return { message: "No file selected." };
      input.value = result.path;
      if (input.id === "mod-zip") {
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return viewOnly;
      }
      if (input.id === "save-import-source") return { message: "Folder selected." };
      if (input.id === "font-folder") return { message: "Folder selected." };
      if (input.id === "game-folder") return selectGameFolder();
      if (input.id.startsWith("dlc-")) {
        await refreshDlcFiles();
        return { message: "File selected." };
      }
      if (input.id === "ctgp-source") return { message: "Folder selected." };
      if (input.id === "prepare-dlc-package") {
        showGameSource();
        return { message: "File selected." };
      }
      if (input.id === "fsr-provider" || input.id === "fsr-dxc") {
        return await window.mk8Fsr.afterBrowse(input.id);
      }
      if (usingFolder()) await selectGameFolder();
      else await saveGameFileConfig();
      return { message: "File selected." };
    });
});
async function selectGameFolder() {
  const path = $("game-folder").value.trim();
  if (!path) return viewOnly;
  const keys = $("prepare-dlc-package").value.trim() ? $("prod_keys").value.trim() : undefined;
  const result = await api("game-folder", { path, prod_keys: keys });
  savedConfig = result.config;
  if (usingFolder() && $("game-folder").value.trim() === path &&
      (keys === undefined || $("prod_keys").value.trim() === keys)) installationFilesDirty = false;
  return result;
}
function usingFolder() {
  return $("source-folder").checked;
}
function gameFilesReady(status) {
  if (installationFilesDirty) return false;
  return usingFolder()
    ? Boolean($("game-folder").value.trim() && status.files.folder && status.checks.every(check => check.ok))
    : status.files.ready;
}
function renderFolderChecks(status) {
  const panel = $("folder-checks");
  panel.hidden = !usingFolder() || !status.files.folder || installationFilesDirty;
  if (panel.hidden) return;

  const byName = (name) => status.checks.find(check => check.name === name);
  const architecture = byName("Executable architecture");
  const missingModules = status.checks
    .filter(check => !check.ok && check.name.startsWith("ExeFS / "))
    .map(check => check.name.slice("ExeFS / ".length));
  const executable = architecture?.ok && missingModules.length
    ? { ok: false, detail: "Missing files in exefs: " + missingModules.join(", ") + "." }
    : architecture;
  for (const [name, check] of [
    ["architecture-state", executable],
    ["romfs-state", byName("Extracted RomFS")],
    ["folder-version-state", byName("Extracted game version")],
  ]) {
    const field = $(name);
    field.parentElement.dataset.ok = String(Boolean(check?.ok));
    i18n.text(field, check?.detail || "");
  }
}
$("build").onclick = () =>
  action(async () => {
    if (usingFolder()) await selectGameFolder();
    else if (!fieldNames.some((key) => $(key).value.trim()) && !$("game-folder").value.trim())
      await api("config", { ...config(), base_package: "", update_package: "" });
    else await api("config", config());
    samples = [];
    const result = await api("prepare", { dlc_package: $("prepare-dlc-package").value.trim() });
    userOpened.delete("step-build");
    openStep("step-build", true);
    window.dispatchEvent(new Event("installationpreparing"));
    return result;
  });
$("cancel").onclick = () =>
  action(async () => {
    if (!confirm(i18n.t("Cancel the build? Completed work will be reused next time."))) return { message: "The build is still running." };
    return api("build/cancel", {});
  });
$("go-play").onclick = () => showTab("play");
const addonTabs = [...document.querySelectorAll("[data-play-addon]")];
for (const button of addonTabs) {
  button.onclick = () => {
    for (const tab of addonTabs) {
      const selected = tab === button;
      tab.setAttribute("aria-pressed", String(selected));
      $(tab.getAttribute("aria-controls")).hidden = !selected;
    }
    if (button.dataset.playAddon === "fonts") loadFontSettings().catch(error => notice(error.message, true));
    if (button.dataset.playAddon === "mods") refreshRomfsMods();
  };
}
let modsLocked = false;
let savingMod = false;
let modsRequest = 0;
let modsImporting = false;
let modsCrash = false;
let editModId = null;
let deleteModId = null;
const modsList = $("romfs-mods-list");
const modEditDialog = $("mod-edit-dialog");
const modCrashDialog = $("mod-crash-dialog");
let crashDialogShown = false;

function showModCrash(result) {
  if (!result) {
    crashDialogShown = false;
    return;
  }
  if (crashDialogShown || document.querySelector("dialog[open]")) return;
  const detail = !result.disabled
    ? "These mods were active when the crash was recorded in the game log. Review them in the RomFS mod list."
    : result.confirmed
      ? "The following mod(s) caused a crash, which was saved in the game log. They have been disabled for you. Please ensure that every mod is compatible with the latest game version."
      : "These mods were active when the crash was recorded in the game log. The launcher could not isolate the cause, so it disabled them for you. Please ensure that every mod is compatible with the latest game version.";
  i18n.text($("mod-crash-detail"), detail);
  $("mod-crash-list").replaceChildren(...result.mods.map(name => {
    const item = document.createElement("li");
    item.textContent = name;
    return item;
  }));
  crashDialogShown = true;
  modCrashDialog.showModal();
}

$("mod-crash-ok").onclick = () => modCrashDialog.close();
$("mod-crash-log").onclick = () => {
  modCrashDialog.close();
  showTab("support");
  const drawer = $("game-log").closest("details");
  drawer.open = true;
  drawer.scrollIntoView({ block: "start" });
  drawer.querySelector("summary").focus({ preventScroll: true });
};
modCrashDialog.addEventListener("close", () => {
  api("mods/crash/ack", {}).catch(error => notice(error.message, true));
});
const modDeleteDialog = $("mod-delete-dialog");

function modButton(label, action, id, onclick, icon) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = action === "delete" ? "ghost mod-delete" : "ghost";
  button.dataset.modId = id;
  button.dataset.modAction = action;
  if (icon) {
    button.textContent = icon;
    button.setAttribute("aria-label", label);
    button.title = label;
    i18n.register(button);
  } else i18n.text(button, label);
  button.onclick = onclick;
  return button;
}

function focusMod(id, action) {
  if (!id || document.activeElement !== document.body) return;
  const controls = [...$("romfs-mods-rows").querySelectorAll("[data-mod-id]")];
  const available = controls.filter(control => control.dataset.modId === id && !control.matches(":disabled"));
  (available.find(control => control.dataset.modAction === action) || available[0])?.focus();
}

function renderRomfsMods({ mods, crashed, recovery }) {
  const focused = document.activeElement?.dataset;
  const flagged = new Set(crashed);
  $("romfs-mods-rows").replaceChildren(...mods.map(({ id, enabled }, index) => {
    const row = document.createElement("tr");
    const orderCell = row.insertCell();
    const order = document.createElement("div");
    order.className = "mod-order";
    const position = document.createElement("span");
    position.textContent = String(index + 1);
    const up = modButton("Move up", "up", id, () => updateRomfsMods({ action: "up", id }), "↑");
    const down = modButton("Move down", "down", id, () => updateRomfsMods({ action: "down", id }), "↓");
    up.disabled = index === 0;
    down.disabled = index === mods.length - 1;
    order.append(position, up, down);
    orderCell.append(order);

    const name = document.createElement("th");
    name.scope = "row";
    const modName = document.createElement("span");
    modName.id = "romfs-mod-name-" + index;
    modName.dataset.userContent = "";
    modName.textContent = id;
    name.append(modName);
    if (flagged.has(id)) {
      const flag = document.createElement("span");
      flag.className = "mod-flag";
      i18n.text(flag, "Active during last crash");
      name.append(flag);
    }
    row.append(name);

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.className = "addon-switch";
    toggle.setAttribute("role", "switch");
    toggle.setAttribute("aria-labelledby", modName.id);
    toggle.dataset.modId = id;
    toggle.dataset.modAction = "toggle";
    toggle.checked = enabled;
    toggle.onchange = async () => {
      if (!await updateRomfsMods({ id, enabled: toggle.checked })) toggle.checked = enabled;
    };
    row.insertCell().append(toggle);

    const actions = document.createElement("div");
    actions.className = "mod-actions";
    actions.append(modButton("Rename", "rename", id, () => openModEditor(id)),
      modButton("Delete", "delete", id, () => {
        deleteModId = id;
        $("mod-delete-error").hidden = true;
        i18n.text($("mod-delete-warning"), `Are you sure you want to delete mod ${id}? This cannot be undone.`);
        modDeleteDialog.showModal();
      }));
    row.insertCell().append(actions);
    return row;
  }));
  $("mods-recovery").hidden = !recovery;
  $("romfs-mods-table").hidden = !mods.length;
  $("romfs-mods-empty").hidden = mods.length > 0;
  modsList.disabled = modsLocked || savingMod;
  focusMod(focused?.modId, focused?.modAction);
}

async function refreshRomfsMods() {
  if (savingMod) return;
  const request = ++modsRequest;
  try {
    const mods = await api("mods");
    if (request === modsRequest) renderRomfsMods(mods);
  } catch (error) {
    if (request === modsRequest) notice(error.message, true);
  }
}

async function updateRomfsMods(change, errorField) {
  if (savingMod || modsLocked) return false;
  savingMod = true;
  ++modsRequest;
  modsList.disabled = true;
  renderStartButton();
  try {
    if (change.action === "import") {
      await api("mods/import", { name: change.name, path: change.path });
      updateModImport({ state: "running" });
    } else {
      renderRomfsMods(await api("mods", change));
    }
    return true;
  } catch (error) {
    if (errorField) {
      errorField.hidden = false;
      i18n.text(errorField, error.message, { translateFields: true });
    } else notice(error.message, true);
    return false;
  } finally {
    savingMod = false;
    modsList.disabled = modsLocked || modsImporting;
    renderStartButton();
    focusMod(change.id, change.action || "toggle");
  }
}

function updateModImport(job) {
  if (!job) return;
  const wasInstalling = modsImporting;
  modsImporting = job.state === "running";
  const status = $("romfs-mod-import-status");
  status.hidden = !modsImporting && !["done", "failed"].includes(job.state);
  status.classList.toggle("error", job.state === "failed");
  const message = { running: "Installing RomFS mod…", done: "Mod installed. Enable it in the list to use it.", failed: job.detail };
  i18n.text(status, message[job.state] || "", { translateFields: true });
  if (wasInstalling && !modsImporting) refreshRomfsMods();
}

function openModEditor(id = null) {
  editModId = id;
  $("mod-edit-error").hidden = true;
  $("mod-zip-fields").hidden = id !== null;
  $("mod-zip").disabled = id !== null;
  $("mod-name").value = id || "";
  $("mod-zip").value = "";
  for (const field of [$("mod-name"), $("mod-zip")]) {
    field.classList.remove("missing-field");
    field.removeAttribute("aria-invalid");
  }
  i18n.text($("mod-edit-title"), id === null ? "Install from ZIP" : "Rename mod");
  i18n.text($("mod-edit-submit"), id === null ? "Install" : "Save");
  modEditDialog.showModal();
  $("mod-name").focus();
}

$("install-mod").onclick = () => openModEditor();
$("mod-edit-cancel").onclick = () => { if (!savingMod) modEditDialog.close(); };
$("mod-delete-cancel").onclick = () => { if (!savingMod) modDeleteDialog.close(); };
for (const dialog of [modEditDialog, modDeleteDialog])
  dialog.addEventListener("cancel", event => { if (savingMod) event.preventDefault(); });
for (const input of ["mod-name", "mod-zip"])
  $(input).addEventListener("invalid", () => {
    $("mod-edit-error").hidden = false;
    i18n.text($("mod-edit-error"), "Please fill the missing field(s).");
  });
$("mod-edit-form").onsubmit = async event => {
  event.preventDefault();
  const name = $("mod-name").value.trim();
  const change = editModId === null ? { action: "import", name, path: $("mod-zip").value.trim() }
    : { action: "rename", id: editModId, name };
  if (await updateRomfsMods(change, $("mod-edit-error"))) {
    modEditDialog.close();
    focusMod(name, "rename");
  }
};
$("mod-delete-confirm").onclick = async () => {
  if (await updateRomfsMods({ action: "delete", id: deleteModId }, $("mod-delete-error"))) modDeleteDialog.close();
};
$("recover-mods").onclick = async () => {
  if (await updateRomfsMods({ action: "recover" })) {
    $("review-crashed-mods").hidden = true;
    notice("Flagged mods disabled.");
  }
};
$("review-crashed-mods").onclick = () => {
  if ($("play-content-panel").hidden) $("play-content").click();
  addonTabs.find(button => button.dataset.playAddon === "mods").click();
  $("play-mods").scrollIntoView({ block: "nearest" });
};
$("refresh-mods").onclick = refreshRomfsMods;
window.addEventListener("launchertabchange", event => {
  if (event.detail === "play" && !$("play-content-panel").hidden && !$("play-mods").hidden) refreshRomfsMods();
});
let dlcReplace = false;
let lastDlcImport = "idle";
let dlcFilesVersion = 0;
let dlcFilesTimer;
async function refreshDlcFiles() {
  const version = ++dlcFilesVersion;
  const packagePath = $("dlc-package").value.trim();
  const keys = $("dlc-keys").value.trim();
  const files = await api("dlc/files", { package: packagePath, keys });
  if (version !== dlcFilesVersion || packagePath !== $("dlc-package").value.trim()
      || keys !== $("dlc-keys").value.trim()) return;
  $("tile-dlc-package").dataset.ok = String(files.package_ok);
  $("tile-dlc-keys").dataset.ok = String(files.keys_ok);
  i18n.text($("dlc-keys-hint"), files.keys_ok && files.keys_detected
    ? "Encontrado automaticamente: " + files.keys : "Your console keys for DLC import");
}
for (const id of ["dlc-package", "dlc-keys"]) {
  $(id).addEventListener("input", () => {
    ++dlcFilesVersion;
    $("tile-dlc-package").dataset.ok = "false";
    $("tile-dlc-keys").dataset.ok = "false";
    clearTimeout(dlcFilesTimer);
    dlcFilesTimer = setTimeout(() => refreshDlcFiles().catch((error) => notice(error.message, true)), 200);
  });
}
$("dlc-change").onclick = () => action(async () => {
  dlcReplace = !dlcReplace;
  await refresh();
  $(dlcReplace ? "dlc-package" : "dlc-change").focus();
  return viewOnly;
});
$("dlc-import").onclick = () => action(async () => {
  const result = await api("dlc/import", {
    package: $("dlc-package").value.trim(), keys: $("dlc-keys").value.trim(), reinstall: dlcReplace,
  });
  lastDlcImport = "running";
  return result;
});
$("ctgp-import").onclick = () => action(async () => {
  const source = $("ctgp-source").value.trim();
  if (!source) throw new Error(i18n.t("Select the folder extracted from CTGP Deluxe."));
  const layout = $("ctgp-layout").value;
  const result = await api("ctgp/import", { source, reinstall: !!lastCtgp?.installed, layout });
  lastCtgpImport = "running";
  return result;
});
let lastCtgp = null;
$("ctgp-layout").addEventListener("change", () => { $("ctgp-layout").dataset.touched = "1"; });
let lastCtgpImport = "idle";
for (const pack of ["dlc", "ctgp"]) {
  const select = $(`${pack}-enabled`);
  select.onchange = async () => {
    if (busy) { select.checked = select.dataset.savedValue === "true"; return; }
    select.disabled = true;
    select.dataset.saving = "";
    await action(async () => {
      const result = await api(`${pack}/toggle`, { enabled: select.checked });
      notice(result.message);
      return viewOnly;
    });
    delete select.dataset.saving;
    await refresh().catch(error => notice(error.message, true));
  };
}

function renderContentPreference(id, content, busyNow) {
  const select = $(id);
  if ("saving" in select.dataset) return;
  const ready = content.state === "ready" && content.installed;
  const canDisableDamagedDlc = id === "dlc-enabled" && content.state === "invalid" && content.enabled;
  const canToggle = ready || canDisableDamagedDlc;
  select.checked = canToggle && content.enabled;
  select.dataset.savedValue = String(select.checked);
  select.disabled = busyNow || !canToggle;
}

// CTGP Deluxe: an optional course pack, imported from the player's own copy and switched on or off here.\nfunction renderCtgp(status, busyNow, running) {\n  const ctgp = status.ctgp || { state: "unprepared", installed: false, enabled: false };\n  lastCtgp = ctgp;\n  if (lastCtgpImport === "running" && status.ctgp_import?.state === "done") $("ctgp-source").value = "";\n  lastCtgpImport = status.ctgp_import?.state || "idle";\n  renderContentPreference("ctgp-enabled", ctgp, busyNow);\n  $("ctgp-source").disabled = busyNow;\n  $("ctgp-layout").disabled = busyNow || ctgp.state === "unprepared" || ctgp.state === "unsupported";\n  if (ctgp.installed && ctgp.layout && document.activeElement !== $("ctgp-layout") && !$("ctgp-layout").dataset.touched)\n    $("ctgp-layout").value = ctgp.layout;\n  const dlcOn = status.dlc?.installed && status.dlc.enabled;\n  $("ctgp-import").disabled = busyNow || ctgp.state === "unprepared" || ctgp.state === "unsupported";\n  i18n.text($("ctgp-import"), ctgp.state === "ready" ? "Import again…"\n    : ctgp.state === "invalid" ? "Repair import…" : "Import CTGP…");\n  i18n.text($("ctgp-hint"), status.game_pid ? "Close the game to change CTGP."\n    : running ? "Building the course pack. Please wait."\n    : ctgp.state === "unsupported" ? "Update the build to use CTGP."\n    : ctgp.state === "unprepared" ? "Prepare the game before importing CTGP."\n    : ctgp.state === "invalid" ? ctgp.detail\n    : ctgp.installed && ctgp.layout === "added" ? (ctgp.enabled\n      ? "{0} CTGP courses in 16 new cups; the originals stay in their cups. Applies when starting the game."\n      : "Original game. Enable it to play the {0} CTGP courses in new cups.").replace("{0}", String(ctgp.courses))\n    : ctgp.installed && ctgp.enabled && ctgp.layout?.startsWith("dlc") && !dlcOn\n      ? "CTGP\'s cups take the DLC\'s places: import and enable the Booster Course Pass to see them."\n    : ctgp.installed && ctgp.layout?.startsWith("dlc") ? (ctgp.enabled\n      ? "{0} CTGP courses in the DLC\'s cups; the base game stays original. Applies when starting the game."\n      : "Original game. Enable it to play the {0} CTGP courses.").replace("{0}", String(ctgp.courses))\n    : ctgp.installed ? (ctgp.enabled ? "{0} CTGP courses in place of the originals. Applies when starting the game."\n      : "Original game. Enable it to play the {0} CTGP courses.").replace("{0}", String(ctgp.courses))\n    : "Import the folder extracted from the official CTGP Deluxe ZIP.");\n  const failed = status.ctgp_import?.state === "failed";\n  i18n.text($("ctgp-detail"), failed ? status.ctgp_import.detail\n    : ctgp.installed && !ctgp.names_verified ? "CTGP version other than 1.1.1: course names may not match." : "", { translateFields: true });\n  $("ctgp-detail").classList.toggle("error", failed || ctgp.state === "invalid");\n}\n\n// Progress of the running build: smoothed estimate from the recent rate and the average rate so far.\nlet samples = [];\nlet lastBuild = null;\nfunction remaining(build) {\n  if (!build.started_ms) return null;\n  const now = Date.now();\n  const elapsed = (now - build.started_ms) / 1000;\n  const p = build.percent;\n  samples.push({ t: now, p });\n  samples = samples.filter((s) => now - s.t < 240000);\n  if (elapsed < 40 || p < 1.5) return null;\n  const average = p / elapsed;\n  const first = samples[0];\n  const recent = now - first.t > 30000 && p > first.p ? (p - first.p) / ((now - first.t) / 1000) : average;\n  const rate = 0.5 * average + 0.5 * recent;\n  return rate > 0 ? (100 - p) / rate : null;\n}\nfunction tick() {\n  const build = lastBuild;\n  if (!build || build.state !== "running" || !build.started_ms) return;\n  const elapsed = (Date.now() - build.started_ms) / 1000;\n  i18n.text($("build-elapsed"), clock(elapsed));\n}\nsetInterval(tick, 1000);\n\nfunction renderInstall(status) {\n  const setup = status.setup;\n  const build = status.build;\n  const files = status.files;\n  const setupRunning = setup.state === "running";\n  const setupInterrupted = setup.state === "failed" || setup.state === "cancelled";\n  const buildRunning = build.state === "running";\n  const dlcRunning = status.dlc_import?.state === "running";\n  const ctgpRunning = status.ctgp_import?.state === "running";\n  const busyNow = setupRunning || buildRunning || dlcRunning || ctgpRunning || !!status.game_pid || !!status.session.steam_active;\n  settingsBlocked = busyNow;\n  const dlc = status.dlc || { state: "unprepared", installed: false, enabled: false };\n  if (lastDlcImport === "running" && status.dlc_import?.state === "done") dlcReplace = false;\n  lastDlcImport = status.dlc_import?.state || "idle";\n  renderContentPreference("dlc-enabled", dlc, busyNow);\n  updateSettingsLock();\n  $("dlc-import").disabled = busyNow || !(status.candidate || status.installed) || dlc.state === "unsupported";\n  $("dlc-import").hidden = dlc.state === "ready" && !dlcReplace;\n  $("dlc-change").hidden = dlc.state !== "ready";\n  $("dlc-change").disabled = busyNow;\n  $("dlc-change").setAttribute("aria-expanded", String(dlcReplace && dlc.state === "ready"));\n  i18n.text($("dlc-change"), dlcReplace ? "Cancelar" : "Reinstall or select another NSP/NSZ");\n  i18n.text($("dlc-import"), dlc.state === "ready" ? "Reinstall DLC…"\n    : dlc.state === "invalid" ? "Repair import…" : "Import DLC NSP/NSZ…");\n  $("dlc-files").hidden = dlc.state === "ready" && !dlcReplace;\n  for (const id of ["dlc-package", "dlc-keys"]) $(id).disabled = busyNow;\n  document.querySelectorAll("[data-browse]").forEach((button) => (button.disabled = busyNow));\n  i18n.text($("dlc-hint"), status.game_pid ? "Close the game to change additional content."\n    : dlcRunning ? "Verifying and importing DLC. Please wait."\n    : setupRunning || buildRunning ? "Wait for the current operation to finish."\n    : dlc.state === "unsupported" ? "Update the build to use DLC."\n    : dlc.state === "unprepared" ? "Prepare the game before importing DLC."\n    : "The preference applies when starting the game. Disabling keeps installed files and saves.");\n  i18n.text($("dlc-detail"), status.dlc_import?.state === "failed" ? status.dlc_import.detail : dlc.detail || "", { translateFields: true });\n  $("dlc-detail").classList.toggle("error", status.dlc_import?.state === "failed" || dlc.state === "invalid");\n  renderCtgp(status, busyNow, ctgpRunning);\n  lastBuild = build;\n  document\n    .querySelectorAll("[data-browse]")\n    .forEach((button) => (button.hidden = !status.native_dialogs));\n\n  // 1. Tools\n  let toolsState;\n  if (setupRunning) {\n    const running = setup.steps.find((s) => s.state === "running");\n    const pct = setup.total ? ((setup.completed + 0.4) / setup.total) * 100 : 5;\n    $("tools-meter").hidden = false;\n    i18n.text($("tools-now"), running ? running.name : "Preparing…");\n    i18n.text($("tools-pct"), percentText(pct));\n    $("tools-bar").style.width = pct + "%";\n    setStep("stage-tools", "tools-state", "running", "Baixando " + percentText(pct));\n    toolsState = "running";\n  } else if (setupInterrupted) {\n    $("tools-meter").hidden = true;\n    const failed = setup.state === "failed";\n    setStep("stage-tools", "tools-state", setup.state, failed ? "Needs attention" : "Cancelled");\n    toolsState = setup.state;\n  } else if (status.tools_ready) {\n    $("tools-meter").hidden = true;\n    setStep("stage-tools", "tools-state", "done", "Prontas");\n    toolsState = "done";\n  } else {\n    $("tools-meter").hidden = true;\n    setStep("stage-tools", "tools-state", "pending", "Pendente");\n    toolsState = "pending";\n  }\n  $("step-tools").dataset.state = toolsState;\n  i18n.text($("tools-summary"), toolsState === "done"\n      ? "Compiler and libraries ready."\n      : toolsState === "running"\n        ? setup.steps.find((step) => step.state === "running")?.name || "Preparing…"\n        : "Compiler and libraries, downloaded once.");\n  i18n.text($("setup-detail"), setupInterrupted ? setup.detail : "", { translateFields: true });\n  $("setup-detail").classList.toggle("error", setup.state === "failed");\n  $("setup-start").hidden = setupRunning || toolsState === "done";\n  $("setup-start").disabled = busyNow;\n  $("setup-cancel").hidden = !setupRunning;\n\n  // 2. Game files\n  const folderMode = usingFolder();\n  const filesReady = gameFilesReady(status);\n  $("tile-base").dataset.ok = String(files.base_ok);\n  $("tile-update").dataset.ok = String(files.update_ok);\n  $("tile-keys").dataset.ok = String(files.keys_ok);\n  i18n.text($("keys-hint"), files.keys_detected\n    ? "Encontrado automaticamente: " + files.keys\n    : files.keys_ok\n      ? "Keys from your console"\n      : "Encontrado sozinho ao lado do jogo ou em %USERPROFILE%\\\\.switch");\n  if (!folderMode && files.imported)\n    setStep("stage-files", "files-state", "done", "Extracted and verified");\n  else if (filesReady) setStep("stage-files", "files-state", "done", "Ready");\n  else {\n    const count = [files.base_ok, files.update_ok, files.keys_ok].filter(Boolean).length;\n    const folderState = $("game-folder").value.trim() ? "Check the folder" : "Pendente";\n    setStep("stage-files", "files-state", "pending", folderMode ? folderState : count + " de 3");\n  }\n  $("step-files").dataset.state = filesReady ? "done" : "pending";\n  const filesSummary = folderMode ? "Extracted game folder."\n    : files.imported ? "Files extracted and verified."\n    : filesReady ? "Base game, update and keys selected."\n    : "Base game, 4.0.1 update and keys from your console.";\n  i18n.text($("files-summary"), filesSummary);\n  [...fieldNames, "prepare-dlc-package", "game-folder"].forEach((key) => ($(key).disabled = busyNow));\n  $("source-packages").disabled = $("source-folder").disabled = busyNow;\n  document.querySelectorAll('#step-files [data-browse]').forEach(button => { button.disabled = busyNow; });
  renderFolderChecks(status);

  // 3. Build
  // (a game built by an earlier launcher version: its runtime lacks this version's fixes until it is rebuilt)
  const dlcUpgrade = status.candidate && dlc.state === "unsupported";
  const stale = (!!status.candidate_stale || dlcUpgrade) && build.state !== "running";
  const done = !stale && !setupRunning && !dlcRunning && (build.state === "candidate" ||
    ((status.candidate || status.installed) && !["running", "failed", "cancelled"].includes(build.state)));
  $("build-stale").hidden = !stale;
  if (stale)
    i18n.text($("build-stale"), dlcUpgrade ? "Update the build to use DLC." :
      status.candidate_version === status.version ? "Update the game build to use the features in this edition of the launcher." :
      "The game on this computer was prepared by " + (status.candidate_version ? "a versão " + status.candidate_version : "uma versão anterior") +
      " by the launcher. Update the build to apply fixes from version " + status.version +
      ". A biblioteca do jogo será reaproveitada se for compatível.");
  $("build-idle").hidden = setupRunning || buildRunning || dlcRunning || done;
  $("build-live").hidden = setupRunning || (!buildRunning && !(build.state === "failed" && build.started_ms));
  $("build-done").hidden = !done || buildRunning;
  $("build-actions").hidden = setupRunning || buildRunning || dlcRunning;
  $("go-play").hidden = !done;
  i18n.text($("build"), done ? "Rebuild game" : setupInterrupted || build.state === "failed" || build.state === "cancelled"
    ? "Try again" : stale ? "Update build" : "Prepare game");
  $("build").classList.toggle("primary", !done);
  $("build").classList.toggle("ghost", done);
  $("build").disabled = busyNow;
  $("build").dataset.busy = String(busyNow);
  $("cancel").disabled = !buildRunning;
  $("cancel").hidden = !buildRunning;
  if (buildRunning || build.state === "failed") {
    const pct = build.percent || 0;
    i18n.text($("build-phase"), build.state === "failed" ? "Build stopped" : build.phase || "Starting");
    i18n.text($("build-sub"), build.state === "failed" ? "See the reason below. Retrying will reuse completed work." : "Current step");
    i18n.text($("build-pct"), percentText(pct));
    $("build-bar").style.width = pct + "%";
    $("build-live").classList.toggle("failed", build.state === "failed");
    if (buildRunning) {
      const left = remaining(build);
      i18n.text($("build-eta"), left === null ? "calculating…" : minutes(left));
      i18n.text($("build-finish"), left === null ? "—" : new Date(Date.now() + left * 1000).toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }));
      tick();
    } else {
      i18n.text($("build-eta"), "—");
      i18n.text($("build-finish"), "—");
      if (build.duration_s) i18n.text($("build-elapsed"), clock(build.duration_s));
    }
    if (build.state === "failed") $("build-idle").hidden = false;
  }
  i18n.text($("build-took"), build.duration_s && build.state === "candidate"
    ? "Completed in " + clock(build.duration_s) + "."
    : "Game build ready to play.");
  i18n.text($("build-detail"), dlcRunning || status.dlc_import?.state === "failed" ? status.dlc_import.detail
    : !setupRunning && (build.state === "failed" || build.state === "cancelled") ? build.detail : "", { translateFields: true });
  $("build-detail").classList.toggle("error", build.state === "failed");
  let buildStep = "pending";
  if (dlcRunning) {
    setStep("stage-build", "prepare-state", "running", "Importing DLC…");
    buildStep = "running";
  } else if (buildRunning) {
    setStep("stage-build", "prepare-state", "running", percentText(build.percent || 0));
    buildStep = "running";
  } else if (build.state === "failed") {
    setStep("stage-build", "prepare-state", "failed", "Needs attention");
    buildStep = "failed";
  } else if (build.state === "cancelled") setStep("stage-build", "prepare-state", "pending", "Cancelled");
  else if (stale) setStep("stage-build", "prepare-state", "pending", "Update");
  else if (done) {
    setStep("stage-build", "prepare-state", "done", "Ready");
    buildStep = "done";
  } else setStep("stage-build", "prepare-state", "pending", "Pending");
  $("step-build").dataset.state = buildStep;
  i18n.text($("build-summary"), buildRunning
    ? (build.phase || "In progress")
    : done
      ? "Game ready."
      : "Translates and compiles the game for your PC.");
  if (buildRunning) i18n.append($("build-summary"), " · " + percentText(build.percent || 0));

  // The step to act on is open; finished ones close unless the user opened them.
  const current = buildRunning ? "step-build" : toolsState !== "done" ? "step-tools"
    : build.state === "failed" || done || stale ? "step-build"
      : !filesReady ? "step-files" : "step-build";
  const open = new Set([current, ...userOpened]);
  if (toolsState !== "done" && !filesReady) open.add("step-files"); // (files can be chosen while tools download)
  steps.forEach((id) => openStep(id, open.has(id)));

  window.dispatchEvent(new CustomEvent("installationstatus", {detail: status}));
}

/* ---------- Multijogador (Steam) ---------- */
let roomMenu = 0;
let previousSession = null;
let lastSteamError = null;
let steamData = null;
let onlineService = "nextendo";
function chooseOnline(service) {
  onlineService = service;
  for (const name of ["nextendo", "steam"]) {
    const selected = name === service;
    $(`online-${name}`).setAttribute("aria-pressed", String(selected));
    $(`online-${name}-panel`).hidden = !selected;
  }
  if (service === "steam") loadSteam();
  else loadNextendo();
}
$("online-nextendo").onclick = () => chooseOnline("nextendo");
$("online-steam").onclick = () => chooseOnline("steam");
window.addEventListener("launchertabchange", ({detail}) => {
  if (detail === "session") chooseOnline(onlineService);
});

let nextendoLoading = false;
async function loadNextendo() {
  if ($("session").hidden || onlineService !== "nextendo" || nextendoLoading) return;
  nextendoLoading = true;
  try {
    const info = await api("nextendo/state");
    const {supported, signed_in: signedIn, signing_in: signingIn, can_change: canChange} = info;
    $("nextendo-login").hidden = signedIn || signingIn;
    $("nextendo-register").hidden = signedIn || signingIn;
    $("nextendo-login").disabled = !supported || !canChange;
    $("nextendo-logout").hidden = !signedIn && !signingIn;
    $("nextendo-logout").disabled = !canChange;
    i18n.text($("nextendo-logout"), signingIn ? "Cancel sign-in" : "Sign out of Nextendo");
    const profile = $("nextendo-profile");
    if (signingIn) i18n.text(profile, "Finish signing in in your browser.");
    else if (signedIn && info.username) i18n.text(profile, `Jogando como: ${info.username}`);
    else i18n.text(profile, signedIn ? "Signed in. Account name unavailable."
      : info.login_failed ? "Sign-in did not finish. Try again."
      : supported ? "Signed out of Nextendo." : "Prepare or update the game to sign in to Nextendo.");
    const count = $("nextendo-count");
    if (signedIn && Number.isInteger(info.players)) {
      i18n.text(count, info.stale ? `${info.players} players at the last update.` : `${info.players} players online`);
    } else i18n.text(count, signedIn ? "Room data unavailable." : "Sign in to see players and rooms.");
    if (signedIn && Array.isArray(info.rooms)) {
      $("nextendo-rooms").replaceChildren(...info.rooms.map(room => {
        const occupancy = document.createElement("span");
        occupancy.textContent = `${room.players}/${room.capacity}`;
        return listItem(room.mode || i18n.t("Mode not reported"), [occupancy]);
      }));
    } else $("nextendo-rooms").replaceChildren();
  } catch (_) {
    i18n.text($("nextendo-profile"), "Could not reach Nextendo.");
  } finally {
    nextendoLoading = false;
  }
  loadNextendoPing().catch(() => {});
}
// (#283) TCP connect time to Nextendo's game server and account service, measured by the launcher.\nasync function loadNextendoPing() {\n  const ping = await api("nextendo/ping");\n  const line = $("nextendo-ping");\n  line.dataset.quality = !ping.measured ? "" : ping.game_ms == null ? "down" : ping.game_ms < 80 ? "good" : ping.game_ms < 150 ? "fair" : "poor";\n  if (!ping.measured) i18n.text(line, "Measuring Nextendo ping…");\n  else if (ping.game_ms == null) i18n.text(line, "Nextendo\'s game server did not respond.");\n  else if (ping.account_ms == null) i18n.text(line, `Game server ping: ${ping.game_ms} ms`);\n  else i18n.text(line, `Game server ping: ${ping.game_ms} ms · accounts: ${ping.account_ms} ms`);\n  if (!ping.measured || ping.running) setTimeout(() => loadNextendoPing().catch(() => {}), 1500);\n}\nasync function changeNextendoAccount(command) {\n  await api(`nextendo/${command}`, {});\n  await loadNextendo();\n  return viewOnly;\n}\n$("nextendo-login").onclick = () => action(() => nextendoTrusted\n  ? changeNextendoAccount("login") : confirmNextendo(() => changeNextendoAccount("login")));\n$("nextendo-logout").onclick = () => action(() => changeNextendoAccount("logout"));\nfunction listItem(text, buttons) {\n  const row = document.createElement("li");\n  const label = document.createElement("span");\n  label.textContent = text;\n  row.append(label, ...buttons);\n  return row;\n}\nfunction steamButton(text, fn, primary = false) {\n  const button = document.createElement("button");\n  button.type = "button";\n  button.className = primary ? "primary" : "ghost";\n  i18n.text(button, text);\n  button.onclick = () => action(fn);\n  return button;\n}\nfunction steamJoinButtons(lobby, manualLabel = "Join") {\n  if (!previousSession?.directJoin) return [steamButton(manualLabel, () => joinSteam(lobby), true)];\n  return [\n    steamButton("Join (1P)", () => joinSteam(lobby, 1), true),\n    steamButton("Join (2P)", () => joinSteam(lobby, 2)),\n  ];\n}\nfunction renderSteam() {\n  const data = steamData;\n  const hosting = !!data?.room && !!previousSession?.hosting;\n  $("steam-invites").replaceChildren(...(data?.invites ?? []).map((invite) =>\n    listItem(i18n.t("Invite from {0}").replace("{0}", invite.friend), [\n      ...steamJoinButtons(invite.lobby, "Aceitar"),\n      steamButton("Recusar", () => api("steam/dismiss", { lobby: invite.lobby })),\n    ])));\n  const rooms = [...new Map((data?.friends ?? [])\n    .filter(friend => friend.room && friend.room !== data.room)\n    .map(friend => [friend.room, friend])).values()];\n  $("steam-rooms").replaceChildren(...rooms.map((friend) =>\n    listItem(i18n.t("{0}\'s room").replace("{0}", friend.name), steamJoinButtons(friend.room))));\n  $("steam-empty").hidden = !data || !!(data.invites?.length || rooms.length);\n  const filter = $("friend-filter").value.trim().toLowerCase();\n  const friends = (data?.friends ?? []).filter((friend) => friend.name.toLowerCase().includes(filter));\n  $("steam-friends").replaceChildren(...friends.map((friend) => {\n    const row = listItem(friend.name, hosting ? [steamButton("Convidar", () => api("steam/invite", { friend: friend.id }))] : []);\n    const presence = document.createElement("small");\n    presence.className = "mp-presence";\n    i18n.text(presence, { online: "Online", busy: "Ocupado", away: "Ausente", offline: "Offline" }[friend.presence]\n      || (friend.online ? "Online" : "Offline"));\n    row.querySelector("span").append(presence);\n    return row;\n  }));\n  if (!friends.length) {\n    const empty = document.createElement("li");\n    i18n.text(empty, data ? (filter ? "No friends match your search." : "No friends available in the Steam list.") : "Open Steam to see your friends.");\n    $("steam-friends").replaceChildren(empty);\n  }\n}\nasync function loadSteam() {\n  if ($("session").hidden || onlineService !== "steam") return;\n  try {\n    steamData = await api("steam/friends");\n    i18n.text($("steam-state"), "Steam is running.");\n    $("steam-detail").hidden = true;\n  } catch (error) {\n    steamData = null;\n    i18n.text($("steam-state"), "Steam is disconnected.");\n    i18n.text($("steam-detail"), error.message);\n    $("steam-detail").hidden = false;\n  }\n  renderSteam();\n}\nconst hostSteam = automatic => action(() => withPilot("session", () => api("steam/host", { automatic })));\n$("steam-host").onclick = () => hostSteam(true);\n$("steam-host-manual").onclick = () => hostSteam(false);\ni18n.text($("steam-navigation").options[0], "Navigate automatically in game");\ni18n.text($("steam-navigation").options[1], "Navigate manually in game");\n$("steam-navigation").onchange = () => action(() => api("steam/navigation", {\n  automatic: $("steam-navigation").value === "automatic",\n}));\n$("steam-overlay").onclick = () => action(() => api("session/steam-overlay-invite", {}));\n$("friend-filter").oninput = renderSteam;\n$("leave").onclick = () => action(() => api("session/stop", {}));\nsetInterval(loadSteam, 5000);\nsetInterval(loadNextendo, 2000);\n\n/* ---------- Jogar e suporte ---------- */\nconst playSolo = () => api("play", { online: false });\nasync function playAuto(options = {}) {\n  const result = await api("play", { startup: "auto", ...options });\n  if (!result.nextendo_mod_prompt) return result;\n  $("nextendo-mods-remember").checked = false;\n  $("nextendo-mods-update").hidden = result.can_load_mods;\n  $("nextendo-mods-load").disabled = !result.can_load_mods;\n  $("nextendo-mods-dialog").showModal();\n  return viewOnly;\n}\nconst playOffline = () => api("play", { startup: "offline" });\nconst optionsPanel = $("play-options-panel");\nconst optionsToggle = $("play-options");\nconst playSplit = optionsPanel.parentElement;\nfunction showPlayOptions(open) {\n  optionsPanel.hidden = !open;\n  optionsToggle.setAttribute("aria-expanded", String(open));\n}\noptionsToggle.onclick = () => {\n  showPlayOptions(optionsPanel.hidden);\n  if (!optionsPanel.hidden) $("play-offline").focus();\n};\ndocument.addEventListener("click", event => {\n  if (!event.target.closest(".play-split")) showPlayOptions(false);\n});\nplaySplit.addEventListener("focusout", event => {\n  if (event.relatedTarget && !playSplit.contains(event.relatedTarget)) showPlayOptions(false);\n});\nplaySplit.addEventListener("keydown", event => {\n  if (event.key === "Escape" && !optionsPanel.hidden) {\n    showPlayOptions(false);\n    optionsToggle.focus();\n  }\n});\nwindow.addEventListener("launchertabchange", () => showPlayOptions(false));\nlet gamePid = null;\nlet launchPending = "";\nlet stopRequested = null;\nlet canStartGame = false;\n\nfunction renderStartButton() {\n  const stopping = stopRequested?.pid === gamePid && stopRequested.until > Date.now();\n  const text = launchPending || (stopping ? "Stopping game…" : gamePid ? "Stop game" : "Start game");\n  const start = $("play-main");\n  i18n.text(start, text);\n  start.disabled = savingMod || !!launchPending || stopping || (!gamePid && (!canStartGame || modsImporting));\n  playSplit.dataset.running = String(!!gamePid);\n  playSplit.setAttribute("aria-busy", String(!!launchPending || stopping));\n  const optionsDisabled = savingMod || modsImporting || !canStartGame || !!gamePid || !!launchPending;\n  optionsToggle.hidden = !!gamePid;\n  optionsToggle.disabled = $("play-offline").disabled = optionsDisabled;\n  if (optionsDisabled) showPlayOptions(false);\n  updateSettingsLock();\n}\n\nasync function playAction(label, fn) {\n  if (busy || launchPending) return;\n  launchPending = label;\n  renderStartButton();\n  try { await action(fn); }\n  finally {\n    launchPending = "";\n    renderStartButton();\n  }\n}\n\n$("play-main").onclick = () => {\n  showPlayOptions(false);\n  if (gamePid) {\n    const pid = gamePid;\n    return playAction("Stopping game…", async () => {\n      await api("game/stop", { pid });\n      stopRequested = { pid, until: Date.now() + 5000 };\n    });\n  }\n  return playAction("Starting game…", () => withPilot("play", () => {\n    if (!ctgpOffline && nextendoSupported && !nextendoTrusted) return confirmNextendo(startAutoWithFeedback);\n    return playAuto();\n  }));\n};\n$("play-offline").onclick = () => {\n  showPlayOptions(false);\n  return playAction("Starting game…", () => withPilot("play", playOffline));\n};\nasync function startAutoWithFeedback(options) {\n  launchPending = "Starting game…";\n  renderStartButton();\n  try {\n    const result = await playAuto(options);\n    if (result !== viewOnly) await refresh();\n    return result;\n  } finally {\n    launchPending = "";\n    renderStartButton();\n  }\n}\n$("nextendo-mods-cancel").onclick = () => $("nextendo-mods-dialog").close();\nfor (const [button, load] of [["nextendo-mods-load", true], ["nextendo-mods-skip", false]]) {\n  $(button).onclick = () => {\n    $("nextendo-mods-dialog").close();\n    return playAction("Starting game…", () => playAuto({\n      load_romfs_mods: load, remember_mods: $("nextendo-mods-remember").checked,\n    }));\n  };\n}\n$("play-online").onclick = () => action(() => withPilot("session", () => api("play", { online: true })));\nlet nextendoSupported = false;\nlet nextendoTrusted = false;\nlet ctgpOffline = false;\nlet nextendoAfterConsent;\nfunction confirmNextendo(start) {\n  nextendoAfterConsent = start;\n  $("nextendo-consent").showModal();\n  return viewOnly;\n}\n$("nextendo-cancel").onclick = () => $("nextendo-consent").close();\n$("community-links").onclick = $("support-credits").onclick = event => {\n  const link = event.target.closest("a");\n  if (!link || (!window.__TAURI_INTERNALS__ && $("community-links").dataset.native !== "true")) return;\n  event.preventDefault();\n  api("community/link", { url: link.href }).catch(error => notice(error.message, true));\n};\n$("nextendo-account-links").onclick = event => {\n  const link = event.target.closest("a");\n  if (!link || $("nextendo-account-links").dataset.native !== "true") return;\n  event.preventDefault();\n  action(() => api("nextendo/account", { register: link.pathname === "/register" }));\n};\n$("nextendo-accept").onclick = () => action(async () => {\n  const key = $("nextendo-key").textContent;\n  $("nextendo-consent").close();\n  await api("nextendo/trust", { key });\n  nextendoTrusted = true;\n  return nextendoAfterConsent();\n});\nlet lastReport = null, lastRefusal = null, lastFallback = false;\nlet update = null;\nfunction renderUpdate(result) {\n  update = result;\n  i18n.text($("update-state"), result.message);\n  $("update-install").disabled = !(result.available && result.installable);\n  $("update-portable").disabled = !(result.available && result.portable_zip && !result.managed);\n  $("update-chip").hidden = !result.available;\n  if (result.available && result.managed)\n    i18n.append($("update-state"), " RecompLauncher manages this installation: update through it.");\n  else if (result.available && !result.installable && !result.portable_zip)\n    i18n.append($("update-state"), " This is a development build: update with git.");\n}\n$("update-check").onclick = () =>\n  action(async () => {\n    const result = await api("update/check", {});\n    renderUpdate(result);\n    return result;\n  });\n$("update-install").onclick = () =>\n  action(async () => {\n    if (!update?.available) return { message: "Check for updates first." };\n    if (!confirm(i18n.t(`Install ${update.latest.tag} now? The launcher will close and reopen.`)))\n      return { message: "Update postponed." };\n    return api("update/install", {});\n  });\n$("update-portable").onclick = () =>\n  action(async () => {\n    const result = await api("update/portable", {});\n    $("portable-update-path").textContent = result.path;\n    $("portable-update-saved").hidden = false;\n    return result;\n  });\n$("report").onclick = () =>\n  action(async () => {\n    const result = await api("report", {});\n    lastReport = result.path;\n    $("report-path").textContent = result.path;\n    return result;\n  });\n$("open-reports").onclick = () => action(() => api("open", { what: "reports" }));\nfor (const folder of ["data", "saves", "save-backups", "mods"]) {\n  $("open-" + folder).onclick = () => action(() => api("open", { what: folder }));\n}\n$("open-portable").onclick = () => action(() => api("open", { what: "portable" }));\n$("open-updates").onclick = () => action(() => api("open", { what: "updates" }));\n$("save-import-form").onsubmit = event => {\n  event.preventDefault();\n  action(async () => {\n    const source = $("save-import-source").value.trim();\n    const choice = $("save-import-target");\n    const target = choice.value;\n    if (!source || !target) return viewOnly;\n    if (!confirm(i18n.t(`Importar o save para ${choice.selectedOptions[0].textContent}? Se já houver um save, o launcher fará um backup antes de substituí-lo.`))) return viewOnly;\n    const result = await api("save/import", { source, target });\n    $("save-import-backup").textContent = result.backup ?? "";\n    $("save-import-backed-up").hidden = !result.backup;\n    return result;\n  });\n};\n\nlet bannerRequest;\nlet bannerReady;\nlet bannerToolsReady;\nlet bannerRevealed = false;\nconst playBanner = $("play-banner");\nplayBanner.addEventListener("animationend", () => playBanner.classList.remove("revealing"));\n\nfunction revealPlayBanner() {\n  if (bannerRevealed || $("play").hidden || $("play-top").dataset.art !== "ready") return;\n  bannerRevealed = true;\n  playBanner.classList.add("revealing");\n}\n\nfunction showPlayArt(state) {\n  $("play-top").dataset.art = state;\n  playBanner.setAttribute("aria-busy", String(state === "loading"));\n  playBanner.setAttribute("aria-hidden", String(state !== "ready"));\n  if (state === "ready") revealPlayBanner();\n  else playBanner.classList.remove("revealing");\n}\nasync function updatePlayBanner(ready = bannerReady, toolsReady = bannerToolsReady) {\n  const art = $("play-top");\n  if (ready !== bannerReady || (ready && toolsReady && !bannerToolsReady && art.dataset.art !== "ready")) {\n    bannerRequest?.abort();\n    bannerRequest = undefined;\n    showPlayArt("loading");\n  }\n  bannerReady = ready;\n  bannerToolsReady = toolsReady;\n  if ($("play").hidden || bannerRequest || art.dataset.art !== "loading") return;\n  const controller = new AbortController();\n  bannerRequest = controller;\n  // Cached art and missing art can both resolve before the first Play paint.\n  const loading = new Promise(resolve => setTimeout(resolve, 250));\n  async function settle(state) {\n    await loading;\n    if (!controller.signal.aborted) showPlayArt(state);\n  }\n  try {\n    const response = await fetch("/api/play/art", { headers: { "X-MK8-Token": token }, signal: controller.signal });\n    if (controller.signal.aborted) return;\n    if (response.status === 202) return;\n    if (!response.ok) { await settle("empty"); return; }\n    const image = await response.blob();\n    if (controller.signal.aborted) return;\n    const img = $("play-banner-image");\n    const previous = img.getAttribute("src");\n    img.src = URL.createObjectURL(image);\n    if (previous) URL.revokeObjectURL(previous);\n    await img.decode();\n    await settle("ready");\n  } catch {\n    await settle("empty");\n  } finally {\n    if (bannerRequest === controller) bannerRequest = undefined;\n  }\n}\n\nasync function refresh() {\n  const status = await api("status");\n  ctgpOffline = !!status.ctgp?.enabled;\n  const resetModChoice = $("nextendo-mods-reset");\n  if (resetModChoice) resetModChoice.disabled = !status.nextendo_mod_choice_saved;\n  const nextGamePid = status.game_pid || null;\n  if (gamePid && gamePid !== nextGamePid) settingsSyncPending = true;\n  gamePid = nextGamePid;\n  // Windows installs the verified AMD/NVIDIA components (Graphics); Linux builds them on the FSR page.\n  const platformChanged = window.mk8Platform !== status.platform;\n  window.mk8Platform = status.platform;\n  if (platformChanged) updateGraphics();\n  const fsrTab = document.querySelector('[data-tab="fsr"]');\n  if (fsrTab) fsrTab.hidden = status.platform !== "linux";\n  if (status.steam_join_after_mii && !busy) {\n    const lobby = await api("steam/claim-join", {});\n    if (lobby) await action(() => joinSteam(lobby));\n  }\n  const dlcBusy = status.dlc_import?.state === "running" || status.ctgp_import?.state === "running";\n  if (status.room_menu !== roomMenu) {\n    roomMenu = status.room_menu;\n    onlineService = "steam";\n    showTab("session");\n  }\n  const running = status.build.state === "running";\n  updateModImport(status.mod_import);\n  const diagnosing = !!status.mod_diagnosing;\n  showModCrash(status.mod_crash_notice);\n  const nextModsLocked = running || status.setup?.state === "running" || dlcBusy || diagnosing\n    || modsImporting || !!status.game_pid || status.session.hosting || status.session.connected || status.session.steam_active;\n  const nextModsCrash = Boolean(status.mods_crash);\n  $("review-crashed-mods").hidden = !nextModsCrash || diagnosing || !!status.game_pid;\n  if ((modsLocked && !nextModsLocked || modsCrash !== nextModsCrash)\n      && !$("play").hidden && !$("play-content-panel").hidden && !$("play-mods").hidden)\n    refreshRomfsMods();\n  modsCrash = nextModsCrash;\n  modsLocked = nextModsLocked;\n  modsList.disabled = modsLocked || savingMod;\n  $("save-import-fields").disabled = running || status.setup?.state === "running" || dlcBusy\n    || !!status.game_pid || status.session.hosting || status.session.connected || status.session.steam_active;\n  i18n.text($("version"), "v" + status.version);\n  $("open-reports").hidden = !status.windowed;\n  for (const folder of ["data", "saves", "save-backups", "mods"]) {\n    $("open-" + folder).hidden = !status.windowed;\n  }\n  const portable = status.portable;\n  $("portable-storage").hidden = !portable;\n  $("portable-dir").textContent = portable?.folder ?? "";\n  $("open-portable").hidden = !(portable && status.windowed);\n  $("portable-external-data").hidden = !portable?.external_data;\n  $("update-install").hidden = Boolean(portable?.zip_updates);\n  $("update-portable").hidden = !portable?.zip_updates;\n  $("update-help").hidden = Boolean(portable?.zip_updates);\n  $("portable-update-help").hidden = !portable?.zip_updates;\n  $("open-updates").hidden = !(status.windowed && $("portable-update-path").textContent);\n  const refusal = status.nextendo_refusal_message;\n  const fellBack = !!status.nextendo_fell_back;\n  if (fellBack && !lastFallback) notice("Nextendo didn’t respond in time. Starting the game offline.");\n  lastFallback = fellBack;\n  if (refusal && refusal !== lastRefusal && lastReport !== null) notice(refusal, true);\n  lastRefusal = refusal;\n  if (status.last_report && status.last_report !== lastReport) {\n    if (lastReport !== null && !refusal && !fellBack) notice("The game exited with an error. A report was saved in Support.", true);\n    lastReport = status.last_report;\n    $("report-path").textContent = status.last_report;\n  } else if (lastReport === null) lastReport = "";\n  renderInstall(status);\n  if (!$("play").hidden && !$("play-content-panel").hidden && !$("dlc-card").hidden && !$("dlc-files").hidden) await refreshDlcFiles();\n  if (settingsSyncPending || !$("settings").hidden || !$("play").hidden) await loadGameSettings();\n  const playReady = Boolean(status.installed || status.candidate);\n  const gameText = diagnosing ? "Checking which RomFS mods caused the crash…"\n    : status.game_pid ? "Game running"\n    : status.game_exit && status.game_exit !== "exit code: 0" && status.game_exit !== "exit status: 0"\n      ? refusal || "Processo encerrado: " + status.game_exit : "";\n  $("game-state").hidden = !gameText;\n  i18n.text($("game-state"), gameText);\n  $("play-prepare").hidden = playReady || running || status.setup.state === "running";\n  updatePlayBanner(playReady, status.tools_ready);\n  const miiJobs = Object.values(status.mii_preparation || {});\n  const miiBusy = miiJobs.some(job => job.state === "running");\n  const miiFailure = miiJobs.find(job => job.state === "failed");\n  const miiText = miiBusy ? "Preparing Mii models. Play will be available when finished."\n    : miiFailure?.detail || "";\n  $("mii-preparation-state").hidden = !miiText;\n  i18n.text($("mii-preparation-state"), miiText);\n  if (!miiBusy && $("notice").dataset.message === "Wait for Mii conversion to finish.") {\n    const completed = miiJobs.some(job => job.state === "done");\n    notice(miiText || (completed ? "Mii models are ready. You can play now." : ""), !!miiFailure);\n  }\n  canStartGame = playReady && !running && status.setup.state !== "running" && !miiBusy && !dlcBusy && !diagnosing;\n  if (stopRequested?.pid !== gamePid) stopRequested = null;\n  renderStartButton();\n  $("play-online").hidden = !status.session.connected;\n  $("play-online").disabled = !canStartGame || !!gamePid || !status.session.connected;\n  nextendoSupported = Boolean(status.nextendo_supported);\n  nextendoTrusted = Boolean(status.nextendo_trusted);\n  $("community-links").dataset.native = String(status.windowed);\n  $("nextendo-account-links").dataset.native = String(status.windowed);\n  $("nextendo-key").textContent = status.nextendo_game_key;\n  $("nextendo-rebuild").hidden = !(status.candidate || status.installed) || status.nextendo_supported;\n  const session = status.session;\n  const active = session.hosting || session.slot !== null;\n  for (const id of ["steam-host", "steam-host-manual"]) {\n    $(id).hidden = active;\n    $(id).disabled = ctgpOffline || !!status.game_pid || running || status.setup.state === "running" || miiBusy || dlcBusy;\n  }\n  if (!busy && document.activeElement !== $("steam-navigation")) {\n    $("steam-navigation").value = session.steam_auto_join === false ? "manual" : "automatic";\n  }\n  $("steam-room").hidden = !active;\n  $("leave").disabled = !!status.game_pid;\n  const guests = Math.max(0, session.participants - (session.connected ? 1 : 0));\n  i18n.text($("peers"), session.pending_play\n    ? "Opening the game in the room…"\n    : session.hosting\n      ? guests > 0\n        ? `${guests} amigo(s) na sua sala.`\n        : "Room open. Invite Steam friends."\n      : session.connected\n        ? "You are in your friend\'s room."\n        : "Connecting to the room…");\n  if (session.steam_error && session.steam_error !== lastSteamError) notice(session.steam_error, true);\n  lastSteamError = session.steam_error;\n  if (previousSession && session.hosting && guests > previousSession.guests) {\n    notice("A friend joined your room.");\n  }\n  const directJoin = !!session.direct_lan_guest_supported && session.steam_auto_join !== false;\n  const upgrade = $("steam-direct-upgrade");\n  upgrade.hidden = !(status.installed || status.candidate) || !!session.direct_lan_guest_supported;\n  if (!upgrade.hidden) i18n.text(upgrade, status.installed\n    ? "The launcher uses the qualified installation even when a newer candidate is available. Update the qualified installation to join directly, or open LAN Play in the game."\n    : "Update your prepared game to open the LAN list directly. For now, select LAN Play in the game.");\n  const joinsChanged = previousSession?.directJoin !== directJoin || previousSession?.hosting !== session.hosting;\n  previousSession = { connected: session.connected, guests, hosting: session.hosting, directJoin };\n  if (joinsChanged) renderSteam();\n  const gameLog = await api("game/log");\n  $("game-log").textContent = gameLog.text || i18n.t("No test has started.");\n  const applied = [...(gameLog.text || "").matchAll(/^\\[graphics\\] (fsr1|3\\.1\\.6|4\\.1\\.2|dlss|native) (\\d+x\\d+) -> (\\d+x\\d+)\\s*$/gm)].at(-1);\n  const methods = {fsr1: "FSR 1", "3.1.6": "FSR 3.1.6", "4.1.2": "FSR 4.1.2", dlss: "DLSS SR", native: i18n.t("Game image")};\n  graphicsResult = applied ? i18n.t(status.game_pid ? "In use" : "Last session") + " · " + methods[applied[1]] + " · " + applied[2] + " → " + applied[3] : "";\n  if ($("graphics-active")) $("graphics-active").textContent = graphicsResult;\n  const log = await api("log");\n  const buildLog = $("build-log");\n  const atEnd = buildLog.scrollTop + buildLog.clientHeight >= buildLog.scrollHeight - 30;\n  i18n.log(buildLog, log.text || status.build.detail);\n  if (atEnd) buildLog.scrollTop = buildLog.scrollHeight;\n  if (status.build.state === "failed" && buildLog.hidden) {\n    buildLog.hidden = false;\n    i18n.text(document.querySelector('[data-log="build-log"]'), "Hide log");
  }
  if (status.setup.state !== "idle") {
    const setupLog = await api("setup/log");
    i18n.log($("setup-log"), setupLog.text || status.setup.detail);
  }
  if (status.dlc_import && status.dlc_import.state !== "idle") {
    const log = await api("dlc/log");
    i18n.log($("dlc-log"), log.text || status.dlc_import.detail);
  }
  if (status.ctgp_import && status.ctgp_import.state !== "idle") {
    const log = await api("ctgp/log");
    i18n.log($("ctgp-log"), log.text || status.ctgp_import.detail);
  }
  return status;
}
(async () => {
  try {
    savedConfig = await api("config");
    fieldNames.forEach((key) => ($(key).value = savedConfig[key] || ""));
    if (!savedConfig.base_package && !savedConfig.update_package && savedConfig.exefs) {
      $("source-folder").checked = true;
      $("game-folder").value = savedConfig.exefs.replace(/[\\/]exefs[\\/]?$/i, "");
    }
    showGameSource();
    const status = await refresh();
    const linkedTab = location.hash.slice(1);
    if (linkedTab === "create-mii-to-play") {
      history.replaceState(null, "", "#play");
      await withPilot("play", playSolo);
    }
    else if (["install", "settings", "play", "miis", "session", "support", "fsr"].includes(linkedTab)) showTab(linkedTab);
    else if (!pendingPilotPlay && $("step-build").dataset.state === "done") showTab("play");
    i18n.text($("update-state"), "Installed version: " + status.version);
    if (status.updates.configured) api("update/check", {}).then(renderUpdate).catch(() => {});
    else i18n.append($("update-state"), ". Automatic updates are not configured in this build.");
  } catch (error) {
    notice(error.message, true);
  }
  let lastRefreshFailure;
  setInterval(async () => {
    try {
      await refresh();
      lastRefreshFailure = undefined;
    } catch (error) {
      if (lastRefreshFailure !== error.message) notice("Launcher unavailable: " + error.message, true);
      lastRefreshFailure = error.message;
    }
  }, 2000);
})();

window.addEventListener("languagechange", () => refresh().catch((error) => notice(error.message, true)));
