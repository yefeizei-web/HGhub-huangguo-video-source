import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {openHost} from './rpc.mjs';
const code=await readFile(new URL('../huangguo-video.js',import.meta.url),'utf8');
const id='personal.huangguo-video';let failPublisher=false,badTicket=false,expiredTicket=false,accessShape=false,masterRequests=0,keyRequests=0;const seen=[];
const page=(body)=>'<html><head><meta name="description" content="中性数据夹具"></head><body><main>'+body+'</main></body></html>';
const card=(kind,slug,title)=>`<article class="video-card"><a href="/${kind}/${slug}"><div style="background-image:url('/cover.svg')"></div><p class="font-card-title">${title}</p></a></article>`;
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://fixture.example');seen.push(u.pathname+u.search);let data,type='text/html';
 if(u.pathname==='/publisher'){if(failPublisher){res.writeHead(500);return res.end('unavailable');}data=`<ul><li class="site"><a class="go" href="${base}/">进入</a></li><li><a href="https://unrelated.example/">广告</a></li></ul>`;}
 else if(u.pathname==='/videos'||u.pathname==='/')data=page('<a href="/videos?category=3">剧情</a>'+card('series','one','中性剧集')+card('video','single','中性视频')+card('series','one','重复')+(u.searchParams.get('page')==='2'?'':'<div class="pagination"><a rel="next" href="/videos?page=2">下一页</a></div>'));
 else if(u.pathname==='/search')data=page(u.searchParams.get('q')==='empty'?'无结果':card('video','single','中性搜索结果'));
 else if(u.pathname==='/series/one')data=page('<h1>中性剧集</h1><div class="series-cover" style="background-image:url(/cover.svg)"></div><a class="series-ep-chip" href="/video/second" title="第2集">2</a><a class="series-ep-chip" href="/video/first" title="第1集">1</a>');
 else if(/^\/video\/(single|first|second)$/.test(u.pathname))data=page('<h1>中性单集</h1><div data-hg-player data-content-id="42" data-hls="/master.m3u8"></div>');
 else if(u.pathname==='/video/locked')data=page('<h1>不可播放</h1>');
 else if(u.pathname==='/api/play-access'){type='application/json';data=JSON.stringify(accessShape?[]:{preview:{cut:90,kind:'vip'},locked_qualities:[1080]});}
 else if(u.pathname==='/api/preview-token'){type='application/json';data=JSON.stringify(badTicket?{ok:false}:{ok:true,token:'synthetic-preview-ticket',expires_at:Math.floor(Date.now()/1000)+(expiredTicket?-10:600)});}
 else if(u.pathname==='/master.m3u8'){masterRequests++;type='application/vnd.apple.mpegurl';data='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=640x360\n/child.m3u8\n';}
 else if(u.pathname==='/child.m3u8'){type='application/vnd.apple.mpegurl';data='#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXT-X-KEY:METHOD=AES-128,URI="/api/hls_key/42"\n#EXTINF:6,\n/neutral.ts\n#EXT-X-ENDLIST\n';}
 else if(u.pathname==='/api/hls_key/42'){keyRequests++;assert.equal(req.headers['x-preview-token'],'synthetic-preview-ticket');type='application/octet-stream';data=Buffer.alloc(16,1);}
 else if(u.pathname==='/cover.svg'){type='image/svg+xml';data='<svg xmlns="http://www.w3.org/2000/svg"/>';}
 else{res.writeHead(404);return res.end('missing');}
 res.writeHead(200,{'Content-Type':type});res.end(data);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const host=await openHost(true),passed=[];
const check=async(name,fn)=>{await fn();passed.push(name);console.log('PASS '+name);};
const call=(method,args={})=>host.request('call',{id,method,args,requestId:crypto.randomUUID()});
try{
 await check('Unmodified production metadata imports without enabling or network',async()=>{const p=await host.request('import',{code,installOnly:true});assert.equal(p.meta.id,id);assert.equal(p.meta.mature,true);});
 // Fixture-only copy changes URL schemes and origins. Distributed code stays HTTPS-only.
 const fixture=code.replace("kind: 'source', mature: true","kind: 'source', mature: true, allowInsecureHttp:true")
 .replaceAll('https://huangguoai.world',base).replaceAll('https://huangguo.video','http://localhost:'+server.address().port)
 .replaceAll('https://huangguo-publish.com/',base+'/publisher')
 .replaceAll("u.protocol !== 'https:'","u.protocol !== 'http:'").replaceAll("u.protocol === 'https:'","u.protocol === 'http:'");
 await check('Real QuickJS factory and publisher initialization',async()=>{const p=await host.request('import',{code:fixture});assert.equal(p.status,'ready');assert.equal(p.endpoint.url,base);});
 await check('Homepage maps cards and deduplicates stable IDs',async()=>{const p=await call('home.getSections');assert.equal(p.items[0].items.length,2);assert.equal(p.items[0].items[0].id,'series:one');});
 await check('Categories read real HTML filter links',async()=>{const p=await call('catalog.getCategories');assert(p.some(x=>x.id==='category:3'));});
 await check('Catalog pagination follows actual next link and ends',async()=>{assert.equal((await call('catalog.list',{categoryId:'all'})).next,'2');assert.equal((await call('catalog.list',{categoryId:'all',cursor:'2'})).next,null);assert(seen.includes('/videos?page=2'));});
 await check('Feed supplies direct entry episode IDs only for videos',async()=>{const p=await call('feed.list');assert.equal(p.items[1].entryEpisodeId,'video:single');assert.equal(p.items[0].entryEpisodeId,undefined);});
 await check('Search encodes query and permits empty results',async()=>{assert.equal((await call('search.search',{query:'空 格&字'})).items.length,1);assert.equal((await call('search.search',{query:'empty'})).items.length,0);assert(seen.some(x=>x.includes('%26')));});
 await check('Series episodes have stable IDs and real episode ordering',async()=>{const p=await call('media.getDetail',{id:'series:one'});assert.deepEqual(p.playlists[0].episodes.map(e=>[e.id,e.index,e.episodeNumber]),[['video:first',1,1],['video:second',2,2]]);});
 await check('Standalone video detail has one actual episode',async()=>{const p=await call('media.getDetail',{id:'video:single'});assert.equal(p.playlists[0].episodes[0].id,'video:single');});
 await check('Guest playback preserves restrictions and expiring ticket',async()=>{const p=await call('media.resolvePlayback',{mediaId:'video:single',episodeId:'video:single',reason:'play',codecs:['h264']});assert(p.streams[0].label.includes('90'));assert.equal(p.streams[0].headers['X-Preview-Token'],'synthetic-preview-ticket');assert(p.expiresAt>Date.now());});
 await check('Refresh re-reads playback page instead of stale URL',async()=>{await call('media.resolvePlayback',{mediaId:'video:single',episodeId:'video:single',reason:'refresh',codecs:['h264']});assert(seen.some(x=>x.startsWith('/video/single?_=')));});
 await check('Native media session rewrites master, child, AES key and segment URLs',async()=>{
  await host.request('host.media.configure',{codecs:['h264'],formats:['hls','progressive']});
  await host.request('list'); // App reloads sources after capability configuration.
  const m=await host.request('media.prepare',{id,args:{mediaId:'video:single',episodeId:'video:single',reason:'play'},requestId:crypto.randomUUID()});
  const mr=await fetch(m.url);const master=await mr.text();assert(master.startsWith('#EXTM3U'),JSON.stringify({status:mr.status,body:master.slice(0,220)}));assert(!master.includes(base));
  const childUrl=master.split('\n').find(x=>x&&!x.startsWith('#'));const child=await(await fetch(new URL(childUrl,m.url))).text();
  const key=child.match(/URI="([^"]+)"/)[1];const response=await fetch(new URL(key,m.url));assert.equal(response.status,200);assert.equal((await response.arrayBuffer()).byteLength,16);assert.equal(keyRequests,1);assert(masterRequests>0);
  await host.request('media.release',{sessionId:m.sessionId});
 });
 await check('Unavailable content and invalid identifiers fail explicitly',async()=>{await assert.rejects(call('media.resolvePlayback',{mediaId:'video:locked',episodeId:'video:locked',reason:'play'}),e=>e.code==='CONTENT_LOCKED');await assert.rejects(call('media.getDetail',{id:'video:../private'}),e=>e.code==='INVALID_ARGUMENT');});
 await check('Failed ticket is rejected',async()=>{badTicket=true;await assert.rejects(call('media.resolvePlayback',{mediaId:'video:single',episodeId:'video:single',reason:'play'}),e=>e.code==='UPSTREAM_CHANGED');badTicket=false;});
 await check('Changed permission schema fails instead of presenting unrestricted playback',async()=>{accessShape=true;await assert.rejects(call('media.resolvePlayback',{mediaId:'video:single',episodeId:'video:single',reason:'play'}),e=>e.code==='UPSTREAM_CHANGED');accessShape=false;});
 await check('Expired guest ticket fails instead of entering a dead media session',async()=>{expiredTicket=true;await assert.rejects(call('media.resolvePlayback',{mediaId:'video:single',episodeId:'video:single',reason:'play'}),e=>e.code==='UPSTREAM_ERROR');expiredTicket=false;});
 await check('Publisher refresh keeps previous cache on failure',async()=>{failPublisher=true;await assert.rejects(host.request('endpoint.list',{id,refresh:true,requestId:crypto.randomUUID()}),e=>e.code==='UPSTREAM_ERROR');const p=await host.request('endpoint.list',{id,refresh:false,requestId:crypto.randomUUID()});assert.equal(p[0].url,base);});
 await check('Manual address rejects credentials',async()=>{const p=await host.request('settings.set',{id,key:'baseUrl',value:'http://user:secret@127.0.0.1:'+server.address().port});assert.equal(p.status,'failed');assert.equal(p.error.code,'INVALID_ARGUMENT');});
 await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});await writeFile(new URL('../test-results/native.json',import.meta.url),JSON.stringify({engine:'actual HGhub Rust/QuickJS stdio host',passed,fixtureOnlyHttpOverride:true,productionCodeHttpsOnly:true},null,2));
}finally{await host.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
