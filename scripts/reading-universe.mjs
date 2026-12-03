#!/usr/bin/env node
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { demoWithCovers } from '../assets/demo-data.mjs';
import { derivedProfile, evidenceForAgent, recommendationReserve, validatedProfile } from './intelligence.mjs';
import { collect, recheckUnconfirmedShelf } from './weread.mjs';
import { applyLocalCategories, dateFormatter } from './analytics.mjs';

const skill = fileURLToPath(new URL('../',import.meta.url));
const args = parseArgs({
  allowPositionals:true,
  options:{
    output:{type:'string',short:'o'}, since:{type:'string'}, 'book-limit':{type:'string'}, 'note-limit':{type:'string'},
    name:{type:'string'}, avatar:{type:'string'}, profile:{type:'string'}, 'note-evidence':{type:'boolean'}, help:{type:'boolean',short:'h'},
  },
});
const usage = `node scripts/reading-universe.mjs demo|sync|sync-shelf|render [--output OUTPUT]
  demo                使用模拟数据生成 output/demo/index.html
  sync                使用环境变量 WEREAD_API_KEY, 生成 output/personal/index.html 和画像依据
  sync-shelf          只补查现有报告中书架状态未确认的书
  render --profile    使用同一输出目录中的快照与 Agent 画像 JSON 重新生成网页
  --since YEAR        最早同步年份，默认上一年
  --book-limit N      单本明细请求上限，默认 80
  --note-limit N      下载笔记原文的书籍数，默认 10，0 关闭
  --note-evidence     给画像依据加入少量非私密书籍的笔记样本，需用户同意
  --name NAME         覆盖微信读书的账号昵称
  --avatar PATH       用本地 PNG、JPEG 或 WebP 覆盖账号头像
`;
const asset = name => readFile(new URL('../assets/'+name,import.meta.url),'utf8');
const json = value => JSON.stringify(value).replaceAll('<','\\u003c');
const safeJSON = value => JSON.stringify(value,null,2)+'\n';
const target = (mode,custom) => path.resolve(custom??path.join(skill,'output',mode==='demo'?'demo':'personal'));
const range = (name, value, min, max, fallback) => {
  if(value===undefined)return fallback;
  const parsed=Number(value);
  if(!Number.isInteger(parsed)||parsed<min||parsed>max)throw Error(name+' 必须是 '+min+'–'+max+' 之间的整数');
  return parsed;
};

async function writeAtomic(file, body) {
  const temporary = file + '.'+randomUUID()+'.tmp';
  await writeFile(temporary,body,{mode:0o600,flag:'wx'});
  await rename(temporary,file);
}

async function readJson(file) {
  return JSON.parse(await readFile(file,'utf8'));
}

async function categorizeLocally(data,output) {
  try {
    const overrides=await readJson(path.join(output,'category-overrides.json'));
    if(!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw Error('本地分类文件应为书名或书籍 ID 到类别的映射');
    return {...data,books:applyLocalCategories(data.books,overrides)};
  } catch(error) {
    if(error.code==='ENOENT')return data;
    throw error;
  }
}

async function readAvatar(file) {
  if(!file)return null;
  const bytes=await readFile(file);
  if(bytes.length>250000)throw Error('头像需要小于 250 KB');
  const prefix=bytes.subarray(0,12);
  const type=prefix.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png'
    :prefix.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg'
    :prefix.subarray(0,4).toString()==='RIFF'&&prefix.subarray(8,12).toString()==='WEBP'?'webp':null;
  if(!type)throw Error('头像必须是 PNG、JPEG 或 WebP');
  return 'data:image/'+type+';base64,'+bytes.toString('base64');
}

async function report(data,output,profile) {
  const [template,css,analytics,clock,client]=await Promise.all([
    asset('report.html'),asset('report.css'),readFile(new URL('./analytics.mjs',import.meta.url),'utf8'),
    readFile(new URL('./time-reading.mjs',import.meta.url),'utf8'),asset('report.mjs')
  ]);
  const application=[analytics,clock,client].map(source=>source.replace(/^import [^\n]+\n/gm,'').replace(/^export /gm,'')).join('\n');
  const reserve=recommendationReserve(data);
  const insert={CSS:css,DATA:json({...data,profile,recommendationReserve:reserve}),JS:application};
  const html=template.replace(/__READING_UNIVERSE_(CSS|DATA|JS)__/g,(_,section)=>insert[section]);
  const file=path.join(output,'index.html');
  await writeAtomic(file,html);
  console.log(file);
}

async function reportWithProfile(data,output,input) {
  if(data.source!=='weread'||!Array.isArray(data.books))throw Error('缺少有效的微信读书同步快照');
  const categorized=await categorizeLocally(data,output);
  const profile=input?validatedProfile(await readJson(path.resolve(input)),categorized):derivedProfile(categorized);
  const categories=new Map((profile.classifications??[]).map(row=>[row.id,row.category]));
  const classified={...categorized,books:categorized.books.map(book=>categories.has(book.id)?{...book,category:categories.get(book.id)}:book)};
  await report(classified,output,profile);
}

async function main() {
  const [mode,...rest]=args.positionals;
  if(args.values.help||!mode){console.log(usage);return;}
  if(!['demo','sync','sync-shelf','render'].includes(mode)||rest.length)throw Error('请选择 demo、sync、sync-shelf 或 render');
  const output=target(mode,args.values.output);
  await mkdir(output,{mode:0o700,recursive:true});
  const snapshot=path.join(output,'snapshot.json');
  if(mode==='demo'){
    const data=await demoWithCovers();
    await report(data,output,derivedProfile(data));
    return;
  }
  if(mode==='render'){
    await reportWithProfile(await readJson(snapshot),output,args.values.profile);
    return;
  }
  const key=process.env.WEREAD_API_KEY;
  if(!key?.startsWith('wrk-'))throw Error('请在当前环境设置 WEREAD_API_KEY');
  if(mode==='sync-shelf'){
    const data=await readJson(snapshot);
    if(data.source!=='weread'||!Array.isArray(data.books))throw Error('缺少有效的微信读书同步快照');
    const updated=await recheckUnconfirmedShelf(data,key,console.error);
    const savedProfile=path.join(output,'profile.json');
    const profile=args.values.profile??(await access(savedProfile).then(()=>savedProfile,error=>{
      if(error.code!=='ENOENT')throw error;
      return null;
    }));
    await writeAtomic(snapshot,safeJSON(updated));
    await reportWithProfile(updated,output,profile);
    console.error('书架状态未确认：'+updated.coverage.shelfProgressUnavailable+' 本。');
    return;
  }
  const now=Date.now();
  const year=Number(dateFormatter.format(now).slice(0,4));
  const since=range('--since',args.values.since,Math.max(2015,year-12),year,year-1);
  const bookLimit=range('--book-limit',args.values['book-limit'],1,300,80);
  const noteLimit=range('--note-limit',args.values['note-limit'],0,150,10);
  const name=args.values.name?.trim().slice(0,40);
  const avatar=await readAvatar(args.values.avatar);
  const data = await collect({key,since,bookLimit,noteLimit,name,avatar,now,log:console.error});
  const categorized=await categorizeLocally(data,output);
  const evidence=evidenceForAgent(categorized,args.values['note-evidence']);
  await writeAtomic(snapshot,safeJSON(data));
  await writeAtomic(path.join(output,'evidence.json'),safeJSON(evidence));
  await report(categorized,output,derivedProfile(categorized));
  console.error('完成。已核对 '+data.coverage.checkedBooks+' / '+data.coverage.candidateBooks+' 本候选书。画像依据见 evidence.json。');
}

main().catch(error=>{
  console.error(error instanceof Error?error.message:'执行失败');
  process.exitCode=1;
});
