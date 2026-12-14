"""Fabrique les trois polices d'icônes de Makker à partir de Phosphor (licence MIT).

Pour ajouter une icône : ajouter son nom (https://phosphoricons.com) dans NOMS, puis
    npm i @phosphor-icons/web --prefix <dossier>   et   python scripts/icones.py <dossier>
"""
import re, subprocess, sys, pathlib
NOMS = """arrow-clockwise arrow-left bell calendar-check bicycle calendar-blank camera caret-down caret-left caret-right caret-up
chat-circle chat-circle-text check clock copy dots-three download-simple envelope-simple eye eye-slash file-text flag gear-six gender-female gender-male
handshake image instagram-logo link-simple list-bullets lock-simple magnifying-glass map-pin map-trifold minus
moon mountains navigation-arrow paper-plane-right path pencil-simple person-simple-hike person-simple-run plus prohibit qr-code repeat
seal-check share-network shield-check sign-out sliders-horizontal star sun sun-horizon trash user users-three video-camera warning-circle whatsapp-logo
wifi-slash x""".split()
POIDS = {'regular': ('Phosphor.ttf', 'MakkerIcones'), 'bold': ('Phosphor-Bold.ttf', 'MakkerIconesGras'), 'fill': ('Phosphor-Fill.ttf', 'MakkerIconesPlein')}
src = pathlib.Path(sys.argv[1]) / 'node_modules/@phosphor-icons/web/src'
racine = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '.')
def codes(poids):
    css = (src / poids / 'style.css').read_text(encoding='utf8')
    return {m[1]: m[2] for m in re.finditer(r'\.ph-([a-z0-9-]+):before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css)}
ref = codes('regular'); manque = [n for n in NOMS if n not in ref]
assert not manque, manque
for p in POIDS:
    c = codes(p); assert all(c.get(n) == ref[n] for n in NOMS), p
sortie = racine / 'assets/fonts'; sortie.mkdir(parents=True, exist_ok=True)
from fontTools import subset
from fontTools.ttLib import TTFont
for p, (f, nom) in POIDS.items():
    o = subset.Options(); o.layout_features = []; o.name_IDs = ['*']; o.notdef_outline = False
    t = TTFont(src / p / f); s = subset.Subsetter(o); s.populate(unicodes=[int(ref[n], 16) for n in NOMS]); s.subset(t)
    # La marge gauche annoncée doit être celle du dessin, sinon l'iPhone colle l'icône à gauche de sa case.
    for g in t.getGlyphOrder():
        d = t['glyf'][g]; d.recalcBounds(t['glyf'])
        t['hmtx'][g] = (t['hmtx'][g][0], getattr(d, 'xMin', 0) or 0)
    for r in t['name'].names:
        if r.nameID in (1, 4, 6, 16): r.string = nom
    t.save(sortie / f'{nom}.ttf'); print(nom, (sortie / f'{nom}.ttf').stat().st_size, 'octets')
(sortie / 'PHOSPHOR-LICENSE.txt').write_text((src.parent / 'LICENSE').read_text(encoding='utf8'), encoding='utf8')
l = '\n'.join(f"  '{n}': 0x{ref[n]}," for n in NOMS)
(racine / 'theme/icones.ts').write_text(f"""// Fichier généré par scripts/icones.py : ne pas modifier à la main.
// Icônes Phosphor (licence MIT), réduites à celles dont Makker se sert.
export const ICONES = {{
{l}
}} as const;

export type NomIcone = keyof typeof ICONES;
""", encoding='utf8')
