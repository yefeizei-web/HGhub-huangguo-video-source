// Original HPP adapter for the current huangguo.video HTML player model.
// MIT; copyright (c) 2026 HGhub personal source contributors.
export const meta = {
  id: 'personal.huangguo-video', name: '黄果视频', version: '1.0.0', protocol: 1,
  kind: 'source', mature: true, author: 'Personal source contributors',
  description: 'huangguo.video 独立片源：推荐、分类、搜索、分集与 HLS。游客权限以网站返回为准。',
  homepage: 'https://huangguo-publish.com/',
  requires: [{type:'api',name:'html.parse'}],
  linkDomains: ['huangguo.video','huangguoai.world'],
  timeouts: {read:30,playback:45},
  settings: [{key:'baseUrl',type:'text',label:'国内网址（可留空）',description:'留空时读取发布页线路；填写后可在站点线路选择手动网址。',default:'',placeholder:'https://example.com'}],
};

export default function (hg) {
  const FALLBACK = 'https://huangguoai.world';
  const MAIN = 'https://huangguo.video';
  const PUBLISHER = 'https://huangguo-publish.com/';
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 HGhubSource/1.0';
  const origin = raw => {
    let u;
    try { u = new URL(String(raw).includes('://') ? String(raw).trim() : 'https://' + String(raw).trim()); }
    catch { throw new hg.PluginError('INVALID_ARGUMENT','请填写有效的 HTTPS 网站地址'); }
    if (u.protocol !== 'https:' || u.username || u.password || u.origin.length > 240)
      throw new hg.PluginError('INVALID_ARGUMENT','请填写不含账号密码的 HTTPS 网站地址');
    return u.origin;
  };
  const manual = String(hg.settings.get('baseUrl') || '').trim();
  const base = hg.endpoint.current?.url || (manual ? origin(manual) : FALLBACK);
  const absolute = value => {
    if (!value) return undefined;
    let u; try { u = new URL(value,base+'/'); } catch { return undefined; }
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : undefined;
  };
  const fetchAt = async (url,type='text',ctx) => {
    const r = await hg.http.fetch({url,headers:{'User-Agent':UA,Referer:new URL(url).origin+'/',Accept:type==='json'?'application/json':'text/html'},responseType:type,credentials:'omit',signal:ctx?.signal,maxBytes:2097152,timeoutMs:15000});
    if (r.status === 404) throw new hg.PluginError('NOT_FOUND','该内容已下架或网址已变化');
    if (r.status === 401) throw new hg.PluginError('AUTH_REQUIRED','网站要求先登录后访问');
    if (r.status === 403) throw new hg.PluginError('INTERACTION_REQUIRED','网站拒绝当前请求，请尝试其他国内线路；本插件不自动处理人机验证');
    if (!r.ok) throw new hg.PluginError('UPSTREAM_ERROR','网站返回 HTTP '+r.status);
    return r;
  };
  const documentAt = async (path,ctx) => {
    const r = await fetchAt(new URL(path,base+'/').href,'text',ctx);
    const doc = hg.html.parse(r.data);
    if (doc.first('#challenge-running, #challenge-stage') || /<title>\s*Just a moment/i.test(r.data))
      throw new hg.PluginError('INTERACTION_REQUIRED','网站要求人工验证，请使用其他国内线路');
    return doc;
  };
  const identity = raw => {
    if (!raw) return null;
    let u; try { u = new URL(raw,base+'/'); } catch { return null; }
    if (![base,MAIN,FALLBACK].includes(u.origin)) return null;
    const m = /^\/(video|series)\/([a-zA-Z0-9_-]+)\/?$/.exec(u.pathname);
    return m ? m[1]+':'+m[2] : null;
  };
  const pathOf = id => {
    const m = /^(video|series):([a-zA-Z0-9_-]+)$/.exec(String(id));
    if (!m) throw new hg.PluginError('INVALID_ARGUMENT','作品或分集标识无效');
    return '/'+m[1]+'/'+m[2];
  };
  const image = node => {
    if (!node) return undefined;
    const img = node.first('img');
    const raw = img?.attr('data-src') || img?.attr('src') || /url\(\s*['"]?([^'"()]+)['"]?\s*\)/i.exec(node.first('[style*="background"]')?.attr('style') || node.attr('style') || '')?.[1];
    const url = absolute(raw);
    return url ? {url,headers:{Referer:base+'/'}} : undefined;
  };
  const cards = doc => {
    const items = [], seen = new Set();
    for (const n of doc.select('.video-card, .search-content-card, .vcard')) {
      const a = n.first('a[href^="/series/"], a[href^="/video/"]');
      const id = identity(a?.attr('href'));
      const title = n.first('.font-card-title, .vcard-title, h3')?.text().trim();
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      items.push({id,title,type:id.startsWith('series:')?'series':'short',cover:image(n),entryEpisodeId:id.startsWith('video:')?id:undefined,badge:n.first('.hg-card-tag--vip')?'含试看':undefined});
      if (items.length === 100) break;
    }
    return items;
  };
  const nextCursor = (doc,current) => {
    // Follow only actual same-page pagination links, never invent more pages.
    for (const a of doc.select('a[rel="next"], .pagination a, .pager a, .pager-top a')) {
      const u = new URL(a.attr('href') || '',base+'/');
      if (u.origin !== base || u.pathname !== current.pathname) continue;
      if ([...current.searchParams].some(([key,value])=>key!=='page' && u.searchParams.get(key)!==value)) continue;
      const p = Number(u.searchParams.get('page'));
      if (Number.isInteger(p) && p > Number(current.searchParams.get('page') || 1)) return String(p);
    }
    return null;
  };
  const catalogUrl = params => {
    const id = String(params.categoryId || 'all');
    const u = new URL(id==='home'?'/' : id==='rank'?'/ranking':'/videos',base+'/');
    if (id.startsWith('category:') && /^\d+$/.test(id.slice(9))) u.searchParams.set('category',id.slice(9));
    else if (!['all','home','rank'].includes(id)) throw new hg.PluginError('INVALID_ARGUMENT','分类标识无效');
    if (params.cursor) {
      if (!/^[1-9]\d{0,5}$/.test(params.cursor)) throw new hg.PluginError('INVALID_ARGUMENT','分页标识无效');
      u.searchParams.set('page',params.cursor);
    }
    return u;
  };
  const list = async (params={},ctx) => {
    const u = catalogUrl(params), doc = await documentAt(u.href,ctx);
    if (!doc.first('main')) throw new hg.PluginError('UPSTREAM_CHANGED','列表页面结构已变化，请更新黄果视频插件');
    return {items:cards(doc),next:nextCursor(doc,u)};
  };
  const detail = async (id,ctx) => {
    const doc = await documentAt(pathOf(id),ctx);
    const title = doc.first('main h1, h1')?.text().trim();
    if (!title) throw new hg.PluginError('UPSTREAM_CHANGED','详情页面结构已变化，请更新插件');
    const episodes=[],seen=new Set();
    for (const a of doc.select('a.series-ep-chip')) {
      const ep = identity(a.attr('href'));
      if (!ep?.startsWith('video:') || seen.has(ep)) continue;
      seen.add(ep);
      const label = a.attr('title') || a.text();
      const num = /第\s*(\d+(?:\.\d+)?)\s*[集话話]/.exec(label);
      episodes.push({id:ep,index:episodes.length+1,label:label.slice(0,200),episodeNumber:num?Number(num[1]):undefined});
    }
    if (id.startsWith('video:') && !seen.has(id)) episodes.push({id,index:episodes.length+1,label:'当前视频'});
    if (!episodes.length) throw new hg.PluginError('CONTENT_LOCKED','此作品暂未提供可播放分集');
    if (episodes.every(e=>e.episodeNumber!==undefined)) episodes.sort((a,b)=>a.episodeNumber-b.episodeNumber);
    episodes.forEach((e,i)=>e.index=i+1);
    const og=absolute(doc.first('meta[property="og:image"]')?.attr('content'));
    return {id,title,type:id.startsWith('series:')?'series':'short',cover:image(doc.first('.series-cover')) || (og?{url:og,headers:{Referer:base+'/'}}:undefined),description:doc.first('meta[name="description"]')?.attr('content') || '',playlists:[{id:'main',label:'网站分集',episodes}]};
  };
  return {
    home:{async getSections(params,ctx){const p=await list({categoryId:'home'},ctx);return {items:[{id:'recommended',title:'黄果视频推荐',layout:'row',items:p.items}],next:null};}},
    feed:{list:(params,ctx)=>list({...params,categoryId:'all'},ctx)},
    catalog:{
      async getCategories(params,ctx){
        const doc = await documentAt('/videos',ctx);
        const result=[{id:'all',label:'全部视频'},{id:'home',label:'首页推荐'},{id:'rank',label:'排行榜'}],seen=new Set();
        for (const a of doc.select('a[href*="category="]')) {
          const u=new URL(a.attr('href'),base+'/'),id=u.searchParams.get('category');
          const label=a.text().trim();
          if(u.origin===base && u.pathname==='/videos' && /^\d+$/.test(id||'') && label && !seen.has(id)) {seen.add(id);result.push({id:'category:'+id,label:label.slice(0,200)});}
        }
        return result;
      },list,
    },
    search:{async search(params,ctx){
      const u=new URL('/search',base+'/');u.searchParams.set('q',String(params.query||''));
      if(params.cursor){if(!/^[1-9]\d{0,5}$/.test(params.cursor))throw new hg.PluginError('INVALID_ARGUMENT','分页标识无效');u.searchParams.set('page',params.cursor);}
      const doc=await documentAt(u.href,ctx);if(!doc.first('main'))throw new hg.PluginError('UPSTREAM_CHANGED','搜索页面结构已变化');
      return {items:cards(doc),next:nextCursor(doc,u)};
    }},
    media:{
      getDetail:({id},ctx)=>detail(id,ctx),
      async resolvePlayback(params,ctx){
        const path=pathOf(params.episodeId);if(!path.startsWith('/video/'))throw new hg.PluginError('INVALID_ARGUMENT','请选择一个实际分集');
        const doc=await documentAt(path+(params.reason==='refresh'?'?_='+Date.now():''),ctx);
        const root=doc.first('[data-hg-player][data-content-id][data-hls]');
        if(!root)throw new hg.PluginError('CONTENT_LOCKED','网站未提供当前分集的播放入口');
        const contentId=root.attr('data-content-id');if(!/^\d+$/.test(contentId||''))throw new hg.PluginError('UPSTREAM_CHANGED','播放标识已变化');
        const suffix=root.attr('data-store')==='work'?'&s=work':'';
        const [accessResponse,ticketResponse]=await Promise.all([
          fetchAt(base+'/api/play-access?id='+contentId+suffix,'json',ctx),
          fetchAt(base+'/api/preview-token','json',ctx),
        ]);
        const access=accessResponse.data,ticket=ticketResponse.data;
        if(!access || typeof access!=='object' || Array.isArray(access) || !['preview','locked_qualities','grant'].some(k=>k in access))throw new hg.PluginError('UPSTREAM_CHANGED','网站播放权限响应已变化，请更新插件');
        if(ticket?.ok!==true || typeof ticket.token!=='string' || !ticket.token)throw new hg.PluginError('UPSTREAM_CHANGED','网站未提供有效的游客播放凭证');
        const streamUrl=absolute(root.attr('data-hls'));if(!streamUrl)throw new hg.PluginError('UPSTREAM_CHANGED','播放地址格式已变化');
        const url=new URL(streamUrl);
        // Only use an actual grant returned by the website, retaining its restrictions.
        if(typeof access.grant==='string' && access.grant)url.searchParams.set('g',access.grant);
        if(/\/master\.m3u8$/.test(url.pathname))url.searchParams.set('max',String(Number(params.maxHeight)>0?Math.floor(params.maxHeight):720));
        const cut=Number(access.preview?.cut)||0;
        const expiresAt=Number(ticket.expires_at)>0?Number(ticket.expires_at)*1000:Date.now()+Math.min(Number(ticket.expires_in)||600,600)*1000;
        if(!Number.isFinite(expiresAt) || expiresAt<=Date.now())throw new hg.PluginError('UPSTREAM_ERROR','网站返回的播放凭证已过期，请重新解析');
        return {streams:[{url:url.href,format:'hls',label:cut?'网站试看约 '+cut+' 秒':'网站默认',headers:{Referer:base+'/','User-Agent':UA,'X-Preview-Token':ticket.token}}],expiresAt};
      },
      matchUrl({url}){const id=identity(url);return id?{mediaId:id,episodeId:id.startsWith('video:')?id:undefined}:null;},
    },
    endpoints:{async list({refresh=false}={},ctx){
      let stored=await hg.storage.get('published-origins');
      if(refresh || !Array.isArray(stored) || !stored.length){
        try{
          const r=await fetchAt(PUBLISHER,'text',ctx),doc=hg.html.parse(r.data),found=[];
          for(const a of doc.select('li.site a.go[href]')){
            const u=new URL(a.attr('href'));if(u.protocol!=='https:' || u.pathname!=='/' || u.search || u.hash || u.username || u.password)continue;
            const value=origin(u.href);if(!found.includes(value))found.push(value);
          }
          if(!found.length)throw new hg.PluginError('UPSTREAM_CHANGED','网址发布页结构已变化，已保留上次线路');
          stored=found.slice(0,12);await hg.storage.set('published-origins',stored);
        }catch(e){if(refresh || e.code==='CANCELLED')throw e;hg.log.warn('发布页暂不可用，使用内置备用网址');stored=[FALLBACK,MAIN];}
      }
      const entries=[];
      if(manual)entries.push({id:'manual',label:'手动国内网址',url:origin(manual)});
      for(const raw of stored){const url=origin(raw);if(!entries.some(x=>x.url===url))entries.push({id:'site:'+url,label:url===MAIN?'主站':'国内线路 '+(entries.length+1),url});}
      if(!entries.some(x=>x.url===MAIN))entries.push({id:'site:'+MAIN,label:'主站',url:MAIN});
      return entries;
    }},
  };
}
