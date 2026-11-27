import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
export async function openHost(relaxed=false){
 const directory=await mkdtemp(join(tmpdir(),'hg-video-test-'));
 const binary=process.env.DEV_HOST||new URL('../../private/host/dev_host',import.meta.url).pathname;
 const child=spawn(binary,[directory,...relaxed?['--relaxed']:[]],{stdio:['pipe','pipe','pipe']});
 let serial=0,readyResolve,readyReject;const ready=new Promise((r,j)=>{readyResolve=r;readyReject=j}),pending=new Map();
 child.on('error',readyReject);child.stderr.on('data',()=>{});
 createInterface({input:child.stdout}).on('line',line=>{const m=JSON.parse(line);if(m.ready)return readyResolve();const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);if(m.ok)p.resolve(m.value);else p.reject(Object.assign(new Error(m.error.message),{code:m.error.code}));});
 child.on('exit',code=>{readyReject(new Error('Host exited '+code));for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('Host exited'));}pending.clear();});
 await ready;
 return {request:(action,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(new Error('RPC timed out: '+action));},65000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({id,action,params})+'\n');}),close:async()=>{child.kill();await rm(directory,{recursive:true,force:true});}};
}
