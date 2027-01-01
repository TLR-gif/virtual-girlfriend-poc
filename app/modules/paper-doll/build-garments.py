"""Rebuild original 180 x 330 wardrobe SVGs for the fixed frontal mannequin."""
from pathlib import Path
from html import escape
ROOT=Path(__file__).parent/'assets'/'garments'
ROOT.mkdir(exist_ok=True,parents=True)
def mix(c,k,t):return '#'+''.join(f'{round(int(c[i:i+2],16)*(1-t)+k*t):02x}' for i in (1,3,5))
def path(d,fill='url(#cloth)',stroke='url(#edge)',w=.65,extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'
def line(d,light=False,w=.75):return path(d,'none','#ffffff' if light else 'url(#edge)',w,'opacity=".51"')
def circle(x,y,r=1.1,fill='#d3c6b3'):return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="url(#edge)" stroke-width=".35"/>'
def write(name,color,shapes):
    dark=mix(color,0,.37);mid=mix(color,0,.14);light=mix(color,255,.32)
    defs=f'<defs><linearGradient id="cloth" x1="0" x2="1" y1="0" y2=".16"><stop stop-color="{dark}"/><stop offset=".18" stop-color="{color}"/><stop offset=".43" stop-color="{light}"/><stop offset=".68" stop-color="{color}"/><stop offset="1" stop-color="{mid}"/></linearGradient><linearGradient id="edge"><stop stop-color="{dark}"/><stop offset="1" stop-color="{mid}"/></linearGradient><linearGradient id="trim" x1="0" x2="0" y1="0" y2="1"><stop stop-color="{color}"/><stop offset="1" stop-color="{dark}"/></linearGradient></defs>'
    (ROOT/f'{name}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 330"><title>{escape(name.replace("_"," "))}</title>{defs}{shapes}</svg>\n')
# Torso garments: shoulders 56–124, elbow 45–135, wrist 42–138, hem 143–150.
def top(long=False,hem=146):
    if long:return f'M78 63 Q90 74 102 63 L122 68 Q129 72 131 84 L139 139 L138 150 L121 151 L112 105 Q109 125 112 {hem} Q90 {hem+2} 68 {hem} Q71 125 68 105 L59 151 L42 150 L41 139 L49 84 Q51 72 58 68Z'
    return f'M78 63 Q90 74 102 63 L122 68 Q130 72 133 97 L114 103 L110 94 Q106 121 112 {hem} Q90 {hem+2} 68 {hem} Q74 121 70 94 L66 103 L47 97 Q50 72 58 68Z'
def topseams(long=False,hem=146):
    return line(f'M69 {hem-4} Q90 {hem-2} 111 {hem-4}',True)+line('M58 69 Q65 78 68 92 M122 69 Q115 78 112 92',False)+ (line('M43 143 L60 145 M120 145 L137 143',True) if long else line('M49 94 L65 99 M115 99 L131 94',True))
def collar():return path('M77 63 L70 78 L87 73 L90 78 L93 73 L110 78 L103 63 Q90 72 77 63Z','url(#trim)')+line('M90 78 V145',True)
def neck():return line('M77 65 Q90 79 103 65',True,1.8)
for name,c,long in [('tshirt','#94a7a4',False),('top_generic','#ae8799',False),('sweater','#647d95',True),('hoodie','#887da1',True),('shirt','#e9e9df',True)]:
    shapes=path(top(long))+topseams(long)+(collar() if name=='shirt' else neck())
    if name=='shirt':shapes+= ''.join(circle(90,y,.85,'#d1d1c9') for y in range(84,144,10))+path('M98 88 H109 V101 Q104 104 98 101Z','url(#cloth)')+line('M99 90 H108',True)
    if name=='hoodie':shapes+=path('M75 66 Q74 59 81 60 Q90 64 99 60 Q106 59 105 66 L90 79Z','url(#trim)')+line('M83 76 V102 M97 76 V102',True,1.4)+path('M80 119 H100 L106 135 H74Z','url(#cloth)')+line('M79 120 L75 131 M101 120 L105 131',True)
    if name=='sweater':shapes+=line('M69 137 Q90 139 111 137',True,1.3)+''.join(line(f'M{x} 140 V146',False,.35) for x in range(72,110,4))
    write(name,c,shapes)
# Open front garments. Each side drawn as a real separate panel, not just clipped.
def outer(hem,closed=False):
    left=f'M78 63 L57 68 Q50 72 49 84 L41 139 L42 150 L59 152 L68 106 Q70 123 67 139 L{63 if hem>180 else 67} {hem} Q76 {hem+2} 88 {hem} L88 78Z'
    right=f'M102 63 L123 68 Q130 72 131 84 L139 139 L138 150 L121 152 L112 106 Q110 123 113 139 L{117 if hem>180 else 113} {hem} Q104 {hem+2} 92 {hem} L92 78Z'
    shapes=path(left)+path(right)
    if closed:shapes+=path(f'M78 63 Q90 79 102 63 L106 {hem} Q90 {hem+2} 74 {hem}Z')
    return shapes+line('M43 144 L60 146 M120 146 L137 144',True)+line(f'M68 {hem-4} L87 {hem-4} M93 {hem-4} L112 {hem-4}',True)
for name,c,hem in [('shirt-open','#e9e9df',146),('jacket','#465970',153),('coat','#967a60',220),('cardigan','#ae8d6d',155),('robe','#a7a0bb',222)]:
    for closed in ([False] if name=='shirt-open' else [False,True]):
        shapes=outer(hem,closed)
        if name in ['jacket','coat']:shapes+=path('M78 64 L68 79 L78 83 L73 92 L88 111 L88 82Z','url(#trim)')+path('M102 64 L112 79 L102 83 L107 92 L92 111 L92 82Z','url(#trim)')+line('M72 127 H84 M96 127 H108',True,2)
        elif name=='cardigan':shapes+=line(f'M78 65 L87 82 V{hem} M102 65 L93 82 V{hem}',True,2)
        elif name=='robe':shapes+=path('M77 64 L69 74 L84 106 L88 96Z','url(#trim)')+path('M103 64 L111 74 L96 106 L92 96Z','url(#trim)')+path('M65 136 Q90 140 115 136 L115 145 Q90 149 65 145Z','url(#trim)')+path('M85 140 L91 136 L97 142 L92 149 L85 147Z','url(#cloth)')
        else:shapes+=path('M77 63 L68 78 L87 84 L88 77Z','url(#trim)')+path('M103 63 L112 78 L93 84 L92 77Z','url(#trim)')
        if closed:shapes+=line(f'M90 83 V{hem}',False)+''.join(circle(90,y,.95) for y in range(94,min(hem,177),14))
        write(name+('-closed' if closed else ''),c,shapes)
# Fitted and sleeveless layers.
tank='M77 63 L82 79 Q90 88 98 79 L103 63 L113 69 Q107 83 112 101 L112 146 Q90 149 68 146 L68 101 Q73 83 67 69Z'
write('tank','#c7a47e',path(tank)+line('M77 65 L82 79 Q90 88 98 79 L103 65',True,1.3)+line('M69 142 Q90 145 111 142',True))
write('vest','#596079',path('M77 63 L90 86 L103 63 L115 69 Q107 84 112 101 L112 144 L96 150 L90 145 L84 150 L68 144 L68 101 Q73 84 65 69Z')+line('M90 88 V144',True)+''.join(circle(90,y) for y in range(96,140,11))+line('M73 122 H84 M96 122 H107',True,1.3))
# Lower pieces use the exact same hip/knee/ankle envelope as the sculptural legs.
def pants(end=294):
    short=end<240
    return f'M67 139 Q90 142 113 139 L116 165 Q116 182 111 201 L{112 if short else 109} {end} H92 L90 {179 if short else 185} L88 {end} H{68 if short else 71} L69 201 Q64 182 64 165Z' if not short else f'M67 139 Q90 142 113 139 L116 165 Q116 180 111 {end} H93 L90 181 L87 {end} H69 Q64 180 64 165Z'
def waistband(y=140):return path(f'M67 {y} Q90 {y+3} 113 {y} L114 {y+7} Q90 {y+10} 66 {y+7}Z','url(#trim)')
for name,c,end in [('trousers','#567b99',294),('shorts','#679494',208),('swim_bottom','#398b96',196),('boxers','#8c8caa',184),('tights','#87899b',295)]:
    shapes=path(pants(end))+waistband()
    if name in ['trousers','shorts']:shapes+=line('M90 148 V174 Q90 179 87 181 M70 149 Q70 158 80 165 M110 149 Q110 158 100 165',True)+circle(90,145,.9)+line(f'M72 182 Q77 210 77 {end-2} M108 182 Q103 210 103 {end-2}',False,.55)
    if name=='swim_bottom':shapes+=line('M85 145 Q90 157 95 145',True,1.4)
    if name=='tights':shapes+=path('M73 290 L88 290 L88 306 H64 Q60 300 73 290Z M92 290 L107 290 Q120 300 116 306 H92Z')
    shapes+=line(f'M69 {end-3} H87 M93 {end-3} H111',True,.65)
    write(name,c,shapes)
write('briefs','#9b86af',path('M66 142 Q90 145 114 142 L111 159 Q107 169 99 173 L90 181 L81 173 Q73 169 69 159Z')+waistband(142)+line('M70 160 Q80 162 89 179 M110 160 Q100 162 91 179',True,.9))
# Skirts/dresses: distinct silhouettes, seam/panel details.
write('skirt','#a47998',path('M67 140 Q90 143 113 140 L132 221 Q90 232 48 221Z')+waistband()+line('M79 149 L68 222 M90 150 V226 M101 149 L112 222',True,.8)+line('M51 218 Q90 229 129 218',True))
def dress(hem=224):
    return f'M77 63 L90 77 L103 63 L116 70 Q109 84 114 103 Q106 120 103 132 L133 {hem} Q90 {hem+10} 47 {hem} L77 132 Q74 120 66 103 Q71 84 64 70Z'
write('dress','#ac667f',path(dress())+line('M77 132 Q90 135 103 132',True,1.4)+line('M78 136 L66 225 M102 136 L114 225',False)+line('M50 221 Q90 230 130 221',True))
write('nightgown','#b6a3c6',path('M77 64 L83 82 Q90 85 97 82 L103 64 L110 67 L105 91 Q112 106 108 126 L126 222 Q90 232 54 222 L72 126 Q68 106 75 91 L70 67Z')+line('M75 90 Q90 98 105 90',True,1.1)+line('M57 219 Q90 228 123 219',True,2))
write('jumpsuit','#797da4',path(pants())+path(tank)+path('M66 140 Q90 143 114 140 V149 Q90 152 66 149Z','url(#trim)')+line('M90 83 V140 M72 151 L81 162 M108 151 L99 162',True)+circle(90,145))
write('swimsuit','#3f9aa4',path('M77 63 L84 82 Q90 88 96 82 L103 63 L112 68 Q106 85 112 103 L107 128 Q107 142 114 150 L110 164 L90 181 L70 164 L66 150 Q73 142 73 128 L68 103 Q74 85 68 68Z')+line('M77 65 L84 82 Q90 88 96 82 L103 65 M69 150 Q79 161 89 178 M111 150 Q101 161 91 178',True,1.1))
for name,c in [('bra','#a38eb9'),('swim_top','#3f9aa4')]:
    write(name,c,path('M73 75 L78 75 L81 91 Q85 87 90 94 Q95 87 99 91 L102 75 H107 L110 94 L112 109 Q101 116 90 108 Q79 116 68 109 L70 94Z')+line('M70 105 Q80 110 90 104 Q100 110 110 105',True,.8)+line('M74 76 L77 93 M106 76 L103 93',True))
# Shoes and boots: left/right feet aligned to the sculptural ankles.
shoe='M74 289 L87 289 L89 301 Q90 307 85 309 H65 Q60 309 63 301 Q66 295 74 289Z M106 289 L93 289 L91 301 Q90 307 95 309 H115 Q120 309 117 301 Q114 295 106 289Z'
sole=path('M64 304 H89 L88 309 H64Z M91 304 H116 L116 309 H92Z','url(#trim)')
for name,c in [('shoes','#404650'),('sneakers','#e4e6e5'),('slippers','#aa879a')]:
    shapes=path(shoe)+sole+line('M72 295 Q80 293 87 297 M108 295 Q100 293 93 297',True)
    if name=='sneakers':shapes+=path('M65 304 H88 V309 H64Z M92 304 H115 L116 309 H92Z','#d4d7da')+''.join(line(f'M75 {y} H85 M95 {y} H105',False,1.15) for y in range(294,302,2))
    if name=='slippers':shapes+=path('M65 300 Q73 292 88 299 L89 306 H64Z M92 299 Q107 292 115 300 L116 306 H91Z','url(#cloth)')
    write(name,c,shapes)
write('boots','#795c4c',path('M72 251 Q80 248 89 251 L89 301 Q90 307 85 309 H64 Q60 306 65 299 L75 288Z M108 251 Q100 248 91 251 L91 301 Q90 307 95 309 H116 Q120 306 115 299 L105 288Z')+sole+line('M74 255 H88 M92 255 H106 M78 256 V289 M102 256 V289',True))
write('socks','#e1e3e5',path('M72 267 Q80 269 89 267 L88 306 H64 Q60 302 74 290Z M108 267 Q100 269 91 267 L92 306 H116 Q120 302 106 290Z')+line('M73 271 H88 M92 271 H107',False,1.4))
write('sandals','#b58f67',path('M64 303 Q75 295 88 302 L89 308 H64Z M92 302 Q105 295 116 303 L116 308 H91Z','url(#trim)')+path('M74 289 L87 289 L88 294 L73 294Z M93 289 L106 289 L107 294 L92 294Z')+path('M67 297 Q77 293 88 297 L88 302 Q76 298 65 302Z M92 297 Q103 293 113 297 L115 302 Q104 298 92 302Z'))
# Accessories, all in fixed rig coordinates; headgear scaled about common face anchor in JS.
write('belt','#635044',path('M66 139 Q90 142 114 139 L114 147 Q90 151 66 147Z')+path('M85 139 H95 V150 H85Z','#c6ab72')+path('M87 141 H93 V148 H87Z','#655244'))
write('tie','#8e4660',path('M85 75 H95 L98 84 L94 91 L101 133 L90 144 L79 133 L86 91 L82 84Z')+line('M86 89 H94 M90 93 V135',True))
write('scarf','#c38655',path('M72 57 Q90 67 108 57 L114 72 Q104 80 99 78 L108 121 H94 L90 79 Q77 80 66 72Z')+line('M69 70 Q91 77 111 69 M97 115 H106',True))
write('shawl','#bd9c98',path('M61 65 Q90 77 119 65 L130 99 Q116 118 105 120 L90 86 L75 120 Q64 118 50 99Z')+line('M53 98 Q65 115 75 116 M127 98 Q115 115 105 116',True))
write('hat','#5b7088',path('M67 31 Q66 12 77 9 Q90 4 103 9 Q114 12 113 31Z')+path('M67 26 H113 V32 H67Z','url(#trim)')+path('M52 32 Q90 29 128 32 L131 37 Q90 40 49 37Z'))
write('glasses','#9bc1d1',path('M69 30 Q80 27 88 32 L87 41 Q78 45 71 40Z','#b7d4da','#40515b',1.7)+path('M92 32 Q100 27 111 30 L109 40 Q102 45 93 41Z','#b7d4da','#40515b',1.7)+path('M88 34 Q90 32 92 34 M69 32 L66 30 M111 32 L114 30','none','#40515b',1.5))
write('mask','#79768f',path('M69 29 Q90 36 111 29 L109 45 Q101 49 90 41 Q79 49 71 45Z')+line('M72 32 Q80 36 87 35 M93 35 Q100 36 108 32',True))
write('jewelry','#d4ae64',path('M78 64 Q90 90 102 64','none','#d4ae64',1.2)+path('M90 78 L94 82 L90 87 L86 82Z','#d7bb78','#8a7043'))
write('gloves','#65566c',path('M43 141 L61 143 L58 152 L55 163 Q53 169 50 166 L49 160 L47 166 Q43 165 40 158 L40 151Z M137 141 L119 143 L122 152 L125 163 Q127 169 130 166 L131 160 L133 166 Q137 165 140 158 L140 151Z')+line('M43 145 L60 147 M120 147 L137 145',True))
write('pocket_square','#e7dfca',path('M102 90 L105 84 L109 90 L113 87 V97 H102Z')+line('M102 95 H113',True))
write('apron','#798e86',path('M79 71 H101 L105 110 L121 214 Q90 218 59 214 L75 110Z')+path('M78 155 H102 V175 Q90 179 78 175Z','url(#cloth)')+line('M78 158 H102 M63 210 Q90 214 117 210',True)+path('M65 137 Q90 141 115 137 V143 Q90 147 65 143Z','url(#trim)'))
write('towel','#c4bed4',path('M66 91 Q90 94 114 91 L122 212 Q90 218 58 212Z')+line('M106 93 L96 214 M61 207 Q90 212 119 207',True,2))
