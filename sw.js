/* 言叶点灯录 · 离线缓存（12-04 糖糖「加一个离线缓存」）
   有网：入口页照常从网上拿最新版；4 秒还没拿到、或者断网，就用手机里存的上一版打开。
   游戏本体、题库、词典按版本号（?v=）存在手机里，存过的直接读，不再下载。
   没网：用存下的那版打开，N5–N2 都能玩；在线发音、在线查词这类本来就要联网的功能用不了。
   版本号来自登记地址 sw.js?v=版本（游戏开局 3 秒后登记）。网站每次更新版本号都会变，
   新的离线缓存程序装上时把新版存好，再清掉旧版。
   build_site.py 把这个文件原样复制到网站根目录。 */
const V=new URL(location.href).searchParams.get('v')||'',C='akari',ROOT=new URL('./',location.href).href;
const FILES=['lite.html','hb1.json','hb2.json','hb3.json','dict.json'].map(f=>ROOT+f+'?v='+V);

/* 没存过的才下载（打开网站时已经下过的不会再下一遍） */
async function keep(c,url){if(await c.match(url,{ignoreVary:true}))return;const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);await c.put(url,r);}

self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(C);
  /* 入口页和游戏本体必须存好，否则这次不装，下次打开再试；题库和词典没存上也照装，用到时再存 */
  const r=await fetch(ROOT,{cache:'no-cache'});if(!r.ok)throw new Error('index '+r.status);await c.put(ROOT,r);
  await keep(c,FILES[0]);
  await Promise.allSettled(FILES.slice(1).map(u=>keep(c,u)));
  await self.skipWaiting();
})());});

/* 新版装好后：清掉带旧版本号的游戏文件（入口页和 coco/ 识别模型不带版本号，留着） */
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const c=await caches.open(C);
  for(const q of await c.keys()){const v=new URL(q.url).searchParams.get('v');if(v&&v!==V)await c.delete(q);}
  await self.clients.claim();
})());});

self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||!r.url.startsWith(ROOT))return;
  const u=new URL(r.url);
  if(r.mode==='navigate'){e.respondWith(page(e,u));return;}
  if(u.searchParams.has('v')||u.pathname.indexOf('/coco/')>=0)e.respondWith(file(e));
});

/* 打开网页：先上网拿最新的，4 秒没拿到或断网就用存的 */
async function page(e,u){
  const c=await caches.open(C),root=new URL(ROOT).pathname;
  const k=(u.pathname===root||u.pathname===root+'index.html')?ROOT:u.origin+u.pathname;
  const old=await c.match(k,{ignoreVary:true});
  const net=fetch(e.request).then(async res=>{if(res.ok&&res.type==='basic')await c.put(k,res.clone());return res;});
  if(!old)return net;
  e.waitUntil(net.catch(()=>{}));
  return Promise.race([net.then(res=>res.ok?res:old,()=>old),new Promise(ok=>setTimeout(()=>ok(old),4000))]);
}

/* 游戏本体、题库、词典、识别模型：存过的直接读；没存过的边下边存 */
async function file(e){
  const r=e.request,c=await caches.open(C),hit=await c.match(r,{ignoreVary:true});if(hit)return hit;
  const res=await fetch(r);if(res.ok&&res.type==='basic')e.waitUntil(c.put(r,res.clone()));return res;
}
