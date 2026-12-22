# Builds the two woff2 files the site sets AnTT in: JuliaMono (OFL) cut down to
# ASCII and the symbols the index uses. The full files are 1 MB per weight.
# Run after `npm run data`, with the JuliaMono webfonts in a folder:
#   JULIAMONO_DIR=... uv run --no-project --with fonttools --with brotli python scripts/subset-symbol-fonts.py
import glob
import json
import os
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = Path(os.environ["JULIAMONO_DIR"])
WEIGHTS = {"Regular": "antt-mono-regular", "SemiBold": "antt-mono-semibold"}
ASCII = set(range(0x20, 0x7F))
# What the search field accepts beyond the index: the spellings a reader may paste.
TYPED = {ord(symbol) for symbol in "→↔≡≢≤≥∷∧∨¬×⊎⊥⊤⊢λ∀∃Σℕℤℓ◌…·"}


def used_characters():
    texts = []
    for path in glob.glob(str(ROOT / "public/api/v1/lemma/*.json")):
        lemma = json.load(open(path))
        texts.append(json.dumps([lemma["card"], lemma["howToImport"]], ensure_ascii=False))
    return {ord(symbol) for text in texts for symbol in set(text)}


wanted = used_characters() | ASCII | TYPED
for weight, name in WEIGHTS.items():
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["ccmp", "mark", "mkmk"]
    # The licence reserves the name JuliaMono for unmodified copies.
    options.name_IDs = [0, 13, 14]
    font = subset.load_font(str(SOURCE_DIR / f"JuliaMono-{weight}.woff2"), options)
    missing = wanted - set(font["cmap"].getBestCmap())
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(wanted - missing))
    subsetter.subset(font)
    target = ROOT / f"src/fonts/{name}.woff2"
    subset.save_font(font, str(target), options)
    print(name, target.stat().st_size, "bytes; not in the font:", "".join(map(chr, sorted(missing))) or "none")
