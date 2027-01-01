"""Generate offline Wardrobe Lab from repository source; no dependencies."""
from pathlib import Path
import json,re
here=Path(__file__).resolve().parent
app=here.parent.parent
html=(here/'index.html').read_text()
def css(m):return '<style>'+ (here/m.group(1)).resolve().read_text()+'</style>'
html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',css,html)
catalog=json.loads((app/'data/wardrobe-catalog.json').read_text())
rules=json.loads((app/'data/wardrobe-rules.json').read_text())
doll=app/'modules/paper-doll'
assets={str(p.relative_to(doll)):p.read_text() for p in (doll/'assets').rglob('*.svg')}
def script(m):
    code=(here/m.group(1)).resolve().read_text()
    return '<script>'+code.replace('</script','<\\/script')+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',script,html)
payload='<script>globalThis.VGLabCatalog='+json.dumps(catalog,ensure_ascii=False).replace('<','\\u003c')+';globalThis.VGLabRules='+json.dumps(rules,ensure_ascii=False).replace('<','\\u003c')+';globalThis.VGLabAssets='+json.dumps(assets).replace('<','\\u003c')+';globalThis.VGLabAssetResolver=(path)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(globalThis.VGLabAssets[path]||"");</script>'
html=html.replace('</head>',payload+'</head>')
# Restrict standalone network and persistence by architecture and CSP; no external resources.
html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'">')
(here/'wardrobe-lab-standalone.html').write_text(html)
