"""Banque de photos Makker : noir et blanc teinté navy, deux tailles par photo, et la liste pour l'app.

Règle de Makker : on ne montre que des gens qui font du sport ensemble, au moins deux.

Pour ajouter une photo :
  1. la déposer dans design/photos/route, vtt, trail ou running (dossier local, jamais dans le dépôt public) ;
  2. python scripts/photos.py
  3. ajuster son cadrage dans scripts/photos.json (x et y : le point à garder au centre, de 0 à 1), puis relancer ;
  4. déposer les nouveaux fichiers de design/photos/banque dans Supabase (Storage > banque-photos).

« clarte » (1,4 par exemple) éclaircit une photo trop sombre. « effacer » cache un logo : la licence des photos ne couvre pas les marques.
Une photo déjà convertie n'est pas refaite ; pour la refaire : python scripts/photos.py route-2
"""
import json, pathlib, re, sys
from PIL import Image, ImageFilter, ImageOps

RACINE = pathlib.Path(__file__).parent.parent
PHOTOS, BANQUE, REGLAGES = RACINE / 'design/photos', RACINE / 'design/photos/banque', RACINE / 'scripts/photos.json'
SPORTS = ['route', 'vtt', 'trail', 'running']
# Courbe de contraste : des noirs plus profonds, des blancs plus francs.
POINTS = [(0, 0), (40, 30), (105, 100), (160, 178), (215, 244), (255, 255)]


def courbe(v):
    for (x0, y0), (x1, y1) in zip(POINTS, POINTS[1:]):
        if v <= x1:
            return round(y0 + (y1 - y0) * (v - x0) / (x1 - x0))


def effacer(image, zones):
    """Cache un logo : [gauche, haut, droite, bas, dx, dy] en pixels, recouvert par ce qui est à (dx, dy) à côté."""
    for x0, y0, x1, y1, dx, dy in zones:
        voisin = image.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy))
        masque = Image.new('L', voisin.size, 0)
        masque.paste(255, (6, 6, voisin.width - 6, voisin.height - 6))
        image.paste(voisin, (x0, y0), masque.filter(ImageFilter.GaussianBlur(4)))
    return image


def makker(image, clarte=1):
    gris = ImageOps.autocontrast(image.convert('L'), cutoff=(.6, .4))
    gris = gris.point([courbe(255 * (v / 255) ** (1 / clarte)) for v in range(256)])
    return ImageOps.colorize(gris, '#0B0C1C', '#FAFAFC')


reglages = json.loads(REGLAGES.read_text(encoding='utf8'))
refaire = set(sys.argv[1:])
BANQUE.mkdir(parents=True, exist_ok=True)
for sport in SPORTS:
    for f in sorted((PHOTOS / sport).glob('*')):
        if f.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
            continue
        nom = re.sub(r'[^a-z0-9]+', '-', f.stem.lower()).strip('-')
        if nom not in reglages:
            reglages[nom] = {'sport': sport, 'x': .5, 'y': .5, 'zoomMini': 1.3, 'auteur': 'à compléter', 'source': 'à compléter'}
            print('nouvelle :', nom, '(cadrage à régler dans scripts/photos.json)')
        if (BANQUE / f'{nom}.jpg').exists() and (nom not in refaire or 'retouche' in reglages[nom]):
            continue
        photo = makker(effacer(ImageOps.exif_transpose(Image.open(f)).convert('RGB'), reglages[nom].get('effacer', [])), reglages[nom].get('clarte', 1))
        # La vignette est agrandie dans l'app (zoomMini) : on la fait plus large d'autant, pour qu'elle reste nette.
        mini = min(900, round(320 * reglages[nom]['zoomMini']))
        for suffixe, largeur, qualite in (('', 1200, 80), ('-mini', mini, 78)):
            photo.resize((largeur, round(photo.height * largeur / photo.width)), Image.LANCZOS).save(
                BANQUE / f'{nom}{suffixe}.jpg', quality=qualite, optimize=True, progressive=True)
        print('convertie :', nom)
REGLAGES.write_text('{\n' + ',\n'.join(
    f'  {json.dumps(n)}: ' + re.sub(r'^\{(.*)\}$', r'{ \1 }', json.dumps(r, ensure_ascii=False)) for n, r in reglages.items()) + '\n}\n', encoding='utf8')

lignes = []
for nom, r in reglages.items():
    f = BANQUE / f'{nom}.jpg'
    if not f.exists():
        print('absente :', nom)
        continue
    i = Image.open(f)
    options = ''.join(f', {k}: {json.dumps(r[k])}' if k != 'moment' else f", moment: '{r[k]}'" for k in ('zoom', 'zoomMini', 'moment') if k in r)
    lignes.append(f"  {{ nom: '{nom}', sport: '{r['sport']}', ratio: {round(i.width / i.height, 3)}, x: {r['x']}, y: {r['y']}{options} }},")
(RACINE / 'lib/banque.ts').write_text("""// Fichier généré par scripts/photos.py : ne pas modifier à la main. Les réglages sont dans scripts/photos.json.
import type { Photo } from './photos';

export const BANQUE: Photo[] = [
""" + '\n'.join(lignes) + '\n];\n', encoding='utf8')
print(len(lignes), 'photos dans lib/banque.ts')
