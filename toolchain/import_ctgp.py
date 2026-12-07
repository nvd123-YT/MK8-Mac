"""Imports the player's own CTGP Deluxe copy as an optional course pack (toolchain/ctgp_pack.py).

The folder extracted from the official ZIP (ctgpdx.com) becomes an overlay at <data>/ctgp/pack: hard links when the folder
is on the same drive, a copy otherwise. The base game, DLC, and saves are not modified; the launcher enables or
disables the pack (ctgp.json), and the game only sees it when enabled.
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path

import ctgp_pack
from build_lock import exclusive_build
from repair import cleanup_stale, is_link, remove_owned
from storage import GIB, require_space


def import_pack(source, romfs, local, reinstall=False, layout='base'):
    local = Path(local).resolve()
    folder = local / 'ctgp'
    target = folder / 'pack'
    if any(is_link(p) for p in (folder, target) if p.exists()):
        raise ValueError('CTGP: refusing a data folder containing a symlink.')
    folder.mkdir(parents=True, exist_ok=True)
    cleanup_stale(folder, 'pack-*')
    if target.exists() and not reinstall:
        try:
            manifest = ctgp_pack.verify(target)
            if manifest.get('layout', 'base') == layout and manifest.get('revision') == ctgp_pack.PACK_REVISION:
                print(f"CTGP already imported ({manifest['courses']} tracks); reusing the existing pack.", flush=True)
                return manifest
            print('Import layout or revision changed; rebuilding the pack.', flush=True)
        except (ValueError, OSError, KeyError) as error:
            print(f'Previous import is incomplete ({error}); rebuilding the pack.', flush=True)
    title = ctgp_pack.locate(source)
    print(f'CTGP found at {title}.', flush=True)
    if layout not in ctgp_pack.LAYOUTS:
        raise ValueError(f'Unknown layout: {layout}')
    notes = []
    files = ctgp_pack.plan(title, romfs, layout, notes)
    for note in notes:
        print(f'Warning: keeping the original cup icon ({note}).', flush=True)
    same_disk = os.stat(title).st_dev == os.stat(folder).st_dev
    copy = 0 if same_disk else sum(p.stat().st_size for p in files.values() if isinstance(p, Path))
    copy += sum(len(b) for b in files.values() if isinstance(b, bytes))
    require_space(folder, 4 * GIB + copy)
    print(f"Assembling {len(files)} files ({'hard links' if same_disk else f'copying {copy / GIB:.1f} GiB'}).",
          flush=True)
    stage = folder / f'pack-{time.time_ns()}'
    manifest = ctgp_pack.build(title, romfs, stage, link=same_disk, layout=layout)
    ctgp_pack.verify(stage)
    if target.exists():
        remove_owned(target, folder)
    ctgp_pack.rename_folder(stage, target)
    if layout == 'added':
        print(f"CTGP Deluxe imported: {manifest['courses']} tracks in 16 new cups (the third and fourth pages of the "
              "cup screen); original tracks remain in their original cups.", flush=True)
    elif layout == 'dlc':
        print(f"CTGP Deluxe imported: {manifest['courses']} tracks in the Booster Course Pass cups (with DLC "
              "enabled); the base game remains unchanged.", flush=True)
    else:
        print(f"CTGP Deluxe imported: {manifest['base_courses']} tracks in the base game, "
              f"{manifest['courses'] - manifest['base_courses']} in the Booster Course Pass cups (with DLC enabled).",
              flush=True)
    if not manifest['names_verified']:
        print('Warning: CTGP version differs from 1.1.1; track names may not match.', flush=True)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path, help='Folder extracted from the CTGP Deluxe ZIP')
    parser.add_argument('--romfs', required=True, type=Path, help='Prepared MK8 4.0.1 RomFS')
    parser.add_argument('--local', required=True, type=Path)
    parser.add_argument('--reinstall', action='store_true')
    parser.add_argument('--layout', choices=sorted(ctgp_pack.LAYOUTS), default='base',
                        help='base: replace the base-game cups; dlc: replace the DLC cups; '
                             'added: place tracks in new cups without removing any tracks')
    args = parser.parse_args()
    with exclusive_build(args.local):
        try:
            import_pack(args.source, args.romfs, args.local, args.reinstall, args.layout)
        except (ValueError, OSError) as error:
            print(f'Error: {error}', flush=True)
            sys.exit(1)


if __name__ == '__main__':
    main()
