# Publicar uma versão

[English](../en/RELEASING.md) · **Português**

Este é o fluxo para o mantenedor e para agentes de IA que preparam uma release. Os testadores recebem o `setup.exe` pelos Releases do GitHub e se atualizam pelo próprio Launcher (**Suporte → Atualizar agora**).

O atualizador consulta a API pública do GitHub sem autenticação. O repositório e os anexos precisam estar públicos; enquanto estiverem privados, a consulta falha. A versão 0.1.6 foi empacotada com `MK8_UPDATE_REPO=Vnnc1/MK8-online`: mudar a visibilidade desse mesmo repositório para público não exige recompilar nem configurar o PC do jogador. Não embuta tokens no launcher.

Para as versões seguintes, aumente a versão compilada e publique a tag correspondente com `MK8-online-<versão>-setup.exe`, o ZIP portátil do Windows, AppImage e tar.gz Linux e `MK8-online-<versão>-macos-arm64.dmg`, cada um acompanhado do seu `.sha256`. O SHA-256 deve ser calculado **depois** de qualquer mudança ou assinatura do executável. Anexe também os fontes/scripts FFmpeg exigidos abaixo. Drafts não são oferecidos; pré-releases publicadas são. A atualização é acionada pelo jogador, sem instalação automática ao abrir o launcher.

## Versões

O projeto usa `MAJOR.MINOR.PATCH`, com sufixo quando a publicação for uma pré-release (por exemplo `0.3.0-alpha.1`). A 0.5.0 usa a tag sem sufixo `v0.5.0` e é uma release pública experimental. O workflow mantém a exceção histórica para a tag `v0.3.0`. Para a v1.0, os metadados Cargo/Tauri e os nomes dos pacotes usam o SemVer obrigatório de três partes `1.0.0`, enquanto a tag pública do GitHub é exatamente `v1.0`; os três empacotadores aceitam esse alias e o launcher trata a tag como equivalente a `1.0.0`. O estado de teste público e as limitações de qualificação do macOS permanecem explícitos no título e nas notas. A versão fica em `Cargo.toml` (`[workspace.package]`) e em `apps/launcher/tauri.conf.json`; `scripts/release.py` mantém as duas iguais. O Launcher só oferece atualização quando a tag do Release é **maior** que a versão compilada.

## Pelo GitHub Actions (recomendado)

```powershell
python scripts/release.py --bump 1.0.0   # Cargo/Tauri/Cargo.lock usam SemVer 1.0.0
git commit -am "Preparar release v1.0"
git tag v1.0
git push origin master v1.0
```

A tag dispara `.github/workflows/release.yml`. O Windows compila o FFmpeg em um runner Linux, monta o instalador e o ZIP no Windows e abre a edição portátil para verificar a chave do runtime extraído. O job Linux compila o AppImage e o tar.gz e exercita o importador. O job macOS roda em um runner Apple Silicon `macos-15`, compila o launcher `arm64-apple-darwin`, monta o app e o DMG e verifica arquitetura, conteúdo e SHA-256; a jogabilidade ainda precisa de validação em um Mac físico. A publicação depende das três plataformas e verifica os arquivos SHA-256. Uma tag com sufixo ou a tag histórica `v0.3.0` é publicada como pré-release.

O código Linux desta versão está fixado por SHA no submódulo `platforms/linux`. Use `git submodule update --init platforms/linux` para compilar o porte localmente. Ao preparar uma nova versão, atualize o workspace na linha Linux, publique a revisão no mesmo repositório e registre o novo commit do submódulo na branch principal. O empacotador confere a versão com a tag. [Fonte Linux 0.5.0](https://github.com/Vnnc1/MK8-online/tree/edfc423697977594b49db64b67c433c73086664f)

Revise `docs/releases/<versão>.md`: a primeira linha define o título e o restante compõe as notas, junto do SHA-256 e dos avisos gerados. Ao pedir para uma IA preparar a release, peça que ela atualize `docs/{en,pt-BR}/STATUS.md` e `ROADMAP.md` com a evidência nova (detalhes datados em `docs/{en,pt-BR}/log/`), rode a verificação do README e só então crie a tag.

## Localmente

Requisitos Windows: Rust, Python 3.12, PowerShell 7 e .NET 10 x64 (extrator de pacotes), além das ferramentas nativas em `scripts/setup-native.py` e `scripts/setup-runtime-deps.py`. Para compilar no Mac, use macOS em Apple Silicon com o Xcode Command Line Tools da Apple. Não é necessário Homebrew, acesso de administrador nem o Xcode completo; `scripts/setup-macos.py` baixa uma toolchain privada e fixada com Python 3.12, .NET 10, Vulkan, SDL3, FFmpeg e shaderc. Para o runtime Windows, o empacotamento compila o runtime do jogo (`scripts/prebuild-host.py`, ~1 min) e o leva pronto em `prebuilt/host`, com a chave das entradas; a build do jogador o usa só se a chave dele for idêntica. O FFmpeg mínimo (`scripts/build-ffmpeg.py`) é compilado no WSL (Ubuntu com `make`, `gcc` e `curl`; ~6 min na primeira vez, depois reaproveitado enquanto o script não mudar) e a release anexa `ffmpeg-9.0.2.tar.xz` e `build-ffmpeg.sh` (LGPL). Para recompilar o extrator, defina `MK8_IMPORT_PWSH` com o caminho do `pwsh.exe` do PowerShell 7 quando ele não estiver no PATH. O setup é o próprio `Launcher.exe` empacotado com o nome `MK8-online-<versão>-setup.exe`: esse nome abre a janela de instalação (`apps/launcher/src/installer.rs`).

```powershell
$env:MK8_UPDATE_REPO = "owner/nome-do-repositorio"
python scripts/release.py              # target/dist/MK8-online-<versão>-setup.exe + .sha256 + release-notes.md
python scripts/release.py --skip-package   # só copia de novo target/portable/Launcher.exe como setup
```

Os scripts resolvem a pasta de saída por `cargo metadata`: `target/` nos comandos acima significa o `target_directory` configurado, inclusive quando fica em outro disco. Não mova nem limpe builds para seguir um caminho literal de exemplo.

Para publicar os binários já testados, prepare um rascunho com a revisão de `master`, o título e as notas bilíngues. Anexe o setup e o ZIP portátil do Windows, o AppImage amd64 e o tar.gz do Linux e o DMG para Apple Silicon, cada um com seu SHA-256, além do código-fonte e do script de compilação do FFmpeg. Confira os hashes do rascunho antes de torná-lo público. Quando a tag já tem uma release publicada, o workflow confere os anexos existentes e preserva os binários testados.

## O que vai no instalador

- Só o `Launcher.exe` empacotado: fontes verificadas do runtime e do pipeline, extrator e runtime .NET. As fontes `upstream` são baixadas na hora de empacotar e conferidas pelos manifestos em `upstream/manifests`.
- Nunca: o jogo, chaves, saves, builds, `local/` ou dados de teste.
- O instalador por usuário copia o launcher e o `Uninstall.exe`, grava `mk8-online.json` com a pasta de dados, desempacota as fontes da versão, cria os atalhos e registra a desinstalação em `HKCU\...\Uninstall\MK8-online`. A atualização preserva os dados. Na desinstalação, manter os dados é a opção padrão. A remoção dos dados gerenciados exige confirmação.
- Linha de comando (o atualizador usa a primeira): `/SILENT` instala por cima com as pastas anteriores e abre o launcher; `/DIR=`, `/DATADIR=`, `/DESKTOP=0|1` e `/NOLAUNCH` mudam isso. `Launcher.exe --uninstall [/SILENT]` desinstala. Uma instalação anterior feita pelo Inno Setup (até 0.1.1) na mesma pasta é substituída, e o desinstalador e o grupo de menu antigos são removidos.

## Checagem antes de publicar

- [ ] `cargo fmt --all -- --check`, Clippy e `cargo test --workspace --locked`
- [ ] testes de navegador: `python -m unittest discover -s tests -p test_launcher_e2e.py` (com `MK8_TEST_RELAY_EXE` para o relay)
- [ ] instalar o setup numa pasta temporária (`setup.exe /SILENT /DIR=... /DATADIR=... /DESKTOP=0 /NOLAUNCH`), abrir o Launcher e desinstalar com `Launcher.exe --uninstall /SILENT`; abrir a janela do setup e percorrer as quatro telas
- [ ] `docs/{en,pt-BR}/STATUS.md` e `ROADMAP.md` atualizados; nada de caminhos pessoais ou dados do jogo nos arquivos versionados
- [ ] `README.md` (inglês) e `README.pt-BR.md` sincronizados, assim como cada par `docs/en` / `docs/pt-BR`; links e imagens verificados
- [ ] `python -m unittest discover -s tests -p test_launcher_languages.py`; conferir launcher e instalador nos dois idiomas, incluindo persistência ao reiniciar
- [ ] Revisar arquivos novos, histórico Git e metadados de autoria antes de abrir o repositório; `.gitignore` não remove informações já registradas em commits. Configurar identidade pública e e-mail `noreply` para commits futuros não altera os antigos
- [ ] Revisar separadamente anexos de releases, logs públicos e configurações/segredos do GitHub; a varredura local não cobre esses serviços
- [ ] Usar `scripts/package-launcher.py` para o executável público: o empacotamento remapeia caminhos Rust e habilita `tauri/custom-protocol` para não embutir o diretório de configuração de desenvolvimento. Conferir também os bytes do binário e o payload; o executável de desenvolvimento em `target/release` contém o caminho do checkout e não é um pacote de distribuição
