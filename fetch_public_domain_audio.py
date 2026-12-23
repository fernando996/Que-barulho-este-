#!/usr/bin/env python3
"""Descarrega e normaliza 40 gravações reais em domínio público (CC0 / Public Domain).

Fontes verificadas:
- Wikimedia Commons (Category:PDsounds.org, US Air Force Band) — Public Domain / CC0
- Internet Archive: "The Complete Designer's Choice SFX Collection" — CC0 1.0
- Internet Archive: "Whistling Tea Kettle Sound D.D.Teoli Jr." — PDM 1.0

Gera automaticamente:
- ./audio-dia-a-dia/01.mp3 a 20.mp3
- ./audio/01.mp3 a 20.mp3
- ./AUDIO_CREDITS.md com as fontes, licenças e URLs originais.
"""

from __future__ import annotations

import argparse
import array
import json
import math
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import wave
from pathlib import Path
from typing import Any

UA = "QueBarulhoGame/1.0 (https://github.com/fernando996/Que-barulho-este-)"
SR = 44100
TARGET_PEAK_DB = -1.5
TDC_ITEM = "designers-choice-complete"
KETTLE_ITEM = "whistling-tea-kettle-sound-d.-d.-teoli-jr."

# Cada entrada define:
# - id, title, target_dur (duração máxima do excerto), trim_mode ('auto'|'end'|'start'|'full')
# - candidates: lista de fontes em ordem de preferência (principal + fallback)
EVERYDAY_SPECS: list[dict[str, Any]] = [
    {
        "id": "01",
        "title": "Ligar um isqueiro",
        "target_dur": 6.0,
        "trim_mode": "full",
        "candidates": [
            {"source": "wikimedia", "file": "File:Cheap cigarette lighter.ogg"},
            {"source": "ia_tdc", "path": "FIRE/IGNITE/FIREIgn-Samsung Galaxy Smartphone, CU_Lighter, Try To Light_The Designer's Choice_GNRL1.mp3"},
        ],
    },
    {
        "id": "02",
        "title": "Abanar um frasco de comprimidos",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "CARTOON/SHAKE/TOONShake-Samsung Galaxy Smartphone, CU_Pill Bottle 01_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "CARTOON/SHAKE/TOONShake-Samsung Galaxy Smartphone, CU_Pill Bottle 02_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "03",
        "title": "Fazer um café (máquina expresso)",
        "target_dur": 8.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Espresso machine.ogg"},
            {"source": "ia_tdc", "path": "MACHINES/APPLIANCE/MACHAppl-Samsung Galaxy Smartphone, MCU_Coffee Percolator, Working, Looped_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "04",
        "title": "Abrir uma lata de refrigerante",
        "target_dur": 6.0,
        "trim_mode": "full",
        "candidates": [
            {"source": "wikimedia", "file": "File:Opening a can.ogg"},
            {"source": "ia_tdc", "path": "FOOD & DRINK/POUR/FOODPour-Blue Snowball Microphone_Soda Can, Into Plastic Cup_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "05",
        "title": "Escovar os dentes",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "HUMAN/MISC/HMNMisc-Blue Snowball Microphone_Manual Toothbrush, Brushing Teeth_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Brushing teeth.ogg"},
        ],
    },
    {
        "id": "06",
        "title": "Fecho éclair (zíper)",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "OBJECTS/ZIPPER/OBJZipr-Blue Snowball Microphone_Zipper, Jacket_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "OBJECTS/ZIPPER/OBJZipr-Blue Snowball Microphone, MCU_Jeans_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "07",
        "title": "Escrever num teclado de computador",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "COMPUTERS/KEYBOARD & MOUSE/CMPTKey-Blue Snowball Microphone, CU_Typing_Nicholas Judy_DC01.mp3"},
            {"source": "wikimedia", "file": "File:Typing fast.ogg"},
        ],
    },
    {
        "id": "08",
        "title": "Micro-ondas a aquecer e a apitar",
        "target_dur": 10.0,
        "trim_mode": "end",
        "candidates": [
            {"source": "ia_tdc", "path": "MACHINES/APPLIANCE/MACHAppl-Samsung Galaxy Smartphone_Microwave, Press Buttons, Start, Run, Stop, Beeping_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Microwave oven.ogg"},
        ],
    },
    {
        "id": "09",
        "title": "Torradeira a saltar",
        "target_dur": 6.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "ia_tdc", "path": "TOYS/MECHANICAL/TOYMech-Blue Snowball Microphone, CU_Toaster, Push Down, Timer Run, Pop Up_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "MACHINES/APPLIANCE/MACHAppl-Samsung Galaxy Smartphone, CU_Toaster, Pop Up_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "10",
        "title": "Chaves a tilintar e porta a trancar",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Springlocked cellar door.ogg"},
            {"source": "ia_tdc", "path": "OBJECTS/KEYS/OBJKey-Blue Snowball Microphone, CU_Keys Drop, Pick Up_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "11",
        "title": "Tesoura a cortar papel",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Rejection letter cut into pieces.ogg"},
            {"source": "ia_tdc", "path": "FOLEY/PROP/FOLYProp-Blue Snowball Microphone, CU_Rapid Scissor Snips, Bad Haircut, Cartoon_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "12",
        "title": "Cortar legumes numa tábua de madeira",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Chopping leeks.ogg"},
            {"source": "wikimedia", "file": "File:Cutting beet greens.ogg"},
        ],
    },
    {
        "id": "13",
        "title": "Clique de caneta esferográfica",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "OBJECTS/WRITING/OBJWrite-Blue Snowball Microphone_Retractable Pen, Top, Clicking_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Retractable pen clickin.ogg"},
        ],
    },
    {
        "id": "14",
        "title": "Velcro a descolar",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "CLOTH/RIP/CLOTHRip-Blue Snowball Microphone_Cap, Velcro, Rip Off, Put On_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "CLOTH/RIP/CLOTHRip-Samsung Galaxy Smartphone_Velcro, Golf Glove_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "15",
        "title": "Agrafador no papel",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "OBJECTS/OFFICE/OBJOffc-Blue Snowball Microphone, CU_Stapler, On Paper, No Staple_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Paperclips dropped jangled.ogg"},
        ],
    },
    {
        "id": "16",
        "title": "Encher um copo de água",
        "target_dur": 6.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "ia_tdc", "path": "WATER/POUR/WATRPour-Blue Snowball Microphone_Water_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Boiling water being poured into a mug for tea.ogg"},
        ],
    },
    {
        "id": "17",
        "title": "Moeda a cair e a rodar na mesa",
        "target_dur": 6.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "wikimedia", "file": "File:Coin dropped on wooden floor.ogg"},
            {"source": "ia_tdc", "path": "OBJECTS/COIN/OBJCoin-Blue Snowball Microphone, CU_Nickel, Drop, Spin 05_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "18",
        "title": "Borrifador de limpeza (spray)",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "AIR/BURST/AIRBrst-Samsung Galaxy Smartphone, CU_Air Freshener, Spray, Trigger Clicks_The Designer's Choice_GNRL1.mp3"},
            {"source": "wikimedia", "file": "File:Pumpspray pfft.ogg"},
        ],
    },
    {
        "id": "19",
        "title": "Interruptor de luz na parede",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "MECHANICAL/SWITCH/MECHSwtch-Samsung Galaxy Smartphone_Light Switch, Wall_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Clickick switch.ogg"},
        ],
    },
    {
        "id": "20",
        "title": "Despertador clássico a tocar",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "ALARMS/CLOCK/ALRMClok-Blue Snowball Microphone, MCU_Alarm Clock, Ringing, Classic_The Designer's Choice_GNRL1.mp3"},
            {"source": "ia_tdc", "path": "ALARMS/CLOCK/ALRMClok-Blue Snowball Microphone, CU_Large, Ringing_The Designer's Choice_GNRL1.mp3"},
        ],
    },
]

NATAL_SPECS: list[dict[str, Any]] = [
    {
        "id": "01",
        "title": "Guizos de trenó",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "BELLS/HANDBELL/BELLHand-Samsung Galaxy Smartphone, CU_Sleigh Bells Jingling, Rhythmic, 'Jingle Bells'_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "BELLS/HANDBELL/BELLHand-Samsung Galaxy Smartphone, CU_Sleigh Bells Jingle, X5_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "02",
        "title": "Lareira a crepitar",
        "target_dur": 8.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "FIRE/BURNING/FIREBurn-Samsung Galaxy Smartphone, CU_Campfire Crackling_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Dry grass burning in open fireplace.ogg"},
        ],
    },
    {
        "id": "03",
        "title": "Papel de embrulho a rasgar",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "PAPER/RIP/PAPRRip-Blue Snowball Microphone, CU_Cardboard, Assorted_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Plastic wrapping.ogg"},
        ],
    },
    {
        "id": "04",
        "title": "Rolha de espumante a saltar",
        "target_dur": 6.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "ia_tdc", "path": "FOOD & DRINK/GLASSWARE/FOODGware_Champagne Cork Pops, X5_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "FOOD & DRINK/GLASSWARE/FOODGware-Samsung Galaxy Smartphone, MCU_Cork, Pop, Champagne_The Designer's Choice_GNRL1.mp3"},
        ],
    },
    {
        "id": "05",
        "title": "Sinos de igreja à meia-noite (Missa do Galo)",
        "target_dur": 8.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Church bells - Leverkusen, 2007.oga"},
            {"source": "ia_tdc", "path": "BELLS/LARGE/BELLLrg-Samsung Galaxy Smartphone, CU_Cool Spring Baptist Church, Ringing, Pulley Squeaks_The Designer's Choice_GNRL3.mp3"},
        ],
    },
    {
        "id": "06",
        "title": "Passos na neve fresca",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "FOOTSTEPS/HUMAN/FEETHmn-Samsung Galaxy Smartphone, CU_Footsteps, Snow, Crunchy_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "07",
        "title": "Castanhas a assar",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Barbecue.ogg"},
            {"source": "wikimedia", "file": "File:Bones breaking wood fire ice crackling.ogg"},
        ],
    },
    {
        "id": "08",
        "title": "Rabanadas e sonhos a fritar",
        "target_dur": 8.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Frying fries going in and out of oil.ogg"},
            {"source": "ia_tdc", "path": "FOOD & DRINK/COOKING/FOODCook-Samsung Galaxy Smartphone_Bacon Frying, Looped_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "09",
        "title": "Caixa de música natalícia",
        "target_dur": 8.0,
        "trim_mode": "start",
        "candidates": [
            {"source": "wikimedia", "file": "File:Musical box la boheme.ogg"},
            {"source": "ia_tdc", "path": "CARTOON/MISC/TOONMisc-Blue Snowball Microphone, CU_Spinning, Music Box Notes_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "10",
        "title": "Gargalhada «Ho, Ho, Ho!»",
        "target_dur": 5.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "ia_tdc", "path": "CARTOON/VOCAL/TOONVox-Blue Snowball Microphone_Santa, Ho Ho Ho, Merry Christmas_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "CARTOON/VOCAL/TOONVox-Blue Snowball Microphone_Santa, Ho Ho Ho_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "11",
        "title": "Vento gelado de inverno",
        "target_dur": 8.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "WIND/TURBULENT/WINDTurb-CU_Blizzard, Old Recording_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "WIND/DESIGNED/WINDDsgn-Blue Snowball Microphone, CU_Heavy, Blowing, Howling, Whistling, Horror_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "12",
        "title": "Quebra-nozes a partir frutos secos",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Cracking peanuts.ogg"},
            {"source": "wikimedia", "file": "File:Bones breaking wood fire ice crackling.ogg"},
        ],
    },
    {
        "id": "13",
        "title": "Coro a cantar «Noite Feliz»",
        "target_dur": 9.0,
        "trim_mode": "start",
        "candidates": [
            {"source": "wikimedia", "file": "File:Silent Night (1990) - Singing Sergeants - United States Air Force Band.mp3"},
            {"source": "wikimedia", "file": "File:Silent Night (choral).ogg"},
        ],
    },
    {
        "id": "14",
        "title": "Fita-cola a desenrolar e cortar",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "wikimedia", "file": "File:Sticky tape.ogg"},
            {"source": "wikimedia", "file": "File:Tearing off small strip.ogg"},
        ],
    },
    {
        "id": "15",
        "title": "Taças de cristal a tilintar (brinde)",
        "target_dur": 7.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "FOOD & DRINK/GLASSWARE/FOODGware-Blue Snowball Microphone, CU_Glass Toasts, Double Dings_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Wine glass.ogg"},
        ],
    },
    {
        "id": "16",
        "title": "Badaladas da meia-noite",
        "target_dur": 9.0,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "CLOCKS/CHIME/CLOCKChim-MCU_Grandfather, Chimes, Strikes 12 O' Clock, Old Recording_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "BELLS/LARGE/BELLLrg_Big Ben, Chiming, Striking 12 O' Clock, Classic_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "17",
        "title": "Chaleira a apitar para o chá",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_item", "item": KETTLE_ITEM},
            {"source": "wikimedia", "file": "File:Electric kettle and a gastherme.ogg"},
        ],
    },
    {
        "id": "18",
        "title": "Renas a trotar no telhado",
        "target_dur": 7.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "FOOTSTEPS/HORSE/FEETHors-Blue Snowball Microphone, CU_Footsteps, Horse, Wood, Simulated_Nicholas Judy_TDC.mp3"},
            {"source": "wikimedia", "file": "File:Six Horses Galloping By.ogg"},
        ],
    },
    {
        "id": "19",
        "title": "Fósforo a riscar e vela a acender",
        "target_dur": 5.5,
        "trim_mode": "full",
        "candidates": [
            {"source": "ia_tdc", "path": "FIRE/IGNITE/FIREIgn-Samsung Galaxy Smartphone, CU_Match Strike_Nicholas Judy_TDC.mp3"},
            {"source": "ia_tdc", "path": "FIRE/IGNITE/FIREIgn-Samsung Galaxy Smartphone, CU_Match, Trying To Light_Nicholas Judy_TDC.mp3"},
        ],
    },
    {
        "id": "20",
        "title": "Bola de vidro da árvore a tilintar",
        "target_dur": 6.5,
        "trim_mode": "auto",
        "candidates": [
            {"source": "ia_tdc", "path": "GLASS/IMPACT/GLASImpt-Samsung Galaxy Smartphone, MCU_Taps_The Designer's Choice_GNRL3.mp3"},
            {"source": "wikimedia", "file": "File:Binging glass.ogg"},
        ],
    },
]


def http_get_bytes(url: str, timeout: int = 35, retries: int = 2) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.0 + attempt)
    raise RuntimeError(f"Falha ao descarregar {url}: {last_err}")


def resolve_candidate(cand: dict[str, Any]) -> tuple[str, str, str, str, str]:
    """Devolve (download_url, page_url, original_name, source_label, license_label)."""
    src = cand["source"]
    if src == "wikimedia":
        title = cand["file"]
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "titles": title,
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "format": "json",
            }
        )
        api_url = f"https://commons.wikimedia.org/w/api.php?{params}"
        data = json.loads(http_get_bytes(api_url, timeout=20).decode("utf-8"))
        pages = data.get("query", {}).get("pages", {})
        page = next(iter(pages.values()), {})
        ii_list = page.get("imageinfo") or []
        if not ii_list:
            raise RuntimeError(f"Ficheiro não encontrado na Wikimedia: {title}")
        ii = ii_list[0]
        ext = ii.get("extmetadata") or {}
        lic = (ext.get("LicenseShortName", {}).get("value") or "Public domain").strip()
        if not ("cc0" in lic.lower() or "public domain" in lic.lower() or lic.lower() == "pd"):
            raise RuntimeError(f"Licença não CC0/PD em {title}: {lic}")
        time.sleep(0.2)
        dl_url = ii["url"]
        page_url = ii.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
        return dl_url, page_url, title, "Wikimedia Commons", lic

    if src == "ia_tdc":
        path = cand["path"]
        encoded = urllib.parse.quote(path, safe="/")
        dl_url = f"https://archive.org/download/{TDC_ITEM}/{encoded}"
        page_url = f"https://archive.org/details/{TDC_ITEM}"
        orig_name = Path(path).name
        return dl_url, page_url, orig_name, "Internet Archive (The Designer's Choice SFX)", "CC0 1.0"

    if src == "ia_item":
        item = cand["item"]
        meta_url = f"https://archive.org/metadata/{item}/files"
        meta = json.loads(http_get_bytes(meta_url, timeout=20).decode("utf-8"))
        chosen = None
        for f in meta.get("result", []):
            name = f.get("name", "")
            if name.lower().endswith((".mp3", ".wav", ".ogg", ".flac")):
                if chosen is None or name.lower().endswith(".mp3"):
                    chosen = name
                    if name.lower().endswith(".mp3"):
                        break
        if not chosen:
            raise RuntimeError(f"Nenhum áudio encontrado no item IA: {item}")
        dl_url = f"https://archive.org/download/{item}/{urllib.parse.quote(chosen, safe='/')}"
        page_url = f"https://archive.org/details/{item}"
        return dl_url, page_url, chosen, f"Internet Archive ({item})", "Public Domain Mark 1.0"

    raise ValueError(f"Fonte desconhecida: {src}")


def wav_duration(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def find_best_window_start(wav_path: Path, window_s: float) -> float:
    """Encontra a janela de `window_s` segundos com maior energia RMS."""
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        nframes = wf.getnframes()
        dur = nframes / float(sr)
        if dur <= window_s:
            return 0.0
        chunk_s = 0.25
        chunk_frames = int(sr * chunk_s)
        energies: list[float] = []
        while True:
            raw = wf.readframes(chunk_frames)
            if not raw:
                break
            samples = array.array("h")
            samples.frombytes(raw)
            if not samples:
                energies.append(0.0)
                continue
            acc = sum(s * s for s in samples)
            energies.append(acc / len(samples))

    win_chunks = max(1, int(round(window_s / chunk_s)))
    if len(energies) <= win_chunks:
        return 0.0
    cur_sum = sum(energies[:win_chunks])
    best_sum = cur_sum
    best_idx = 0
    for i in range(1, len(energies) - win_chunks + 1):
        cur_sum += energies[i + win_chunks - 1] - energies[i - 1]
        if cur_sum > best_sum:
            best_sum = cur_sum
            best_idx = i
    return max(0.0, best_idx * chunk_s - 0.15)


def measure_max_db(path: Path) -> float:
    res = subprocess.run(
        ["ffmpeg", "-v", "info", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    m = re.search(r"max_volume:\s*([-\d.]+)\s*dB", res.stderr)
    return float(m.group(1)) if m else -20.0


def process_audio_to_mp3(raw_bytes: bytes, suffix: str, out_mp3: Path, target_dur: float, trim_mode: str) -> float:
    """Converte, recorta a secção ativa, normaliza para -1.5 dBFS e grava MP3 96k mono."""
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        in_file = tmp_dir / f"in{suffix}"
        in_file.write_bytes(raw_bytes)
        wav_full = tmp_dir / "full.wav"

        # 1. Descodificar para WAV 44100 Hz mono
        af_pre = "silenceremove=start_periods=1:start_silence=0.12:start_threshold=-42dB"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(in_file),
                "-ac",
                "1",
                "-ar",
                str(SR),
                "-af",
                af_pre,
                str(wav_full),
            ],
            check=True,
        )

        # Se o corte inicial de silêncio removeu tudo (áudio muito suave), descodifica sem ele
        if wav_duration(wav_full) < 0.4:
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-i",
                    str(in_file),
                    "-ac",
                    "1",
                    "-ar",
                    str(SR),
                    str(wav_full),
                ],
                check=True,
            )

        dur = wav_duration(wav_full)
        if dur <= target_dur or trim_mode == "full":
            start_s = 0.0
            clip_dur = min(dur, max(target_dur, dur if trim_mode == "full" and dur <= 10.5 else target_dur))
        elif trim_mode == "start":
            start_s = 0.0
            clip_dur = target_dur
        elif trim_mode == "end":
            start_s = max(0.0, dur - target_dur)
            clip_dur = target_dur
        else:
            start_s = find_best_window_start(wav_full, target_dur)
            clip_dur = min(target_dur, max(0.5, dur - start_s))

        wav_trim = tmp_dir / "trim.wav"
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-ss",
                f"{start_s:.3f}",
                "-t",
                f"{clip_dur:.3f}",
                "-i",
                str(wav_full),
                "-ac",
                "1",
                "-ar",
                str(SR),
                str(wav_trim),
            ],
            check=True,
        )

        actual_dur = wav_duration(wav_trim)
        max_db = measure_max_db(wav_trim)
        gain_db = TARGET_PEAK_DB - max_db
        gain_db = max(-12.0, min(28.0, gain_db))

        fi = 0.02
        fo = min(0.12, max(0.03, actual_dur * 0.15))
        fo_start = max(0.0, actual_dur - fo)
        af_out = f"volume={gain_db:.2f}dB,afade=t=in:st=0:d={fi:.3f},afade=t=out:st={fo_start:.3f}:d={fo:.3f}"

        out_mp3.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(wav_trim),
                "-af",
                af_out,
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "96k",
                "-ac",
                "1",
                "-ar",
                str(SR),
                str(out_mp3),
            ],
            check=True,
        )
        return actual_dur


def fetch_edition(label: str, specs: list[dict[str, Any]], out_dir: Path) -> tuple[list[dict[str, str]], list[str]]:
    credits: list[dict[str, str]] = []
    failures: list[str] = []
    print(f"\n=== {label} -> {out_dir}/ ===")
    for spec in specs:
        rid = spec["id"]
        title = spec["title"]
        out_mp3 = out_dir / f"{rid}.mp3"
        succeeded = False
        last_err = ""
        for cand in spec["candidates"]:
            try:
                dl_url, page_url, orig_name, src_label, lic_label = resolve_candidate(cand)
                raw = http_get_bytes(dl_url)
                suffix = Path(urllib.parse.urlparse(dl_url).path).suffix or ".audio"
                dur = process_audio_to_mp3(raw, suffix, out_mp3, float(spec["target_dur"]), spec["trim_mode"])
                max_db = measure_max_db(out_mp3)
                size_kb = out_mp3.stat().st_size / 1024.0
                print(f"  ✓ {rid}.mp3 ({dur:.2f}s, {size_kb:.1f} KB, max={max_db:.1f}dB) — {title}  [{lic_label}] {orig_name}")
                credits.append(
                    {
                        "edition": label,
                        "file": f"{out_dir.name}/{rid}.mp3",
                        "title": title,
                        "original": orig_name,
                        "source": src_label,
                        "license": lic_label,
                        "url": page_url,
                    }
                )
                succeeded = True
                break
            except Exception as exc:
                last_err = str(exc)
                print(f"    (fallback) {rid}.mp3 falhou em {cand}: {exc}")
        if not succeeded:
            failures.append(f"{out_dir.name}/{rid}.mp3 ({title}): {last_err}")
    return credits, failures


def write_credits(credits: list[dict[str, str]], out_path: Path) -> None:
    lines = [
        "# Créditos de Áudio — Domínio Público (CC0 / Public Domain)",
        "",
        "Todas as 40 faixas incluídas em `./audio-dia-a-dia/` e `./audio/` são gravações reais de microfone em domínio público verificado (licenças **CC0 1.0** ou **Public Domain**), normalizadas e recortadas para MP3 96 kbps mono via `fetch_public_domain_audio.py`.",
        "",
        "Nota: os ficheiros originais do concurso da RFM não são utilizados nem redistribuídos neste repositório.",
        "",
    ]
    current_ed = None
    for c in credits:
        if c["edition"] != current_ed:
            current_ed = c["edition"]
            lines.extend(
                [
                    f"## {current_ed}",
                    "",
                    "| Ficheiro | Ronda | Ficheiro original | Fonte | Licença |",
                    "| --- | --- | --- | --- | --- |",
                ]
            )
        safe_orig = c["original"].replace("|", "\\|")
        lines.append(
            f"| `{c['file']}` | {c['title']} | [{safe_orig}]({c['url']}) | {c['source']} | {c['license']} |"
        )
    lines.append("")
    out_path.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Descarrega os 40 sons reais CC0/PD e gera AUDIO_CREDITS.md.")
    parser.add_argument("--only", choices=("all", "dia-a-dia", "natal"), default="all")
    args = parser.parse_args()

    all_credits: list[dict[str, str]] = []
    all_failures: list[str] = []

    if args.only in ("all", "dia-a-dia"):
        c1, f1 = fetch_edition("Sons do Dia a Dia", EVERYDAY_SPECS, Path("audio-dia-a-dia"))
        all_credits.extend(c1)
        all_failures.extend(f1)

    if args.only in ("all", "natal"):
        c2, f2 = fetch_edition("Especial Natal", NATAL_SPECS, Path("audio"))
        all_credits.extend(c2)
        all_failures.extend(f2)

    if args.only == "all" and not all_failures:
        write_credits(all_credits, Path("AUDIO_CREDITS.md"))
        print(f"\nAUDIO_CREDITS.md atualizado com {len(all_credits)} entradas.")

    print(f"\nResumo: {len(all_credits)} sucesso(s), {len(all_failures)} falha(s).")
    if all_failures:
        for fail in all_failures:
            print(f"  ✗ {fail}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
