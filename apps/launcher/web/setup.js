"use strict";
const $ = (id) => document.getElementById(id);
const token = document.querySelector('meta[name="mk8-token"]').content;
let state = null;
async function api(path, body) {
  const response = await fetch("/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-MK8-Token": token, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const value = await response.json();
  if (!value.ok) throw Error(value.error || "Operation failed");
  return value.data;
}
function show(screen) {
  document.querySelectorAll(".screen").forEach((s) => (s.hidden = s.id !== screen));
  const order = ["welcome", "paths", "progress", "done"];
  document.querySelectorAll(".side-steps li").forEach((li) => {
    const at = order.indexOf(li.dataset.screen);
    const now = order.indexOf(screen);
    li.classList.toggle("active", at === now);
    li.classList.toggle("passed", at < now);
  });
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => show(b.dataset.back)));
$("go-paths").onclick = () => show("paths");

async function space() {
  const path = $("data").value.trim();
  const text = $("space");
  text.className = "space";
  const linux = state?.platform === "linux";
  if (linux ? !path.startsWith("/") : !/^[a-zA-Z]:[\\/]|^\\\\/.test(path)) {
    i18n.text(text, linux ? "Choose folders using absolute paths." : "Use a full path, such as D:\\Games\\MK8-online.");
    text.classList.add("bad");
    return;
  }
  try {
    const result = await api("space", { path });
    if (result.hard_links === false) {
      i18n.text(text, `The data folder is on a ${result.file_system} drive that does not support hard links. Game setup requires an NTFS drive: choose another folder or convert the drive to NTFS.`);
      text.classList.add("bad");
      return;
    }
    if (result.free_gib === null) {
      i18n.text(text, "");
      return;
    }
    const free = result.free_gib.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const ok = result.free_gib >= state.needed_gib;
    const hdd = result.hard_disk === true;
    i18n.text(text, (ok
        ? `${free} GB free on this drive.`
        : `Only ${free} GB free on this drive: game setup requires about ${state.needed_gib} GB.`) +
      (hdd ? " This is a hard disk drive: game setup may take up to one hour. An SSD is much faster." : ""));
    text.classList.add(ok && !hdd ? "ok" : "warn");
  } catch {
    i18n.text(text, "");
  }
}
let spaceTimer = 0;
$("data").addEventListener("input", () => {
  clearTimeout(spaceTimer);
  spaceTimer = setTimeout(space, 350);
});
document.querySelectorAll("[data-pick]").forEach((button) => {
  button.onclick = async () => {
    const input = $(button.dataset.pick);
    try {
      const result = await api("browse", {
        current: input.value.trim(),
        title: i18n.t(button.dataset.pick === "app" ? "Program folder" : "Game and data folder"),
      });
      if (!result.path) return;
      // A chosen parent folder gets the program's own subfolder.
      const separator = state?.platform === "linux" ? "/" : "\\";
      input.value = /mk8-online$/i.test(result.path) ? result.path : result.path.replace(/[\\/]$/, "") + separator + "MK8-online";
      if (input.id === "data") space();
    } catch (error) {
      i18n.text($("paths-error"), error.message);
    }
  };
});

let polling = 0;
async function finish(launch) {
  const open = $("open");
  const close = $("close");
  if (open.disabled) return;
  open.disabled = close.disabled = true;
  i18n.text($("finish-error"), "");
  try {
    await api("finish", { launch });
  } catch (error) {
    i18n.text($("finish-error"), error.message);
    open.disabled = close.disabled = false;
  }
}
function draw(progress) {
  const pct = Math.floor(progress.percent || 0);
  i18n.text($("pct"), pct + "%");
  $("bar").style.width = (progress.percent || 0) + "%";
  if (progress.step) i18n.text($("progress-step"), progress.step);
  document.querySelectorAll("#checklist li").forEach((li, n, all) => {
    const at = Number(li.dataset.at);
    const previous = n ? Number(all[n - 1].dataset.at) : 0;
    li.dataset.state = progress.percent >= at ? "done" : progress.percent >= previous ? "running" : "";
  });
}
async function poll() {
  try {
    const progress = await api("progress");
    draw(progress);
    if (progress.state === "done") {
      show("done");
      if ($("launch").checked) void finish(true);
      return;
    } else if (progress.state === "failed") {
      i18n.text($("progress-title"), "Installation did not finish");
      i18n.text($("progress-error"), progress.error);
      $("retry-actions").hidden = false;
      $("bar").parentElement.classList.add("failed");
      return;
    }
  } catch (error) {
    i18n.text($("progress-error"), error.message);
  }
  polling = setTimeout(poll, 200);
}
async function install() {
  i18n.text($("paths-error"), "");
  const body = { app: $("app").value.trim(), data: $("data").value.trim(), desktop: $("desktop").checked, language: i18n.language };
  try {
    await api("install", body);
  } catch (error) {
    i18n.text($("paths-error"), error.message);
    return;
  }
  i18n.text($("progress-title"), state.update ? "Updating…" : "Installing…");
  i18n.text($("progress-error"), "");
  $("retry-actions").hidden = true;
  $("bar").parentElement.classList.remove("failed");
  i18n.text($("done-where"), "Program: " + body.app + " · Data: " + body.data);
  draw({ percent: 0, step: "Preparing" });
  show("progress");
  clearTimeout(polling);
  polling = setTimeout(poll, 200);
}
$("install").onclick = install;
$("retry").onclick = install;
$("open").onclick = () => finish(true);
$("close").onclick = () => finish(false);

(async () => {
  await i18n.ready;
  state = await api("state");
  if (state.platform === "linux") $("windows-registration").hidden = true;
  i18n.text($("version"), "v" + state.version);
  $("app").value = state.app;
  $("data").value = state.data;
  $("desktop").checked = state.desktop;
  if (state.update) {
    $("update-note").hidden = false;
    i18n.text($("go-paths"), "Update");
    i18n.text($("install"), "Update");
  }
  space();
})();

window.addEventListener("languagechange", () => { if (state) space(); });
