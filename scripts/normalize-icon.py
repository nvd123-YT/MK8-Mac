#!/usr/bin/env python3
"""Normalize the Tauri launcher PNG to 8-bit, non-interlaced RGBA using only Python's stdlib."""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
ICON = ROOT / "apps/launcher/icons/icon.png"
SIGNATURE = b"\x89PNG\r\n\x1a\n"


def chunk(kind: bytes, payload: bytes) -> bytes:
    body = kind + payload
    return struct.pack(">I", len(payload)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


def paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    return a if pa <= pb and pa <= pc else b if pb <= pc else c


def normalize(data: bytes) -> bytes:
    if not data.startswith(SIGNATURE):
        raise ValueError("launcher icon is not a PNG")
    pos, ihdr, idat, ancillary = len(SIGNATURE), None, [], []
    while pos < len(data):
        length = struct.unpack_from(">I", data, pos)[0]
        kind = data[pos + 4:pos + 8]
        payload = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b"IHDR":
            ihdr = payload
        elif kind == b"IDAT":
            idat.append(payload)
        elif kind in (b"sRGB", b"gAMA", b"cHRM", b"iCCP", b"pHYs"):
            ancillary.append((kind, payload))
        elif kind == b"IEND":
            break
    if ihdr is None:
        raise ValueError("launcher icon has no IHDR")
    width, height, depth, color, compression, filtering, interlace = struct.unpack(">IIBBBBB", ihdr)
    if depth != 8 or interlace != 0 or compression != 0 or filtering != 0:
        raise ValueError(f"unsupported PNG format: depth={depth}, interlace={interlace}")
    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color)
    if channels is None:
        raise ValueError(f"unsupported PNG color type: {color}")
    if color == 6:
        return data
    # Read the indexed-color palette and optional transparency table.
    palette = transparency = None
    pos = len(SIGNATURE)
    while pos < len(data):
        length = struct.unpack_from(">I", data, pos)[0]
        kind = data[pos + 4:pos + 8]
        payload = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b"PLTE":
            palette = payload
        elif kind == b"tRNS":
            transparency = payload
        elif kind == b"IEND":
            break
    if color == 3 and (palette is None or len(palette) % 3):
        raise ValueError("indexed PNG has an invalid palette")
    raw = zlib.decompress(b"".join(idat))
    stride = width * channels
    expected = height * (stride + 1)
    if len(raw) != expected:
        raise ValueError(f"unexpected PNG data size: {len(raw)} != {expected}")
    rows, offset, previous = [], 0, bytearray(stride)
    for _ in range(height):
        method = raw[offset]
        scan = bytearray(raw[offset + 1:offset + 1 + stride])
        offset += stride + 1
        for i in range(stride):
            left = scan[i - channels] if i >= channels else 0
            up = previous[i]
            upper_left = previous[i - channels] if i >= channels else 0
            if method == 1:
                scan[i] = (scan[i] + left) & 255
            elif method == 2:
                scan[i] = (scan[i] + up) & 255
            elif method == 3:
                scan[i] = (scan[i] + ((left + up) // 2)) & 255
            elif method == 4:
                scan[i] = (scan[i] + paeth(left, up, upper_left)) & 255
            elif method != 0:
                raise ValueError(f"unsupported PNG filter: {method}")
        rows.append(scan)
        previous = scan
    out = bytearray()
    for row in rows:
        out.append(0)
        for x in range(width):
            px = row[x * channels:(x + 1) * channels]
            if color == 0:
                grey = px[0]
                rgba = (grey, grey, grey, 255)
            elif color == 2:
                rgba = (px[0], px[1], px[2], 255)
            elif color == 3:
                index = px[0]
                base = index * 3
                if base + 2 >= len(palette):
                    raise ValueError(f"palette index out of range: {index}")
                alpha = transparency[index] if transparency and index < len(transparency) else 255
                rgba = (palette[base], palette[base + 1], palette[base + 2], alpha)
            elif color == 4:
                rgba = (px[0], px[0], px[0], px[1])
            else:
                raise AssertionError("unhandled PNG color type")
            out.extend(rgba)
    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    result = bytearray(SIGNATURE + chunk(b"IHDR", header))
    for kind, payload in ancillary:
        result.extend(chunk(kind, payload))
    result.extend(chunk(b"IDAT", zlib.compress(bytes(out), 9)))
    result.extend(chunk(b"IEND", b""))
    return bytes(result)


def main() -> None:
    original = ICON.read_bytes()
    converted = normalize(original)
    if converted != original:
        pending = ICON.with_suffix(".png.pending")
        pending.write_bytes(converted)
        pending.replace(ICON)
    print(f"Launcher icon normalized: {ICON.name}")


if __name__ == "__main__":
    main()
