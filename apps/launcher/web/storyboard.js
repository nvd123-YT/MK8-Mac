/* Installation storyboard: browser-only state, no API calls or real file operations. */
(() => {
  const install = document.getElementById('install');
  install.classList.add('install-storyboard');
  const root = document.createElement('div');
  root.id = 'install-flow';
  root.innerHTML = `
    <div class="flow-lab">
      <div><span class="flow-demo-badge">Flow simulation</span><p>Try the steps using sample files. Nothing will be installed or rebuilt.</p></div>
      <label>Scenario<select id="flow-scenario"><option value="new">New installation</option><option value="reuse">Tools já instaladas</option><option value="rebuild">Game ready / rebuild</option><option value="update">Update available</option></select></label>
      <button id="flow-reset" class="ghost">Reset preview</button>
    </div>
    <div class="flow-shell">
      <nav class="flow-steps" aria-label="Installation steps">
        <button id="flow-step-0" data-flow-step="0"><b>1</b><span>Tools<small></small></span><i aria-hidden="true"></i></button>
        <button id="flow-step-1" data-flow-step="1"><b>2</b><span>Game files<small></small></span><i aria-hidden="true"></i></button>
        <button id="flow-step-2" data-flow-step="2"><b>3</b><span>Build the game<small></small></span><i aria-hidden="true"></i></button>
        <button id="flow-step-3" data-flow-step="3"><b>4</b><span>Additional content<small></small></span><i aria-hidden="true"></i></button>
      </nav>
      <div class="flow-window"><div class="flow-track">
        <section id="flow-panel-0" class="flow-page" aria-labelledby="flow-heading-0"></section>
        <section id="flow-panel-1" class="flow-page" aria-labelledby="flow-heading-1"></section>
        <section id="flow-panel-2" class="flow-page" aria-labelledby="flow-heading-2"></section>
        <section id="flow-panel-3" class="flow-page" aria-labelledby="flow-heading-3"></section>
      </div></div>
      <div class="flow-footer"><button id="flow-back" class="ghost">← Anterior</button><p id="flow-guidance" role="status"></p><button id="flow-next" class="primary">Continuar →</button></div>
    </div>
    <div class="flow-debug-actions"><span id="flow-position" aria-live="polite"></span><button id="flow-fail" class="link" disabled>Yesular falha na operação</button></div>`;
  install.append(root);
  const byId = id => document.getElementById(id);
  let state, timer = null, gesture = null;
  const names = ['Tools', 'Game files', 'Build the game', 'Additional content'];
  const filesReady = () => state.folder || (state.files.base && state.files.update && state.files.keys);
  const operating = () => state.tools === 'running' || state.build === 'running' || !!state.addonBusy;
  const allowed = () => [true, state.tools === 'ready', state.tools === 'ready' && filesReady(), state.build === 'ready'];
  const button = (id, text, disabled = false, kind = 'ghost') => `<button type="button" id="${id}" class="${kind}" ${disabled ? 'disabled' : ''}>${text}</button>`;
  const heading = (index, title, text) => `<header class="flow-page-head"><div><span class="flow-eyebrow">Etapa ${index + 1} de 4</span><h2 id="flow-heading-${index}" tabindex="-1">${title}</h2><p>${text}</p></div></header>`;
  const message = (kind, text) => `<p class="flow-message ${kind}" role="status">${text}</p>`;
  const meter = (percent, label) => `<div class="flow-progress"><div><span>${label}</span><b>${percent}%</b></div><progress max="100" value="${percent}" aria-label="${label}"></progress></div>`;

  function reset(scenario = 'new') {
    clearInterval(timer);
    const existing = ['rebuild', 'update'].includes(scenario);
    state = { step: existing ? 2 : 0, tools: existing ? 'ready' : 'missing', reused: scenario !== 'new',
      toolsPercent: 0, files: { base: existing, update: existing, keys: existing, dlc: false }, automaticKeys: true,
      folder: false, build: scenario === 'rebuild' ? 'ready' : 'idle', buildPercent: 0, hasBuild: existing,
      stale: scenario === 'update', toolLog: false, buildLog: false, addon: 'dlc', addonBusy: null,
      dlc: { selected: false, installed: false, enabled: false }, ctgp: { selected: false, installed: false, enabled: false },
      layout: 'added', finished: false, error: '' };
    byId('flow-scenario').value = scenario;
    render();
  }

  function toolsPage() {
    const ready = state.tools === 'ready', running = state.tools === 'running';
    return heading(0, 'Prepare your starting point', 'The environment is checked before game files are made available.') + `
      <div class="flow-tools-layout"><div>
        <div class="flow-tool-list">
          ${[['Python local', 'An isolated environment for preparing files.'], ['Compilador', 'Translates the game to run on this PC.'], ['Graphics and audio libraries', 'Dependencies used by the game.']].map(([title, description], i) => {
            const done = ready || state.toolsPercent >= (i + 1) * 33;
            return `<div><span class="flow-tool-mark ${done ? 'ready' : ''}" aria-hidden="true">${done ? '✓' : '·'}</span><span><strong>${title}</strong><small>${description}</small></span><em>${done ? 'Verificado' : running ? 'Verificando' : 'Pending'}</em></div>`;
          }).join('')}
        </div>
        ${ready ? message('success', state.reused ? 'Tools existentes verificadas e reaproveitadas.' : 'Tools instaladas e verificadas. Podemos continuar.') : ''}
        ${state.tools === 'failed' ? message('failure', 'Verification did not finish. Try again; any files already downloaded will be reused.') : ''}
        ${running ? meter(state.toolsPercent, state.reused ? 'Verifying existing installation' : 'Preparing as ferramentas') : ''}
        <div class="row">${!ready ? button('flow-tools-start', running ? 'Preparing…' : state.tools === 'failed' ? 'Tentar novamente' : state.reused ? 'Verificar e reutilizar' : 'Instalar ferramentas', running, 'primary') : ''}
        ${running ? button('flow-tools-cancel', 'Cancelar') : ''}${button('flow-tools-log', state.toolLog ? 'Hide log' : 'View log')}</div>
        ${state.toolLog ? `<pre class="flow-log">[SIMULATION] ${ready ? 'Environment verified.' : running ? 'Checking downloads and dependencies…' : 'Waiting preparação.'}\nNo files were downloaded or run in this preview.</pre>` : ''}
      </div><aside class="flow-aside"><span class="flow-aside-symbol" aria-hidden="true">↻</span><h3>Installed before?</h3><p>Reuse the tools already available on your computer. The check confirms what is ready and prepares only what is missing.</p>
        <label class="flow-check"><input id="flow-reuse" type="checkbox" ${state.reused ? 'checked' : ''} ${running || ready ? 'disabled' : ''}>Use existing installation (example)</label>
        <p class="hint">The next step remains locked until verification is complete.</p></aside></div>`;
  }

  function filesPage() {
    const locked = operating();
    const rows = [
      ['base', 'Base game', ' .nsp or .nsz file', 'Mario Kart 8 Deluxe.nsp'],
      ['update', '4.0.1 update', 'Version required for this build', '4.0.1 update.nsp'],
      ['dlc', 'Optional DLC', 'Booster Course Pass — pode adicionar depois', 'Booster Course Pass.nsp'],
      ['keys', 'prod.keys', 'Keys from your own console', state.automaticKeys ? 'Detected next to the base game' : 'prod.keys'],
    ];
    return heading(1, 'Traga seus arquivos do jogo', 'Select the base game and update. DLC is optional.') + `
      <div class="flow-file-list">${rows.map(([key, title, hint, value]) => `<div class="flow-file-row ${state.files[key] ? 'ready' : ''}">
        <span class="flow-file-mark" aria-hidden="true">${state.files[key] ? '✓' : key === 'dlc' ? '+' : '·'}</span>
        <div><strong>${title}</strong><small>${hint}</small></div>
        <span class="flow-file-name">${state.files[key] ? value : key === 'keys' && state.automaticKeys ? 'Automatically detect when selecting the game' : 'No file selected'}</span>
        ${button(`flow-pick-${key}`, state.files[key] ? 'Remover' : 'Selecionar exemplo', locked || state.folder)}
      </div>`).join('')}</div>
      <div class="flow-file-bottom"><label class="flow-check"><input id="flow-auto-keys" type="checkbox" ${state.automaticKeys ? 'checked' : ''} ${locked || state.folder ? 'disabled' : ''}>Localizar prod.keys automaticamente</label>
      ${button('flow-folder', state.folder ? 'Back aos arquivos NSP / NSZ' : 'Use an extracted game folder (example)', locked)}</div>
      ${state.folder ? message('success', 'Extracted 4.0.1 folder verified. The game is ready to build.') : filesReady() ? message('success', 'Base game, atualização e chaves disponíveis. A DLC não é obrigatória.') : message('neutral', 'A build será liberada quando o jogo base, a atualização e prod.keys estiverem disponíveis.')}
      <p class="hint">The DLC selected here will be imported after the build. Leave blank to keep an existing DLC installation.</p>`;
  }

  function buildPhase() {
    const p = state.buildPercent;
    if (p < 15) return 'Checking files and dependencies';
    if (p < 35) return state.hasBuild ? 'Reusing prepared files' : 'Extracting the game and update';
    if (p < 55) return 'Translating the executable';
    if (p < 92) return 'Compilando para este computador';
    return state.files.dlc ? 'Finishing the build and importing DLC' : 'Finishing setup';
  }

  function buildPage() {
    const running = state.build === 'running', ready = state.build === 'ready';
    const title = state.stale ? 'Update your build' : state.hasBuild ? 'Your game, ready for the next race' : 'Now prepare the game for this PC';
    return heading(2, title, state.hasBuild ? 'Rebuilding reuses what is already prepared and applies launcher changes.' : 'The first setup takes longer. Later builds reuse completed work.') + `
      <div class="flow-build-layout"><div>
        <div class="flow-build-summary"><span>Tools<strong>${state.reused ? 'Reused' : 'Verified'}</strong></span><span>Game<strong>MK8 · 4.0.1</strong></span><span>Optional DLC<strong>${state.files.dlc ? 'Selected' : state.dlc.installed ? 'Kept' : 'No selecionada'}</strong></span></div>
        ${state.stale && !running ? message('neutral', 'There are launcher changes to apply to the game. Rebuild to update.') : ''}
        ${ready ? message('success', 'Build complete. You can continue to add-on content.') : ''}
        ${running ? meter(state.buildPercent, buildPhase()) : ''}
        ${state.build === 'failed' ? message('failure', 'The build was interrupted by a simulated failure. Prepared files were kept. Try again to resume.') : ''}
        ${state.build === 'cancelled' ? message('neutral', 'Build cancelled. Your files are saved for the next attempt.') : ''}
        <div class="row">${running ? button('flow-build-cancel', 'Cancel build') : button('flow-build-start', ['failed', 'cancelled'].includes(state.build) ? 'Resume build' : state.stale ? 'Update build' : state.hasBuild ? 'Rebuild game' : 'Start build', false, 'primary')}
        ${button('flow-build-log', state.buildLog ? 'Hide log' : 'View log')}</div>
        ${state.buildLog ? `<pre class="flow-log">[SIMULATION] ${running ? buildPhase() : ready ? 'Setup complete.' : state.build === 'failed' ? 'Simulated failure. The operation can be resumed.' : 'Waiting início.'}\nProgresso: ${state.buildPercent}%\nThe prototype does not run a compiler.</pre>` : ''}
        <p class="hint">Progress is accelerated in this preview. A real build can take 15–40 minutes.</p>
      </div><aside class="flow-aside"><span class="flow-aside-symbol" aria-hidden="true">✓</span><h3>Your progress stays with you</h3><p>Rebuilding updates the game. Your saves, profiles, and Miis are preserved.</p><p class="hint">The next step is optional: add tracks now or return later.</p></aside></div>`;
  }

  function addonsPage() {
    const key = state.addon, item = state[key], working = !!state.addonBusy;
    const dlc = key === 'dlc';
    return heading(3, 'More tracks, whenever you want', 'DLC and CTGP Deluxe are optional. You can finish now and return later.') + `
      ${state.finished ? message('success', 'Preview complete. In a real installation, you would continue to choose your Mii and play.') : ''}
      <div class="flow-addon-tabs" role="tablist" aria-label="Additional content">
        <button id="flow-addon-dlc" role="tab" aria-selected="${dlc}" aria-controls="flow-addon-content">Booster Course Pass<span>${state.dlc.installed ? state.dlc.enabled ? 'Ativado' : 'Disabled' : 'Opcional'}</span></button>
        <button id="flow-addon-ctgp" role="tab" aria-selected="${!dlc}" aria-controls="flow-addon-content">CTGP Deluxe<span>${state.ctgp.installed ? state.ctgp.enabled ? 'Ativado' : 'Disabled' : 'Opcional'}</span></button>
      </div>
      <div id="flow-addon-content" role="tabpanel" aria-labelledby="flow-addon-${key}">
        <p class="flow-addon-description">${dlc ? 'Adicione o Booster Course Pass a partir do NSP do seu console. No precisa recompilar o jogo.' : 'Import your copy of the pack and choose where to put the tracks. The original tracks remain in place when using new cups.'}</p>
        ${item.installed ? `<label class="flow-check flow-enable"><input id="flow-addon-enable" type="checkbox" ${item.enabled ? 'checked' : ''} ${working ? 'disabled' : ''}>Ativar ${dlc ? 'Booster Course Pass' : 'CTGP Deluxe'}</label>` : ''}
        <div class="flow-addon-source"><div><strong>${dlc ? 'DLC NSP' : 'CTGP Deluxe folder'}</strong><small>${item.selected ? dlc ? 'Booster Course Pass.nsp' : 'CTGP Deluxe / atmosphere' : item.installed ? 'Content imported and available on this computer' : 'No file selected'}</small></div>${button('flow-addon-pick', item.selected ? 'Remover seleção' : 'Selecionar exemplo', working)}</div>
        ${!dlc ? `<label class="flow-layout-label">Where to place tracks<select id="flow-ctgp-layout" ${working ? 'disabled' : ''}>${[['added','In 16 new cups, keeping the original cups'],['base','Replace the base-game cups'],['dlc','Replace the DLC cups'],['dlc-late','Replace the DLC cups, copas 5–16 do CTGP']].map(([value, label]) => `<option value="${value}" ${state.layout === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}
        ${!dlc && state.layout.startsWith('dlc') && !state.dlc.enabled ? message('neutral', 'To see these cups in the game, also import and enable the Booster Course Pass.') : ''}
        <div class="row">${button('flow-addon-import', working ? 'Importing…' : item.installed ? 'Importar novamente' : dlc ? 'Import DLC' : 'Importar CTGP', working || !item.selected, 'primary')}</div>
        ${state.error ? message('failure', state.error) : ''}
        <p class="hint">${dlc ? 'Disabling keeps installed files and saves. Nas salas Steam, todos precisam usar o mesmo estado de DLC.' : 'CTGP uses separate saves, initially copied from yours. Disabling it returns to the original game. Everyone in a Steam room must use the same pack.'}</p>
      </div>`;
  }

  function render() {
    const focusId = root.contains(document.activeElement) ? document.activeElement.id : null;
    const access = allowed();
    if (!access[state.step]) state.step = access[1] ? 1 : 0;
    const completed = [state.tools === 'ready', filesReady(), state.build === 'ready', state.finished];
    [toolsPage, filesPage, buildPage, addonsPage].forEach((template, index) => {
      const page = byId(`flow-panel-${index}`), scroll = page.scrollTop;
      page.innerHTML = template();
      page.inert = index !== state.step;
      page.setAttribute('aria-hidden', String(index !== state.step));
      page.scrollTop = scroll;
      const step = byId(`flow-step-${index}`);
      step.disabled = !access[index];
      step.setAttribute('aria-current', index === state.step ? 'step' : 'false');
      step.classList.toggle('completed', completed[index]);
      step.querySelector('b').textContent = completed[index] ? '✓' : index + 1;
      step.querySelector('small').textContent = !access[index] ? 'Unavailable' : completed[index] ? 'Completed' : index === state.step ? 'Current step' : index === 3 ? 'Optional' : 'Available';
      step.querySelector('i').textContent = !access[index] ? '−' : '';
    });
    root.querySelector('.flow-track').style.transform = `translateX(-${state.step * 100}%)`;
    byId('flow-back').disabled = state.step === 0;
    byId('flow-next').disabled = state.step < 3 ? !access[state.step + 1] : operating();
    byId('flow-next').textContent = ['Continue to files →', 'Continue to build →', 'Additional content →', state.finished ? 'Recomeçar prévia' : 'Finish'][state.step];
    byId('flow-guidance').textContent = state.step === 0 ? state.tools === 'ready' ? 'All set. Avance quando quiser.' : 'Complete tool setup to continue.'
      : state.step === 1 ? filesReady() ? 'Files are ready. DLC is optional.' : 'Select the game, update, and keys.'
      : state.step === 2 ? state.build === 'ready' ? 'Build is ready. The next step is optional.' : 'Finish the build to unlock additional content.'
      : state.finished ? 'You can revisit any step.' : 'You can finish without installing add-on content.';
    byId('flow-fail').disabled = !operating();
    byId('flow-position').textContent = `Etapa ${state.step + 1} de 4 · ${names[state.step]}`;
    if (focusId && byId(focusId) && !byId(focusId).disabled && !byId(focusId).closest('[inert]')) byId(focusId).focus({ preventScroll: true });
  }

  function go(index) {
    if (index < 0 || index > 3 || !allowed()[index]) return;
    state.step = index;
    render();
    byId(`flow-heading-${index}`).focus({ preventScroll: true });
    const nav = root.querySelector('.flow-steps'), step = byId(`flow-step-${index}`);
    nav.scrollTo({ left: nav.scrollLeft + step.getBoundingClientRect().left - nav.getBoundingClientRect().left - 20 });
  }
  function invalidateBuild() { state.build = 'idle'; state.buildPercent = 0; state.finished = false; }
  function startTools() {
    if (operating() || state.tools === 'ready') return;
    state.tools = 'running';
    render();
    timer = setInterval(() => {
      state.toolsPercent = Math.min(100, state.toolsPercent + (state.reused ? 25 : 12));
      if (state.toolsPercent === 100) { clearInterval(timer); state.tools = 'ready'; }
      render();
    }, 500);
  }
  function startBuild() {
    if (operating() || !allowed()[2]) return;
    if (!['cancelled', 'failed'].includes(state.build)) state.buildPercent = 0;
    state.build = 'running'; state.finished = false;
    render();
    timer = setInterval(() => {
      state.buildPercent = Math.min(100, state.buildPercent + 8);
      if (state.buildPercent === 100) {
        clearInterval(timer); state.build = 'ready'; state.hasBuild = true; state.stale = false;
        if (state.files.dlc) state.dlc = { selected: false, installed: true, enabled: true };
      }
      render();
    }, 650);
  }
  function fail() {
    clearInterval(timer);
    if (state.tools === 'running') state.tools = 'failed';
    else if (state.build === 'running') state.build = 'failed';
    else if (state.addonBusy) { state.addonBusy = null; state.error = 'Import was interrupted by a simulated failure. Your selection was kept so you can try again.'; }
    render();
  }
  root.addEventListener('click', event => {
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    const id = target.id;
    if (target.dataset.flowStep !== undefined) return go(Number(target.dataset.flowStep));
    if (id === 'flow-back') return go(state.step - 1);
    if (id === 'flow-next') {
      if (state.step < 3) return go(state.step + 1);
      if (state.finished) return reset();
      state.finished = true; return render();
    }
    if (id === 'flow-reset') return reset(byId('flow-scenario').value);
    if (id === 'flow-fail') return fail();
    if (id === 'flow-tools-start') return startTools();
    if (id === 'flow-tools-cancel') { clearInterval(timer); state.tools = 'missing'; render(); return; }
    if (id === 'flow-tools-log') { state.toolLog = !state.toolLog; render(); return; }
    if (id === 'flow-build-start') return startBuild();
    if (id === 'flow-build-cancel') { clearInterval(timer); state.build = 'cancelled'; render(); return; }
    if (id === 'flow-build-log') { state.buildLog = !state.buildLog; render(); return; }
    if (id.startsWith('flow-pick-') && !operating()) {
      const key = id.slice('flow-pick-'.length);
      state.files[key] = !state.files[key];
      if (key === 'base' && state.automaticKeys) state.files.keys = state.files.base;
      if (key === 'keys') state.automaticKeys = false;
      invalidateBuild(); render(); return;
    }
    if (id === 'flow-folder' && !operating()) { state.folder = !state.folder; invalidateBuild(); render(); return; }
    if (id.startsWith('flow-addon-') && ['flow-addon-dlc', 'flow-addon-ctgp'].includes(id)) {
      state.addon = id.endsWith('ctgp') ? 'ctgp' : 'dlc'; state.error = ''; render(); return;
    }
    if (id === 'flow-addon-pick' && !operating()) { state[state.addon].selected = !state[state.addon].selected; state.error = ''; render(); return; }
    if (id === 'flow-addon-import' && !operating() && allowed()[3] && state[state.addon].selected) {
      const addon = state.addon;
      state.addonBusy = addon; state.error = ''; render();
      timer = setInterval(() => {
        clearInterval(timer); state[addon] = { installed: true, enabled: true, selected: false }; state.addonBusy = null; render();
      }, 1600);
    }
  });
  root.addEventListener('change', event => {
    const input = event.target;
    if (input.id === 'flow-scenario') return reset(input.value);
    if (operating()) return;
    if (input.id === 'flow-reuse') { state.reused = input.checked; state.toolsPercent = 0; }
    if (input.id === 'flow-auto-keys') { state.automaticKeys = input.checked; state.files.keys = input.checked && state.files.base; invalidateBuild(); }
    if (input.id === 'flow-addon-enable') state[state.addon].enabled = input.checked;
    if (input.id === 'flow-ctgp-layout') { state.layout = input.value; state.ctgp.selected ||= state.ctgp.installed; }
    render();
  });
  root.querySelector('.flow-steps').addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault(); go(state.step + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  const viewport = root.querySelector('.flow-window');
  viewport.addEventListener('pointerdown', event => {
    gesture = null;
    if (event.target.closest('button, input, select, label, pre')) return;
    gesture = { x: event.clientX, y: event.clientY };
  });
  viewport.addEventListener('pointerup', event => {
    if (gesture && Math.abs(event.clientX - gesture.x) > 70 && Math.abs(event.clientY - gesture.y) < 40)
      go(state.step + (event.clientX < gesture.x ? 1 : -1));
    gesture = null;
  });
  viewport.addEventListener('pointercancel', () => { gesture = null; });
  let lastWheel = 0;
  viewport.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) < 40 || Math.abs(event.deltaY) > Math.abs(event.deltaX)
      || event.target.closest('input, select, pre')) return;
    event.preventDefault();
    if (Date.now() - lastWheel > 500) {
      lastWheel = Date.now(); go(state.step + (event.deltaX > 0 ? 1 : -1));
    }
  }, { passive: false });
  reset();
})();
