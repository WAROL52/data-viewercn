#!/usr/bin/env python3
"""Adds message keys to src/model/i18n.ts in both languages: add-messages.py key|english|french ..."""
import json
import sys

path = "src/model/i18n.ts"
text = open(path).read()
english, french = [], []
for arg in sys.argv[1:]:
    key, en, fr = arg.split("|")
    english.append(f'  "{key}": {json.dumps(en, ensure_ascii=False)},')
    french.append(f'  "{key}": {json.dumps(fr, ensure_ascii=False)},')
marker_en = "} as const\n\nexport type MessageKey"
marker_fr = "\n}\n\nexport type MessageParams"
text = text.replace(marker_en, "\n".join(english) + "\n" + marker_en, 1)
text = text.replace(marker_fr, "\n" + "\n".join(french) + marker_fr, 1)
open(path, "w").write(text)
