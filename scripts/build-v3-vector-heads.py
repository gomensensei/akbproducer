"""Fit editable hair silhouettes and colour planes to the approved design guides.

Eyes, brows, nose, lips, cheeks and jaw are drawn as separate animation paths
by avatarVector.js. No portrait pixels are embedded in the artwork.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'artifact/v3-roster/style-masters'
DEST = ROOT / 'assets/v3/avatars'
FRONT_STUDIES = ('25','26','27','29')
# Fringes reviewed against the named portraits. Each value is the lowest
# hair tip in the central brow area, relative to the eye-to-chin distance.
FRINGE_TIPS = {
    '8':-.15,'11':-.15,'14':-.10,'18':-.06,'19':-.11,'21':-.13,
    '25':-.07,'26':-.08,'27':-.10,'28':-.12,'29':-.11,'46':-.08,
    '48':-.09,'50':-.10,'53':-.08,'55':-.07,
}

# The original open parts frame the whole forehead. The other members use
# their registered portrait as a drawing guide inside the brow/temple area.
OPEN_PARTS={'30','36','51','54'}


# End position, half breadth, end height, and bend of each ink ribbon.
# Negative bend carries a lock leftwards as it comes over the forehead.
# The last narrow strokes sit against a larger lock rather than in an
# evenly spaced row. A reversed part mirrors the whole cut.
CUTS={
    'veil':[(-.52,.095,-.13,-.23),(-.23,.057,-.18,-.14),(-.01,.025,-.145,-.07),(.13,.056,-.11,.06),(.38,.089,-.16,.13),(.52,.072,-.10,.19)],
    'sweep':[(-.53,.084,-.12,-.29),(-.24,.045,-.18,.10),(-.06,.031,-.135,.14),(.16,.092,-.10,.21),(.39,.112,-.14,.25),(.53,.055,-.18,.19)],
    'crop':[(-.52,.12,-.11,-.14),(-.32,.094,-.15,-.095),(-.16,.036,-.11,-.04),(.055,.113,-.13,.06),(.28,.085,-.17,.09),(.48,.12,-.10,.18)],
    'part':[(-.54,.087,-.10,-.24),(-.34,.055,-.16,-.21),(-.13,.018,-.19,-.15),(.15,.047,-.15,.18),(.34,.089,-.105,.22),(.53,.084,-.14,.27)],
    'curtain':[(-.54,.085,-.14,-.21),(-.11,.035,-.19,.16),(.075,.090,-.14,.18),(.23,.105,-.10,.27),(.41,.115,-.135,.26),(.55,.070,-.17,.26)],
}
# Variant, orientation, sideways shift and change in the length of the ends,
# taken from the named reference at the scale of the eyes.
STYLES={
'1':('sweep',1,.00,.016),'3':('crop',1,-.02,-.015),'5':('part',-1,.06,.012),
'6':('sweep',1,.025,-.016),'7':('crop',-1,-.02,-.003),'8':('part',-1,.02,-.048),
'9':('veil',1,.00,-.025),'10':('veil',-1,.015,.012),'11':('part',1,-.015,-.035),
'12':('crop',1,.025,.015),'13':('sweep',1,.03,-.016),'14':('veil',1,-.04,-.035),
'18':('curtain',1,-.025,.02),'19':('crop',1,.015,.004),'20':('curtain',1,-.06,.018),
'21':('sweep',1,-.025,.008),'22':('curtain',1,.04,-.024),'23':('curtain',1,.01,.01),
'24':('veil',-1,.005,-.005),'25':('curtain',1,-.048,.003),'26':('crop',-1,-.035,.018),
'27':('veil',1,.025,.006),'28':('curtain',-1,-.02,.017),'29':('part',1,-.025,.01),
'31':('crop',1,.00,.003),'32':('part',-1,.015,-.02),'33':('curtain',-1,-.005,-.008),
'34':('part',1,-.01,-.01),'35':('curtain',1,-.01,.02),'37':('veil',-1,-.035,-.025),
'38':('part',1,.025,-.01),'39':('veil',1,-.025,.015),'40':('veil',-1,.01,-.012),
'41':('part',-1,-.03,-.003),'42':('curtain',-1,.02,.017),'45':('sweep',-1,-.04,-.01),
'46':('crop',1,-.035,-.006),'47':('curtain',1,.025,-.018),'48':('veil',-1,-.01,.014),
'49':('sweep',1,.035,.004),'50':('veil',-1,-.018,-.02),'52':('sweep',1,-.025,-.01),
'53':('crop',1,-.045,.012),'55':('curtain',-1,.035,.018),'56':('crop',1,.006,-.003),
}

# Inner edges of the original face-framing locks, read across four rows of
# the registered drawing (outer brow, upper lid, eye corner, cheek). Left
# and right are measured separately because the parts are asymmetric.
TEMPLE_TRACES={
    '3': ((.46,.53,.57,.63),(.45,.50,.55,.58)),
    '10':((.50,.56,.59,.63),(.45,.52,.56,.65)),
    '14':((.49,.55,.60,.66),(.44,.51,.56,.63)),
    '19':((.46,.51,.55,.60),(.43,.49,.53,.59)),
    '25':((.44,.50,.54,.60),(.40,.48,.54,.56)),
    '30':((.49,.53,.56,.60),(.45,.50,.53,.58)),
    '31':((.45,.53,.60,.63),(.44,.52,.58,.63)),
    '35':((.44,.51,.56,.64),(.43,.51,.56,.64)),
    '34':((.43,.51,.56,.60),(.43,.51,.55,.60)),
    '37':((.51,.57,.61,.64),(.42,.49,.54,.58)),
    '45':((.44,.52,.56,.60),(.42,.48,.54,.62)),
    '49':((.48,.53,.58,.60),(.43,.47,.52,.58)),
    '52':((.42,.51,.58,.64),(.42,.49,.53,.64)),
    '53':((.64,.68,.70,.70),(.44,.50,.54,.67)),
}


def trace_temples(hair, source, u, v, member_id):
    # The eyelid/brow cleanup above the cheek can remove the *middle* of
    # a long lock. Trace across it from the uncut master, restricting the
    # trace to the hair side of the eye and feathering into the new crown.
    def distance(mask):
        ink=mask.astype('uint8')
        return (cv2.distanceTransform(ink,cv2.DIST_L2,5)
                -cv2.distanceTransform(1-ink,cv2.DIST_L2,5))*(u[0,1]-u[0,0])
    traces=TEMPLE_TRACES[member_id]
    inner=np.where(u<0,np.interp(v,[-.32,-.095,.025,.175],traces[0]),
                       np.interp(v,[-.32,-.095,.025,.175],traces[1]))
    traced=source & (abs(u)>inner)
    span=1/(u[0,1]-u[0,0])
    # Short horizontal marks joined to an otherwise vertical lock are the
    # guide's outer lashes. They already have their own animated layer.
    brush=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,2*max(2,round(.031*span))+1))
    cleaned=cv2.morphologyEx(traced.astype('uint8'),cv2.MORPH_OPEN,brush).astype(bool)
    traced=np.where((v>-.24)&(v<.05),cleaned,traced)
    weight=np.clip((abs(u)-.445)/.065,0,1)*np.clip((1.02-abs(u))/.12,0,1)
    # Mizushima's open part begins well above the brow; its fine inner lock
    # starts on that hairline. Below the earlobe keep the original jaw ink.
    root=.76 if member_id=='30' else .46
    bottom=np.where((member_id=='10')&(u<0),.48,.32)
    weight*=np.clip((v+root)/.19,0,1)*np.clip((bottom-v)/.09,0,1)
    out=(distance(hair)*(1-weight)+distance(traced)*weight)>0
    if member_id in ('35','52'):
        # The painted outer lashes touch these tips. Trace the tapered
        # section by hand, from the outer brow to just in front of the ear.
        sides=(-1,1) if member_id=='35' else (1,)
        for side in sides:
            if member_id=='35':
                xs=(.55,.60,.655,.70,.772) if side<0 else (.56,.62,.67,.72,.76)
                tip=.232 if side<0 else .205
            else:
                xs=(.57,.625,.678,.735,.792)
                tip=.235
            levels=(-.24,-.10,.025,.12,tip)
            mid=np.interp(v,levels,xs)
            width=np.interp(v,levels,(.102,.072,.048,.030,.003))
            lock=(width-abs(u*side-mid))
            lock=np.minimum(lock,tip-v)
            # The outer edge of the edit stops inside the near side of the
            # ear, so the far side, earlobe and hair behind it stay separate.
            blend=np.clip((side*u-.445)/.075,0,1)*np.clip((.86-side*u)/.055,0,1)
            blend*=np.clip((v+.23)/.10,0,1)*np.clip((.34-v)/.065,0,1)
            out=(1-blend)*distance(out)+blend*lock>0
    # Closed flecks between the restored root and its colour plane should
    # read as a single lock. Keep the large openings at the forehead/ears.
    count, labels, stats, _=cv2.connectedComponentsWithStats((~out).astype('uint8'))
    for i in range(1,count):
        x,y,w,h,area=stats[i]
        at=(y+h//2,x+w//2)
        if 0.45<abs(u[at])<.82 and -.51<v[at]<.04 and area<.021*span**2:
            out[labels==i]=True
    return out


def fringe_design(hair, shape, u, v, study, member_id):
    blurred=cv2.GaussianBlur(study.astype('float32')/255,(0,0),2)
    open_part=member_id in OPEN_PARTS
    sx=np.float32((u+.8)*100-.5)
    sy=np.float32((np.minimum(v,-.33)+1.05)*100-.5)
    ridges=np.zeros_like(u)
    if open_part:
        mask=(blurred<.43).astype('uint8')
        signed=cv2.distanceTransform(mask,cv2.DIST_L2,5)-cv2.distanceTransform(1-mask,cv2.DIST_L2,5)
        target=cv2.remap(signed,sx,sy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)/100
        target=cv2.GaussianBlur(target,(0,0),2.6)
    else:
        cut,direction,bias,lower=STYLES[member_id]
        root_edge=-.66+.19*(abs(u)/.67)**1.7 + .047*np.sin(4.6*u*direction+.5)
        target=root_edge-v
        for i,(end,radius,low,bend) in enumerate(CUTS[cut]):
            end=direction*end+bias
            col=int((end+.8)*100)
            observed=np.mean(blurred[52:70,max(0,col-4):col+5])
            radius*=1.14-.42*observed
            tip=low+lower+.032*(.5-observed)+(.004,-.015,.012,-.025,.016,-.012)[i]
            z=np.clip((v+.91)/(tip+.91),0,1)
            centre=end-direction*bend*(1-z)**.90 + direction*bend*.12*np.sin(np.pi*z)
            half=radius*(.68+.27*(1-z)+2.10*(1-z)**1.65)
            capheight=.064+radius*.45
            # The free end curls under obliquely with rounded shoulders.
            cap=np.maximum((v-tip+capheight-(u-centre)*np.sign(bend)*direction*.32)/capheight,0)
            strand=1-np.hypot((u-centre)/half,cap)
            target=np.maximum(target,half*strand)
            if cut in ('veil','sweep','part') and (i==3 or (i==1 and member_id in ('1','14','27'))):
                # A short companion peels off one side of the main lock.
                # Its root overlaps the lock, its rounded tip leaves a
                # narrow irregular opening instead of another long tooth.
                side=direction*(-1 if i==3 else 1)
                curl=np.clip((v+.64)/.40,0,1)
                wisp=centre+side*(half*.48+(.045 if i==3 else .035)*curl**1.75)
                fine=.025-.013*curl
                endcap=np.maximum((v-tip-.002+(.12 if i==3 else .17))/.054,0)
                target=np.maximum(target,fine*(1-np.hypot((u-wisp)/fine,endcap)))
            if i in (0,1,3,4):
                # Long, curved interior planes describe the lock even where
                # it overlaps its neighbour. Fade before the end and part.
                along=np.exp(-((v+.65+(.065 if i%2 else -.01))/.30)**2)
                ridge=centre-half*direction*.28
                ridges=np.maximum(ridges,along*np.exp(-((u-ridge)/(.25*half+.011))**2))
    old=hair.astype('uint8')
    scale=u[0,1]-u[0,0]
    original=(cv2.distanceTransform(old,cv2.DIST_L2,5)-cv2.distanceTransform(1-old,cv2.DIST_L2,5))*scale
    weight=np.clip((.73-np.abs(u))/.19,0,1)*np.clip((v+1.04)/.29,0,1)*np.clip((.06-v)/.12,0,1)
    out=((1-weight)*original+weight*target>0)&shape
    # Very broad, low-contrast tonal shapes retain the source hair direction;
    # do not trace every individual bright or dark pixel in a photograph.
    tone=cv2.GaussianBlur(blurred,(0,0),4,3)
    tone=cv2.remap(tone,sx,sy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    gloss=np.clip(tone/.68,0,1)*.40+.10 if open_part else .14+.21*np.clip(tone/.68,0,1)
    forehead=(abs(u)<.68)&(v>-.97+.20*u**2)&(v<0)&shape
    return out,weight,gloss,forehead,ridges


def crown_light(u, v, shape, member_id, ridges):
    # Follow the dome from the actual part into the fringe and temples.
    # Each broad lock has a convex light side and a narrower turning edge.
    open_part=member_id in OPEN_PARTS
    if open_part:
        part={'30':.02,'36':.15,'51':.04,'54':.20}[member_id]
        ends=(-1.08,-.77,-.51,.57,.82,1.12)
    else:
        cut,direction,bias,_=STYLES[member_id]
        part=bias+direction*{'veil':-.045,'sweep':-.17,'part':.01,'crop':.03,'curtain':-.25}[cut]
        ends=tuple(sorted([direction*x+bias for x,_,_,_ in CUTS[cut]]+[-.94,.94]))
    scalp=np.min(v[shape & (abs(u-part)<.03)])+.026
    depth=np.clip((v-scalp)/(-.15-scalp),0,1)
    spread=np.sin(depth*np.pi*.51)**.67
    volume=.20+.44*np.exp(-((u+.28)/.80)**2-((depth-.38)/.52)**2)
    volume+=.11*np.exp(-((u-.54)/.47)**2-((depth-.5)/.55)**2)
    volume-=.21*np.exp(-((u-part)/(.07+.11*depth))**2-((depth-.07)/.18)**2)
    for i,end in enumerate(ends):
        side=np.sign(end-part)
        mid=part+(end-part)*spread+side*.085*np.sin(np.pi*depth)**1.6
        width=(.064,.135,.078,.108,.087,.16,.105,.076)[i]*(.17+.83*spread)
        # Vary the half highlights in both length and breadth. They follow
        # the tangent of the fibre, staying soft through its middle.
        along=np.sin(np.pi*np.clip(depth,0,1))**.63
        light=np.exp(-((u-mid+side*.50*width)/(width*1.28))**2)
        turn=np.exp(-((u-mid-side*.65*width)/(width*.65))**2)
        strength=(.16,.46,.19,.39,.21,.48,.22,.17)[i]
        volume+=along*strength*(light-.88*turn)
    # A part is a shorter, narrow turn at the top of the dome. In parted
    # styles it continues to the hairline; a fringe covers its lower end.
    parting=part+.085*np.sin(np.pi*depth)*(-1 if part>0 else 1)
    root_length=.44 if open_part else .24
    root_fade=np.exp(-((depth-.10)/root_length)**4)
    volume-=.26*root_fade*np.exp(-((u-parting)/(.021+.017*depth))**2)
    volume+=.18*root_fade*np.exp(-((u-parting+.064)/.057)**2)
    volume+=.13*ridges*(.35+.65*depth)
    # Preserve tied lengths and the outer shape of braids/ponytails. Only
    # the upper front cap and its continuation into the fringe are relit.
    weight=np.clip((1.18-abs(u-part*.12))/.27,0,1)*np.clip((.11-v)/.27,0,1)
    if member_id=='1':
        rope=np.exp(-((np.abs(u)-.86)/.23)**2-((v+.75)/.40)**2)
        weight*=1-.96*rope
    return np.clip(volume,0,1),weight


def largest(mask):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype('uint8'))
    if n < 2:
        raise ValueError('Empty silhouette')
    return labels == 1 + np.argmax(stats[1:, 4])


def bounds(mask):
    ys, xs = np.where(mask)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def paths(mask, origin, scale, min_area):
    clean=cv2.GaussianBlur(mask.astype('float32'),(3,3),.75)>.49
    contours, hierarchy = cv2.findContours(clean.astype('uint8'), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    if hierarchy is None:
        return ''
    commands = []
    for contour in contours:
        if abs(cv2.contourArea(contour)) < min_area:
            continue
        pts = cv2.approxPolyDP(contour, .8, True)[:, 0]
        if len(pts) < 3:
            continue
        coords = (pts-origin)*scale
        # Round short contour corners while retaining the broad planes of the B design.
        incoming=np.roll(coords,1,axis=0)-coords
        outgoing=np.roll(coords,-1,axis=0)-coords
        enter=coords+incoming*np.minimum(.35,2.8/np.maximum(np.linalg.norm(incoming,axis=1),.01))[:,None]
        leave=coords+outgoing*np.minimum(.35,2.8/np.maximum(np.linalg.norm(outgoing,axis=1),.01))[:,None]
        xy=lambda p:f'{p[0]:.1f},{p[1]:.1f}'
        commands.append('M'+xy(enter[0])+''.join(('L'+xy(a) if i else '')+'Q'+xy(b)+' '+xy(c)
                         for i,(a,b,c) in enumerate(zip(enter,coords,leave)))+'Z')
    return ''.join(commands)


def hexcolor(rgb):
    return '#'+''.join(f'{int(x):02x}' for x in rgb)


def make_head(tile, member, study):
    # A single connected sprite per cell excludes stray pixels from adjacent rows.
    tile = tile.resize((362, 362), Image.Resampling.LANCZOS) if tile.width == tile.height else tile
    if tile.width > 400:
        tile.thumbnail((410, 410), Image.Resampling.LANCZOS)
    arr = np.asarray(tile.convert('RGBA'))
    # The original reference for these heads has a small roll in addition
    # to its asymmetric hairstyle. Level its eye line before tracing.
    roll={'18':2.3,'28':-1.7,'53':2.6}.get(member['id'])
    if roll:
        arr=np.asarray(tile.convert('RGBA').rotate(roll,Image.Resampling.BICUBIC))
    shape = largest(arr[:,:,3] > 150)
    x0,y0,x1,y1 = bounds(shape)
    rgb = arr[:,:,:3].astype(float)
    r,g,b = rgb.transpose(2,0,1)
    yy, xx = np.indices(shape.shape)
    width, height = x1-x0, y1-y0
    middle = (x1+x0)/2
    # White sclera and upper teeth remain distinct from warm skin and hair.
    white = shape & (r>180) & (g>165) & (b>158) & ((r-b)<40)
    band = (yy>tile.height*.40) & (yy<tile.height*.60) & (abs(xx-middle)<width*.37)
    rows = (white & band & (abs(xx-middle)>width*.07)).sum(axis=1)
    ey = int(np.argmax(np.convolve(rows, np.ones(5), mode='same')))
    eyes = white & (abs(yy-ey)<8) & (abs(xx-middle)<width*.4)
    if eyes.sum() < 8:
        raise ValueError(f"Eye registration failed for {member['id']}")
    lx, _, rx, _ = bounds(eyes)
    cx = (lx+rx)/2
    warm = shape & (r>165) & (r-g>15) & (g>b-5)
    jaw = warm & (abs(xx-cx)<width*.14) & (yy>ey)
    chin = bounds(jaw)[3]
    # Neutral lips are redder than the face; use their full span and centroid.
    lip = shape & (r-g>52) & (g<166) & (b>g*.75) & (yy>ey+.40*(chin-ey)) & (yy<chin-.11*(chin-ey)) & (abs(xx-cx)<width*.23)
    if member['id'] in (*FRONT_STUDIES,'6','9','21','30','46'):
        # Select the vermilion itself. The warm shadow along the jaw and the
        # sides of the hair can otherwise inflate and displace the mouth.
        red=lip & (g-b<18) & (r-g>62) & (abs(xx-cx)<.28*(rx-lx))
        if red.sum()>12:
            lip=red
    if lip.sum()<6:
        raise ValueError(f"Lip registration {member['id']} eye={ey}, chin={chin}, center={cx}, bounds={bounds(shape)}")
    mx0,my0,mx1,my1=bounds(lip)
    mouth_y=(my0+my1)/2
    scale=215/(chin-y0)
    origin=np.array([cx,chin])
    def metric(x): return round(float(x)*scale,2)
    jawrows=[]
    for f in [.14,.41,.65,.84,.97]:
        y=int(ey+f*(chin-ey))
        xs=np.where(warm[y] & (abs(xx[y]-cx)<width*.47))[0]
        jawrows.append([metric(xs[0]-cx),metric(y-chin),metric(xs[-1]-cx)])
    luminance=.30*r+.59*g+.11*b
    hair = shape & ((r<159) | ((r<214) & (g<160) & (b<128))) & (luminance<169)
    # Eyelids, eyebrows and nose inside the animated face come from the vector rig.
    eye_width=rx-lx
    featureArea=(abs(xx-cx)<.56*eye_width) & (abs(xx-cx)>.13*eye_width) & (yy>ey-.15*(chin-ey)) & (yy<chin)
    hair[featureArea]=False
    brow_band=(yy>ey-.45*(chin-ey)) & (yy<ey-.08*(chin-ey)) & (abs(xx-cx)<.55*eye_width)
    brow_ink=brow_band & (r-g>30) & (r>106) & (b<119)
    crown=hair & (yy<y0+.32*height)
    # The original painted brows sometimes touch the fringe. In the dark hair
    # guides their warm colour separates them even at a junction. For light
    # hair, retain only continuous vertical locks crossing the brow band.
    if np.median(r[crown])<100:
        hair[brow_ink]=False
    else:
        near=cv2.dilate(hair.astype('uint8'),np.ones((1,5),'uint8')).astype(bool)
        strand=np.roll(near,10,axis=0) & np.roll(near,-6,axis=0)
        hair[brow_ink & ~strand]=False
    tip=FRINGE_TIPS.get(member['id'])
    if tip is not None:
        # Trace the continuous locks before removing the painted brow. The old
        # brow rectangle also punched holes through bangs of the same colour.
        # Separate lighter locks from skin using the member's painted cheek.
        cheek=(abs(xx-cx)<.13*eye_width) & (yy>ey+.19*(chin-ey)) & (yy<ey+.34*(chin-ey)) & warm
        skin_r,skin_g,skin_b=np.percentile(rgb[cheek],75,axis=0)
        coloured=(r<skin_r-19) & (g<skin_g-19) & (b<skin_b-17)
        central=shape & (abs(xx-cx)<.56*eye_width) & (yy<ey+.02*(chin-ey))
        source=shape & coloured
        # A brow is horizontal. Hair is connected to a lock a little above,
        # including the oblique sweeps on side-parted members.
        length=max(8,round(eye_width*.105))
        above=cv2.dilate(source.astype('uint8'),np.ones((1,5),'uint8')).astype(bool)
        continuity=source & np.roll(above,length,axis=0) & np.roll(above,length//2,axis=0)
        lower=yy>ey-.41*(chin-ey)
        fringe=source & (~lower | continuity) & (yy<=ey+tip*(chin-ey))
        hair[central]=fringe[central]
    palette_hair=hair.copy()
    u,v=(xx-cx)/eye_width,(yy-ey)/eye_width
    hair,fringe_weight,gloss,forehead,ridges=fringe_design(hair,shape,u,v,study,member['id'])
    count, labels, stats, _ = cv2.connectedComponentsWithStats(hair.astype('uint8'))
    keep=[i for i in range(1,count) if stats[i,4]>70 and stats[i,1]<ey-.19*(chin-ey)]
    hair=np.isin(labels,keep)
    # Remove exposed brow strips attached to fringe without removing hanging hair locks.
    skin_row=np.median(rgb[warm & (abs(xx-cx)<.17*width) & (yy>mouth_y) & (yy<chin)],axis=0)
    hair_values=luminance[palette_hair]
    base=hexcolor(np.median(rgb[hair & (luminance<=np.percentile(hair_values,30))],axis=0))
    if member['id'] in TEMPLE_TRACES:
        raw=shape & ((r<159) | ((r<214)&(g<160)&(b<128))) & (luminance<169)
        hair=trace_temples(hair,raw,u,v,member['id']) & shape
    planes=[]
    front_levels=[]
    smooth_luma=cv2.GaussianBlur(luminance,(7,7),1.7)
    values=np.percentile(hair_values,[14,88])
    painted=values[0]+(values[1]-values[0])*gloss
    smooth_luma=(1-fringe_weight)*smooth_luma+fringe_weight*painted
    # Map the old side/back planes into a common tonal scale. Interpolate
    # their height field at the temple so no painted cap edge is left.
    thresholds=np.percentile(hair_values,[20,43,72,90,99])
    outside=np.interp(smooth_luma,thresholds,[0,.23,.48,.71,1])
    lit,coverage=crown_light(u,v,shape,member['id'],ridges)
    light=coverage*lit+(1-coverage)*outside
    hair_rgb=np.array([int(base[i:i+2],16) for i in (1,3,5)])
    bright=np.median(rgb[palette_hair & (luminance>=thresholds[3])],axis=0)
    glow=np.clip(bright-hair_rgb,[39,33,30],[56,47,42])
    for level in (.12,.27,.42,.56,.69,.83):
        fill=hexcolor(np.clip(hair_rgb+level*glow,0,255))
        mask=hair & (light>=level)
        d=paths(mask,origin,scale,18)
        if d:
            planes.append([fill,d])
            front_levels.append([fill,paths(mask & (yy<=chin+1),origin,scale,18)])
    teeth=bool((white & (abs(yy-mouth_y)<9) & (abs(xx-cx)<width*.2)).sum()>10)
    # Match the photograph in a common art palette, the same material is used on limbs.
    ref=np.array([int(member['referenceSkin'][i:i+2],16) for i in (1,3,5)])
    skin=hexcolor(np.clip(.83*ref + .17*skin_row,0,255))
    face_pixels=np.column_stack(np.where(warm & (g>140) & (yy<=chin)))[:,::-1].astype('int32')
    face_mask=np.zeros_like(shape,dtype='uint8')
    cv2.fillConvexPoly(face_mask,cv2.convexHull(face_pixels),1)
    face_mask[forehead]=1
    face_mask &= shape.astype('uint8')
    return {'id':member['id'],'skin':skin,'hair':base,'face':paths(face_mask,origin,scale,30),'silhouette':paths(shape,origin,scale,35),
            'front':paths(hair & (yy<=chin+1),origin,scale,28),'frontPlanes':front_levels,
            'fringe':paths(hair,origin,scale,28),'planes':planes,'jaw':jawrows,
            'eyeY':metric(ey-chin),'eyeSpan':metric(rx-lx),'mouthY':metric(mouth_y-chin),
            'mouthSpan':metric(mx1-mx0),'mouthOffset':metric((mx1+mx0)/2-cx),'teeth':teeth}


def main():
    members=json.loads((DEST/'roster.json').read_text(encoding='utf8'))
    sheets=[Image.open(ART/f'heads-{i}.png') for i in range(1,6)]
    front_sheet=Image.open(ART/'heads-front-review.png')
    studies=Image.open(ART/'fringe-studies.png').convert('L')
    heads=[]
    for idx,member in enumerate(members):
        if member['id'] in FRONT_STUDIES:
            row,col=divmod(FRONT_STUDIES.index(member['id']),2)
            tile=front_sheet.crop((col*front_sheet.width//2,row*front_sheet.height//2,
                                  (col+1)*front_sheet.width//2,(row+1)*front_sheet.height//2))
        elif idx==0:
            tile=sheets[-1].copy()
        else:
            sheet=sheets[(idx-1)//12]
            cell=(idx-1)%12
            col,row=cell%4,cell//4
            tile=sheet.crop(tuple(round(v) for v in (col*sheet.width/4,row*sheet.height/3,(col+1)*sheet.width/4,(row+1)*sheet.height/3)))
        left,top=idx%7*160,idx//7*105
        study=np.asarray(studies.crop((left,top,left+160,top+105)))
        heads.append(make_head(tile,member,study))
    originals=json.loads((ART/'preferred-original-hair.json').read_text(encoding='utf8'))
    for head in heads:
        head.update(originals.get(head['id'],{}))
    (DEST/'vector-heads.json').write_text(json.dumps(heads, separators=(',',':')),encoding='utf8')
    print(f'Built {len(heads)} editable head designs')


if __name__=='__main__':
    main()
