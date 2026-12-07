/* The launcher edits the game's existing settings schema. */
(() => {
  const get = id => document.getElementById(id);
  const panel = get('settings'), form = get('game-settings'), fields = get('settings-fields');
  const actions = get('settings-actions'), controller = get('config-controller-preview');
  panel.classList.add('config-modular');
  panel.querySelector('.panel-head > div').append(get('settings-hint'));
  const nav = document.createElement('nav');
  nav.className = 'config-modules';
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', i18n.t('Settings modules'));
  i18n.html(nav, '<button type="button" id="config-tab-video" role="tab" data-config-module="video" aria-controls="config-panel-video">Game settings</button><button type="button" id="config-tab-launcher" role="tab" data-config-module="launcher" aria-controls="config-panel-launcher">Launcher settings</button>');
  form.before(nav);
  const game = document.createElement('section');
  game.id = 'config-panel-video';
  game.className = 'config-module-panel';
  form.before(game); game.append(form);
  const launcher = document.createElement('section');
  launcher.id = 'config-panel-launcher';
  launcher.className = 'config-module-panel';
  i18n.html(launcher, '<label class="launcher-color-row" for="launcher-color">Color scheme<select id="launcher-color"><option value="classic">Classic</option><option value="blue">Blue</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label class="launcher-color-row" for="launcher-corners">Cantos arredondados<input id="launcher-corners" type="checkbox" role="switch"></label>');
  game.after(launcher);
  const resetMods = document.createElement('button');
  resetMods.type = 'button';
  resetMods.id = 'nextendo-mods-reset';
  resetMods.className = 'ghost';
  resetMods.disabled = true;
  i18n.text(resetMods, 'Restaurar pergunta sobre mods no Nextendo');
  resetMods.onclick = () => action(() => api('nextendo/mods/reset', {}));
  launcher.append(resetMods);
  for (const section of [game, launcher]) {
    section.setAttribute('role', 'tabpanel');
    section.setAttribute('aria-labelledby', section.id.replace('panel', 'tab'));
  }
  const palette = get('launcher-color');
  const page = document.documentElement;
  palette.value = page.dataset.palette || 'classic';
  palette.onchange = async () => {
    const color = palette.value, previous = page.dataset.palette;
    page.dataset.palette = color;
    palette.disabled = true;
    try { await api('launcher-color', { color }); }
    catch (error) { page.dataset.palette = palette.value = previous; notice(error.message, true); }
    finally { palette.disabled = false; }
  };

  const corners = get('launcher-corners');
  corners.checked = page.dataset.corners !== 'square';
  corners.onchange = async () => {
    const previous = page.dataset.corners;
    page.dataset.corners = corners.checked ? 'rounded' : 'square';
    corners.disabled = true;
    try { await api('launcher-corners', { rounded: corners.checked }); }
    catch (error) {
      page.dataset.corners = previous;
      corners.checked = previous === 'rounded';
      notice(error.message, true);
    } finally { corners.disabled = false; }
  };

  const subnav = document.createElement('nav');
  subnav.className = 'config-subnav';
  subnav.setAttribute('role', 'tablist');
  subnav.setAttribute('aria-label', i18n.t('Video, audio, and controls'));
  i18n.html(subnav, '<button type="button" role="tab" id="config-sub-image" data-config-sub="image" aria-controls="settings-fields">Imagem</button><button type="button" role="tab" id="config-sub-audio" data-config-sub="audio" aria-controls="settings-fields">Áudio</button><button type="button" role="tab" id="config-sub-controls" data-config-sub="controls" aria-controls="settings-fields">Controles</button>');
  const workspace = document.createElement('div');
  workspace.className = 'config-workspace';
  fields.setAttribute('role', 'tabpanel');
  const preview = document.createElement('aside');
  preview.id = 'config-preview'; preview.className = 'config-preview';
  i18n.html(preview, '<header><span id="config-preview-kind" class="config-preview-label">Game capture</span><h2 id="config-preview-title"></h2><p id="config-preview-value"></p></header><img id="config-theme-screenshot" alt="">');
  workspace.append(fields, preview); form.prepend(subnav, workspace);

  let module = 'video', sub = 'image', focusKey = 'theme';
  const byKey = key => fields.querySelector('[data-key="' + key + '"]');
  const images = {
    theme: { Native: 'native', Neon: 'neon', Glacier: 'glacier', Ember: 'ember' },
    aspect: { original: 'aspect-original', unlocked: 'aspect-stretch', ultrawide: 'aspect-ultrawide' },
    bloom: { true: 'bloom-on', false: 'bloom-off' },
  };
  function updatePreview() {
    const input = byKey(focusKey);
    const image = images[focusKey]?.[input?.type === 'checkbox' ? input.checked : input?.value];
    preview.hidden = module !== 'video' || sub !== 'image' || !image;
    if (preview.hidden) return;
    const title = input.labels[0].querySelector('.config-option-name').textContent;
    const value = input.type === 'checkbox' ? i18n.t(input.checked ? 'Ativado' : 'Desativado') : input.selectedOptions[0].textContent;
    get('config-preview-title').textContent = title;
    get('config-preview-value').textContent = value;
    const screenshot = get('config-theme-screenshot');
    screenshot.alt = focusKey === 'theme'
      ? i18n.t('Menu de vídeo no tema ' + value + '.')
      : title + ' · ' + value;
    screenshot.src = (focusKey === 'theme' ? '/menu-themes/' : '/settings-previews/') + image + '.webp';
  }
  const hints = {
    theme: 'In-game F1 menu appearance.',
    aspect: 'Ultrawide expands the image in supported solo-player races and battles.',
    fullscreen: 'You can also toggle it with F11 or Alt+Enter.',
    camera_distance: 'From 75% to 150% in supported solo-player races and battles. 100% is the original distance.',
    split_screen_60fps: 'Substitui o limite de 30 FPS ao jogar com 3 ou 4 jogadores. Recomenda-se uma GPU potente.',
    bloom: 'Cria um halo ao redor de objetos brilhantes.',
    auto_hide_cursor: 'Oculta o cursor parado em tela cheia.',
    frame_skipping: 'Reduces view refresh frequency when race rendering falls behind.',
    show_fps: 'Shows the frame rates of the game and displayed image.',
    show_memory: 'Shows how much memory the game is using.',
    resolution: 'Balances detail against rendering cost.',
    upscaler: 'FSR 3, FSR 4, and DLSS are experimental.',
    antialias: 'Suaviza contornos serrilhados na imagem.',
    anisotropy: 'Sharpens textures viewed at an angle, such as the track ahead. Takes effect on the next game launch.',
    frame_gen: 'Adds frames to the image without speeding up game simulation.',
    skip_intro: 'Skips logos on the next launch.',
    ahead_fast: 'Uses all CPU cores to prepare shaders on the next launch.',
    volume: 'Adjusts the game's overall volume.',
    reverb: 'Keeps the game's environmental reverb effect.',
    movie_audio: 'Plays audio from in-game videos.',
    mute_in_background: 'Mutes the game when another window is focused.',
    course_music: 'Turn off to race with sound effects only.',
    rumble_intensity: '0% disables vibration. 25% is the default for new installations.',
    language: 'Changes the game language on the next launch.',
    prompts: 'Nintendo, Xbox, or PlayStation button prompts.',
    stick_deadzone: 'Ignores small movements near the center of the analog sticks.',
  };
  function enhanceFields() {
    for (const group of get('settings-groups').querySelectorAll('.settings-group')) {
      const first = group.querySelector('[data-key]')?.dataset.key;
      group.dataset.configSection = first === 'theme' ? 'image' : first === 'volume' ? 'audio' : 'controls';
      group.querySelector('h2')?.setAttribute('hidden', '');
      if (group.tagName === 'DETAILS' && !group.querySelector('.binding-help')) {
        const keyboard = first.startsWith('bind_key_');
        const hint = document.createElement('p');
        hint.id = keyboard ? 'keyboard-binding-help' : 'controller-binding-help';
        hint.className = 'hint binding-help';
        i18n.text(hint, keyboard ? 'Choose an action and press the new key.'
          : 'Choose an action and press the new controller button.');
        group.querySelector('summary').after(hint);
      }
      for (const input of group.querySelectorAll('[data-key]')) {
        if (input.dataset.configDecorated) continue;
        input.dataset.configDecorated = '1'; input.id = 'config-field-' + input.dataset.key;
        const label = input.labels[0];
        label.htmlFor = input.id;
        input.closest('.settings-grid > *').classList.add('config-option');
        if (input.dataset.key === 'language') label.hidden = true;
        const caption = label.querySelector('span');
        caption.classList.add('config-option-name');
        caption.id = input.id + '-label';
        input.setAttribute('aria-labelledby', caption.id);
        const copy = document.createElement('span');
        copy.className = 'config-option-copy'; copy.append(caption);
        for (const hint of [...label.children].filter(child => child.tagName === 'SMALL')) copy.append(hint);
        if (hints[input.dataset.key]) {
          const hint = document.createElement('small');
          i18n.text(hint, hints[input.dataset.key]);
          hint.id = input.id + '-hint'; copy.append(hint); input.setAttribute('aria-describedby', hint.id);
        }
        label.prepend(copy);
        if (input.type === 'checkbox') {
          label.classList.add('config-toggle-row');
          input.classList.add('settings-switch');
          const wrapper = document.createElement('span');
          wrapper.className = 'config-switch'; wrapper.append(input);
          label.append(wrapper);
        }
        if (['keyboard', 'controller'].includes(input.dataset.choices)) {
          addBinding(input, caption, group.querySelector('.binding-help').id);
        }
        if (input.dataset.key === 'prompts') {
          label.after(controller);
          controller.hidden = false;
        }
      }
    }
    applySections(); syncFields();
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'binding-dialog';
  dialog.setAttribute('aria-labelledby', 'binding-title');
  i18n.html(dialog, '<h2 id="binding-title"></h2><p id="binding-prompt" role="status"></p><div class="row"><button type="button" id="binding-clear">Clear key</button><button type="button" id="binding-cancel" autofocus>Cancelar</button></div>');
  panel.append(dialog);
  let binding, frame;
  const buttons = ['south','east','west','north','lshoulder','rshoulder','ltrigger','rtrigger','back','start','lstick','rstick','dpad_up','dpad_down','dpad_left','dpad_right','guide'];
  const keyCodes = {
    ArrowUp:'Up', ArrowDown:'Down', ArrowLeft:'Left', ArrowRight:'Right', Enter:'Return', Space:'Space',
    AltLeft:'Left Alt', AltRight:'Right Alt', ShiftLeft:'Left Shift', ShiftRight:'Right Shift',
    ControlLeft:'Left Ctrl', ControlRight:'Right Ctrl', MetaLeft:'Left GUI', MetaRight:'Right GUI',
    NumpadEnter:'Keypad Enter', NumpadAdd:'Keypad +', NumpadSubtract:'Keypad -',
    NumpadMultiply:'Keypad *', NumpadDivide:'Keypad /', NumpadDecimal:'Keypad .',
    Minus:'-', Equal:'=', BracketLeft:'[', BracketRight:']', Backslash:'\\', IntlBackslash:'\\',
    Semicolon:';', Quote:"'", Backquote:'\x60', Comma:',', Period:'.', Slash:'/',
  };
  function syncControllerPreview() {
    const layout = byKey('prompts')?.value;
    const playStation = layout === 'playstation', nintendo = layout === 'nintendo';
    const labels = playStation ? ['△', '○', '×', '□'] : nintendo ? ['X', 'A', 'B', 'Y'] : ['Y', 'B', 'A', 'X'];
    controller.querySelector('[data-pad-shoulder="left"]').textContent = playStation ? 'L1' : nintendo ? 'L' : 'LB';
    controller.querySelector('[data-pad-shoulder="right"]').textContent = playStation ? 'R1' : nintendo ? 'R' : 'RB';
    for (const node of controller.querySelectorAll('.config-pad-touchpad, .config-pad-sym')) node.toggleAttribute('hidden', !playStation);
    for (const node of controller.querySelectorAll('.config-pad-guide, .config-pad-light, .config-pad-asym')) node.toggleAttribute('hidden', playStation);
    ['north', 'east', 'south', 'west'].forEach((position, index) => {
      controller.querySelector('[data-pad-text="' + position + '"]').textContent = labels[index];
      controller.querySelector('[data-pad="' + position + '"]').classList.toggle('highlight', binding?.value === position);\n    });\n  }\n  function assignBinding(value) {\n    if (fields.disabled || !binding || !Array.from(binding.options).some(option => option.value === value)) return false;\n    binding.value = value;\n    binding.dispatchEvent(new Event('change', { bubbles: true }));\n    dialog.close();\n    return true;\n  }\n  function addBinding(input, caption, description) {\n    const button = document.createElement('button');\n    button.type = 'button'; button.className = 'binding-button';\n    button.id = input.id + '-binding';\n    button.setAttribute('aria-labelledby', caption.id + ' ' + button.id);\n    button.setAttribute('aria-describedby', description);\n    input.hidden = true;\n    input.after(button);\n    button.onclick = () => {\n      if (fields.disabled) return;\n      binding = input;\n      get('binding-title').textContent = caption.textContent;\n      const keyboard = input.dataset.choices === 'keyboard';\n      get('binding-clear').hidden = !keyboard;\n      i18n.text(get('binding-prompt'), keyboard ? 'Press a key.' : 'Press a controller button.');\n      if (!keyboard) {\n        dialog.querySelector('.row').before(controller);\n        controller.hidden = false;\n        syncControllerPreview();\n      }\n      dialog.showModal();\n      if (keyboard) return;\n      const readPads = () => Array.from(navigator.getGamepads?.() ?? []).filter(pad => pad?.mapping === 'standard');\n      const last = new Map(readPads().map(pad => [pad.index, pad.buttons.map(button => button.pressed)]));\n      const scan = () => {\n        for (const pad of readPads()) {\n          const current = pad.buttons.map(button => button.pressed);\n          const previous = last.get(pad.index);\n          last.set(pad.index, current);\n          const index = current.findIndex((pressed, n) => pressed && !previous?.[n] && buttons[n]);\n          if (index >= 0 && assignBinding(buttons[index])) return;\n        }\n        frame = requestAnimationFrame(scan);\n      };\n      scan();\n    };\n  }\n  get('binding-clear').onclick = () => assignBinding('none');\n  get('binding-cancel').onclick = () => dialog.close();\n  dialog.addEventListener('close', () => {\n    cancelAnimationFrame(frame);\n    binding = null;\n    if (dialog.contains(controller)) {\n      byKey('prompts').labels[0].after(controller);\n      syncControllerPreview();\n    }\n  });\n  new MutationObserver(() => {\n    if (fields.disabled && dialog.open) dialog.close();\n  }).observe(fields, { attributes: true, attributeFilter: ['disabled'] });\n  dialog.addEventListener('keydown', event => {\n    if (!binding || event.repeat || event.key === 'Escape') return;\n    if (binding.dataset.choices !== 'keyboard') {\n      if (event.key !== 'Tab') event.preventDefault();\n      return;\n    }\n    const code = event.code;\n    const value = keyCodes[code] || (/^(Key[A-Z]|Digit[0-9])$/.test(code) ? code.slice(-1)\n      : /^Numpad[0-9]$/.test(code) ? 'Keypad ' + code.slice(-1) : event.key);\n    if (assignBinding(value)) event.preventDefault();\n  });\n  function syncFields() {\n    for (const button of form.querySelectorAll('.binding-button')) {\n      const input = button.previousElementSibling;\n      button.textContent = input.selectedOptions[0]?.textContent || input.value;\n    }\n    syncControllerPreview();\n    updatePreview();\n  }\n\n  function tabs(container, name, select) {\n    const items = [...container.querySelectorAll('button')];\n    container.addEventListener('click', event => {\n      const button = event.target.closest('button');\n      if (button) select(button.dataset[name]);\n    });\n    container.addEventListener('keydown', event => {\n      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;\n      const current = items.indexOf(event.target);\n      if (current < 0) return;\n      event.preventDefault();\n      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1\n        : (current + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;\n      select(items[next].dataset[name]); items[next].focus({ preventScroll: true });\n    });\n  }\n  function applySections() {\n    game.hidden = module !== 'video'; launcher.hidden = module !== 'launcher';\n    actions.hidden = panel.hidden || game.hidden;\n    get('settings-hint').hidden = game.hidden;\n    workspace.classList.toggle('config-image', sub === 'image');\n    for (const button of [...nav.children, ...subnav.children]) {\n      const active = (button.dataset.configModule === module || button.dataset.configSub === sub);\n      button.setAttribute('aria-selected', String(active));\n      button.tabIndex = active ? 0 : -1;\n    }\n    fields.setAttribute('aria-labelledby', 'config-sub-' + sub);\n    for (const group of get('settings-groups').querySelectorAll('.settings-group')) {\n      group.hidden = group.dataset.configSection !== sub;\n    }\n    updatePreview();\n  }\n  tabs(nav, 'configModule', name => { module = name; applySections(); });\n  tabs(subnav, 'configSub', name => { sub = name; focusKey = name === 'image' ? 'theme' : ''; applySections(); });\n  for (const name of ['focusin', 'input', 'change']) form.addEventListener(name, event => {\n    const input = event.target.closest('[data-key]');\n    if (input) focusKey = input.dataset.key;\n    syncFields();\n  });\n  window.addEventListener('gamesettingsloaded', enhanceFields);\n  window.addEventListener('languagechange', syncFields);\n  window.addEventListener('launchertabchange', () => {\n    actions.hidden = panel.hidden || game.hidden;\n  });\n  applySections();\n})();\n\n\n/* Support prepares a user-reviewed GitHub draft; it never publishes an issue. */\n(() => {\n  const get = id => document.getElementById(id), root = get('support');\n  root.classList.add('support-guided');\n  const grid = root.querySelector('.grid2'), updates = get('update-check').closest('.card'), report = get('report').closest('.card');\n  updates.classList.add('support-updates'); grid.before(updates);\n  const updateCopy = document.createElement('div'); updateCopy.className = 'support-update-copy';\n  updateCopy.append(updates.querySelector('h2'), get('update-state'), updates.querySelector('.fine')); updates.prepend(updateCopy);\n  const check = get('update-check'), originalCheck = check.onclick;\n  check.onclick = async () => {\n    if (busy) return;\n    check.disabled = true; updates.setAttribute('aria-busy', 'true');\n    try { await originalCheck(); } finally { check.disabled = false; updates.setAttribute('aria-busy', 'false'); }\n  };\n  grid.className = 'support-workspace';\n  const form = document.createElement('form'); form.id = 'support-bug-form'; form.className = 'card support-bug-form';\n  i18n.html(form, `<h2>Tell us what happened</h2><label for="support-bug-title">Problem title<input id="support-bug-title" maxlength="120" required placeholder="e.g. controller stops responding when opening a room"></label><div class="support-form-row"><label for="support-bug-area">Where did it happen?<select id="support-bug-area"><option>Launcher</option><option>Installation and build</option><option>Game</option><option>Mii profile</option><option>Steam multiplayer</option><option>Controller and audio</option><option>DLC / CTGP</option><option>Update</option></select></label><label for="support-bug-frequency">Frequency<select id="support-bug-frequency"><option>Always</option><option>Sometimes</option><option>Happened once</option></select></label></div><label for="support-bug-description">What happened?<textarea id="support-bug-description" rows="4" maxlength="2000" required placeholder="Descreva o erro e o que você estava fazendo."></textarea></label><details class="support-more"><summary>Steps and expected result (optional)</summary><label for="support-bug-steps">Steps to reproduce<textarea id="support-bug-steps" rows="3" maxlength="1500" placeholder="1. Abri o launcher…&#10;2. Cliquei em…"></textarea></label><label for="support-bug-expected">What should have happened?<textarea id="support-bug-expected" rows="2" maxlength="800"></textarea></label></details><p class="fine">Your report will be public if you publish an Issue. Review the text and attachments before sending.</p>`);\n  grid.prepend(form);\n  const aside = document.createElement('div'); aside.className = 'support-share'; grid.append(aside); aside.append(report);\n  i18n.text(report.querySelector('h2'), 'Diagnostic logs');\n  i18n.text(report.querySelector('p.muted'), 'Creates a local ZIP with logs and settings. Saves, game files and key files are excluded. Account name and profile folder are redacted when available.');\n  const download = document.createElement('button'); download.type = 'button'; download.id = 'support-download-zip'; download.className = 'ghost'; i18n.text(download, 'Download ZIP'); download.disabled = true;\n  report.querySelector('.row').append(download);\n  const zipStatus = document.createElement('p'); zipStatus.id = 'support-zip-status'; zipStatus.className = 'hint'; zipStatus.setAttribute('role', 'status'); report.append(zipStatus);\n  const review = document.createElement('section'); review.className = 'card support-review';\n  i18n.html(review, '<h2>Issue preview</h2><p class="hint">GitHub will open with your report filled in. Sign in, attach the ZIP if you wish, and review before publishing.</p><textarea id="support-issue-preview" rows="8" readonly aria-label="Texto que será levado ao GitHub"></textarea><p id="support-long-issue" class="hint" hidden>This report is too long to fill via a link. Use Copy text and paste the description into the open Issue.</p><div class="row"><a id="support-github" class="primary support-github" target="_blank" rel="noopener noreferrer">Open Issue on GitHub</a><button type="button" id="support-copy" class="ghost">Copy text</button><button type="button" id="support-download-text" class="ghost">Download report .md</button></div><p id="support-share-status" class="hint" role="status"></p>');\n  aside.append(review);\n  function issueBody() {\n    const t = i18n.t;\n    return `## ${t('Problema')}\\n${get('support-bug-description').value.trim() || t('(Describe the problem)')}\\n\\n## ${t('Contexto')}\\n- ${t('Área')}: ${t(get('support-bug-area').value)}\\n- ${t('Frequency')}: ${t(get('support-bug-frequency').value)}\\n- Launcher: ${get('version').textContent}\\n\\n## ${t('Steps to reproduce')}\\n${get('support-bug-steps').value.trim() || t('Not provided.')}\\n\\n## ${t('Expected result')}\\n${get('support-bug-expected').value.trim() || t('Not provided.')}\\n\\n## ${t('Diagnostics')}\\n${t(lastReport ? 'ZIP generated locally. Attach manually to this Issue after reviewing.' : 'Diagnostic ZIP not attached.')}\\n`;\n  }\n  function sync() {\n    const body = issueBody(), title = get('support-bug-title').value.trim();\n    get('support-issue-preview').value = body;\n    const url = new URL('https://github.com/Vnnc1/MK8-online/issues/new');\n    url.searchParams.set('title', title || i18n.t('Bug report')); url.searchParams.set('body', body);\n    const long = url.href.length > 7000;\n    if (long) url.searchParams.delete('body');\n    get('support-long-issue').hidden = !long;\n    get('support-github').href = url.href;\n    download.disabled = !lastReport;\n  }\n  function valid() {\n    for (const id of ['support-bug-title', 'support-bug-description']) { const input = get(id); input.setCustomValidity(input.value.trim() ? '' : i18n.t('Fill in this field to continue.')); }\n    return form.reportValidity();\n  }\n  form.oninput = event => { event.target.setCustomValidity?.(''); sync(); };\n  form.onchange = sync;\n  form.onsubmit = event => event.preventDefault();\n  get('support-github').onclick = event => {\n    if (!valid()) { event.preventDefault(); return; }\n    sync();\n    if (!get('open-reports').hidden) {\n      event.preventDefault();\n      const url = new URL(get('support-github').href);\n      action(() => api('support/github', { title: url.searchParams.get('title'), body: url.searchParams.get('body') || '' }));\n    }\n  };\n  get('support-copy').onclick = async () => {\n    if (!valid()) return;\n    try { await navigator.clipboard.writeText(`# ${get('support-bug-title').value.trim()}\\n\\n${issueBody()}`); i18n.text(get('support-share-status'), 'Report copied. Paste into the Issue or send through your preferred channel.'); }\n    catch { get('support-issue-preview').focus(); get('support-issue-preview').select(); i18n.text(get('support-share-status'), 'Could not copy automatically. The text is selected; use Ctrl+C or Download report .md.'); }\n  };\n  function saveBlob(blob, name) {\n    const url = URL.createObjectURL(blob), link = document.createElement('a');\n    link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);\n  }\n  get('support-download-text').onclick = () => { if (valid()) saveBlob(new Blob([`# ${get('support-bug-title').value.trim()}\\n\\n${issueBody()}`], { type: 'text/markdown;charset=utf-8' }), 'mk8-bug-report.md'); };\n  get('report').onclick = () => action(async () => {\n    get('report').disabled = true; i18n.text(zipStatus, 'Generating diagnostic ZIP…');\n    try {\n      const result = await api('report', {}); lastReport = result.path; get('report-path').textContent = result.path;\n      i18n.text(zipStatus, 'ZIP ready. Download and attach to the Issue after reviewing its contents.'); sync(); return result;\n    } catch (error) { i18n.text(zipStatus, `Could not generate: ${error.message}`); throw error; }\n    finally { get('report').disabled = false; }\n  });\n  download.onclick = async () => {\n    download.disabled = true;\n    try {\n      const response = await fetch('/api/report/download', { headers: { 'X-MK8-Token': token } });\n      if (!response.ok) { const failure = await response.json(); throw Error(failure.error || 'Failed to download the ZIP.'); }\n      const blob = await response.blob();\n      const name = (lastReport || '').split(/[\\\\/]/).pop();\n      saveBlob(blob, /^mk8-report-\\d+\\.zip$/.test(name) ? name : 'mk8-report.zip');\n      i18n.text(zipStatus, blob.size > 25 * 1024 * 1024 ? 'ZIP downloaded. Over 25 MB: GitHub does not accept attachments this large. Share through another channel or send the text report.' : 'ZIP downloaded. Drag the file into the Issue description on GitHub. No file was uploaded automatically.');\n    } catch (error) { i18n.text(zipStatus, `Could not download: ${error.message}`); }\n    finally { sync(); }\n  };\n  window.addEventListener('languagechange', sync);\n  new MutationObserver(sync).observe(get('report-path'), { childList: true, subtree: true });\n  new MutationObserver(sync).observe(get('version'), { childList: true, subtree: true });\n  sync();\n})();\n\n\n/* Mii workshop: keep the real composer, profile handlers and renderer. */\n(() => {\n  const get = id => document.getElementById(id), root = get('miis');\n  root.classList.add('mii-guided');\n  let state = { loaded: false, creating: true, hasData: false, dirty: false, tab: 'face', profile: null };\n  let step = 'name', lastFace = 'face';\n  const head = root.querySelector('.mii-head-row');\n  i18n.text(head.querySelector('h1'), 'Mii profile');\n  const saved = document.createElement('section'); saved.className = 'mii-profile-shelf';\n  i18n.html(saved, '<label for="mii-saved">Your Miis</label><div class="mii-profile-picker"></div>');\n  saved.querySelector('.mii-profile-picker').append(get('mii-saved'), get('mii-delete'));\n  head.after(saved);\n  const steps = document.createElement('nav'); steps.className = 'mii-creation-steps'; steps.setAttribute('aria-label', 'Mii creation');\n  i18n.html(steps, '<button type="button" id="mii-step-name">Mii name</button><button type="button" id="mii-step-customize" disabled>Customize Mii</button>');\n  saved.after(steps);\n  const identity = document.createElement('form'); identity.id = 'mii-identity-form'; identity.className = 'mii-identity';\n  i18n.html(identity, '<div id="mii-name-slot"></div><p class="hint" id="mii-name-hint">Required · 1 to 10 characters.</p><button type="submit" class="primary" id="mii-continue" disabled>Create and customize</button>');\n  steps.after(identity);\n  get('mii-name-slot').append(root.querySelector('.mii-name'));\n  const name = get('mii-name'); name.setAttribute('aria-describedby', 'mii-name-hint'); name.autocomplete = 'off';\n  const workshop = document.createElement('section'); workshop.id = 'mii-workshop'; workshop.hidden = true;\n  i18n.html(workshop, '<h2 id="mii-workshop-title">Customize your Mii</h2>');\n  identity.after(workshop);\n  const creator = root.querySelector('.mii-creator'), stage = root.querySelector('.mii-stage'), options = root.querySelector('.mii-panel');\n  workshop.append(get('mii-library'), creator);\n  const figure = document.createElement('div'); figure.className = 'mii-figure';\n  stage.prepend(figure); figure.append(get('mii-stage'));\n  const missing = document.createElement('div'); missing.id = 'mii-preview-unavailable';\n  i18n.html(missing, '<strong>3D preview unavailable</strong><p>In the meantime, you can adjust and save the numbered options.</p>');\n  figure.append(missing);\n  const stageHint = document.createElement('p'); stageHint.className = 'mii-stage-hint'; i18n.text(stageHint, 'Drag to rotate · scroll to zoom'); stage.append(stageHint);\n  const groups = document.createElement('nav'); groups.className = 'mii-area-tabs'; groups.setAttribute('aria-label', 'Mii area');\n  i18n.html(groups, '<button type="button" id="mii-area-face">Face</button><button type="button" id="mii-area-body">Body</button>');\n  options.prepend(groups);\n  const help = document.createElement('div'); help.className = 'mii-category-help';\n  i18n.html(help, '<h3 id="mii-category-title"></h3><p id="mii-category-description"></p>');
  get('mii-tabs').after(help);
  const footer = document.createElement('div'); footer.className = 'mii-workshop-footer';
  i18n.html(footer, '<span id="mii-draft-state" role="status"></span><button type="button" id="mii-next-area" class="ghost">Adjust body</button>');\n  footer.append(get('mii-save')); workshop.append(footer);\n  const feedback = get('mii-status'); workshop.after(feedback); feedback.classList.add('mii-workflow-status');\n  const guides = {\n    face: ['Shape and skin', 'Choose the face shape, skin tone and expression details.'],\n    hair: ['Cabelo', 'Choose the hairstyle, color and which way it faces.'],\n    eyes: ['Eyes', 'Choose a style and color. Then adjust size, position and angle.'],\n    brows: ['Eyebrows', 'Combine shape and color for the expression you want.'],\n    nose: ['Nariz', 'Choose the shape and adjust its size and height on the face.'],\n    mouth: ['Mouth', 'Set the shape, color and position to complete the expression.'],\n    beard: ['Beard and mustache', 'Add facial hair and adjust the mustache color and size.'],\n    glasses: ['Glasses', 'Choose the frames, color, size and position.'],\n    mole: ['Pinta', 'Enable or disable the mole and choose its position.'],\n    body: ['Body and favorite color', 'Choose the body type, adjust height and build, and set your favorite color.'],\n  };\n  function choosePart(part) { get('mii-tabs').querySelector(`[data-part="${part}"]`)?.click(); }\n  function showStep(next) {\n    if (next === 'customize' && !state.hasData) return;\n    step = next; render();\n  }\n  function render() {\n    identity.hidden = step !== 'name'; workshop.hidden = step !== 'customize';\n    get('mii-step-name').setAttribute('aria-current', step === 'name' ? 'step' : 'false');\n    get('mii-step-customize').setAttribute('aria-current', step === 'customize' ? 'step' : 'false');\n    get('mii-step-customize').disabled = !state.hasData;\n    saved.hidden = !Array.from(get('mii-saved').options).some(option => option.value);\n    const saving = get('mii-save').disabled;\n    get('mii-saved').disabled = saving || !state.loaded;\n    get('mii-delete').disabled = saving || !state.loaded || !get('mii-saved').value;\n    get('mii-continue').disabled = !state.loaded || saving;\n    i18n.text(get('mii-continue'), state.hasData ? 'Continue customizing' : 'Create and customize');\n    get('mii-new').disabled = saving || !state.loaded;\n    get('mii-import').disabled = saving || !state.loaded;\n    get('mii-export').disabled = saving || !state.hasData || state.dirty;\n    i18n.text(get('mii-workshop-title'), name.value.trim() ? `Personalize ${name.value.trim()}` : 'Customize your Mii');\n    const body = state.tab === 'body';\n    get('mii-area-face').setAttribute('aria-pressed', String(!body)); get('mii-area-body').setAttribute('aria-pressed', String(body));\n    get('mii-tabs').hidden = body;\n    for (const button of get('mii-tabs').children) { button.hidden = button.dataset.part === 'body'; button.tabIndex = button.dataset.part === state.tab ? 0 : -1; }\n    const guide = guides[state.tab] || guides.face;\n    i18n.text(get('mii-category-title'), guide[0]); i18n.text(get('mii-category-description'), guide[1]);\n    i18n.text(get('mii-draft-state'), state.dirty ? 'Unsaved changes.' : '');\n    i18n.text(get('mii-next-area'), body ? 'Review face' : 'Adjust body');\n    missing.hidden = get('mii-stage').dataset.head === 'true';\n  }\n  identity.onsubmit = event => {\n    event.preventDefault();\n    name.setCustomValidity(name.value.trim() ? '' : i18n.t('Enter a name to continue.'));\n    if (!identity.reportValidity()) return;\n    if (state.hasData) showStep('customize'); else get('mii-save').click();\n  };\n  name.addEventListener('input', () => { name.setCustomValidity(''); render(); });\n  get('mii-step-name').onclick = () => { showStep('name'); name.focus(); };\n  get('mii-step-customize').onclick = () => { if (name.value.trim()) showStep('customize'); else { showStep('name'); name.focus(); } };\n  get('mii-area-face').onclick = () => choosePart(lastFace); get('mii-area-body').onclick = () => choosePart('body');\n  get('mii-next-area').onclick = () => choosePart(state.tab === 'body' ? lastFace : 'body');\n  get('mii-tabs').addEventListener('keydown', event => {\n    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;\n    const buttons = [...get('mii-tabs').children].filter(button => !button.hidden), current = buttons.indexOf(event.target);\n    if (current < 0) return;\n    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;\n    event.preventDefault(); buttons[next].click(); buttons[next].focus();\n  });\n  window.addEventListener('miieditorchange', event => {\n    const next = event.detail;\n    if (next.hasData && (!state.hasData || next.profile !== state.profile)) step = 'customize';\n    if (!next.hasData) step = 'name';\n    if (next.tab !== 'body') lastFace = next.tab;\n    state = next; render();\n  });\n  new MutationObserver(render).observe(get('mii-save'), { attributes: true, attributeFilter: ['disabled'] });\n  new MutationObserver(render).observe(get('mii-stage'), { attributes: true, attributeFilter: ['data-head'] });\n  new MutationObserver(render).observe(get('mii-saved'), { childList: true });\n  window.addEventListener('languagechange', render);\n  render();\n})();\n\n/* A single-key save keeps the Play language choice independent of settings drafts. */\n(() => {\n  const card = document.getElementById('play-language-panel');\n  card.classList.add('game-language-bar', 'card');\n  i18n.html(card, '<label for="play-game-language">Game language</label><select id="play-game-language" aria-describedby="play-game-language-status" disabled><option>Loading…</option></select><small id="play-game-language-status" role="status"></small>');
  const select = card.querySelector('select'), status = card.querySelector('small');
  const source = () => document.querySelector('#settings-groups [data-key="language"]');
  let saving = false, message = '', failed = false, signature = '';
  select.onchange = async () => {
    const input = source(), language = select.value;
    if (!input || !settingsLoaded || settingsLocked() || busy) { sync(); return; }
    if (language === settingsBaseline.language) return;
    busy = true; saving = true; settingsSaving = true; message = ''; failed = false;
    updateSettingsLock(); sync();
    try {
      await api('settings', { language });
      input.value = language;
      input.dataset.previous = language;
      settingsBaseline.language = language;
      message = 'Saved · takes effect on the next game launch.';
    } catch (error) {
      message = 'Could not save: ' + error.message; failed = true;
    } finally {
      busy = false; saving = false; settingsSaving = false;
      updateSettingsLock(); sync();
    }
  };
  function sync() {
    const input = source();
    if (input) {
      if (signature !== input.innerHTML) {
        signature = input.innerHTML;
        select.replaceChildren(...[...input.options].map(option => option.cloneNode(true)));
      }
      if (!saving) select.value = input.value;
    }
    select.disabled = !settingsLoaded || settingsLocked();
    const text = saving ? 'Saving language…' : settingsLocked() ? 'Close the game or wait for the current operation to finish before changing this.' : message;
    if (status.textContent !== text) i18n.text(status, text);
    card.classList.toggle('has-error', failed);
    card.setAttribute('aria-busy', String(saving));
  }
  new MutationObserver(sync).observe(document.getElementById('settings-fields'), { attributes: true, attributeFilter: ['disabled'] });
  window.addEventListener('gamesettingsloaded', sync);
  window.addEventListener('languagechange', sync);
  document.addEventListener('click', event => {
    if (saving && event.target.closest('#play-main, #play-offline, #play-online')) {
      event.stopImmediatePropagation(); event.preventDefault(); notice('Wait for the language setting to finish saving.');
    }
  }, true);
  sync();
})();
