# Rebuilding the header and receipt

The SVGs in `assets/` draw their text as outlines (GitHub won't load web fonts
inside README images), so you edit them here instead of by hand.

```sh
pip install -r tools/requirements.txt
tools/fetch-fonts.sh              # Archivo, Kalam and Martian Mono (OFL), via npm
python3 tools/build_receipt.py    # edit HEADER / ITEMS / TOTAL at the top first
python3 tools/build_header.py     # edit NAME / LINE_1 / LINE_2 at the top first
```

Commit the changed files in `assets/`. The stats cards and the snake don't need
this: the workflow rebuilds them every day. Run `python3 tools/build_glyphs.py`
only if you change the fonts those cards use.
