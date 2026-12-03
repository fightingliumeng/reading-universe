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
  books.push(
    {id:'demo-communication',title:'非暴力沟通',author:'马歇尔·卢森堡',category:'心理学',progress:46,shelf:false},
    {id:'demo-relationships',title:'亲密关系',author:'罗兰·米勒',category:'心理学',progress:33,shelf:false},
  );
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
  const sampleStories=[
    ['demo-communication','2026-11-18','03:08','为什么有些话我总要等到情绪过去才敢说？','你当时想弄明白的，也许不是该怎么把话说得更好听，而是能不能在还难过、还没想好措辞的时候，就让对方知道你在意什么。'],
    ['demo-relationships','2026-11-16','01:46','有时候我不是想要一个解决办法，只是想确认对方听懂了。','你想要的或许不是对方替你解决问题，而是听完以后能说一句「我懂你为什么在意」。对你来说，被听懂可能比马上有个答案更重要。'],
    ['demo-21','2026-11-12','03:19','我舍不得睡，是不困，还是觉得今天还没有真正属于自己的时间？','你问的可能不是「我怎么还不睡」，而是「如果现在睡了，今天是不是就没剩下一点自己的时间了？」'],
    ['demo-14','2026-11-10','00:51','有些事用讲给别人的方式复述一遍，困惑的地方才显出来。','你可能发现，把一件事说给别人听，不只是为了得到建议。说出来的过程，本身就会让你听见自己在哪个地方停住了。'],
    ['demo-12','2026-11-08','02:16','写给不同的人，原来连纸和字的轻重都可以换一换。','你留意的是纸张和字迹也在替人说话。写给不同的人，连不用开口的细节都在传递关系里的距离。'],
    ['demo-2','2026-11-07','04:32','想留意一下回家路上，有什么是经过很多次却没认真看的。','读到这里，你想到的是一条已经走熟的路。你可能想试试看，慢一点走，哪些东西会突然重新被看见。'],
    ['demo-9','2026-11-04','02:12','动作已经做了，为什么结果总要晚一点才出现？','你留意的是行动和结果之间的空档。也许这个空档值得观察，而不是一没看见变化就急着换方向。'],
    ['demo-10','2026-11-02','01:53','这里说的时间方向，跟日常说的时间流逝是同一回事吗？','你在区分我们感受到的时间，和物理学里用来解释变化的时间。这是一个可以带着继续读的问题。'],
    ['demo-23','2026-11-09','07:42','如果把书就放在水杯旁边，早上会不会少一步犹豫？','你把问题从「我怎么才能坚持」改成了「怎么让第一步容易一点」。把书放在水杯旁，就是一个你明早可以试的小实验。'],
    ['demo-20','2026-11-08','09:12','合上书，我还能不能说出作者到底在回答什么问题？','你想确认的不是自己记住了几段话，而是离开书之后，还能不能用自己的话讲出作者想解决的问题。'],
    ['demo-7','2026-11-19','14:09','这个判断是有数据支持，还是例子听起来太熟悉？','你停下来问的是：这个判断可信，是因为证据够，还是因为那个熟悉的例子太容易想起来？'],
    ['demo-24','2026-11-15','16:21','不如反过来写：有哪些做法能保证这件事失败？','你在练习先写失败条件，再看它们有没有已经发生。换个方向想，可能比继续替原来的决定找理由更有效。'],
    ['demo-19','2026-11-06','19:08','这个故事如果换成用户的视角，开头会不会完全不一样？','你记下的是谁来讲这件事。方向一换，原先觉得该强调的细节，就可能不再是读者最在意的地方。'],
    ['demo-22','2026-11-03','18:48','想看看这条河的位置跟聚落分布有没有关系。','你没有只记住一个地名，而是把地形和当地人的选择放在一起想。哪条路好走，可能就影响了哪个地方最后形成市集。'],
    ['demo-8','2026-11-12','22:12','想区分一下，我是在承担自己的责任，还是替别人预演反应。','你想分清哪些回应是你可以选择的，哪些只是你替别人预演出来的。这个区别会决定你真正需要做什么。'],
    ['demo-3','2026-11-11','23:03','有些决定看起来不合理，可换到做决定的人那里似乎又说得通。','你可能在试着把人物的选择放回他能看见的处境。我们知道事情的结局，他在当时却未必有那么多信息。'],
  ];
  for(const [id,date,clock,text,demoComment] of sampleStories){
    notes.push({id,date,createdAt:Date.parse(date+'T'+clock+':00+08:00')/1000,kind:'reflection',text,demoComment});
    if(!sessions.some(session=>session.id===id&&session.date===date)){
      sessions.push({id,date,seconds:720});
      daily[date]=(daily[date]??0)+720;
    }
  }
  const readHours={};
  const clockWeights=[1,1,1,2,1,1,1,2,2,3,2,1,2,2,4,3,2,2,2,4,5,12,23,23];
  const weightTotal=clockWeights.reduce((a,b)=>a+b);
  for(const [date,seconds] of Object.entries(daily)){
    const weights=clockWeights.map(weight=>Math.floor(seconds*weight/weightTotal));
    weights[22]+=seconds-weights.reduce((a,b)=>a+b);
    for(const period of [date.slice(0,4),date.slice(0,7)]){
      readHours[period]??=Array(24).fill(0);
      weights.forEach((value,i)=>{readHours[period][i]+=value;});
    }
  }
  for (const book of books) {
    const reads=sessions.filter(s=>s.id===book.id).sort((a,b)=>a.date.localeCompare(b.date));
    book.lastDate=reads.at(-1)?.date;
    if(book.finished)book.finishDate=book.lastDate;
    book.readingTime=reads.reduce((a,b)=>a+b.seconds,0);
  }
  return {source:'demo',generatedAt,years,name:'林间读者',books,sessions,notes,daily,readHours,monthTimes:{},aggregates:{},coverage:{partialBooks:false,notesComplete:true,checkedBooks:books.length,noteBooksLoaded:books.length,missingMonths:[]}};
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
