import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {openHost} from './rpc.mjs';
const location=process.env.SUBSCRIPTION_URL||'https://raw.githubusercontent.com/yefeizei-web/HGhub-huangguo-video-source/main/manifest.json';
const report={location,checkedAt:new Date().toISOString()},host=await openHost(false);
try{
 const preview=await host.request('distribution.preview',{locations:[location],requestId:crypto.randomUUID()});
 assert.equal(preview.items.length,1);assert.equal(preview.items[0].id,'personal.huangguo-video');assert.equal(preview.items[0].version,'1.0.0');assert.equal(preview.items[0].error,null);report.preview=true;
 await host.request('subscriptions.save',{token:preview.token,location:preview.subscriptions[0].location});
 const installed=await host.request('distribution.apply',{token:preview.token,selected:[preview.items[0].key],installOnly:false,requestId:crypto.randomUUID()});
 assert.equal(installed.items[0].error,null);assert.equal(installed.items[0].plugin.status,'ready');report.installedReady=true;
 const state=await host.request('updates.state');assert(state.subscriptions.some(s=>s.location===location));report.subscriptionSaved=true;
 const sourceResponse=await fetch(new URL('huangguo-video.js',location));assert.equal(sourceResponse.status,200);
 const remote=Buffer.from(await sourceResponse.arrayBuffer()),local=await readFile(new URL('../huangguo-video.js',import.meta.url));assert(remote.equals(local));report.remoteSourceMatches=true;report.pluginSha256=createHash('sha256').update(remote).digest('hex');
 const updates=await host.request('updates.check',{ids:['personal.huangguo-video'],requestId:crypto.randomUUID()});assert(updates.statuses.every(s=>s.status!=='failed'));report.updateCheck=true;report.passed=true;
 await mkdir(new URL('../test-results/',import.meta.url),{recursive:true});await writeFile(new URL('../test-results/subscription.json',import.meta.url),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await host.close();}
