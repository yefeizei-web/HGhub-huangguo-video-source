// Read-only guest metadata/manifest/key checks. Never fetch video/audio segments or images.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {openHost} from './rpc.mjs';
const host=await openHost(false),id='personal.huangguo-video',report={date:new Date().toISOString(),runtime:'HGhub Rust/QuickJS',mediaSegmentsDownloaded:0,imagesDownloaded:0,physicalIphoneTested:false};
const call=(method,args={})=>host.request('call',{id,method,args,requestId:crypto.randomUUID()});
try{
 await host.request('host.media.configure',{codecs:['h264','hevc'],formats:['hls','progressive']});
 const plugin=await host.request('import',{code:await readFile(new URL('../huangguo-video.js',import.meta.url),'utf8')});
 assert.equal(plugin.status,'ready');report.initialized=true;report.endpointOrigin=plugin.endpoint.url;
 const home=await call('home.getSections');report.homeItems=home.items.reduce((s,x)=>s+x.items.length,0);assert(report.homeItems>0);
 const cats=await call('catalog.getCategories');report.categories=cats.length;assert(cats.length>=3);
 const listing=await call('catalog.list',{categoryId:'all'});report.catalogItems=listing.items.length;assert(listing.items.length>0);
 const search=await call('search.search',{query:'旅行'});report.searchItems=search.items.length;assert(search.items.length>0);
 const series=home.items.flatMap(x=>x.items).find(x=>x.id.startsWith('series:'));
 const media=series||listing.items[0],detail=await call('media.getDetail',{id:media.id});
 report.detailEpisodes=detail.playlists[0].episodes.length;assert(report.detailEpisodes>0);
 const episode=detail.playlists[0].episodes[0];
 const prepared=await host.request('media.prepare',{id,args:{mediaId:media.id,episodeId:episode.id,playlistId:'main',reason:'play',maxHeight:720},requestId:crypto.randomUUID()});
 report.nativeSessionPrepared=true;report.playbackLabel=prepared.choices.source.streams?.[0]?.label;
 const response=await fetch(prepared.url),master=await response.text();report.masterStatus=response.status;assert(master.startsWith('#EXTM3U'));
 const variants=master.split('\n').filter(x=>x.trim()&&!x.startsWith('#'));report.variants=variants.length;assert(variants.length>0);
 const childResponse=await fetch(new URL(variants[0],prepared.url)),child=await childResponse.text();report.childStatus=childResponse.status;assert(child.startsWith('#EXTM3U'));
 report.playlistDurationSec=[...child.matchAll(/#EXTINF:([\d.]+)/g)].reduce((s,m)=>s+Number(m[1]),0);
 const key=child.match(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/);report.encryptedHls=!!key;
 if(key){const kr=await fetch(new URL(key[1],prepared.url));report.keyStatus=kr.status;report.keyBytes=(await kr.arrayBuffer()).byteLength;assert.equal(kr.status,200);assert.equal(report.keyBytes,16);}
 const firstSegment=child.split('\n').find(x=>x.trim()&&!x.startsWith('#'));assert(firstSegment);
 const segmentHead=await fetch(new URL(firstSegment,prepared.url),{method:'HEAD'});report.segmentHeadStatus=segmentHead.status;report.segmentContentType=segmentHead.headers.get('content-type');assert(segmentHead.ok);
 await host.request('media.release',{sessionId:prepared.sessionId});
 report.passed=true;
 await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});await writeFile(new URL('../test-results/live.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await host.close();}
