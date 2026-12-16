import { readdir, readFile } from 'node:fs/promises';
import { SaxesParser } from 'saxes';
import sharp from 'sharp';
const folder=new URL('./cards/',import.meta.url);
const files=(await readdir(folder)).filter(f=>f.endsWith('.svg')).sort();
if(files.length!==32)throw new Error(`Expected 32 SVGs, found ${files.length}`);
const readme=await readFile(new URL('../README.md',import.meta.url),'utf8');
for(const f of files) {
  const svg=await readFile(new URL(f,folder),'utf8');
  const parser=new SaxesParser({xmlns:true});
  parser.on('error',err=>{throw new Error(`${f}: ${err.message}`)});
  parser.on('opentag',tag=>{
    if(['script','foreignObject','image','a','animate','animateTransform','set'].includes(tag.local))throw Error(`${f}: disallowed element ${tag.local}`);
    for(const attr of Object.values(tag.attributes))if(/^on/i.test(attr.local)||(/^(href|src)$/i.test(attr.local)&&!attr.value.startsWith('#')))throw Error(`${f}: disallowed attribute ${attr.local}`);
  });
  parser.write(svg).close();
  if(!svg.includes('@keyframes')||!svg.includes('prefers-reduced-motion')||!svg.includes('data:font/woff2;base64,'))throw Error(`${f}: animation or embedded font missing`);
  const font=svg.match(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/)?.[1];
  if(!font||Buffer.from(font,'base64').subarray(0,4).toString()!=='wOF2')throw Error(`${f}: invalid WOFF2`);
  for(const match of svg.matchAll(/url\(([^)]+)\)/g))if(!match[1].startsWith('#')&&!match[1].startsWith('data:font/woff2;base64,'))throw Error(`${f}: external CSS URL`);
  if(!readme.includes('profile/cards/'+f))throw Error(`${f}: missing from README`);
  const buffer=Buffer.from(svg);
  const meta=await sharp(buffer).metadata();
  if(!meta.width||!meta.height)throw Error(`${f}: invalid dimensions`);
  await sharp(buffer).resize({width:Math.min(meta.width,640)}).png().toBuffer();
}
console.log(`Validated all ${files.length} SVGs: XML, standalone assets, WOFF2, README references and raster decoding.`);
