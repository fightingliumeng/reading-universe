import { day, timestamp, normalizeCategory, contentKind, shelfState } from './analytics.mjs';

const endpoint = 'https://i.weread.qq.com/api/agent/gateway';
const apiVersion = '1.0.6';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const clean = value => String(value ?? '').trim();
const integer = value => Number.isFinite(value) && value >= 0 ? value : null;
const percent = value => Number.isInteger(value) && value >= 0 && value <= 100 ? value : null;
const allowedCovers = /(?:^|\.)(?:weread\.qq\.com|qpic\.cn|myqcloud\.com|wx\.qlogo\.cn)$/i;

export async function eachLimited(items, limit, callback) {
  const output = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)}, async () => {
    while (next < items.length) {
      const index = next++;
      output[index] = await callback(items[index], index);
    }
  }));
  return output;
}

export function gateway(key) {
  let limitedUntil=0;
  const rateLimitError=()=>Object.assign(new Error('微信读书暂时限制请求频率'),{response:true,rateLimited:true});
  return async (api_name, params = {}) => {
    for (let attempt=0; attempt<2; attempt++) {
      try {
        if(Date.now()<limitedUntil)throw rateLimitError();
        const response = await fetch(endpoint, {
          method:'POST', redirect:'error', signal:AbortSignal.timeout(12000),
          headers:{authorization:'Bearer '+key,'content-type':'application/json'},
          body:JSON.stringify({api_name,skill_version:apiVersion,...params}),
        });
        if(response.status===429){
          const retryAfter=response.headers.get('retry-after');
          const delayMs=(retryAfter&&Number.isFinite(Number(retryAfter)))?Number(retryAfter)*1000:Date.parse(retryAfter)-Date.now();
          limitedUntil=Date.now()+Math.max(1000,Number.isFinite(delayMs)?delayMs:15000);
          await response.body?.cancel();
          throw rateLimitError();
        }
        if ([502,503,504].includes(response.status) && attempt === 0) {
          await delay(500);
          continue;
        }
        const json = await response.json().catch(() => null);
        if (json?.upgrade_info || json?.data?.upgrade_info) {
          throw Object.assign(new Error('微信读书要求更新 Skill；请更新官方微信读书 Skill 后重试。'),{response:true,upgradeRequired:true});
        }
        const code = json?.errcode ?? json?.data?.errcode;
        if (!response.ok || !json || code && code !== '0') {
          const suffix = typeof code === 'number' || typeof code === 'string' && /^-?\d+$/.test(code) ? ', code '+code : '';
          throw Object.assign(new Error(api_name+' 失败（HTTP '+response.status+suffix+'）'), { response:true });
        }
        return json.data ?? json;
      } catch (error) {
        if (error.response) throw error;
        if (attempt === 1) throw new Error(api_name+' 网络请求失败');
        await delay(500);
      }
    }
  };
}

function stats(payload) {
  const metric = key => {
    const raw = payload.readStat?.find(item => item.stat === key)?.counts;
    const match = typeof raw === 'string' ? raw.replaceAll(',','').match(/^\s*(\d+)\s*(?:本|册|天|条)?\s*$/) : null;
    return match ? Number(match[1]) : null;
  };
  return { books:metric('读过'), time:integer(payload.totalReadTime), days:integer(payload.readDays), finished:metric('读完') };
}

function completedIds(payload) {
  const ids=payload.shareInfo?.finishReadingBookIds;
  return Array.isArray(ids)?[...new Set(ids.map(clean).filter(Boolean))]:null;
}

export function preferTimeHours(values) {
  if (!Array.isArray(values) || values.length!==24 || values.some(value=>!Number.isFinite(value)||value<0)) return null;
  return Array.from({length:24},(_,hour)=>values[(hour+18)%24]);
}

export function shelfProgressPatch(book,current,detail) {
  const livePercent=percent(current?.progress);
  const reportPercent=percent(detail?.readingProgress);
  const progress=livePercent>0?livePercent:reportPercent>0?reportPercent:livePercent??reportPercent??undefined;
  const readingTime=[book.readingTime,detail?.readingTime,current?.recordReadingTime].filter(value=>integer(value)!==null).sort((a,b)=>b-a)[0];
  const startedFlag=current?.isStartReading;
  const activeClock=livePercent>0||startedFlag===true||startedFlag===1||current?.recordReadingTime>0;
  const lastDate=[book.lastDate,day(detail?.readDetail?.lastReadingDate),day(detail?.readingBookDate),activeClock?day(current?.updateTime):null].filter(Boolean).sort().at(-1);
  const finishDate=[book.finishDate,day(current?.finishTime),day(detail?.finishedDate)].filter(Boolean).sort().at(-1);
  const finished=Boolean(book.finished||finishDate);
  const hasRead=finished||progress>0||readingTime>0||Boolean(lastDate)||activeClock;
  const noRead=progress===0||startedFlag===false||startedFlag===0
    || detail?.readingTime===0&&detail.showSummary===0&&detail.showDetail===0;
  return {progress,lastDate,finishDate,started:hasRead?true:noRead?false:undefined,finished,readingTime};
}

export async function recheckUnconfirmedShelf(data,key,log=()=>{}) {
  const request=gateway(key);
  const targets=data.books.filter(book=>book.shelf&&shelfState(book)==='unknown');
  const updates=new Map();
  log('正在补查 '+targets.length+' 本状态未确认的书');
  async function safeRead(endpoint,bookId) {
    try { return await request(endpoint,{bookId}); }
    catch(error) {
      if(error.rateLimited||error.upgradeRequired)throw error;
      return null;
    }
  }
  for(const book of targets){
    try {
      const current=(await safeRead('/book/getprogress',book.id))?.book;
      await delay(240);
      const detail=percent(current?.progress)>0?null:await safeRead('/book/readinfo',book.id);
      updates.set(book.id,{...book,...shelfProgressPatch(book,current,detail)});
      if(detail)await delay(240);
    } catch (error) {
      if(!error.rateLimited)throw error;
      log('微信读书暂时限制请求频率，未处理的书会保留为状态未确认。');
      break;
    }
  }
  const books=data.books.map(book=>updates.get(book.id)??book);
  const shelfProgressUnavailable=books.filter(book=>book.shelf&&shelfState(book)==='unknown').length;
  return {...data,books,coverage:{...data.coverage,shelfProgressUnavailable}};
}

function bucket(target, entries, period) {
  let added = 0;
  for (const [seconds, value] of Object.entries(entries ?? {})) {
    const date = day(Number(seconds));
    if (/^\d{10}$/.test(seconds) && date?.startsWith(period) && Number.isFinite(value) && value >= 0) {
      target[date] = value;
      added++;
    }
  }
  return added;
}

function link(value) {
  try { const url=new URL(value); return url.protocol==='https:' && /(?:^|\.)weread\.qq\.com$/.test(url.hostname) ? url.href : null; }
  catch { return null; }
}

export async function inlineCover(value) {
  try {
    let url = new URL(value);
    let response;
    for (let hop=0;hop<3;hop++) {
      if (url.protocol === 'http:') url.protocol='https:';
      if (url.protocol !== 'https:' || !allowedCovers.test(url.hostname) || url.username || url.password || url.port) return null;
      response = await fetch(url,{signal:AbortSignal.timeout(5000),redirect:'manual'});
      if (![301,302,303,307,308].includes(response.status)) break;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location) return null;
      url = new URL(location,url);
    }
    const type = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !/^image\/(?:jpeg|png|webp|gif)$/.test(type ?? '') || Number(response.headers.get('content-length'))>400000 || !response.body) return null;
    const chunks=[];
    let size=0;
    for await (const chunk of response.body) {
      size+=chunk.length;
      if (size>400000) return null;
      chunks.push(chunk);
    }
    return 'data:'+type+';base64,'+Buffer.concat(chunks).toString('base64');
  } catch { return null; }
}

export async function collect({key, since, bookLimit, noteLimit, name, avatar, now, log=()=>{}}) {
  const request = gateway(key);
  const today = day(now / 1000);
  const currentYear = Number(today.slice(0,4));
  const currentMonth = Number(today.slice(5,7));
  const coverage = { partialBooks:true, notesComplete:false, noteBooksLoaded:0, failedReads:0, missingMonths:[], checkedBooks:0, candidateBooks:0 };
  async function optional(api,params) {
    try { return await request(api,params); } catch (error) {
      if(error.upgradeRequired)throw error;
      coverage.failedReads++;
      return null;
    }
  }
  const [shelf,overall,account] = await Promise.all([
    request('/shelf/sync'),optional('/readdata/detail',{mode:'overall',baseTime:0}),optional('/user')
  ]);
  const displayName=(clean(name)||clean(account?.name)||'本地读者').slice(0,40);
  const displayAvatar=avatar??(account?.avatar?await inlineCover(account.avatar):null);
  const years = Array.from({length:currentYear-since+1}, (_,index)=>since+index);
  const buckets = years.flatMap(year=>Array.from({length:year===currentYear?currentMonth:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')));
  const books = new Map();
  function add(raw, onShelf=false) {
    const id = clean(raw?.bookId);
    if (!id || !clean(raw.title)) return;
    const old = books.get(id);
    books.set(id,{
      ...old, id, title:clean(raw.title), author:clean(raw.author)||old?.author||'未知作者',
      category:raw.category?normalizeCategory(raw.category):old?.category||'未分类', coverSource:raw.cover||old?.coverSource,
      url:link(raw.readerLink||raw.deepLink)??old?.url, lastDate:day(raw.readUpdateTime)??old?.lastDate,
      shelf:old?.shelf||onShelf, private:old?.private||raw.secret===1,
      finished:raw.finishReading===1||old?.finished||false,
    });
  }
  shelf.books?.forEach(b=>add(b,true));
  const daily={}, aggregates={}, monthTimes={}, completedByPeriod={}, readHours={};
  const addHours=(period,response)=>{
    const hours=preferTimeHours(response.preferTime);
    if(hours)readHours[period]=hours;
  };
  if(overall)addHours('overall',overall);
  if (overall && day(overall.registTime)?.slice(0,4) >= String(since)) aggregates['']=stats(overall);
  log('正在获取 '+years.length+' 年的微信读书统计');
  const annual = await eachLimited(years,3, async year=>[year,await optional('/readdata/detail',{mode:'annually',baseTime:timestamp(year+'-01-15')})]);
  const recentMonths = await eachLimited(buckets,3,async period=>[period,await optional('/readdata/detail',{mode:'monthly',baseTime:timestamp(period+'-15')})]);
  const ranked=records=>records.map(([,response])=>(response?.readLongest??[]).map(row=>clean(row.book?.bookId)).filter(Boolean));
  for (const [year,response] of annual) {
    if (!response) continue;
    aggregates[year]=stats(response);
    addHours(year,response);
    const finished=completedIds(response);
    if(finished)completedByPeriod[year]=finished;
    response.readLongest?.forEach(row=>add(row.book));
    bucket(daily,response.dailyReadTimes,String(year));
    bucket(monthTimes,response.readTimes,String(year));
  }
  for (const [period,response] of recentMonths) {
    if (!response) { coverage.missingMonths.push(period); continue; }
    aggregates[period]=stats(response);
    addHours(period,response);
    const finished=completedIds(response);
    if(finished)completedByPeriod[period]=finished;
    response.readLongest?.forEach(row=>add(row.book));
    monthTimes[period+'-01']=aggregates[period].time??monthTimes[period+'-01'];
    if (response.readTimes) {
      for (const date of Object.keys(daily)) {
        if (date.startsWith(period) && daily[date]===0) delete daily[date];
      }
      bucket(daily,response.readTimes,period);
    }
  }
  const notebooks = new Set();
  const paged = new Set();
  let lastSort;
  for (let page=0; page<12; page++) {
    const payload=await optional('/user/notebooks',{count:100,...(lastSort?{lastSort}:{})});
    if (!payload?.books?.length) break;
    for (const item of payload.books) {
      add({...item.book,bookId:item.bookId??item.book?.bookId});
      if (item.bookId || item.book?.bookId) notebooks.add(String(item.bookId??item.book.bookId));
    }
    lastSort=payload.books.at(-1)?.sort;
    if (!payload.hasMore || !lastSort || paged.has(lastSort)) break;
    paged.add(lastSort);
  }
  const wallIds=[...new Set([...Object.values(completedByPeriod)].reverse().flat())];
  const missingWallIds=wallIds.filter(id=>!books.has(id)).slice(0,bookLimit);
  await eachLimited(missingWallIds,4,async bookId=>{
    const info=await optional('/book/info',{bookId});
    if(info)add({...info,bookId,secret:1});
  });
  const finishedIndex=new Set(wallIds);
  for(const id of finishedIndex){
    const book=books.get(id);
    if(book&&contentKind(book)!=='official-account')book.finished=true;
  }
  coverage.candidateBooks=books.size;
  const dates=[...books.values()].sort((a,b)=>(b.lastDate??'').localeCompare(a.lastDate??'')).map(b=>b.id);
  const byYear=ranked([...annual].reverse());
  const byMonth=ranked([...recentMonths].reverse());
  const monthHeads=[0,1,2].flatMap(rank=>byMonth.map(ids=>ids[rank]).filter(Boolean));
  const recentSlots=Math.max(1,Math.floor(bookLimit/3));
  const candidates=[...new Set([...dates.slice(0,recentSlots),...byYear.flat(),...monthHeads,...dates])]
    .map(id=>books.get(id)).filter(Boolean).slice(0,bookLimit);
  log('正在核对 '+candidates.length+' 本书的逐日明细');
  const sessions=[];
  const shelfReports=new Map();
  await eachLimited(candidates,4,async book=>{
    const info=await optional('/book/readinfo',{bookId:book.id});
    if (info) {
      coverage.checkedBooks++;
      book.private=book.private||info.isSecret===1||info.isSecret===true;
      if(contentKind(book)==='official-account'){
        book.lastDate=day(info.readDetail?.lastReadingDate)??book.lastDate;
        book.readingTime=integer(info.readingTime);
      } else {
        Object.assign(book,shelfProgressPatch(book,null,info));
        if(book.shelf)shelfReports.set(book.id,info);
      }
      for (const row of info.readDetail?.data??[]) {
        const date=day(row.readDate);
        if (date && date>=since+'-01-01' && date<=today && Number.isFinite(row.readTime)&&row.readTime>0) sessions.push({id:book.id,date,seconds:row.readTime});
      }
      if (book.category==='未分类' && info.readDetail?.data?.some(row=>(day(row.readDate)??'')>=since+'-01-01')) {
        const detail=await optional('/book/info',{bookId:book.id});
        if (detail?.category) book.category=normalizeCategory(detail.category);
        if (!book.coverSource && detail?.cover) book.coverSource=detail.cover;
      }
    }
  });
  const currentShelf=[...books.values()].filter(book=>book.shelf&&contentKind(book)!=='official-account');
  log('正在单独检查当前书架 '+currentShelf.length+' 本书的进度');
  await eachLimited(currentShelf,4,async book=>{
    const progress=(await optional('/book/getprogress',{bookId:book.id}))?.book;
    const cached=shelfReports.get(book.id);
    const details=cached??(!(percent(progress?.progress)>0)
      ?await optional('/book/readinfo',{bookId:book.id}):null);
    Object.assign(book,shelfProgressPatch(book,progress,details));
  });
  coverage.shelfProgressChecked=currentShelf.length;
  coverage.shelfProgressUnavailable=currentShelf.filter(book=>shelfState(book)==='unknown').length;
  const notes=[];
  function addNote(id,item,kind,text,recordId){
    const createdAt=item.createTime;
    const date=day(createdAt);
    if(!date||!clean(text))return;
    notes.push({id,date,createdAt,kind,text:clean(text),recordId:clean(recordId),url:link(item.readerLink||item.deepLink)});
  }
  const noteBooks=[...notebooks].filter(id=>books.has(id)).slice(0,noteLimit);
  log('正在同步 '+noteBooks.length+' 本书的划线与想法');
  await eachLimited(noteBooks,3,async id=>{
    const highlights=await optional('/book/bookmarklist',{bookId:id});
    if (highlights) {
      for (const item of highlights.updated??[]) {
        addNote(id,item,'highlight',item.markText,item.bookmarkId);
      }
    }
    let synckey=0;
    let complete=false;
    for(let i=0;i<5;i++){
      const result=await optional('/review/list/mine',{bookid:id,count:50,synckey});
      if (!result) break;
      for (const raw of result.reviews??[]) {
        const item=raw.review??raw;
        addNote(id,item,'reflection',item.content,item.reviewId);
      }
      if (!result.hasMore) {complete=true;break;}
      if (!result.synckey || synckey===result.synckey) break;
      synckey=result.synckey;
    }
    if (highlights && complete) coverage.noteBooksLoaded++;
  });
  const active = new Set(sessions.map(s=>s.id));
  const wallBooks=wallIds.map(id=>books.get(id)).filter(Boolean);
  const withCovers=[...new Set([...wallBooks,...candidates.filter(b=>active.has(b.id)||b.shelf)])].slice(0,Math.max(bookLimit,Math.min(wallBooks.length+30,300)));
  await eachLimited(withCovers,4,async b=>{b.cover=await inlineCover(b.coverSource);});
  const outputBooks=[...books.values()].map(({coverSource,...book})=>book);
  const sessionMap=new Map();
  for (const session of sessions) {
    const key=session.id+'|'+session.date;
    const previous=sessionMap.get(key);
    sessionMap.set(key,previous&&previous.seconds>session.seconds?previous:session);
  }
  return {source:'weread',generatedAt:today,years,name:displayName,avatar:displayAvatar,books:outputBooks,daily,monthTimes,aggregates,completedByPeriod,readHours,sessions:[...sessionMap.values()],notes,coverage};
}
