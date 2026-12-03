import { readFile } from 'node:fs/promises';

const titles = [
  ['生活在低处','胡安焉','社会纪实',100,'#244d43'],['人间草木','汪曾祺','文学小说',92,'#657447'],
  ['长安的荔枝','马伯庸','文学小说',100,'#9b503d'],['万历十五年','黄仁宇','人文历史',100,'#706148'],
  ['乡土中国','费孝通','人文历史',84,'#62664d'],['置身事内','兰小欢','商业经济',62,'#806240'],
  ['思考，快与慢','丹尼尔·卡尼曼','心理学',51,'#344e68'],['被讨厌的勇气','岸见一郎、古贺史健','心理学',100,'#8e5c4a'],
  ['系统之美','德内拉·梅多斯','科学技术',97,'#3a7263'],['时间简史','史蒂芬·霍金','科学技术',100,'#4c5076'],
  ['纳瓦尔宝典','埃里克·乔根森','个人成长',40,'#8c6459'],['山茶文具店','小川糸','文学小说',100,'#527351'],
  ['毫无意义的工作','大卫·格雷伯','商业经济',35,'#594655'],['也许你该找个人聊聊','洛莉·戈特利布','心理学',69,'#9f6b6a'],
  ['瓦尔登湖','亨利·戴维·梭罗','文学小说',0,'#427e67'],['有限与无限的游戏','詹姆斯·卡斯','个人成长',0,'#776241'],
  ['本地阅读札记','未知作者','未分类',100,'#685c80','CB_demo'],['城市观察通讯','城市观察','未分类',86,'#52758b','MP_demo'],
  ['用故事点亮设计','安娜·达尔斯托姆','艺术设计',100,'#806240'],
  ['如何阅读一本书：好方法比努力更重要','叶圣陶、朱自清','教育学习',100,'#4e6679'],
  ['我们为什么要睡觉？','马修·沃克','医学健康',100,'#646080'],
  ['中国国家地理百科全书：四川、贵州、云南、西藏','张妙弟','地理',100,'#527351'],
  ['掌控习惯','詹姆斯·克利尔','个人成长',100,'#8e5c4a'],
  ['穷查理宝典','彼得·考夫曼','商业经济',100,'#716048'],
  ['财经（2026年第8期）','财经','期刊杂志',100,'#4f606e']
];

export function demoData() {
  const years=[2025,2026];
  const generatedAt='2026-12-02';
  const books=titles.map(([title,author,category,progress,color,id],index)=>({id:id??'demo-'+(index+1),title,author,category,progress,color,shelf:true,private:false,finished:progress===100}));
  const sessions=[], daily={}, notes=[];
  for (const year of years) {
    for (let month=1;month<=12;month++) {
      const max=new Date(Date.UTC(year,month,0)).getUTCDate();
      const pool=year===2025?[0,2,3,7,9,11,13]:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,18,19,20,21,22,23,24];
      for (let date=1;date<=max;date++) {
        const key=[year,month,date].map(n=>String(n).padStart(2,'0')).join('-');
        if (key>generatedAt) break;
        const seed=date*31+month*23+year*7;
        daily[key]=0;
        if (seed%9<4) continue;
        const index=((year===2025?month:2*month-2)+Math.floor(date/9))%pool.length;
        const book=books[pool[index]];
        const seconds=(12+seed%68)*60;
        daily[key]=seconds;
        sessions.push({id:book.id,date:key,seconds});
        if (seed%7===0) {
          const other=books[pool[(index+1)%pool.length]];
          daily[key]+=1080;
          sessions.push({id:other.id,date:key,seconds:1080});
        }
        if (seed%4===0) notes.push({id:book.id,date:key,kind:'highlight',text:'示例摘录｜把表象和原因分开，再问一次为什么。'});
        if (seed%8===1) notes.push({id:book.id,date:key,kind:'reflection',text:'示例笔记｜想找一个真实场景，试着把这个思路用起来。'});
      }
    }
  }
  for(const [id,date,seconds] of [['CB_demo','2026-10-19',2760],['MP_demo','2025-11-18',1140],['MP_demo','2026-11-09',1560]]){
    sessions.push({id,date,seconds});
    daily[date]=(daily[date]??0)+seconds;
  }
  for (const book of books) {
    const reads=sessions.filter(s=>s.id===book.id);
    book.lastDate=reads.at(-1)?.date;
    if(book.finished)book.finishDate=book.lastDate;
    book.readingTime=reads.reduce((a,b)=>a+b.seconds,0);
  }
  return {source:'demo',generatedAt,years,name:'林间读者',books,sessions,notes,daily,monthTimes:{},aggregates:{},coverage:{partialBooks:false,notesComplete:true,checkedBooks:books.length,noteBooksLoaded:books.length,missingMonths:[]}};
}

export async function demoWithCovers() {
  const data=demoData();
  const sources=JSON.parse(await readFile(new URL('./demo-covers/sources.json',import.meta.url),'utf8'));
  await Promise.all(data.books.map(async book=>{
    const source=sources[book.id];
    if(!source)return;
    const image=await readFile(new URL('./demo-covers/'+book.id+'.jpg',import.meta.url));
    book.cover='data:image/jpeg;base64,'+image.toString('base64');
    book.url=source.details;
  }));
  return data;
}
