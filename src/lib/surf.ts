/**
 * Surfing (user rules 2026-12-09), the same code as the website's surfJudge() and the alert server's
 * (.server/lib/rate.mjs in the site repo). Step 1: is it surfable at all (size, period, swell heading at the beach)?
 * Step 2: how good? The worst single factor sets the rating. Gulf + Panhandle beaches (facing 170° or more) get
 * shorter periods, since Gulf swell is short and rare.
 * i = {size ft (bigger of seas and swell), per s (swell period, wave period when missing), sd swell-from deg,
 * w wind kt, wd wind-from deg, faces deg}. Returns st "go"|"meh"|"nogo", sc 0-100 kept in the rating's band,
 * why [[step, text]] worst first, grade, blurb (the Saltcast Local wave-quality line) and good (Favorable reason).
 */
export type SurfInput = { size: number | null; per: number | null; sd: number | null; w: number | null; wd: number | null; faces: number | null };
export type SurfJudgement = { st: 'go' | 'meh' | 'nogo'; sc: number; why: [number, string][]; grade: string; blurb: string; good: string };

const SURF_PTS: string[] = ["N","NE","E","SE","S","SW","W","NW"];
const surfAng = (a: number, b: number) => {const d=Math.abs((((a-b)%360)+360)%360);return d>180?360-d:d;};
const surfRamp = (v: number | null, a: number, b: number, max: number) => v==null?0:v<=a?0:v>=b?max:((v-a)/(b-a))*max;
const surfPt = (d: number) => SURF_PTS[Math.round((((d%360)+360)%360)/45)%8];
export function surfJudge(i: SurfInput): SurfJudgement {
 const gulf=i.faces!=null&&i.faces>=170, size=i.size||0, per=i.per==null?null:Math.round(i.per), w=i.w;
 const P=gulf?{ok:5,min:4,great:7}:{ok:7,min:5,great:10}, ft=(Math.round(size*10)/10).toFixed(1), f: [number, string][] = [];
 if(size<1.2)f.push([2,`Flat, ${ft} ft`]);
 else if(size<2)f.push([1,`Small, ${ft} ft`]);
 else if(size>12)f.push([2,`Dangerous ${ft} ft surf`]);
 else if(size>8)f.push([1,`Big ${ft} ft surf, experienced surfers only`]);
 if(size>=1.2&&per!=null){if(per<P.min)f.push([2,`Choppy wind slop, ${per} s apart`]);else if(per<P.ok)f.push([1,`Weak wind swell, ${per} s apart`]);}
 const sa=i.sd!=null&&i.faces!=null?surfAng(i.sd,i.faces):null;
 if(size>=1.2&&sa!=null){if(sa>100)f.push([2,`Swell from the ${surfPt(i.sd!)} misses this beach`]);else if(sa>60)f.push([1,`Swell from the ${surfPt(i.sd!)} slides along the beach`]);}
 let side: string | null = null;const kt=w==null?null:Math.round(w);
 if(w!=null&&i.wd!=null&&i.faces!=null){const d=surfAng(i.wd,i.faces);side=d<60?"onshore":d<=120?"cross":"offshore";
  if(w>5){
   if(side==="onshore"){if(w>10)f.push([2,`Onshore wind ${kt} kt, blown out`]);else if(w>6)f.push([1,`Onshore wind ${kt} kt, choppy`]);}
   else if(side==="cross"){if(w>15)f.push([2,`Strong cross wind ${kt} kt, choppy`]);else if(w>8)f.push([1,`Cross wind ${kt} kt, bumpy`]);}
   else{if(w>25)f.push([2,`Offshore wind ${kt} kt, too strong`]);else if(w>18)f.push([1,`Strong offshore wind ${kt} kt, hard to paddle in`]);}
  }}
 f.sort((a,b)=>b[0]-a[0]);
 const step=f.length?f[0][0]:0, n=f.filter(x=>x[0]===step).length;
 let sc: number;
 if(step===0){
  // How good inside Favorable: longer period, 3 to 6 ft, offshore or glassy wind and a straight-in swell score higher.
  // 100 is rare: it needs a long period, 3 to 6 ft and offshore or glassy wind.
  const pens=[per==null?8:surfRamp(-per,-P.great,-P.ok,20),surfRamp(-size,-3,-2,8)+surfRamp(size,6,8,6),
   w==null||w<=5||side==="offshore"?0:side==="cross"?surfRamp(w,5,8,8):surfRamp(w,3,6,8),sa==null?0:surfRamp(sa,30,60,5)];
  sc=Math.round(100-Math.min(29,pens.reduce((a,c)=>a+c,0)));
 }else if(step===1)sc=Math.max(40,64-8*(n-1));
 else sc=size<1.2?10:Math.max(5,32-8*(n-1));
 const st: SurfJudgement['st'] = step===0?'go':step===1?'meh':'nogo';
 const grade=size<1.2?"Flat":step===2?"Poor":step===1?"Fair":sc>=90?"Great":"Good";
 const kind=per==null?"surf":gulf?(per<4?"wind chop":per<5?"short wind swell":per<7?"Gulf swell":"solid Gulf swell"):(per<5?"wind chop":per<7?"weak wind swell":per<9?"mid-period swell":"groundswell");
 const from=i.wd!=null?` from the ${surfPt(i.wd)}`:"";
 const wtxt=w==null?"":w<=5?"light wind, smooth faces":side==="offshore"?(w>18?`strong offshore wind${from}`:`offshore wind${from}, clean faces`):
  side==="cross"?(w<=8?`light cross wind${from}`:w<=15?`cross wind${from}, a bit bumpy`:`strong cross wind${from}, choppy`):
  side==="onshore"?(w<=6?`light onshore wind${from}`:w<=10?`onshore wind${from}, choppy`:`onshore wind${from}, blown out`):`wind ${kt} kt`;
 const extra=f.filter(x=>/slides along|misses|Big |Dangerous/.test(x[1])).map(x=>/^Big /.test(x[1])?"Experienced surfers only":/^Dangerous/.test(x[1])?"Dangerous, stay out":x[1]);
 // Wave height as a range, like a surf report: 2.9 ft -> "2-3 ft", 6.5 ft -> "6-8 ft". Then the quality word and why.
 const lo=size<1?0:Math.floor(size), range=`${lo}-${lo+(size>=6?2:1)} ft`;
 const blurb=size<1.2?`Waves ${range} · Flat: not much to ride.`:
  `Waves ${range} · ${grade}: ${kind}${per!=null?` at ${per} s`:""}${wtxt?`, ${wtxt}`:""}.${extra.length?" "+extra.join(". ")+".":""}`;
 const good=`Clean ${ft} ft ${kind}${per!=null?` at ${per} s`:""}${wtxt?`, ${wtxt.replace(/, clean faces|, smooth faces/,"")}`:""}`;
 return{st,sc,why:f,grade,blurb,good};
}

/**
 * Saltcast Local surf read (user, 2026-12-10), the way surfers talk, built on top of surfJudge (which stays the
 * same as the website and the alert server). Size in body words, surface and shape, wind state, set behavior
 * and wave energy, e.g. "Waist-to-chest high, clean and peaky, light offshore, sets with long lulls".
 * Sets are described in words only (no minutes between sets: the forecast can't measure that).
 */
export type WindStateKey = 'glassy' | 'off' | 'crossOff' | 'cross' | 'crossOn' | 'on';
export const WindStateLabel: Record<WindStateKey, string> = {
  glassy: 'Glassy',
  off: 'Offshore',
  crossOff: 'Cross-off',
  cross: 'Cross',
  crossOn: 'Cross-on',
  on: 'Onshore',
};

/** Offshore to onshore in five steps by the angle between where the wind comes from and where the beach faces. */
export function windState(w: number | null, wd: number | null, faces: number | null): WindStateKey | null {
  if (w == null) return null;
  if (w <= 3) return 'glassy';
  if (wd == null || faces == null) return null;
  const d = surfAng(wd, faces);
  return d <= 35 ? 'on' : d <= 70 ? 'crossOn' : d <= 110 ? 'cross' : d <= 145 ? 'crossOff' : 'off';
}

/** Wave energy per meter of wave crest, kJ (the number surf forecasters use): about 1.96 x height(m)^2 x period(s)^2. */
export function waveEnergy(ft: number | null, per: number | null): { kj: number; word: string } | null {
  if (ft == null || per == null || ft <= 0) return null;
  const m = ft / 3.28084;
  const kj = Math.round(1.96 * m * m * per * per);
  const word = kj < 100 ? 'weak' : kj < 300 ? 'light' : kj < 700 ? 'moderate' : kj < 1500 ? 'solid' : 'powerful';
  return { kj, word };
}

/** Body-height words for the wave face. */
export function sizeWords(ft: number): string {
  return ft < 0.8 ? 'Ankle high' : ft < 1.3 ? 'Ankle-to-knee high' : ft < 1.8 ? 'Knee high' : ft < 2.3 ? 'Knee-to-waist high'
    : ft < 2.8 ? 'Waist high' : ft < 3.3 ? 'Waist-to-chest high' : ft < 3.9 ? 'Chest high' : ft < 4.6 ? 'Shoulder high'
    : ft < 5.8 ? 'Head high' : ft < 7.5 ? 'Overhead' : ft < 10 ? 'Well overhead' : 'Double overhead and bigger';
}

export type SurfReadInput = SurfInput & {
  /** Wind-wave (sea) height, period and heading, to tell a clean swell from a mixed-up one. */
  seaFt: number | null; seaPer: number | null; seaDir: number | null; swellFt: number | null;
  /** Hours from the nearest low tide, when known. */
  lowTideHours?: number | null;
};
export type SurfRead = { line: string; size: string; sets: string; state: WindStateKey | null; energy: { kj: number; word: string } | null };

export function surfRead(i: SurfReadInput): SurfRead | null {
  const size = i.size || 0;
  if (size < 0.5) return null;
  const j = surfJudge(i);
  const gulf = i.faces != null && i.faces >= 170;
  const P = gulf ? { ok: 5, min: 4, long: 8 } : { ok: 7, min: 5, long: 11 };
  const per = i.per == null ? null : Math.round(i.per);
  const w = i.w ?? 0;
  const state = windState(i.w, i.wd, i.faces);
  const sizeW = sizeWords(size);
  const sa = i.sd != null && i.faces != null ? surfAng(i.sd, i.faces) : null;

  const mushy = per != null && per < P.ok && size >= 1.2 && !(state === 'on' && w > 10);
  const blown = (state === 'on' && w > 10) || ((state === 'crossOn' || state === 'cross') && w > 15);
  const choppy = !blown && ((state === 'on' && w > 6) || (state === 'crossOn' && w > 6) || (state === 'cross' && w > 8) || (per != null && per < P.min));
  const surface = blown ? '' : state === 'glassy' ? 'glassy' : choppy ? 'choppy' : state === 'off' || state === 'crossOff' || w <= 8 ? 'clean' : 'a little textured';

  // Shape: crossed-up swells make peaks; a long straight-in swell walls up, and closes out on a low tide.
  // Wave height is the whole sea state; the wind-sea part is what's left after the swell.
  const seaFt = i.seaFt ?? 0;
  const swellFt = i.swellFt ?? 0;
  const windSea = Math.sqrt(Math.max(0, seaFt * seaFt - swellFt * swellFt));
  const crossed = i.seaDir != null && i.sd != null && surfAng(i.seaDir, i.sd) >= 35 && windSea >= 1;
  let shape = '';
  let joiner = 'and';
  if (size >= 3.5 && sa != null && sa <= 20 && i.lowTideHours != null && i.lowTideHours <= 1.5) {
    shape = 'closing out on the low tide';
    joiner = 'but';
  } else if (per != null && per >= P.long && sa != null && sa <= 15 && size >= 3) {
    shape = 'walling up on the sets';
  } else if (blown || choppy) {
    shape = '';
  } else if (crossed || (sa != null && sa > 20 && sa <= 60)) {
    shape = 'peaky';
  } else if (!surface && !mushy && j.grade === 'Good') {
    shape = 'fun';
  }

  const lightW = w <= 6 && !blown && !choppy;
  const windW = state === 'glassy' ? '' : lightW ? (state === 'off' || state === 'crossOff' ? 'light offshore' : state === 'cross' ? 'light cross-shore' : 'light onshore') : state === 'off' ? (w > 18 ? 'strong offshore' : w > 12 ? 'offshore and groomed' : 'light offshore')
    : state === 'crossOff' ? 'cross-offshore' : state === 'cross' ? 'cross-shore texture'
    : state === 'crossOn' ? (blown ? 'cross-onshore and blown out' : 'cross-onshore, bumpy')
    : state === 'on' ? (blown ? 'onshore and blown out' : 'onshore') : '';

  // Sets in words: a long groundswell comes in sets with lulls; two swells mixing give the odd bigger set;
  // short wind swell is steady with no real sets.
  const mixed = crossed && swellFt >= 1 && windSea >= 0.5 * swellFt;
  const sets = per == null ? 'no set read' : mixed ? 'mixed swells, bigger sets now and then'
    : per >= P.long && swellFt >= windSea ? 'sets with long lulls'
    : per >= P.ok ? 'sets every few waves, short lulls' : 'steady, no real sets';

  let head = sizeW + (mushy ? ' and mushy' : '');
  const look = [surface, shape].filter(Boolean);
  const lookTxt = look.length === 2 ? `${look[0]} ${joiner} ${look[1]}` : look[0] ?? '';
  if (lookTxt) head += `, ${lookTxt}`;
  if (windW) head += `, ${windW}`;
  const line = size < 1.2 ? `${sizeW}, mostly flat` : `${head}, ${sets}`;
  return { line, size: sizeW, sets, state, energy: waveEnergy(i.swellFt && i.swellFt > 0.3 ? i.swellFt : size, i.per) };
}
