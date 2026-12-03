import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';
import { applyLocalCategories, bookCategory, completedForWall, day, normalizeCategory, selectRecommendations, shelfState, shelfTimeline, sortCategories, summarize, titleKey } from '../scripts/analytics.mjs';
import { evidenceForAgent, recommendationsCatalog, validatedProfile } from '../scripts/intelligence.mjs';
import { preferTimeHours, shelfProgressPatch } from '../scripts/weread.mjs';
import { localStoryComment, timeHoursFor, timeReading } from '../scripts/time-reading.mjs';
import { demoData, demoWithCovers } from '../assets/demo-data.mjs';

const run = promisify(execFile);
const makeData=()=>demoData();

test('calendar uses China timezone and a month contains only its actual records', ()=>{
  assert.equal(day(Date.parse('2026-10-31T16:01:00Z')/1000),'2026-11-01');
  const data=makeData();
  const november=summarize(data,'2026-11');
  assert.equal(Object.keys(november.daily).length,30);
  assert.ok(november.counts.time>0);
  assert.equal(november.counts.books,november.active.length);
  assert.ok(november.active.every(b=>b.progress>0));
  assert.ok(november.events.every(e=>e.date.startsWith('2026-11')));
});

test('reading wall uses completed titles for the selected period and reports unresolved IDs', ()=>{
  const data=makeData();
  const finished=data.books.find(b=>b.finishDate?.startsWith('2026'));
  const incomplete=data.books.find(b=>b.progress===92);
  assert.ok(completedForWall(data,'2026').books.some(b=>b.id===finished.id));
  assert.equal(completedForWall(data,'2026').books.some(b=>b.id===incomplete.id),false);
  assert.deepEqual(completedForWall({...data,completedByPeriod:{'2026-11':[finished.id,'missing']}},'2026-11'),{books:[finished],missing:1});
  assert.deepEqual(completedForWall({...data,completedByPeriod:{'2026':[]}},'2026'),{books:[],missing:0});
});

test('imported books and official accounts split into their own categories; accounts never count as completed', ()=>{
  const data=makeData();
  const imported=data.books.find(b=>b.id==='CB_demo');
  const account=data.books.find(b=>b.id==='MP_demo');
  assert.equal(bookCategory(imported),'导入书籍');
  assert.equal(bookCategory(account),'公众号');
  assert.equal(bookCategory({id:'42',category:'未分类'}),'未分类');
  assert.equal(shelfState({...account,finished:true,progress:100}),'official-account');
  const indexed={...data,completedByPeriod:{'2026':[account.id,imported.id]}};
  assert.deepEqual(completedForWall(indexed,'2026').books,[imported]);
  const report=summarize(indexed,'2026');
  assert.equal(report.counts.finished,1);
  assert.ok(report.categories.some(row=>row.name==='导入书籍'&&row.books.includes(imported)));
  assert.ok(report.categories.some(row=>row.name==='公众号'&&row.books.includes(account)));
});

test('completed book categories use known sources and explicit title cues before manual fallback', ()=>{
  const core=[{id:'100',title:'示例月刊（2026年第3期）',category:'未分类'},{id:'101',title:'关于注意力的实验（轻心理）'},
    {id:'102',title:'山上来信',category:'未分类'},{id:'CB_private',title:'本地手稿',category:'未分类'}];
  assert.deepEqual(core.map(bookCategory),['期刊杂志','心理学','未分类','导入书籍']);
  assert.deepEqual(applyLocalCategories(core,{'102':'文学小说','CB_private':'其他'}).map(bookCategory),['期刊杂志','心理学','文学小说','导入书籍']);
});

test('shelf timeline sorts latest first and separates completion from fallback reading dates', ()=>{
  const dated={id:'a',title:'甲',finishDate:'2025-11-09',lastDate:'2026-03-01'};
  const recent={id:'b',title:'乙',lastDate:'2026-10-10'};
  const indexed={id:'c',title:'丙',lastDate:'2024-12-01'};
  const unknown={id:'d',title:'丁'};
  const data={completedByPeriod:{'2026':['c'],'2026-11':['c']}};
  assert.deepEqual(shelfTimeline(data,[unknown,dated,recent,indexed],'finished').map(({book,date,year,finished})=>[book.id,date,year,finished]),[
    ['c','2026-11','2026',true],['b','2026-10-10','2026',false],['a','2025-11-09','2025',true],['d',null,null,false],
  ]);
  assert.deepEqual(shelfTimeline(data,[unknown,dated,recent,indexed],'reading').map(({book})=>book.id),['b','a','c','d']);
});

test('ranking descends by selected value and shelf status uses real progress', ()=>{
  assert.deepEqual(sortCategories([{name:'文学',value:1},{name:'心理',value:8},{name:'科学',value:0}]).map(a=>a.name),['心理','文学']);
  assert.equal(normalizeCategory('心理-认知与行为'),'心理学');
  assert.equal(shelfState({progress:100,finished:true}),'finished');
  assert.equal(shelfState({progress:100}),'reading');
  assert.equal(shelfState({progress:80}),'soon');
  assert.equal(shelfState({progress:79}),'reading');
  assert.equal(shelfState({progress:0}),'queued');
  assert.equal(shelfState({}),'unknown');
});

test('shelf classification distinguishes completion, past reading, and missing percentage', ()=>{
  const shelf={id:'120'};
  const notStarted=shelfProgressPatch(shelf,{recordReadingTime:0},{readingTime:0,showSummary:0,showDetail:0,markedStatus:1});
  assert.equal(shelfState(notStarted),'queued');
  assert.equal(notStarted.progress,undefined);
  const partial=shelfProgressPatch(shelf,{progress:78,isStartReading:0},{readingTime:120,markedStatus:1});
  assert.equal(shelfState(partial),'reading');
  const historicallyRead=shelfProgressPatch({...shelf,lastDate:'2024-12-01'},{progress:0,isStartReading:0},{readingTime:0,markedStatus:1});
  assert.equal(shelfState(historicallyRead),'reading');
  assert.equal(shelfState(shelfProgressPatch(shelf,{progress:88,isStartReading:1},null)),'soon');
  assert.equal(shelfState(shelfProgressPatch({...shelf,finished:true},{progress:0},null)),'finished');
  assert.equal(shelfState(shelfProgressPatch(shelf,null,null)),'unknown');
});

test('privacy-safe evidence exposes category aggregates without private titles or raw notes', ()=>{
  const data=makeData();
  const first=data.books.find(b=>data.sessions.some(s=>s.id===b.id));
  first.private=true;
  first.title='PRIVATE_TITLE_SENTINEL';
  data.notes.push({id:first.id,date:'2026-11-03',kind:'reflection',text:'PRIVATE_NOTE_SENTINEL'});
  const evidence=evidenceForAgent(data,true);
  const bytes=JSON.stringify(evidence);
  assert.ok(evidence.themes.some(t=>t.id==='theme:'+first.category));
  assert.equal(bytes.includes('PRIVATE_TITLE_SENTINEL'),false);
  assert.equal(bytes.includes('PRIVATE_NOTE_SENTINEL'),false);
  assert.equal(evidence.books.some(b=>b.id===first.id),false);
  assert.throws(()=>validatedProfile({sections:[{label:'兴趣领域',text:'尝试引用私密记录',evidenceIds:[first.id]}]},data),/私密/);
});

test('recommendation candidates exclude queued, in-progress, finished and alternate-edition titles', ()=>{
  const books=[
    {title:'《第五项修炼》：实践指南',progress:0,shelf:true},
    {title:'《终身成长（新版）》',progress:45,shelf:true},
    {title:'江城',finished:true,shelf:true},
    {title:'原子習慣',progress:23,shelf:true},
  ];
  const ids=new Set(recommendationsCatalog({books}).map(b=>b.id));
  for(const id of ['science-2','growth-4','history-7','growth-1'])assert.equal(ids.has(id),false);
  assert.equal(ids.has('growth-7'),true);
});

test('marking a recommendation read refills that slot without showing duplicates', ()=>{
  const primary=[
    {title:'深度工作',category:'个人成长',direction:'知识深化'},
    {title:'克拉拉与太阳',category:'文学小说',direction:'兴趣延伸'},
  ];
  const reserve=[...primary,{title:'终身成长',category:'个人成长',description:'一条新理由'},{title:'刻意练习',category:'个人成长',description:'另一条新理由'}];
  const excluded=new Set([titleKey('深度工作')]);
  const first=selectRecommendations(primary,reserve,excluded);
  assert.deepEqual(first.map(b=>b.title),['终身成长','克拉拉与太阳']);
  assert.equal(first[0].slot,0);
  assert.equal(first[0].direction,'知识深化');
  excluded.add(titleKey('终身成长'));
  assert.deepEqual(selectRecommendations(primary,reserve,excluded).map(b=>b.title),['刻意练习','克拉拉与太阳']);
});

test('clean installation builds a standalone demo without credentials', async()=>{
  const output=await mkdtemp(join(tmpdir(),'reading-universe-test-'));
  try {
    const env={...process.env};
    delete env.WEREAD_API_KEY;
    await run(process.execPath,[new URL('../scripts/reading-universe.mjs',import.meta.url).pathname,'demo','--output',output],{env});
    const html=await readFile(join(output,'index.html'),'utf8');
    assert.match(html,/<meta charset="utf-8">/);
    assert.match(html,/"source":"demo"/);
    assert.doesNotMatch(html,/__READING_UNIVERSE_/);
    assert.doesNotMatch(html,/wrk-[A-Za-z0-9_]{8}/);
  } finally {
    await rm(output,{recursive:true});
  }
});

test('the offline demo includes real thumbnails and varied completed genres', async()=>{
  const data=await demoWithCovers();
  const publishedBooks=data.books.filter(book=>book.id.startsWith('demo-'));
  assert.ok(publishedBooks.length>=20);
  for(const book of publishedBooks){
    const bytes=Buffer.from(book.cover.split(',')[1],'base64');
    assert.equal(bytes.subarray(0,3).toString('hex'),'ffd8ff');
    assert.match(book.url,/^https:\/\/weread\.qq\.com\//);
  }
  const latestYear=String(data.years.at(-1));
  assert.ok(summarize(data,latestYear).categories.length>=12);
  assert.ok(new Set(completedForWall(data,latestYear).books.map(bookCategory)).size>=9);
});

test('hour bins rotate from the documented 6am origin and preserve period boundaries', ()=>{
  const source=Array.from({length:24},(_,i)=>i+1);
  const hours=preferTimeHours(source);
  assert.deepEqual([hours[0],hours[5],hours[6],hours[23]],[19,24,1,18]);
  assert.equal(preferTimeHours(source.slice(0,23)),null);
  assert.equal(preferTimeHours([...source.slice(0,23),null]),null);
  const data={books:[],generatedAt:'2026-02-02',years:[2026],readHours:{'2026-01':hours,overall:hours},aggregates:{'2026-02':{time:0}}};
  assert.deepEqual(timeHoursFor(data,'2026'),hours);
  assert.deepEqual(timeHoursFor(data,'overall'),hours);
  assert.equal(timeHoursFor(data,'2026-02'),null);
  assert.equal(timeHoursFor({...data,aggregates:{}},'2026'),null);
});

test('real notes use creation time, show at most two different books per batch, and omit unsupported interpretations', ()=>{
  const data=makeData();
  const current=timeReading(data,'2026-11').find(slot=>slot.id==='dawn');
  assert.equal(current.batches.length,4);
  assert.ok(current.batches.every(batch=>batch.length===2));
  assert.equal(new Set(current.batches.flat().map(story=>story.bookId)).size,8);
  assert.deepEqual(current.batches[0].map(story=>[story.title,story.time]),[['非暴力沟通','03:08'],['亲密关系','01:46']]);
  assert.equal(timeReading(data,'2026-10').flatMap(slot=>slot.batches).length,0);
  const base={source:'weread',generatedAt:'2026-12-03',books:[{id:'one',title:'示例书'}],notes:[
    {id:'one',date:'2026-11-30',kind:'reflection',text:'日期记录不能用来猜测这段话所属的时段。'},
    {id:'one',date:'2026-11-30',createdAt:Date.parse('2026-11-30T19:08:00Z')/1000,kind:'reflection',text:'为什么我每次都要等情绪过去才敢说？',demoComment:'不能给真实数据注入模拟解读。'},
  ]};
  assert.equal(timeReading(base,'2026-11').flatMap(slot=>slot.batches).length,0);
  const [book]=timeReading(base,'2026-12').find(slot=>slot.id==='dawn').batches[0];
  assert.deepEqual([book.date,book.time,book.demoComment],['2026-12-01','03:08',undefined]);
  assert.match(localStoryComment(book),/可能/);
  assert.equal(localStoryComment({...book,excerpt:'没有足够线索的摘录'}),'');
});

test('timed excerpts stay out of default agent evidence and private stories never enter opt-in evidence', ()=>{
  const data=makeData();
  const privateBook=data.books.find(book=>book.id==='demo-communication');
  privateBook.private=true;
  assert.equal(evidenceForAgent(data).timeStorySamples,undefined);
  const samples=evidenceForAgent(data,true).timeStorySamples;
  assert.ok(samples.length>0&&samples.length<=20);
  assert.ok(samples.every(story=>story.title!=='非暴力沟通'));
  assert.ok(timeReading(data,'2026-11').some(slot=>slot.batches.flat().some(story=>story.title==='非暴力沟通')));
});
