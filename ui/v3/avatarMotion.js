import { AVATAR_RIG_V3_FACE_STATE_IDS } from './avatarRigSchema.js';
import { MEMBER_HEIGHT_SCALE_STRATEGY } from '../../data/memberPresentationProfiles.js';

export const reactions = Object.fromEntries(AVATAR_RIG_V3_FACE_STATE_IDS.map((id, i) =>
  [id, ['平靜', '開心', '慶祝', '驚訝', '擔心', '傷心', '懊惱', '疲倦'][i]]));
export const actions = {idle: '待機', blink: '眨眼', talk: '說話', nod: '點頭', wave: '揮手', mark: '數拍排練', chorus: '副歌踏步伸手', pose: '鏡頭定格'};
export const duration = {idle: 4000, blink: 1200, talk: 1600, nod: 1400, wave: 2100, mark: 1800, chorus: 1500, pose: 2400};
const poses = {
  neutral: [0, 0, 0], pleased: [-2, 2, 4], celebrate: [-3, 35, 82], surprised: [0, 13, 30],
  worried: [3, -3, -14], sad: [5, -5, -8], frustrated: [-2, 9, -34], tired: [7, -4, -8],
};
const radians = degrees => degrees * Math.PI / 180;
const point = (x, y) => ({x, y});
const along = (p, angle, length, side) => point(p.x + side * length * Math.sin(radians(angle)), p.y + length * Math.cos(radians(angle)));
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
const pulse = (phase, center, halfWidth) => smooth(1 - Math.abs(phase - center) / halfWidth);

// World-space endpoints are shared by skin, sleeves and hands. Shoes keep the same floor at every height.
export function sampleAvatar({heightScale = 1, reaction = 'neutral', action = 'idle', progress = 0, ambientPhase = progress, microphone = false} = {}) {
  const t = clamp(progress);
  const [tilt, upperPose, lowerPose] = poses[reaction] ?? poses.neutral;
  const leg = heightScale, torso = 1 + (leg-1)*MEMBER_HEIGHT_SCALE_STRATEGY.stretchWeights.torso;
  const cycle=2*Math.PI, ambient=cycle*(ambientPhase%1), beat=cycle*(t%1);
  const breath=(1-Math.cos(ambient))*.5, sway=Math.sin(ambient);
  const dance = action === 'chorus' ? 1 : action === 'mark' ? .65 : 0;
  // Shift onto the supporting leg before the free foot leaves the floor.
  const weight=dance*Math.sin(beat), dip=dance*Math.sin(beat)**2;
  const hipX=192+2.4*sway+10*weight, shoulderX=192+4.6*sway+13*weight;
  const ankleY=541, hipY=ankleY-158*leg+4.8*dip;
  const shoulderY=hipY-109*torso-2.7*breath;
  const legs=[-1,1].map(side=>{
    const swing=dance*pulse(t,side<0?.27:.77,.20);
    const hip=point(hipX+20*side,hipY);
    const ankle=point(192+side*(25+21*swing),ankleY-19*swing);
    const knee=point(hip.x+(ankle.x-hip.x)*.52+side*(19*swing+3*dip),
      hip.y+(ankle.y-hip.y)*.52-8*swing);
    return {side,hip,knee,ankle};
  });
  // One downstroke, a short settle, then a slower return to eye contact.
  const nod = action === 'nod' ? smooth((t-.08)/.27)*(1-smooth((t-.43)/.47)) : 0;
  const raise = action === 'wave' ? smooth(t/.23)*smooth((1-t)/.22) : 0;
  const flick = raise*Math.sin(2*Math.PI*(t-.23)*3);
  const blink = action === 'blink' ? pulse(t,.5,.11) : action === 'idle' ? pulse(t,.8,.027) : 0;
  const talk = action === 'talk' ? Math.max(pulse(t,.18,.15), .6*pulse(t,.43,.12), pulse(t,.68,.16), .55*pulse(t,.9,.08)) : 0;
  function arm(side) {
    const waving = side === 1 ? raise : 0;
    // The outer shoulder sits below the base of the neck, including on the inhale.
    const shoulder = point(shoulderX + side*36.5, shoulderY + 9*torso);
    const count = (1 - Math.cos(t*Math.PI*2)) / 2;
    const reach = action === 'chorus' ? pulse(t,side === 1 ? .28 : .72,.26)
      : action === 'mark' ? count*.65 : action === 'pose' && side === -1 ? smooth(t/.3)*smooth((1-t)/.2) : 0;
    const holding = microphone && side === 1;
    const upperAngle = holding ? 25 : 12 + breath*1.8-side*sway*1.8 + reach*(action === 'mark' ? 55 : 74) + upperPose + waving*(57-upperPose);
    const lowerAngle = holding ? -145 + talk*3 : 8 + reach*(action === 'pose' ? 128 : 92) + lowerPose + waving*(155-lowerPose) + (side === 1 ? 18*flick : 0);
    const elbow = along(shoulder, upperAngle, 48, side);
    const wrist = along(elbow, lowerAngle, 44, side);
    return {side, shoulder, elbow, wrist, hand: along(wrist, lowerAngle, 13, side), angle: lowerAngle};
  }
  const phonemes=['mbp','a','i','e','u','o','mbp','a','i','mbp'];
  return {torso, leg, legs, hipX, hipY, shoulderX, shoulderY, ankleY, arms: [-1,1].map(arm), tilt:tilt+.7*sway-.95*weight,
    viseme:action==='talk'?phonemes[Math.min(9,Math.floor(t*10))]:null,
    headX:shoulderX+1.2*sway, headY: shoulderY - 20+.6*breath, pitch: Math.round(nod*32)/2, blink, talk, wave: raise};
}
