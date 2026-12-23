#!/usr/bin/env python3
"""Empacota "O Barulho é Este? — Especial Natal" num único ficheiro jogo.html.

Embute styles.css, rounds.js, app.js e todos os ficheiros MP3 encontrados
em ./audio/ (01.mp3 a 20.mp3) como Data URIs Base64, usando apenas a
biblioteca padrão do Python 3.
"""

from __future__ import annotations

import argparse
import base64
import datetime
import json
import re
import sys
from pathlib import Path


def escape_inline_style(css: str) -> str:
    """Evita encerrar prematuramente a tag <style>."""
    return re.sub(r"</style", r"<\\/style", css, flags=re.IGNORECASE)


def escape_inline_script(js: str) -> str:
    """Evita encerrar prematuramente a tag <script>."""
    return re.sub(r"</script", r"<\\/script", js, flags=re.IGNORECASE)


def human_size(num_bytes: int) -> str:
    """Formata um tamanho em bytes de forma legível."""
    value = float(num_bytes)
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024.0 or unit == "GB":
            return f"{value:.1f} {unit}" if unit != "B" else f"{int(value)} B"
        value /= 1024.0
    return f"{num_bytes} B"


def replace_block(html: str, marker: str, replacement: str) -> str:
    """Substitui o conteúdo entre <!-- BUILD:MARKER --> e <!-- /BUILD:MARKER -->."""
    pattern = re.compile(
        rf"<!--\s*BUILD:{re.escape(marker)}\s*-->.*?<!--\s*/BUILD:{re.escape(marker)}\s*-->",
        flags=re.DOTALL,
    )
    new_html, count = pattern.subn(lambda _: replacement, html, count=1)
    if count != 1:
        raise ValueError(f"Marcador <!-- BUILD:{marker} --> ... <!-- /BUILD:{marker} --> não encontrado em index.html.")
    return new_html


def replace_single_marker(html: str, marker: str, replacement: str) -> str:
    """Substitui um marcador simples <!-- BUILD:MARKER -->."""
    pattern = re.compile(rf"<!--\s*BUILD:{re.escape(marker)}\s*-->")
    new_html, count = pattern.subn(lambda _: replacement, html, count=1)
    if count != 1:
        raise ValueError(f"Marcador <!-- BUILD:{marker} --> não encontrado em index.html.")
    return new_html


def collect_audio(audio_dir: Path) -> tuple[dict[str, str], list[tuple[str, int]], list[str]]:
    """Lê 01.mp3 a 20.mp3 de uma pasta e devolve Data URIs Base64."""
    embedded: dict[str, str] = {}
    found: list[tuple[str, int]] = []
    missing: list[str] = []
    for i in range(1, 21):
        round_id = f"{i:02d}"
        filename = f"{round_id}.mp3"
        mp3_path = audio_dir / filename
        if mp3_path.is_file():
            raw = mp3_path.read_bytes()
            if raw:
                encoded = base64.b64encode(raw).decode("ascii")
                embedded[round_id] = f"data:audio/mpeg;base64,{encoded}"
                found.append((filename, len(raw)))
                continue
        missing.append(filename)
    return embedded, found, missing


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Gera um único ficheiro portátil jogo.html com CSS, JS e os 40 MP3s (2 edições) embutidos em Base64."
    )
    parser.add_argument(
        "--audio-dir",
        type=Path,
        default=Path("audio"),
        help="Pasta dos sons de Especial Natal (por omissão: ./audio)",
    )
    parser.add_argument(
        "--everyday-audio-dir",
        type=Path,
        default=Path("audio-dia-a-dia"),
        help="Pasta dos sons de Sons do Dia a Dia (por omissão: ./audio-dia-a-dia)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("jogo.html"),
        help="Caminho do ficheiro HTML gerado (por omissão: ./jogo.html)",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Termina com erro (código 1) se faltar algum dos 40 ficheiros MP3.",
    )
    args = parser.parse_args()

    base_dir = Path(__file__).resolve().parent
    natal_audio_dir = args.audio_dir if args.audio_dir.is_absolute() else (Path.cwd() / args.audio_dir)
    everyday_audio_dir = (
        args.everyday_audio_dir if args.everyday_audio_dir.is_absolute() else (Path.cwd() / args.everyday_audio_dir)
    )
    output_path = args.output if args.output.is_absolute() else (Path.cwd() / args.output)

    index_path = base_dir / "index.html"
    css_path = base_dir / "styles.css"
    rounds_path = base_dir / "rounds.js"
    app_path = base_dir / "app.js"

    for required in (index_path, css_path, rounds_path, app_path):
        if not required.is_file():
            print(f"Erro: ficheiro obrigatório não encontrado: {required}", file=sys.stderr)
            return 1

    html = index_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")
    rounds_js = rounds_path.read_text(encoding="utf-8")
    app_js = app_path.read_text(encoding="utf-8")

    natal_embedded, natal_found, natal_missing = collect_audio(natal_audio_dir)
    everyday_embedded, everyday_found, everyday_missing = collect_audio(everyday_audio_dir)

    embedded_by_edition = {
        "dia-a-dia": everyday_embedded,
        "natal": natal_embedded,
    }
    total_found = len(natal_found) + len(everyday_found)
    total_missing = len(natal_missing) + len(everyday_missing)

    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    audio_json = json.dumps(embedded_by_edition, ensure_ascii=False, separators=(",", ":"))
    embedded_script = (
        "<script>"
        f"window.EMBEDDED_AUDIO_BY_EDITION = {escape_inline_script(audio_json)};"
        "window.EMBEDDED_AUDIO = window.EMBEDDED_AUDIO_BY_EDITION.natal || {};"
        "</script>"
    )

    try:
        html = replace_block(
            html,
            "CSS",
            f"<style>\n{escape_inline_style(css)}\n</style>",
        )
        html = replace_single_marker(html, "EMBEDDED_AUDIO", embedded_script)
        html = replace_block(
            html,
            "ROUNDS",
            f"<script>\n{escape_inline_script(rounds_js)}\n</script>",
        )
        html = replace_block(
            html,
            "APP",
            f"<script>\n{escape_inline_script(app_js)}\n</script>",
        )
    except ValueError as exc:
        print(f"Erro ao processar index.html: {exc}", file=sys.stderr)
        return 1

    output_note = f"<!-- Empacotado por build.py em {timestamp} ({total_found}/40 áudios embutidos) -->\n"
    html = output_note + html

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(html, encoding="utf-8")

    out_size = output_path.stat().st_size
    print("========================================")
    print("O Barulho é Este? — Edições Dia a Dia & Especial Natal")
    print(f"Ficheiro gerado: {output_path} ({human_size(out_size)})")
    print(f"Total embutido: {total_found}/40")
    for label, dpath, found, missing in (
        ("Sons do Dia a Dia", everyday_audio_dir, everyday_found, everyday_missing),
        ("Especial Natal", natal_audio_dir, natal_found, natal_missing),
    ):
        print(f"  [{label}] {len(found)}/20 em {dpath}")
        if missing:
            print(f"    Em falta ({len(missing)}): {', '.join(missing)}")
    print("========================================")

    if args.strict and total_missing > 0:
        print("Modo --strict ativo: faltam ficheiros de áudio.", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
