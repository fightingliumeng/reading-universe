import { bookCategory, day, sum, ZONE } from './analytics.mjs';

export const readingSlots = [
  {id:'morning',label:'上午',start:6,end:12},
  {id:'afternoon',label:'下午',start:12,end:18},
  {id:'evening',label:'傍晚',start:18,end:21},
  {id:'night',label:'夜间',start:21,end:24},
  {id:'dawn',label:'凌晨',start:0,end:6},
];
const storyClock = new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const validHours = row => Array.isArray(row)&&row.length===24&&row.every(value=>Number.isFinite(value)&&value>=0);

export function timeHoursFor(data,period) {
  const source=data.readHours??{};
  if(period&&validHours(source[period]))return source[period];
  if(period==='overall'||period?.length===7)return null;
  const years=period?[period]:(data.years??[]).map(String);
  if(!years.length)return null;
  const rows=[];
  for(const year of years){
    if(validHours(source[year])){rows.push(source[year]);continue;}
    const months=year===data.generatedAt?.slice(0,4)?Number(data.generatedAt.slice(5,7)):12;
    for(let i=1;i<=months;i++){
      const month=year+'-'+String(i).padStart(2,'0');
      if(validHours(source[month]))rows.push(source[month]);
      else if(data.aggregates?.[month]?.time!==0)return null;
    }
  }
  return Array.from({length:24},(_,i)=>sum(rows.map(row=>row[i])));
}

function storyExcerpt(text) {
  const chars=Array.from(String(text??'').replace(/\s+/gu,' ').trim());
  return chars.length>220?chars.slice(0,220).join('')+'…':chars.join('');
}

const storySignals = [
  [/安全库存|交付|库存|瓶颈|产能|供应链/u,'换一个环节解决问题之前，先弄清问题会不会只是被转移到下一个环节'],
  [/道歉|开口|敢说|措辞|表达.{0,8}需要|发生.{0,4}分歧/u,'怎样在情绪还没过去的时候，把自己的感受和需要说清楚'],
  [/听懂|被听见|被理解|解决办法|对方.*回应/u,'对话里什么时候需要的是理解，什么时候才需要一个解决办法'],
  [/注意力|专注|干扰|分心|被打断/u,'什么环境能让一件重要的事不被打断地开始'],
  [/拖延|坚持|重复|养成|习惯/u,'把想坚持的事拆小以后，哪一步会变得比较容易开始'],
  [/睡不着|失眠|睡眠|入睡|熬夜/u,'晚上迟迟不睡，是身体还没准备好，还是还想为自己留一点时间'],
  [/风险|判断|决策|不确定|证据|概率/u,'哪些判断来自看得见的依据，哪些只是沿用了熟悉的经验'],
  [/独处|一个人|孤独/u,'一个人待着时，是什么让那段时间更像放松，而不是孤单'],
];

export function localStoryComment(story) {
  const signal=storySignals.find(([pattern])=>pattern.test(story.excerpt));
  if(!signal)return '';
  return (story.kind==='reflection'?'你当时可能在琢磨：':'这段划线留下了一个可以追问的问题：')+signal[1]+'？';
}

export function timeReading(data,period='',includePrivate=true) {
  const hours=timeHoursFor(data,period);
  const books=new Map(data.books.map(book=>[book.id,book]));
  const slots=readingSlots.map(slot=>({...slot,seconds:hours?sum(hours.slice(slot.start,slot.end)):null,stories:new Map(),batches:[]}));
  for(const note of data.notes??[]){
    if(!['highlight','reflection'].includes(note.kind)||!Number.isInteger(note.createdAt)||note.createdAt<=0||note.createdAt>253402300799)continue;
    const date=day(note.createdAt);
    if(!date||!date.startsWith(period)||date>data.generatedAt)continue;
    const book=books.get(note.id);
    if(!book||(!includePrivate&&book.private))continue;
    const excerpt=storyExcerpt(note.text);
    if(excerpt.length<8)continue;
    const time=storyClock.format(note.createdAt*1000);
    const hour=Number(time.slice(0,2));
    const slot=slots.find(item=>hour>=item.start&&hour<item.end);
    if(!slot)continue;
    const story={key:JSON.stringify([book.id,note.kind,note.createdAt,note.recordId??'']),bookId:book.id,title:book.title,category:bookCategory(book),kind:note.kind,excerpt,date,time,
      createdAt:note.createdAt,demoComment:data.source==='demo'?note.demoComment:undefined};
    const rank=story.demoComment?14:(story.kind==='reflection'?4:0)+(excerpt.length>=22?2:0);
    const current=slot.stories.get(book.id);
    if(!current||rank>current.rank||rank===current.rank&&story.createdAt>current.story.createdAt)slot.stories.set(book.id,{rank,story});
  }
  return slots.map(({stories,batches,...slot})=>{
    const list=[...stories.values()].sort((a,b)=>b.rank-a.rank||b.story.createdAt-a.story.createdAt||a.story.title.localeCompare(b.story.title,'zh-CN')).map(row=>row.story);
    while(list.length&&batches.length<4){
      const first=list.shift();
      const similar=list.findIndex(story=>story.category===first.category);
      batches.push(list.length?[first,list.splice(Math.max(0,similar),1)[0]]:[first]);
    }
    return {...slot,batches};
  });
}
