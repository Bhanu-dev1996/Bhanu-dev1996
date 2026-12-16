import { readFile, mkdir, writeFile, readdir, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const root = new URL('../', import.meta.url), dir = new URL('./',import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json',dir),'utf8'));
const require = createRequire(import.meta.url);
const fontSource = await readFile(require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'));
const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const hex = s=>/^#[\da-f]{6}$/i.test(s??'')?s:'#888888';
const fmt = n=>Number(n).toLocaleString('en-US');
const clamp = (n,a,b)=>Math.min(b,Math.max(a,n));
const dateKey = d=>d.toISOString().slice(0,10);
const addDays = (date,days)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return dateKey(d)};
const num = (n)=>Number.isFinite(n)&&n>=0?n:0;
function random(seed) { let n = seed >>> 0; return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;}; }
function sampleData(){
  const r=random(1996), end='2026-12-16', start=addDays(end,-364), weeks=[];
  let week={contributionDays:[]}, total=0;
  for(let i=0;i<365;i++){
    const date=addDays(start,i), weekday=new Date(date+'T00:00:00Z').getUTCDay();
    if(weekday===0 && week.contributionDays.length){weeks.push(week);week={contributionDays:[]}}
    const contributionCount=(i>319&&i<344||r()>.57)?1+Math.floor(r()*9):0;
    total+=contributionCount;
    week.contributionDays.push({date,weekday,contributionCount,contributionLevel:['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE'][Math.min(4,Math.ceil(contributionCount/2.5))]});
  }
  if(week.contributionDays.length)weeks.push(week);
  return {source:'sample',username:config.username,period:{from:start,to:end},
    stats:{commits:824,prs:18,issues:7,stars:12,repos:28,followers:35},
    calendar:{totalContributions:total,weeks},
    languages:[{name:'JavaScript',size:41,color:'#f1e05a'},{name:'Python',size:24,color:'#3572A5'},{name:'Dart',size:15,color:'#00B4AB'},{name:'TypeScript',size:11,color:'#3178c6'},{name:'CSS',size:6,color:'#563d7c'},{name:'HTML',size:3,color:'#e34c26'}]};
}
let data;
try{
  data=JSON.parse(await readFile(new URL('data/github.json',dir),'utf8'));
  if(data.source!=='github'||data.username.toLowerCase()!==config.username.toLowerCase()||!data.stats||!Array.isArray(data.calendar?.weeks)||!Array.isArray(data.languages))throw Error('Invalid or mismatched snapshot');
}catch(e){
  if(e.code!=='ENOENT')console.warn('Snapshot ignored:',e.message);
  data=sampleData();
  console.log('Using clearly labeled sample data.');
}
const sample = data.source==='sample';
const pix = {
 A:['01110','10001','10001','11111','10001','10001','10001'],
 B:['11110','10001','10001','11110','10001','10001','11110'],
 C:['01111','10000','10000','10000','10000','10000','01111'],
 D:['11110','10001','10001','10001','10001','10001','11110'],
 E:['11111','10000','10000','11110','10000','10000','11111'],
 F:['11111','10000','10000','11110','10000','10000','10000'],
 G:['01111','10000','10000','10111','10001','10001','01111'],
 H:['10001','10001','10001','11111','10001','10001','10001'],
 I:['11111','00100','00100','00100','00100','00100','11111'],
 J:['00111','00010','00010','00010','10010','10010','01100'],
 K:['10001','10010','10100','11000','10100','10010','10001'],
 L:['10000','10000','10000','10000','10000','10000','11111'],
 M:['10001','11011','10101','10101','10001','10001','10001'],
 N:['10001','11001','10101','10011','10001','10001','10001'],
 O:['01110','10001','10001','10001','10001','10001','01110'],
 P:['11110','10001','10001','11110','10000','10000','10000'],
 Q:['01110','10001','10001','10001','10101','10010','01101'],
 R:['11110','10001','10001','11110','10100','10010','10001'],
 S:['01111','10000','10000','01110','00001','00001','11110'],
 T:['11111','00100','00100','00100','00100','00100','00100'],
 U:['10001','10001','10001','10001','10001','10001','01110'],
 V:['10001','10001','10001','10001','10001','01010','00100'],
 W:['10001','10001','10001','10101','10101','11011','10001'],
 X:['10001','10001','01010','00100','01010','10001','10001'],
 Y:['10001','10001','01010','00100','00100','00100','00100'],
 Z:['11111','00001','00010','00100','01000','10000','11111'],
 ' ':['00000','00000','00000','00000','00000','00000','00000']
};
function validateConfig(){
  if(!/^[A-Za-z ]{1,8}$/.test(config.name))throw Error('name must contain 1–8 letters/spaces');
  if(config.stack.length>16||config.stack.length<1)throw Error('stack must contain 1–16 tools');
  if(config.projects.length!==4||config.links.length!==4||config.about.length!==4)throw Error('Configure 4 projects, 4 links and 4 about entries');
  for(const link of [...config.projects,...config.links]) {
    const url=new URL(link.url); if(!['https:','mailto:'].includes(url.protocol))throw Error('Only HTTPS and mailto URLs supported');
  }
}
validateConfig();
function mix(a,b,t){
  const toRGB=x=>x.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16));
  return '#'+toRGB(a).map((v,i)=>Math.round(v+(toRGB(b)[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
function spread(a,count){return Array.from({length:count},(_,i)=>{const n=i*(a.length-1)/(count-1),j=Math.min(a.length-2,Math.floor(n));return mix(a[j],a[j+1],n-j)})}
const portraitResolution=72;
let portraitPixels;
try {
  const source=config.photo.source;
  let bytes;
  if(/^https:\/\//.test(source)){
    const response=await fetch(source,{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Photo HTTP '+response.status);
    bytes=Buffer.from(await response.arrayBuffer());
  }else bytes=await readFile(new URL(source,dir));
  const oriented=await sharp(bytes).rotate().toBuffer();
  const m=await sharp(oriented).metadata(), side=Math.min(m.width,m.height);
  const c=config.photo.crop??{left:0,top:0,size:1};
  const size=clamp(Math.round(side*c.size),1,side);
  const left=clamp(Math.round(m.width*c.left),0,m.width-size),top=clamp(Math.round(m.height*c.top),0,m.height-size);
  const raw=await sharp(oriented).extract({left,top,width:size,height:size}).resize(portraitResolution,portraitResolution,{fit:'fill'}).removeAlpha().toColourspace('srgb').raw().toBuffer();
  portraitPixels=Array.from({length:portraitResolution**2},(_,i)=>[raw[i*3],raw[i*3+1],raw[i*3+2]]);
}catch(e){console.warn('Photo unavailable; using a pixel monogram:',e.message);portraitPixels=null}
const lum = p=>.2126*p[0]+.7152*p[1]+.0722*p[2];
const iconIndex=new Map(Object.values(simpleIcons).filter(v=>v?.slug&&v?.path).map(i=>[i.slug,i.path]));
function icon(slug,x,y,size,fill){
  const d=iconIndex.get(slug);
  if(d)return `<g transform="translate(${x} ${y}) scale(${size/24})"><path d="${esc(d)}" fill="${fill}"/></g>`;
  const fallback={
    mail:'<rect x="2" y="5" width="20" height="14" rx="1"/><path d="m2 6 10 8 10-8"/>',
    globe:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
    linkedin:'<rect x="2" y="2" width="20" height="20" rx="2"/><path d="M7 10v8m0-12v1m5 11v-8m0 3q0-3 4-3 3 0 3 4v4"/>',
    default:'<path d="m8 5-7 7 7 7m8-14 7 7-7 7M14 3 10 21"/>'
  };
  return `<g transform="translate(${x} ${y}) scale(${size/24})" fill="none" stroke="${fill}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${fallback[slug]??fallback.default}</g>`;
}
const languageColors={Dart:'#00B4AB',Python:'#3572A5',JavaScript:'#f1e05a',TypeScript:'#3178c6',CSS:'#563d7c',HTML:'#e34c26'};
const css = `
  text{font-family:'JetBrains Mono',monospace;font-weight:400}
  .pop,.drop,.flip,.branch,.lit,.sweep,.arrive{animation-duration:12s;animation-iteration-count:infinite;animation-timing-function:ease-in-out;animation-fill-mode:both;transform-box:fill-box;transform-origin:center}
  .pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}.branch{animation-name:branch;transform-origin:top center}.lit{animation-name:lit}.sweep{animation-name:sweep;transform-box:view-box;transform-origin:0 0;opacity:0}.arrive{animation-name:arrive}
  @keyframes pop{0%,2%{opacity:0;transform:scale(.2)} 15%,85%{opacity:1;transform:scale(1)} 96%,100%{opacity:0;transform:scale(.2)}}
  @keyframes drop{0%,2%{opacity:0;transform:translateY(-26px)} 16%,85%{opacity:1;transform:translateY(0)} 96%,100%{opacity:0;transform:translateY(9px)}}
  @keyframes flip{0%,2%{opacity:0;transform:scaleX(.05)} 15%,85%{opacity:1;transform:scaleX(1)} 96%,100%{opacity:0;transform:scaleX(.05)}}
  @keyframes branch{0%,2%{transform:scaleY(0)} 17%,86%{transform:scaleY(1)} 98%,100%{transform:scaleY(0)}}
  @keyframes lit{0%,3%{opacity:0} 14%,85%{opacity:1} 96%,100%{opacity:0}}
  @keyframes sweep{0%,11%{opacity:0;transform:translateX(-200px)} 17%{opacity:.65} 30%{opacity:0;transform:translateX(900px)} 31%,100%{opacity:0;transform:translateX(900px)}}
  @keyframes arrive{0%,3%{opacity:0;transform:translateX(-6px)} 16%,85%{opacity:1;transform:translateX(0)} 96%,100%{opacity:0}}
  @media(prefers-reduced-motion:reduce){.pop,.drop,.flip,.branch,.lit,.sweep,.arrive{animation:none!important;transform:none!important;opacity:1!important}.sweep{opacity:0!important}}
`;
class Card {
  constructor(theme,w,h,title){this.t=config.colors[theme];this.theme=theme;this.w=w;this.h=h;this.title=title;this.parts=[];this.chars='';this.defs=[]}
  add(s){this.parts.push(s);return this}
  rect(x,y,w,h,fill,rx=3,extra=''){return this.add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`)}
  square(x,y,s,fill,extra=''){return this.rect(x,y,s,s,fill,Math.min(3,s/6),extra)}
  text(x,y,value,size=24,fill=this.t.text,extra=''){
    this.chars+=String(value);
    return this.add(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`);
  }
  label(value,x=40,y=52){this.square(x,y-19,15,this.t.squares[3]);return this.text(x+27,y,value,25,this.t.text)}
  sample(){if(sample)this.text(this.w-40,51,'Sample data',17,this.t.secondary,'text-anchor="end"');return this}
  rule(x1,y,x2){return this.add(`<path d="M${x1} ${y}H${x2}" stroke="${this.t.border}" stroke-width="1.5"/>`)}
  async svg(){
    const subset=await subsetFont(fontSource,[...new Set(this.chars+' ')].join(''),{targetFormat:'woff2'});
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.title)}"><title>${esc(this.title)}</title><defs>${this.defs.join('')}</defs><style>@font-face{font-family:'JetBrains Mono';src:url(data:font/woff2;base64,${subset.toString('base64')}) format('woff2');font-weight:400;font-style:normal}${css}</style><rect x="1" y="1" width="${this.w-2}" height="${this.h-2}" rx="15" fill="${this.t.card}" stroke="${this.t.border}" stroke-width="2"/>${this.parts.join('')}</svg>\n`;
  }
}
const anim=(type,delay=0)=>`class="${type}" style="animation-delay:${delay.toFixed(3)}s"`;
function wrapWords(str,limit){
  const lines=[];let line='';
  for(const word of str.split(/\s+/)){
    if(word.length>limit){if(line){lines.push(line);line=''};for(let i=0;i<word.length;i+=limit)lines.push(word.slice(i,i+limit));continue}
    if((line+' '+word).trim().length>limit){lines.push(line);line=word}else line=(line+' '+word).trim();
  }
  if(line)lines.push(line);return lines;
}
function trim(str,n){return str.length>n?str.slice(0,n-3)+'...':str}
const builders=[];
const register=(id,alt,width,fn,url=null)=>builders.push({id,alt,width,fn,url});
register('header',`${config.name} — ${config.role}, ${config.location}`,100,theme=>{
  const c=new Card(theme,1280,420,'Pixel portrait and profile header'),t=c.t,r=random(12);
  const grid=portraitResolution,step=348/grid,size=step*.92,ox=35,oy=35;
  const shades=spread(theme==='light'?[t.squares[1],t.squares[2],t.squares[3],t.squares[4]]:[t.squares[1],t.squares[2],t.squares[3],t.squares[4]],7);
  for(let y=0;y<grid;y++){
    c.add(`<g ${anim('pop',y/grid*.9)}>`);
    for(let x=0;x<grid;x++){
      const p=portraitPixels?.[y*grid+x],l=p?lum(p):0;
      const central=Math.pow((x-(grid-1)*.5)/(grid*.35),2)+Math.pow((y-(grid-1)*.43)/(grid*.5),2)<1;
      const neutral=p?Math.max(...p)-Math.min(...p)<28:false;
      const isBg=p?(neutral&&l<87&&!central):!(pix.B[Math.floor(y/(grid/10))-1]?.[Math.floor(x/(grid/10))-2]==='1');
      const brightness=clamp(l/215,0,1);
      const level=clamp(Math.floor((theme==='light'?1-brightness:Math.pow(brightness,.68))*7),0,6);
      c.square(ox+x*step,oy+y*step,size,t.squares[0]);
      if(!isBg)c.square(ox+x*step,oy+y*step,size,shades[p?level:5]);
    }
    c.add('</g>');
  }
  c.add(`<path d="M406 35V385" stroke="${t.border}" stroke-width="2"/>`);
  c.text(445,70,'@'+config.username,24,t.secondary);
  const name=config.name.toUpperCase(), count=name.length*6-1, cell=Math.min(22,Math.floor(770/count)), pitch=cell, pad=cell>16?3:2, nx=445,ny=104;
  let nameClip='';
  for(let row=0;row<7;row++)for(let col=0;col<count;col++){
    const ch=name[Math.floor(col/6)],on=col%6<5&&pix[ch][row][col%6]==='1';
    const x=nx+col*pitch,y=ny+row*pitch;
    c.square(x,y,cell-pad,r()<.22?t.squares[r()<.3?2:1]:t.squares[0]);
    if(on){
      c.square(x,y,cell-pad,t.squares[3],anim('lit',col/count*.9));
      nameClip+=`<rect x="${x}" y="${y}" width="${cell-pad}" height="${cell-pad}" rx="2"/>`;
    }
  }
  c.defs.push(`<clipPath id="name-mask">${nameClip}</clipPath><linearGradient id="shine"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  c.add(`<g clip-path="url(#name-mask)"><rect class="sweep" x="${nx-150}" y="${ny}" width="150" height="${7*pitch}" fill="url(#shine)"/></g>`);
  let y=ny+7*pitch+50;
  for(const line of wrapWords(config.role,49).slice(0,2)){c.text(445,y,line,26);y+=34;}
  c.square(445,y+9,13,t.squares[3]);c.text(471,y+23,config.location,22,t.secondary);
  return c;
});
register('about','About me — personal updates styled as a git log',100,theme=>{
  const c=new Card(theme,1280,350,'About me — git log'),t=c.t;
  c.label('git log --graph');c.rule(40,74,1240);
  c.rect(53,112,4,168,t.squares[2],1,anim('branch',.1));
  config.about.forEach((entry,i)=>{
    const y=122+i*61,hash=createHash('sha1').update(entry.message).digest('hex').slice(0,7);
    c.add(`<g ${anim('arrive',i*.18)}>`);
    c.square(47,y-15,16,i===0?t.squares[3]:t.squares[2]);
    c.text(83,y,hash,21,t.squares[4]);
    const marker=i===0?' (HEAD -> main)':'';
    c.text(207,y,trim(entry.message,68),24);
    if(marker)c.text(207,y+24,marker.trim(),16,t.squares[3]);
    c.text(1235,y,entry.date,20,t.secondary,'text-anchor="end"');
    c.add('</g>');
  });return c;
});
register('stack','Technology stack',100,theme=>{
  const h=96+Math.ceil(config.stack.length/8)*147+14,c=new Card(theme,1280,h,'Technology stack'),t=c.t;
  c.label('tech stack');
  const step=150,tile=132;
  config.stack.forEach((tech,i)=>{
    const x=48+(i%8)*step,y=79+Math.floor(i/8)*147;
    c.rect(x,y,tile,tile,t.squares[0],5);
    c.add(`<g ${anim('flip',i*.06)}>`);
    c.rect(x,y,tile,tile,t.card,5,`stroke="${t.border}" stroke-width="2"`);
    c.add(icon(tech.icon,x+43,y+22,46,t.squares[3]));
    c.text(x+tile/2,y+103,trim(tech.name,14),tech.name.length>10?15:18,t.text,'text-anchor="middle"');
    c.add('</g>');
  });return c;
});
register('stats','GitHub activity statistics; annual commits, pull requests and issues; total stars and repositories',49,theme=>{
  const c=new Card(theme,630,430,'GitHub activity statistics'),t=c.t; c.label('activity');c.sample();
  c.text(40,83,'Past year / all-time public repo totals',18,t.secondary);
  const metrics=[['Commits','commits'],['PRs','prs'],['Issues','issues'],['Stars','stars'],['Repos','repos']];
  const max=Math.max(1,...metrics.map(([,key])=>num(data.stats[key])));
  metrics.forEach(([name,key],i)=>{
    const v=num(data.stats[key]),height=v===0?0:Math.max(1,Math.round(Math.log1p(v)/Math.log1p(max)*9)),x=50+i*115;
    for(let j=0;j<9;j++){
      const y=326-j*25;
      for(let col=0;col<3;col++){
        const bx=x+col*25;
        c.square(bx,y,21,t.squares[0]);
        if(j<height)c.square(bx,y,21,t.squares[Math.min(4,1+Math.floor(j/2.4))],anim('drop',i*.09+j*.07+col*.025));
      }
    }
    c.text(x+36.5,326-(Math.max(height-1,0))*25-12,fmt(v),24,t.text,'text-anchor="middle"');
    c.text(x+36.5,382,name,18,t.secondary,'text-anchor="middle"');
  });
  c.text(40,411,`Log scale  |  Followers: ${fmt(num(data.stats.followers))}`,17,t.secondary);
  return c;
});
function langBins(){
  const sorted=data.languages.filter(l=>Number.isFinite(l.size)&&l.size>0).sort((a,b)=>b.size-a.size||a.name.localeCompare(b.name));
  const selected=sorted.slice(0,5),remaining=sorted.slice(5);
  if(remaining.length)selected.push({name:'Other',size:remaining.reduce((s,l)=>s+l.size,0),color:'#8b949e'});
  const total=selected.reduce((s,l)=>s+l.size,0);
  if(!total)return [];
  const bins=selected.map(l=>({...l,exact:l.size/total*100,count:Math.floor(l.size/total*100)}));
  const rest=100-bins.reduce((s,l)=>s+l.count,0);
  [...bins].sort((a,b)=>(b.exact-b.count)-(a.exact-a.count)||a.name.localeCompare(b.name)).slice(0,rest).forEach(l=>l.count++);
  return bins;
}
register('languages','Language usage by source bytes in public non-fork repositories',49,theme=>{
  const c=new Card(theme,630,430,'Language usage'),t=c.t;c.label('languages');c.sample();
  c.text(40,83,'Public non-fork repos / by bytes',18,t.secondary);
  const bins=langBins(), palette=theme==='light'?['#9A0B10','#E1141A','#F08A80','#CB5358','#875D62','#C4A7A1']:['#FF5A5E','#E1141A','#9A1218','#F08A80','#85575B','#BFA6A1'];
  const grid=bins.flatMap((l,i)=>Array(l.count).fill(palette[i]));
  for(let i=0;i<100;i++){
    const x=40+(i%10)*27,y=111+Math.floor(i/10)*27;
    c.square(x,y,23,t.squares[0]);
    if(grid[i])c.square(x,y,23,grid[i],anim('pop',i/100*.95));
  }
  bins.forEach((l,i)=>{
    const y=132+i*42;
    c.square(337,y-16,17,palette[i]);c.text(364,y,trim(l.name,12),20);
    c.text(592,y,l.count+'%',20,t.secondary,'text-anchor="end"');
  });
  if(!bins.length)c.text(337,150,'No language data',20,t.secondary);
  c.text(40,412,'1 square = 1% (rounded)',17,t.secondary);
  return c;
});
function streaks(){
  const days=data.calendar.weeks.flatMap(w=>w.contributionDays).filter(d=>d.date>=data.period.from&&d.date<=data.period.to).sort((a,b)=>a.date.localeCompare(b.date));
  let run=[],best=[];
  for(const d of days){
    if(d.contributionCount>0){if(run.length&&addDays(run.at(-1).date,1)!==d.date)run=[];run.push(d);if(run.length>best.length)best=[...run]}
    else run=[];
  }
  let current=[];
  for(let i=days.length-1;i>=0;i--){
    const d=days[i];if(i===days.length-1&&d.contributionCount===0&&d.date===data.period.to)continue;
    if(!d.contributionCount||current.length&&addDays(d.date,1)!==current[0].date)break;
    current.unshift(d);
  }
  if(current.length&&![data.period.to,addDays(data.period.to,-1)].includes(current.at(-1).date))current=[];
  return {days,best,current};
}
register('streak','Yearly GitHub contribution graph with current and longest streaks',100,theme=>{
  const c=new Card(theme,1280,330,'Yearly contributions'),t=c.t;c.label('contribution streak');c.sample();
  c.text(40,83,`${data.period.from}  →  ${data.period.to}`,19,t.secondary);
  const {days,best,current}=streaks(),highlight=new Set(best.map(d=>d.date));const weeks=data.calendar.weeks;
  const size=12,pitch=15,left=86,top=124;
  const levels={NONE:0,FIRST_QUARTILE:1,SECOND_QUARTILE:2,THIRD_QUARTILE:3,FOURTH_QUARTILE:4};
  let lastMonth='';
  weeks.forEach((w,i)=>{
    const first=w.contributionDays.find(d=>d.date>=data.period.from&&d.date<=data.period.to);
    if(first&&first.date.slice(0,7)!==lastMonth){
      lastMonth=first.date.slice(0,7);const month=new Date(first.date+'T00:00:00Z').toLocaleString('en-US',{month:'short',timeZone:'UTC'});
      if(i<weeks.length-2)c.text(left+i*pitch,112,month,14,t.secondary);
    }
    w.contributionDays.forEach(d=>{
      if(d.date<data.period.from||d.date>data.period.to)return;
      const x=left+i*pitch,y=top+d.weekday*pitch;
      const level=levels[d.contributionLevel]??(d.contributionCount>0?2:0);
      c.square(x,y,size,t.squares[0]);
      if(level)c.square(x,y,size,t.squares[level],anim('pop',(i/Math.max(1,weeks.length-1))*.8+d.weekday*.025));
      if(highlight.has(d.date))c.add(`<rect x="${x-1}" y="${y-1}" width="${size+2}" height="${size+2}" rx="3" fill="${t.squares[3]}" stroke="${t.text}" stroke-width="1.3" ${anim('lit',.55+best.findIndex(b=>b.date===d.date)/Math.max(1,best.length)*.8)}/>`);
    });
  });
  [1,3,5].forEach(day=>c.text(40,top+day*pitch+10,['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day],15,t.secondary));
  c.text(86,257,'Less',16,t.secondary);t.squares.forEach((color,i)=>c.square(143+i*18,243,14,color));c.text(242,257,'More',16,t.secondary);
  c.square(339,243,14,t.squares[3],`stroke="${t.text}" stroke-width="1.3"`);c.text(360,257,'Longest streak',16,t.secondary);
  c.add(`<path d="M920 92V290" stroke="${t.border}" stroke-width="2"/>`);
  const dateRange=run=>run.length?`${run[0].date} – ${run.at(-1).date}`:'No active days';
  const values=[['Total contributions',fmt(num(data.calendar.totalContributions)),'Rolling 365 days'],['Current streak',`${current.length} days`,dateRange(current)],['Longest streak',`${best.length} days`,dateRange(best)]];
  values.forEach(([label,v,subtitle],i)=>{
    const y=80+i*75;c.text(950,y,label,17,t.secondary);c.text(950,y+30,v,28,t.text);c.text(950,y+51,subtitle,14,t.secondary);
  });
  return c;
});
register('projects-heading','Featured projects',100,theme=>{
  const c=new Card(theme,1280,87,'Featured projects');c.label('featured projects',40,53);
  for(let i=0;i<6;i++)c.square(1122+i*17,33,13,c.t.squares[i%4+1],anim('pop',i*.08));return c;
});
config.projects.forEach((p,i)=>register('project-'+(i+1),`${p.name}: ${p.description} (${p.language})`,49,theme=>{
  const c=new Card(theme,630,253,p.name),t=c.t;
  c.add(icon('github',35,29,29,t.squares[3]));
  c.text(77,53,trim(p.name,27),30);
  c.add(`<path d="M560 34h26v26m0-26-26 26" stroke="${t.secondary}" stroke-width="2.5" stroke-linecap="square" fill="none"/>`);
  const lines=wrapWords(p.description,43);
  lines.slice(0,3).forEach((line,n)=>c.text(35,94+n*28,trim(line,43),21,t.secondary));
  c.rule(35,176,595);
  c.square(35,191,15,hex(languageColors[p.language]??data.languages.find(l=>l.name===p.language)?.color));c.text(61,205,p.language,18);
  let x=35;
  p.tags.slice(0,3).forEach((tag,n)=>{
    const w=tag.length*10.3+22;
    if(x+w>595)return;
    c.add(`<g ${anim('flip',n*.12)}>`);
    c.rect(x,218,w,25,t.squares[0],3);c.text(x+11,236,tag,16,t.text);c.add('</g>');x+=w+9;
  });return c;
},p.url));
config.links.forEach((l,i)=>register('link-'+(i+1),l.name,23,theme=>{
  const c=new Card(theme,294,93,l.name),t=c.t;
  c.add(`<g ${anim('flip',i*.12)}>`);
  c.rect(20,21,50,50,t.squares[0],5);c.add(icon(l.icon,31,32,28,t.squares[3]));
  c.text(84,56,trim(l.name,12),24);c.add('</g>');
  c.add(`<path d="M254 35h15v15m0-15-15 15" stroke="${t.secondary}" stroke-width="2" fill="none"/>`);return c;
},l.url));
register('footer','git push origin main — Everything up-to-date',100,theme=>{
  const c=new Card(theme,1280,130,'git push origin main'),t=c.t;
  c.text(40,53,'$ git push origin main',26);
  for(let i=0;i<40;i++){
    c.square(40+i*16,78,13,t.squares[0]);
    c.square(40+i*16,78,13,t.squares[1+i%4],anim('pop',i*.028));
  }
  c.add(`<g ${anim('arrive',1.1)}>`);c.text(1240,91,'Everything up-to-date',25,t.secondary,'text-anchor="end"');c.add('</g>');return c;
});
const cardDir=new URL('cards/',dir);await mkdir(cardDir,{recursive:true});
const svgs=new Map();
for(const b of builders)for(const theme of ['light','dark']){
  const content=await b.fn(theme).svg();const name=`${b.id}-${theme}.svg`;
  svgs.set(name,content);await writeFile(new URL(name,cardDir),content);
}
for(const file of await readdir(cardDir)){if(file.endsWith('.svg')&&!svgs.has(file))await unlink(new URL(file,cardDir))}
function picture(b){
  const img=`<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${b.id}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${b.id}-light.svg"><img src="profile/cards/${b.id}-light.svg" width="${b.width}%" alt="${esc(b.alt)}"></picture>`;
  return b.url?`<a href="${esc(b.url)}">${img}</a>`:img;
}
const rows=[builders.slice(0,1),builders.slice(1,2),builders.slice(2,3),builders.slice(3,5),builders.slice(5,6),builders.slice(6,7),builders.slice(7,9),builders.slice(9,11),builders.slice(11,15),builders.slice(15)];
await writeFile(new URL('README.md',root),'<!-- Generated by profile/render.mjs. Edit profile/config.json. -->\n\n'+rows.map(row=>'<p align="center">\n'+row.map(picture).join('\n')+'\n</p>').join('\n\n')+'\n');
function previewMarkup(theme,inline=false){
  const images=rows.map(row=>'<div class="row">'+row.map(b=>{
    const filename=b.id+'-'+theme+'.svg';
    const src=inline?'data:image/svg+xml;base64,'+Buffer.from(svgs.get(filename)).toString('base64'):'profile/cards/'+filename;
    const img=`<img src="${src}" alt="${esc(b.alt)}">`;
    return b.url?`<a style="width:${b.width}%" href="${esc(b.url)}">${img}</a>`:`<div style="width:${b.width}%">${img}</div>`;
  }).join('')+'</div>').join('');
  return `<section class="theme ${theme}"><div class="frame"><header>${theme==='dark'?'Dark':'Light'} mode <small>850 px README content</small></header>${images}</div></section>`;
}
function html(inline){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(config.name)} · GitHub profile preview</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#888}h1{margin:0;font-size:20px}nav{padding:18px 24px;display:flex;gap:20px;align-items:center;justify-content:space-between;background:#202124;color:white;flex-wrap:wrap}nav span{font-size:12px;color:#bbb}.themes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.theme{padding:22px 20px 48px}.light{color:#1f2328;background:#fff}.dark{color:#f0f6fc;background:#0d1117}.frame{max-width:850px;margin:auto}.frame header{font-weight:650;font-size:15px;display:flex;justify-content:space-between;align-items:center;margin-bottom:18px}.frame small{opacity:.65;font-size:12px;font-weight:400}.row{display:flex;justify-content:center;gap:1%;margin-bottom:10px;align-items:flex-start}.row img{display:block;width:100%;height:auto}.row a{display:block}.row a:focus-visible{outline:2px solid #e1141a;outline-offset:3px}@media(max-width:1450px){.themes{grid-template-columns:1fr}.theme{padding-top:24px}}@media(max-width:600px){.theme{padding:14px 6px}.row{margin-bottom:5px}}</style></head><body><nav><h1>${esc(config.name)} / profile preview</h1><span>${sample?'Sample statistics · run the GitHub workflow for real data':'GitHub contribution snapshot'} · Animations respect reduced motion</span></nav><main class="themes">${previewMarkup('light',inline)}${previewMarkup('dark',inline)}</main></body></html>`;}
await mkdir(new URL('data/',dir),{recursive:true});
await writeFile(new URL('preview.html',root),html(false));
await writeFile(new URL('data/standalone-preview.html',dir),html(true));
console.log(`Rendered ${svgs.size} SVGs and README.md.`);
