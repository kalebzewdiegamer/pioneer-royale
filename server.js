// Pioneer Royale team server. Node 18+, no packages. Run one copy only: players are held in memory.
const http=require("http"), fs=require("fs"), path=require("path"), crypto=require("crypto");
const PASSWORD=process.env.TEAM_PASSWORD, PORT=process.env.PORT||3000;
if(!PASSWORD){console.error("Set TEAM_PASSWORD first, so the game and photos are not open to anyone.");process.exit(1);}

const hash=s=>crypto.createHash("sha256").update(s).digest();
function allowed(req){
  const raw=Buffer.from((req.headers.authorization||"").replace(/^Basic /,""),"base64").toString();
  return crypto.timingSafeEqual(hash(raw.slice(raw.indexOf(":")+1)),hash(PASSWORD));
}

// browser side of matchmaking: same calls the game already makes
const shim=`<script>(()=>{
window.OWN_SERVER=true;
const id=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,"0")).join("");
const others=new Map(),subs=[];let mine={},open=false,busy=false,dirty=false;
const tell=()=>subs.forEach(f=>f({}));
async function push(){
  dirty=true;if(busy)return;busy=true;
  while(dirty){dirty=false;try{await fetch("presence?id="+id,{method:"POST",body:JSON.stringify(mine)});}catch(e){await new Promise(r=>setTimeout(r,500));dirty=true;}}
  busy=false;
}
const es=new EventSource("events?id="+id);
es.onopen=()=>{open=true;others.clear();push();tell();};
es.onmessage=e=>{const m=JSON.parse(e.data);m.gone?others.delete(m.id):others.set(m.id,m.p);tell();};
const room={
  peers:()=>!open?[]:[{peer:id,sameTab:true,kind:"viewer",presence:mine},...[...others].map(([peer,presence])=>({peer,sameTab:false,kind:"viewer",presence}))],
  presence:async patch=>{const n={...mine};for(const k in patch){if(patch[k]===null)delete n[k];else n[k]=patch[k];}mine=n;push();tell();},
  onPeers:f=>{subs.push(f);return()=>{};},
};
window.claude={use:async name=>name==="room"?room:null};
})()</script>`;
const page=()=>'<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}[hidden]{display:none!important}</style>'+shim+fs.readFileSync(path.join(__dirname,"game.html"),"utf8");

const players=new Map(); // id -> {res, p, sent: what each other player last got}
// only your opponent needs the match data; everyone else just sees who is waiting
function send(to,toId,fromId,from){
  const p=from.p.vs===toId?from.p:{s:from.p.s,vs:from.p.vs};
  const text=JSON.stringify({id:fromId,p});
  if(to.sent.get(fromId)===text)return;
  to.sent.set(fromId,text);to.res.write("data: "+text+"\n\n");
}
setInterval(()=>{for(const c of players.values())c.res.write(": ping\n\n");},20000).unref();

// range requests: iPhones will not play audio without them
function file(req,res,name){
  const full=path.join(__dirname,name),size=fs.statSync(full).size;
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||"");
  let start=0,end=size-1;
  if(m&&(m[1]||m[2])){
    if(m[1]){start=+m[1];if(m[2])end=Math.min(+m[2],end);}else start=Math.max(0,size-+m[2]);
    if(start>end){res.writeHead(416,{"Content-Range":"bytes */"+size});return res.end();}
    res.writeHead(206,{"Content-Type":"audio/mpeg","Accept-Ranges":"bytes","Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":end-start+1});
  }else res.writeHead(200,{"Content-Type":"audio/mpeg","Accept-Ranges":"bytes","Content-Length":size});
  fs.createReadStream(full,{start,end}).pipe(res);
}

http.createServer((req,res)=>{
  const url=new URL(req.url,"http://x"),id=url.searchParams.get("id")||"";
  if(!allowed(req)){res.writeHead(401,{"WWW-Authenticate":'Basic realm="Pioneer Royale team"'});return res.end("Team password needed.");}
  if(url.pathname==="/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex"});return res.end(page());}
  if(url.pathname==="/song.mp3"||url.pathname==="/win.mp3")return file(req,res,url.pathname.slice(1));
  if(!/^[0-9a-f]{16}$/.test(id)){res.writeHead(404);return res.end();}
  if(url.pathname==="/events"){
    res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache","X-Accel-Buffering":"no"});res.write(": hello\n\n");
    players.get(id)?.res.end();
    const me={res,p:{},sent:new Map()};players.set(id,me);
    for(const [other,c] of players)if(other!==id)send(me,id,other,c);
    req.on("close",()=>{
      if(players.get(id)!==me)return;
      players.delete(id);
      for(const c of players.values()){c.sent.delete(id);c.res.write(`data: {"id":"${id}","gone":true}\n\n`);}
    });
    return;
  }
  if(url.pathname==="/presence"&&req.method==="POST"){
    let body="";
    req.on("data",d=>{body+=d;if(body.length>8192)req.destroy();});
    req.on("end",()=>{
      const me=players.get(id);let p;
      try{p=JSON.parse(body);}catch(e){}
      if(!me||!p||typeof p!=="object"){res.writeHead(400);return res.end();}
      me.p=p;
      for(const [other,c] of players)if(other!==id)send(c,other,id,me);
      res.writeHead(204);res.end();
    });
    return;
  }
  res.writeHead(404);res.end();
}).listen(PORT,()=>console.log("Pioneer Royale on http://localhost:"+PORT));
