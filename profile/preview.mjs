import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const port=Number(process.env.PORT||4173);
createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=path==='/'||path==='/preview.html'?'preview.html':/^\/profile\/cards\/[a-z0-9-]+\.svg$/.test(path)?path.slice(1):null;
  if(!file){res.writeHead(404);res.end('Not found');return}
  try{
    const bytes=await readFile(new URL(file,root));
    res.writeHead(200,{'Content-Type':file.endsWith('.svg')?'image/svg+xml; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(bytes);
  }catch{res.writeHead(404);res.end('Run npm run render first.')}
}).listen(port,'127.0.0.1',()=>console.log(`Profile preview: http://localhost:${port}`));
