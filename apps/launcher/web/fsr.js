/* FSR page: launcher settings, AMD terms and the local/SDK provider install. */
(() => {
  const get = id => document.getElementById(id);
  const section = get('fsr');
  let data = null;
  let loading = null;
  let saving = false;
  let acceptChecked = false;

  const stateLabels = {
    'not-installed': 'Not installed',
    'terms-accepted': 'Terms accepted',
    'sdk-cached': 'SDK cached',
    building: 'Installing',
    ready: 'Ready',
    failed: 'Failed',
  };

  function fsr4Reason(fsr4) {
    const versions = (fsr4.versions || []).join(', ');
    switch (fsr4.reason_code) {
      case 'gpu-missing':
        return i18n.t('Could not identify the Vulkan GPU. FSR 4.1.2 requires AMD RDNA 4; use a manual provider or select FSR 3.1.6.');
      case 'not-rdna4':
        return i18n.t('FSR 4.1.2 requires AMD RDNA 4; AMD\'s signed DLLs expose FSR 3.1.6 on this GPU.')
          + (fsr4.gpu ? ` (${fsr4.gpu})` : '');
      case 'dll-no-412':
        return i18n.t('The installed AMD signed DLLs expose only {0}; FSR 4.1.2 requires AMD RDNA 4.')
          .replace('{0}', versions || '3.1.6');
      default:
        return fsr4.reason || '';
    }
  }

  function text(id, value) {
    const element = get(id);
    if (element && element.textContent !== value) i18n.text(element, value);
  }

  function setValue(element, value) {
    if (element && document.activeElement !== element) element.value = value || '';
  }

  function render() {
    if (!data) return;
    const settings = data.settings || {};
    const windows = data.platform === 'windows';
    const settingsError = data.settings_error || '';
    get('fsr-settings-error').hidden = !settingsError;
    text('fsr-settings-error', settingsError);
    if (!saving) {
      setValue(get('fsr-upscaling'), settings.upscaling);
      setValue(get('fsr-provider'), settings.provider_lib);
      setValue(get('fsr-fg'), settings.frame_generation);
      setValue(get('fsr-dxc'), settings.dxc);
    }

    const off = settings.upscaling === 'off';
    const fsr4 = data.fsr4 || {};
    const fsr4Override = !!settings.provider_lib;
    const fsr4Blocked = !!fsr4.blocked && !fsr4Override;
    const fsr4SelectedBlocked = fsr4Blocked && settings.upscaling === '4.1.2';
    const fsr4Option = get('fsr-upscaling').querySelector('option[value="4.1.2"]');
    fsr4Option.disabled = fsr4Blocked;
    fsr4Option.title = fsr4.blocked ? fsr4Reason(fsr4) : '';
    get('fsr-fsr4-gate').hidden = !fsr4.blocked;
    text('fsr-fsr4-gate', fsr4.blocked
      ? (fsr4Override ? `${fsr4Reason(fsr4)} The manual provider still applies.` : fsr4Reason(fsr4))
      : '');
    const mlfiOption = get('fsr-fg').querySelector('option[value="fsr4"]');
    if (fsr4.blocked) {
      mlfiOption.title = fsr4Reason(fsr4);
      text('fsr-fg-hint', fsr4Reason(fsr4));
    }
    const locked = settingsLocked();
    get('fsr-upscaling').disabled = get('fsr-fg').disabled = get('fsr-dxc').disabled = locked;
    get('fsr-dxc').closest('.fsr-path-row').querySelector('button').disabled = locked;
    get('fsr-provider').disabled = off || saving || locked;
    get('fsr-provider').closest('.fsr-path-row').querySelector('button').disabled = off || saving || locked;
    text('fsr-upscaling-hint', off
      ? 'Upscaling is off and the game uses FSR 1/bilinear as before.'
      : fsr4SelectedBlocked
        ? fsr4Reason(fsr4)
        : windows
          ? 'The launcher points the runtime at AMD\'s signed DLL. Install the components below.'
          : settings.upscaling === '3.1.6'
            ? 'FSR 3.1.6 is built locally from AMD\'s MIT source and runs natively; no binary is bundled in the launcher. The provider is installed below.'
            : 'FSR 4.1.2 is built locally from the project\'s GPL-3.0 port and AMD\'s MIT SDK; the legacy ABI is enabled automatically and nothing is bundled in the launcher. The provider, assets and licences are installed below.');

    text('fsr-install-title', windows ? 'AMD FidelityFX components (signed DLLs)' : 'AMD FidelityFX components (local provider)');
    text('fsr-install-intro', windows
      ? 'The launcher downloads only the official signed SDK v2.4.0 DLLs (pinned source), verifies their size and SHA-256, and stores them on this computer. Nothing from AMD is distributed with the launcher and no compilation happens on Windows.'
      : 'The launcher downloads only the official SDK v2.4.0 source (pinned source), verifies its size and SHA-256, and builds the providers locally with tools/build_fg_provider.py, tools/build_upscaler_provider.py and tools/build_fsr4_provider.py. No AMD binary or SPIR-V is distributed with the launcher.');
    text('fsr-install', data.state === 'ready' ? 'Update components' : windows ? 'Download signed DLLs' : 'Download and build');

    const state = data.state || 'not-installed';
    text('fsr-state', stateLabels[state] || state);
    text('fsr-install-state', stateLabels[state] || state);
    get('fsr-state').dataset.state = state;
    get('fsr-install-state').dataset.state = state;
    text('fsr-install-detail', data.detail || '');
    get('fsr-install-detail').classList.toggle('error', state === 'failed');

    const progress = data.progress || { percent: 0, detail: '' };
    const showProgress = state === 'building' || (state === 'failed' && progress.percent > 0);
    get('fsr-progress').hidden = !showProgress;
    if (showProgress) {
      get('fsr-progress-bar').style.width = `${Math.max(0, Math.min(100, progress.percent || 0))}%`;
      get('fsr-progress-pct').textContent = `${progress.percent || 0}%`;
      text('fsr-progress-text', progress.detail || 'Installing…');
    }

    const license = data.license || {};
    const accepted = !!license.accepted;
    get('fsr-license-accept').checked = accepted || acceptChecked;
    get('fsr-license-accept').disabled = accepted;
    get('fsr-license-save').hidden = accepted;
    get('fsr-license-save').disabled = accepted || !get('fsr-license-accept').checked || !license.verified;
    get('fsr-install').hidden = !accepted;
    get('fsr-install').disabled = !accepted || state === 'building' || saving || fsr4SelectedBlocked
      || (!windows && off && settings.frame_generation !== 'fsr3');
    get('fsr-cancel').hidden = state !== 'building';
    const licenseButton = get('fsr-license-load');
    licenseButton.classList.toggle('ghost', accepted);
    licenseButton.classList.toggle('primary', !accepted);
    text('fsr-license-load', !get('fsr-license-box').hidden ? 'Hide license'
      : accepted ? 'View AMD license' : 'Read and accept AMD terms');
    text('fsr-license-source', license.verified
      ? `Official text from docs/license.md (tag v2.4.0), ${license.bytes} bytes, SHA-256 ${license.sha256.slice(0, 16)}…`
      : 'Official text from docs/license.md, tag v2.4.0, verified by size and SHA-256.');

    const dxcNeeded = !windows && (settings.upscaling === '3.1.6' || settings.frame_generation === 'fsr3');
    get('fsr-dxc-block').hidden = !dxcNeeded;
    const dxc = data.dxc || {};
    const pinned = dxc.pinned || {};
    text('fsr-dxc-source', 'DXC: DirectXShaderCompiler (LLVM/Apache-2.0 with LLVM exceptions), downloaded from Microsoft\'s official release, outside the FSR folder. It is not an AMD/FSR artifact and the launcher does not bundle it.');
    if (windows || !dxcNeeded) text('fsr-dxc-detail', '');
    else if (dxc.found && dxc.source === 'archive')
      text('fsr-dxc-detail', `DXC ${dxc.version} is cached at ${dxc.path}; verified by size and SHA-256.`);
    else if (dxc.found)
      text('fsr-dxc-detail', `DXC found at ${dxc.path}.`);
    else if (dxc.source === 'configured-missing')
      text('fsr-dxc-detail', `The configured DXC path does not exist: ${dxc.path}. Correct the path or leave it blank to download the official version.`);
    else
      text('fsr-dxc-detail', `No DXC is configured: the installer downloads DirectXShaderCompiler ${dxc.version} from Microsoft's official release (${pinned.bytes || 0} bytes) and verifies SHA-256 ${String(pinned.sha256 || '').slice(0, 16)}…`);

    const versions = [];
    if (data.upscaler?.version) versions.push(`Upscaling: FSR ${data.upscaler.version}`);
    else if (data.upscaler?.present) versions.push('Upscaling: DLL installed, version not reported');
    if (data.framegeneration?.version) versions.push(`Frame generation: FSR ${data.framegeneration.version}`);
    else if (data.framegeneration?.present) versions.push('Frame generation: component installed, version not reported');
    text('fsr-versions', versions.join(' · '));

    const fg = settings.frame_generation;
    text('fsr-fg-state', fg === 'fsr3'
      ? data.framegeneration?.present
        // (#273) The runtime keeps the FSR upscaler off while frame generation runs (fsr.cpp).
        ? settings.upscaling !== 'off'
          ? 'FSR 3 frame generation is ready for the game. While it is on, the game uses the native image and FSR upscaling stays off.'
          : 'FSR 3 frame generation is ready for the game.'
        : 'The frame-generation provider is not installed yet.'
      : 'No intermediate frames are generated.');
    get('fsr-fg-state').classList.toggle('error', fg === 'fsr3' && !data.framegeneration?.present);
  }

  async function load(fresh = false) {
    if (fresh && loading) await loading.catch(() => {});
    if (!loading) {
      loading = api('fsr').then(result => {
        data = result;
        render();
      }).finally(() => { loading = null; });
    }
    return loading;
  }

  let pendingSave = Promise.resolve();
  function save(message) {
    if (settingsLocked()) {
      render();
      return Promise.reject(Error(i18n.t('Close the game or wait for the current operation.')));
    }
    const snapshot = {
      upscaling: get('fsr-upscaling').value,
      provider_lib: get('fsr-provider').value.trim(),
      frame_generation: get('fsr-fg').value,
      dxc: get('fsr-dxc').value.trim(),
    };
    saving = true;
    render();
    const operation = pendingSave.catch(() => {}).then(async () => {
      try {
        await api('fsr/settings', snapshot);
        await load(true);
        return { message };
      } catch (error) {
        await load(true).catch(() => {});
        throw error;
      } finally {
        if (pendingSave === operation) {
          saving = false;
          render();
        }
      }
    });
    pendingSave = operation;
    return operation;
  }

  function afterBrowse(id) {
    return save(id === 'fsr-dxc' ? 'DXC compiler saved.' : 'FSR provider saved.');
  }

  function saveControl(message) {
    save(message).then(result => notice(result.message), error => notice(error.message, true));
  }

  get('fsr-upscaling').onchange = () => saveControl('Upscaling preference saved. It applies when the game starts.');
  get('fsr-fg').onchange = () => saveControl('Frame-generation preference saved. It applies when the game starts.');
  get('fsr-provider').onchange = () => saveControl('FSR provider saved.');
  get('fsr-dxc').onchange = () => saveControl('DXC compiler saved.');

  get('fsr-license-load').onclick = async () => {
    const button = get('fsr-license-load');
    const box = get('fsr-license-box');
    if (!box.hidden) {
      box.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      render();
      return;
    }
    button.disabled = true;
    try {
      const result = await api('fsr/license', {});
      get('fsr-license-text').textContent = result.text;
      box.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      get('fsr-license-text').focus();
      await load(true);
    } catch (error) {
      notice(error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  get('fsr-license-accept').onchange = () => {
    acceptChecked = get('fsr-license-accept').checked;
    get('fsr-license-save').disabled = !acceptChecked || !data?.license?.verified;
  };
  get('fsr-license-save').onclick = async () => {
    if (!get('fsr-license-accept').checked) return;
    get('fsr-license-save').disabled = true;
    try {
      await api('fsr/accept', {});
      await load(true);
      notice('AMD terms accepted. The download only starts when you ask.');
    } catch (error) {
      notice(error.message, true);
      get('fsr-license-save').disabled = false;
    }
  };
  get('fsr-install').onclick = async () => {
    get('fsr-install').disabled = true;
    try {
      data = await api('fsr/install', {});
      render();
      notice('FSR installation started.');
    } catch (error) {
      notice(error.message, true);
      await load().catch(() => {});
    }
  };
  get('fsr-cancel').onclick = async () => {
    get('fsr-cancel').disabled = true;
    try {
      await api('fsr/cancel', {});
      notice('FSR installation cancelled.');
      await load();
    } catch (error) {
      notice(error.message, true);
    } finally {
      get('fsr-cancel').disabled = false;
    }
  };

  async function refreshLog() {
    const log = get('fsr-log');
    if (log.hidden) return;
    try {
      const result = await api('fsr/log');
      log.textContent = result.text || 'No output recorded.';
      log.scrollTop = log.scrollHeight;
    } catch { /* the log is diagnostic only */ }
  }

  window.addEventListener('launchertabchange', event => {
    if (event.detail === 'fsr') load().catch(error => notice(error.message, true));
  });
  window.addEventListener('languagechange', () => { render(); refreshLog(); });
  new MutationObserver(render).observe(get('settings-fields'), { attributes: true, attributeFilter: ['disabled'] });
  document.querySelector('[data-log="fsr-log"]').addEventListener('click', refreshLog);
  window.mk8Fsr = { load, afterBrowse };

  if (!section.hidden) load().catch(error => notice(error.message, true));
  setInterval(() => {
    if (section.hidden) return;
    load().catch(() => {});
    refreshLog();
  }, 2000);
})();
