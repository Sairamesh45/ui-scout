import json
import sys
from PIL import Image, ImageOps

def fingerprint(file):
    with Image.open(file) as image:
        small = ImageOps.grayscale(image).resize((9, 8), Image.Resampling.LANCZOS)
        pixels = small.tobytes()
        bits = [pixels[y*9+x] > pixels[y*9+x+1] for y in range(8) for x in range(8)]
        color = image.convert('RGB').resize((4,4), Image.Resampling.BOX)
        return {'hash': format(int(''.join('1' if bit else '0' for bit in bits),2),'016x'),
                'colors': list(color.tobytes())}

request = json.load(sys.stdin)
if request['op'] == 'crop':
    with Image.open(request['file']) as image:
        x,y,w,h = [request['region'][key] for key in ('x','y','w','h')]
        if not all(type(n) is int for n in (x,y,w,h)) or min(x,y)<0 or min(w,h)<1 or x+w>image.width or y+h>image.height:
            raise ValueError('Region is outside screenshot')
        image.crop((x,y,x+w,y+h)).save(request['output'],'PNG')
    print('true')
else:
    print(json.dumps([fingerprint(f) for f in request['files']]))

