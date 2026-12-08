"""Register just the forehead of each named portrait to the vector head.
The resulting grayscale atlas is a tracing guide for the editable paths.
"""
import argparse
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
ART=ROOT/'artifact/v3-roster/style-masters'
# Each tile runs from -0.8 to +0.8 eye spans horizontally, -1.05 to 0 vertically.
SIZE=(160,105)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('portraits',type=Path)
    parser.add_argument('new_portraits',type=Path)
    args=parser.parse_args()
    roster=json.loads((ROOT/'assets/v3/avatars/roster.json').read_text(encoding='utf8'))
    marks=json.loads((ART/'fringe-landmarks.json').read_text())
    w,h=SIZE
    sheet=Image.new('L',(w*7,h*7))
    v,u=np.indices((h,w),dtype='float32')
    u=(u+.5)/100-.8
    v=(v+.5)/100-1.05
    for i,m in enumerate(roster):
        image=Image.open((args.new_portraits if m['generation']=='22期生' else args.portraits)/m['referenceFile']).convert('RGB')
        a,b=np.asarray(marks[m['id']],dtype='float32')
        centre=(a+b)/2
        dx,dy=b-a
        # The face designs have a deeper forehead and taller brows than a photo.
        pu,pv=u,v/1.34
        source=np.asarray(image)
        forehead=cv2.remap(source,centre[0]+dx*pu-dy*pv,centre[1]+dy*pu+dx*pv,cv2.INTER_AREA)
        # Red is the most reliable skin/hair separator under warm stage lighting.
        red=cv2.GaussianBlur(forehead[:,:,0].astype('float32'),(0,0),1.05)
        cheek=float(int(m['referenceSkin'][1:3],16))
        dark=float(np.percentile(red[(abs(u)<.6)&(v<-.43)],17))
        luma=np.uint8(np.clip((red-dark)/(cheek-dark)*255,0,255))
        sheet.paste(Image.fromarray(luma),(i%7*w,i//7*h))
    sheet.save(ART/'fringe-studies.png')


if __name__=='__main__':
    main()
