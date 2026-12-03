const root = document.getElementById('reading-universe');
const data = JSON.parse(document.getElementById('ru-data').textContent);
const profile = data.profile;
const books = new Map(data.books.map(b=>[b.id,b]));
const isDemo = data.source === 'demo';
const pad = n => String(n).padStart(2,'0');
const inclusive = n => Array.from({length:n},(_,i)=>i+1);
const dayCount = (y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const lastYear=data.years.at(-1);
const short = (num, unit) => num==null?'—':num+' '+unit;
const dateKey = (y,m,d)=>y+'-'+pad(m)+'-'+pad(d);
const state = {
  page:new URLSearchParams(location.search).get('view')==='wall'?'wall':'overview',mode:'year',year:lastYear,month:Number(data.generatedAt.slice(5,7)),
  categoryMetric:'books',trendMetric:'time',
  options:{name:true,avatar:true,calendar:true,category:true,profile:true,growth:true,recommend:true,private:true},
};
const readStorageKey='reading-universe:read:v1:'+data.source+':'+location.pathname;
const wallStorageKey='reading-universe:wall-hidden:v1:'+data.source+':'+location.pathname;
const preferred=profile.recommendations;
const reserve=data.recommendationReserve??[];
const eligible=new Set(excludeKnownBooks(preferred,data.books).map(rec=>titleKey(rec.title)));
const known=new Set(preferred.map(rec=>titleKey(rec.title)).filter(key=>!eligible.has(key)));

function loadSavedValues(key) {
  try {
    const stored=JSON.parse(localStorage.getItem(key)??'[]');
    return new Set(Array.isArray(stored)?stored.filter(title=>typeof title==='string'):[]);
  } catch { return new Set(); }
}

const readTitles=loadSavedValues(readStorageKey);
const hiddenWallBooks=loadSavedValues(wallStorageKey);
let lastMarked=null;
function storeValues(key,values) {
  try { localStorage.setItem(key,JSON.stringify([...values])); } catch {}
}
const activeRecommendations=()=>selectRecommendations(preferred,reserve,new Set([...known,...readTitles]));
const timeReadingCache=new Map();
const timeReadingState=new Map();
const palettes={'文学小说':'#537760','人文历史':'#9a7858','心理学':'#817193','科学技术':'#557c8a','商业经济':'#9f655c','个人成长':'#756f49','导入书籍':'#758c81','公众号':'#68869f','艺术设计':'#b3715d','教育学习':'#b08a54','医学健康':'#629381','地理':'#57778b','社会纪实':'#79666f','期刊杂志':'#8c9670'};
const categoryColors=['#678275','#937f7b','#7a8d5f','#9a7958','#657a92','#876c82'];
const statuses=[['queued','未开始'],['reading','阅读中'],['soon','即将读完'],['finished','已读完']];
const trendModes=[['time','时长'],['books','书籍'],['finished','读完'],['days','天数']];
const categoryModes=[['books','书籍'],['time','时长'],['notes','笔记']];
const exportOptions=[['name','昵称'],['avatar','头像'],['calendar','阅读日历'],['category','类型分布'],['profile','阅读画像'],['growth','知识拓展'],['recommend','推荐阅读']];
const dayMarks=['#e9eee2','#d2e1cd','#a8c0a3','#679070','#3b654b'];
const escaped={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = value => String(value??'').replace(/[&<>"']/g,char=>escaped[char]);
const safeImage=value=> /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value??'')?value:null;
const safeColor=value=>/^#[0-9a-f]{6}$/i.test(value??'')?value:'#537760';
const bookInks=['#426759','#3a5870','#634c70','#866044','#8c4e53','#475d3c','#615548','#546482','#84543e','#39676a','#6a4d5c','#5c6276'];
const safeLink=value=>/^https:\/\/(?:[a-z0-9-]+\.)*weread\.qq\.com\//i.test(value??'')?value:null;
const displayTime = seconds => {
  if(seconds==null)return '—';
  const mins=Math.floor(seconds/60);
  if(seconds>0&&mins===0)return '不足 1 分钟';
  return mins<60?mins+' 分钟':Math.floor(mins/60)+' 小时'+(mins%60?' '+mins%60+' 分钟':'');
};
const scopeKey = () => state.mode==='all'?'':String(state.year)+(state.mode==='month'?'-'+pad(state.month):'');
const scopeText = () => state.mode==='all'
  ? (data.years.length===1?data.years[0]+' 年 · 全部已同步':data.years[0]+'–'+lastYear+' 年 · 全部已同步')
  : state.year+' 年'+(state.mode==='month'?' '+state.month+' 月':'');
const group = (name,label,items,value) => '<div class="seg" role="group" aria-label="'+label+'">'+items.map(([id,text])=>'<button type="button" data-'+name+'="'+id+'" aria-pressed="'+(value===id)+'">'+text+'</button>').join('')+'</div>';
const select = (name,label,items,value)=>'<select data-'+name+' aria-label="'+label+'">'+items.map(([id,text])=>'<option value="'+id+'"'+(id===value?' selected':'')+'>'+text+'</option>').join('')+'</select>';
const panel = (title,body,suffix='')=>'<section class="panel"><div class="panel-head"><h2>'+title+'</h2>'+suffix+'</div>'+body+'</section>';
const paperSection = (title,body)=>'<section class="poster-section"><h2>'+title+'</h2>'+body+'</section>';
const color = text=>palettes[text]??categoryColors[[...text].reduce((n,c)=>n+c.charCodeAt(0),0)%categoryColors.length];
const highlightPalette=minutes=>minutes===0?0:minutes<25?1:minutes<45?2:minutes<70?3:4;
const current = () => summarize(data,scopeKey());
let drawerFocus=null;
let drawerBack=null;

function scopeControls() {
  const monthMax=state.year===lastYear?Number(data.generatedAt.slice(5,7)):12;
  return '<div class="controls">'+group('mode','时间范围',[['all','全部时间'],['year','年度'],['month','月度']],state.mode)
    +(state.mode==='all'?'':select('year','年份',data.years.map(y=>[y,y+' 年']),state.year))
    +(state.mode==='month'?select('month','月份',inclusive(monthMax).map(m=>[m,m+' 月']),state.month):'')+'</div>';
}

function identity(showName=true,showAvatar=true,showUpdated=false) {
  if(!showName&&!showAvatar)return '';
  const img=safeImage(data.avatar);
  const avatar=showAvatar?'<span class="avatar" aria-hidden="true" style="overflow:hidden">'+(img?'<img alt="" style="width:100%;height:100%;object-fit:cover" src="'+img+'">':esc([...data.name][0]))+'</span>':'';
  return '<div class="reader">'+avatar+(showName||showUpdated?'<div>'+(showName?'<b>'+esc(data.name)+'</b>':'')+(showUpdated?'<br><small>'+(isDemo?'示例快照':'数据更新')+' · '+esc(data.generatedAt)+'</small>':'')+'</div>':'')+'</div>';
}

function covers(book) {
  const img=safeImage(book.cover);
  if(img)return '<div class="cover photo"><img src="'+img+'" alt="'+esc(book.title)+'"></div>';
  const hash=[...book.title].reduce((value,character)=>Math.imul(value^character.codePointAt(0),16777619)>>>0,2166136261);
  const author=book.author&&book.author!=='未知作者'?'<span>'+esc(book.author)+'</span>':'';
  return '<div class="cover text-cover" style="--cover:'+safeColor(book.color??bookInks[hash%bookInks.length])+';--cover-ink:#fff8e9"><b>'+esc(book.title)+'</b>'+author+'</div>';
}

function wallCover(book) {
  return '<div class="wall-book" data-wall-book="'+esc(book.id)+'" title="'+esc(book.title)+'">'+covers(book)
    +'<button type="button" class="hide-cover" data-wall-edit data-hide-cover="'+esc(book.id)+'" aria-label="从阅读墙移除《'+esc(book.title)+'》">×</button></div>';
}

function stats(stats,brief=false) {
  const {counts:s}=stats;
  const noteLabel=data.coverage.notesComplete?'':'已同步';
  const metrics=[['阅读书籍',short(s.books,'本')],['总时长',displayTime(s.time)],['阅读天数',short(s.days,'天')],['读完',short(s.finished,'本')],[noteLabel+'划线',short(s.highlights,'条')],[noteLabel+'笔记',short(s.notes,'条')]];
  return brief?metrics.slice(0,3).filter(([,v])=>v!=='—').map(([,v])=>v).join('　·　'):'<section class="panel stats" aria-label="阅读指标">'+metrics.map(([label,value])=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>').join('')+'</section>';
}

function calendarMonth(year,month,large,interactive) {
  const shift=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
  const weekdays=large?['一','二','三','四','五','六','日'].map(day=>'<span class="weekday">'+day+'</span>').join(''):'';
  const days=inclusive(dayCount(year,month)).map(d=>{
    const date=dateKey(year,month,d);
    const val=data.daily[date];
    const has=Number.isFinite(val);
    const level=has?highlightPalette(val/60):0;
    const label=date+' · '+(has?displayTime(val):'暂无时长明细');
    const attrs='class="day '+(level>=3?'high':'')+'" style="--heat:'+dayMarks[level]+(has?'':';opacity:.42')+'"';
    const content=large?d:'';
    return interactive && date<=data.generatedAt
      ? '<button type="button" '+attrs+' data-date="'+date+'" aria-label="'+label+'" title="'+label+'">'+content+'</button>'
      : '<span '+attrs+' aria-hidden="true">'+content+'</span>';
  }).join('');
  return '<div class="days '+(large?'large':'')+'">'+weekdays+'<span aria-hidden="true"></span>'.repeat(shift)+days+'</div>';
}

function calendar(forWall=false) {
  if(state.mode==='month')return calendarMonth(state.year,state.month,true,!forWall);
  return '<div class="heat-wrap">'+(state.mode==='all'?data.years:[state.year]).map(year=>{
    const months=inclusive(12).map(m=>'<div><span class="month-name">'+m+' 月</span>'+calendarMonth(year,m,false,!forWall)+'</div>');
    const name=state.mode==='all'?'<b>'+year+' 年</b>':'';
    return '<div class="calendar-year">'+name+(forWall
      ? '<small class="half-label">上半年 · 1–6 月</small><div class="half" aria-label="上半年">'+months.slice(0,6).join('')+'</div><small class="half-label">下半年 · 7–12 月</small><div class="half" aria-label="下半年">'+months.slice(6).join('')+'</div>'
      : '<div class="year">'+months.join('')+'</div>')+'</div>';
  }).join('')+'</div>';
}

function distribution(stats,metric,interactive) {
  const rows=sortCategories(stats.categories.map(row=>({...row,value:metric==='books'?row.books.length:row[metric]})));
  if(!rows.length)return '<p class="muted">此范围暂无可分类的记录。</p>';
  const total=sum(rows.map(row=>row.value));
  let angle=0;
  const gradient=rows.map(({name,value})=>{
    const from=angle;
    angle+=value/total*360;
    return color(name)+' '+from+'deg '+angle+'deg';
  }).join(',');
  const legend=rows.map(row=>{
    const value=metric==='time'?displayTime(row.value):row.value+(metric==='books'?(row.name==='公众号'?' 个':' 本'):' 条');
    const content='<span class="swatch" style="--color:'+color(row.name)+'"></span>'+esc(row.name)+'<b>'+value+' · '+Math.round(row.value/total*100)+'%</b>';
    return interactive?'<button type="button" data-category="'+esc(row.name)+'">'+content+'</button>':'<div>'+content+'</div>';
  }).join('');
  const countUnit=rows.some(row=>row.name==='公众号')?' 项':' 本';
  return '<div class="ring-row"><div class="ring" aria-hidden="true" style="--ring-fill:conic-gradient('+gradient+')"><b>'+ (metric==='time'?Math.round(total/3600)+' 小时':total+(metric==='books'?countUnit:' 条'))+'</b></div><div class="legend">'+legend+'</div></div>';
}

function trend() {
  const daily=state.mode==='month';
  const period=scopeKey();
  const years=state.mode==='all'?data.years:[state.year];
  const items=daily?inclusive(dayCount(state.year,state.month)).map(n=>({key:period+'-'+pad(n),label:n===1||n%5===0?n:''}))
    : years.flatMap(year=>inclusive(12).map(m=>({key:year+'-'+pad(m),label:years.length===1?m:(m===1?String(year).slice(-2)+'年':m%3===0?m:'')})));
  const metric=state.trendMetric;
  const entries=items.map(item=>{
    const sample=summarize(data,item.key);
    let value;
    if(metric==='time')value=(daily?data.daily[item.key]:data.aggregates[item.key]?.time??data.monthTimes[item.key+'-01']??sample.counts.time);
    else if(metric==='days')value=sample.counts.days;
    else if(daily) {
      value=metric==='books'?sample.active.length:completedForWall(data,item.key).books.length;
      if(!(item.key in data.daily)&&value===0)value=null;
    } else value=sample.counts[metric];
    return {...item,value:value==null?null:metric==='time'?value/(daily?60:3600):value};
  });
  const upper=Math.max(3,Math.ceil(Math.max(0,...entries.map(d=>d.value??0))/3)*3);
  const unit=metric==='time'?(daily?'分钟':'小时'):metric==='days'?'天':'本';
  const display=(value)=>Math.round(value*10)/10;
  const bars=entries.map(({key,label,value})=>{
    const description=key+' · '+(value===null?'暂无数据':display(value)+' '+unit);
    const action=daily?'data-date':'data-period';
    return '<button class="bar" '+action+'="'+key+'" title="'+description+'" aria-label="'+description+'" type="button"><i class="'+(value===null?'no-data':'')+'" style="--height:'+(value??0)/upper*100+'%"></i><span>'+label+'</span></button>';
  }).join('');
  const chart='<p class="muted">'+trendModes.find(([key])=>key===metric)[1]+'（'+unit+'）</p><div class="chart"><div class="ticks" aria-hidden="true">'+[upper,upper*2/3,upper/3,0].map(v=>'<span>'+v+'</span>').join('')+'</div><div class="bars" style="--n:'+entries.length+'">'+bars+'</div></div>';
  return panel(daily?'日度趋势':'月度趋势',chart,group('trend','趋势指标',daily?trendModes.filter(([key])=>key!=='days'):trendModes,metric));
}

const shelfBooks=data.books.filter(b=>b.shelf);
const readingStates=new Set(['reading','finished','official-account']);
const shelfLabels=new Map([...statuses,['official-account','公众号'],['unknown','状态未确认']]);

function shelf() {
  const accounts=shelfBooks.some(book=>shelfState(book)==='official-account');
  const visible=accounts?[...statuses,['official-account','公众号']]:statuses;
  const grouped=visible.map(([key,label])=>{
    const items=shelfBooks.filter(book=>shelfState(book)===key);
    const previews=readingStates.has(key)?shelfTimeline(data,items,key).map(row=>row.book):items;
    return '<button type="button" class="state" data-shelf="'+key+'"><span><b>'+label+'</b> › <small>'+items.length+(key==='official-account'?' 个':' 本')+'</small></span><span class="mini-covers" aria-hidden="true">'+previews.slice(0,3).map(covers).join('')+'</span></button>';
  }).join('');
  const missing=shelfBooks.filter(b=>shelfState(b)==='unknown').length;
  return panel('当前书架','<div class="shelf'+(accounts?' with-accounts':'')+'">'+grouped+'</div>'+(missing?'<button class="plain notice" data-shelf="unknown">'+missing+' 本状态未确认</button>':''),'<small>当前快照</small>');
}

function profileContent(forWall=false) {
  const about=profile.sections.filter(s=>!forWall||s.label!=='知识拓展方向');
  const personality=profile.mbti?'<span class="personality"><b>'+esc(profile.mbti)+'</b><small>MBTI 阅读倾向 · 趣味解读</small></span>':'';
  return '<div class="profile"><div class="personality-heading"><h2>'+esc(profile.title)+'</h2>'+personality+'</div>'+(forWall?'<small>全部已同步记录</small>':'')+'<div class="profile-sections">'+about.map(section=>
    '<div class="profile-section"><b>'+esc(section.label)+'</b><p>'+esc(section.text)+'</p></div>').join('')+'</div></div>';
}

function recs(interactive=false) {
  const list=activeRecommendations();
  const message=interactive&&lastMarked?'<div class="rec-feedback" role="status"><small>已标记《'+esc(lastMarked.title)+'》为读过</small><button type="button" class="rec-tag" data-undo-read>撤销</button></div>':'';
  const empty=preferred.length?'暂时没有更多符合条件的书。':'累计更多阅读记录后会显示推荐。';
  if(!list.length)return '<p class="muted">'+empty+'</p>'+message;
  return '<div class="recs">'+list.map(rec=>'<div class="rec"><small>'+esc(rec.direction)+'</small><b>《'+esc(rec.title)+'》</b><small>'+esc(rec.author)+'</small><p>'+esc(rec.reason)+'</p>'+(interactive?'<button type="button" class="rec-tag" data-mark-read="'+rec.slot+'" aria-label="我已读过《'+esc(rec.title)+'》">我已读过</button>':'')+'</div>').join('')+'</div>'+message;
}

function currentTimeReading() {
  const key=scopeKey();
  if(!timeReadingCache.has(key)){
    const scoped=timeReading(data,key);
    const fallback=scoped[0].seconds===null?timeHoursFor(data,'overall'):null;
    const slots=fallback?scoped.map(slot=>({...slot,seconds:sum(fallback.slice(slot.start,slot.end))})):scoped;
    timeReadingCache.set(key,{slots,overallClock:Boolean(fallback)});
  }
  const {slots,overallClock}=timeReadingCache.get(key);
  const peak=slots.reduce((max,slot)=>(slot.seconds??0)>(max.seconds??0)?slot:max,slots[0]);
  if(!timeReadingState.has(key)){
    const best=[...slots].sort((a,b)=>(b.seconds??0)-(a.seconds??0)||b.batches.length-a.batches.length);
    const selected=(isDemo?slots.find(slot=>slot.id==='dawn'&&slot.batches.length):null)??best.find(slot=>slot.batches.length)??peak;
    timeReadingState.set(key,{selected:selected.id,batches:new Map()});
  }
  const view=timeReadingState.get(key);
  const active=slots.find(slot=>slot.id===view.selected);
  const index=view.batches.get(active.id)??0;
  return {slots,peak,view,active,index,overallClock};
}

function timeReadingPanel() {
  const {slots,peak,active,index,overallClock}=currentTimeReading();
  const total=sum(slots.map(slot=>slot.seconds??0));
  const span=slot=>pad(slot.start)+':00–'+pad(slot.end)+':00';
  const hint=total>0?'你的阅读最集中在 <strong>'+span(peak)+'</strong>，占已统计时段阅读时间的 <strong>'+Math.round(100*peak.seconds/total)+'%</strong>。'
    : slots[0].seconds===null?'微信读书暂未返回此范围的小时统计，仍可以按笔记时间回看。':'此范围没有可展示的分时阅读时长。';
  const periods=slots.map(slot=>'<button type="button" class="clock-slot" data-clock-slot="'+slot.id+'" aria-pressed="'+(slot===active)+'" aria-controls="time-reading-stories"><b>'+slot.label+'</b><small>'+span(slot)+'</small>'
    +(total>0?'<i class="clock-meter" aria-hidden="true"><i style="--clock-width:'+(100*slot.seconds/peak.seconds)+'%"></i></i>':'')
    +'<small class="clock-value">'+(slot.seconds!==null?displayTime(slot.seconds):(slot.batches.length?'有片段':'暂无片段'))+'</small></button>').join('');
  const stories=active.batches[index]??[];
  const topics=[...new Set(stories.map(story=>story.category).filter(category=>category!=='未分类'))];
  const batchLabel=active.batches.length>1?'第 '+(index+1)+' / '+active.batches.length+' 批':'';
  const header='<header class="clock-detail-head"><div><h3>'+active.label+'的阅读片段</h3>'+(topics.length||batchLabel?'<small>'+esc([...topics,batchLabel].filter(Boolean).join(' · '))+'</small>':'')+'</div>'
    +(active.batches.length>1?'<button type="button" class="plain" data-clock-next aria-controls="time-reading-stories">换一批</button>':'')+'</header>';
  const cards=stories.map(story=>{
    const agentComment=profile.timeStoryComments?.find(row=>row.key===story.key)?.text;
    const interpretation=agentComment??story.demoComment??localStoryComment(story);
    const reflection=story.kind==='reflection';
    return '<article class="clock-story"><h4>《'+esc(story.title)+'》</h4><small>'+esc(story.date)+' · '+active.label+' '+esc(story.time)+' · '+(reflection?'笔记时间':'划线时间')+'</small>'
      +'<p class="clock-excerpt">'+(reflection?'你在书里写下':'你划下这段')+'：「'+esc(story.excerpt)+'」</p>'
      +(interpretation?'<p class="clock-interpretation">'+esc(interpretation)+'</p>':'')+'</article>';
  }).join('');
  const empty='<p class="muted">这个时段没找到带时间的划线或想法。</p>';
  const clockNote=overallClock?'<small>时长为微信读书全历史统计；下方片段仍跟随所选时间范围。</small>':'';
  return panel('时段阅读','<div class="clock-lead"><p>'+hint+'</p>'+clockNote+'</div><div class="clock-slots'+(total>0?'':' no-meter')+'" role="group" aria-label="阅读时段">'+periods+'</div>'+header
    +'<div class="clock-stories" id="time-reading-stories" aria-live="polite">'+(cards||empty)+'</div>');
}

function overview(s) {
  const partial=data.coverage.partialBooks?'<small class="notice">类型分布按已核对书目统计</small>':'';
  const missing=!data.coverage.notesComplete?'<small>笔记统计来自已同步的 '+data.coverage.noteBooksLoaded+' 本笔记本。</small>':'';
  return '<div class="head"><div><h1>我的阅读宇宙</h1>'+identity(true,true,true)+'</div>'+scopeControls()+'</div>'
    +stats(s)+missing+panel('阅读日历',calendar(),'<small>'+scopeText()+'</small>')+timeReadingPanel()
    +'<div class="two">'+panel('类型分布',distribution(s,state.categoryMetric,true)+partial,group('category-metric','类型统计方式',categoryModes,state.categoryMetric))+trend()+'</div>'+shelf()
    +panel('阅读画像',profileContent())+panel('推荐阅读',recs(true));
}

function wall(s) {
  const opts=state.options;
  const completed=completedForWall(data,scopeKey());
  const hidden=completed.books.filter(book=>hiddenWallBooks.has(book.id)).length;
  const selected=completed.books.filter(book=>!hiddenWallBooks.has(book.id));
  const privateBooks=selected.filter(book=>book.private).length;
  const visible=selected.filter(book=>opts.private||!book.private).sort((a,b)=>
    (b.finishDate??b.lastDate??'').localeCompare(a.finishDate??a.lastDate??'')||a.title.localeCompare(b.title,'zh-CN'));
  const missing=completed.missing?'<small>'+completed.missing+' 本读完的书暂缺书名或封面信息。</small>':'';
  const summary=[visible.length+' 本读完的书',s.counts.time!=null?displayTime(s.counts.time):null,s.counts.days!=null?short(s.counts.days,'天'):null].filter(Boolean).join('　·　');
  const categories=new Map();
  for(const book of visible){
    const name=bookCategory(book);
    const row=categories.get(name)??{name,books:[]};
    row.books.push(book);
    categories.set(name,row);
  }
  const contents='<small>'+scopeText()+' · '+(isDemo?'示例数据':'微信读书')+'</small><h1>我的阅读墙</h1>'+identity(opts.name,opts.avatar)+'<p>'+summary+'</p>'
    +paperSection('这段时间读完的书',missing+(visible.length?'<div class="covers">'+visible.map(wallCover).join('')+'</div>':'<p class="muted">这个范围暂无可展示的已读完书籍。</p>'))
    +(opts.calendar?paperSection('阅读日历',calendar(true)):'')
    +(opts.category?paperSection('类型分布',distribution({categories:[...categories.values()]},'books',false)):'')
    +(opts.profile?paperSection('阅读画像',profileContent(true)):'')
    +(opts.growth?paperSection('知识拓展','<p>'+esc(profile.sections.find(s=>s.label==='知识拓展方向')?.text??'记录增加后补充。')+'</p>'):'')
    +(opts.recommend?paperSection('推荐阅读',recs()):'');
  const switches=[...exportOptions,...(privateBooks?[['private','显示私密书封']]:[])].map(([key,label])=>'<label>'+label+'<input type="checkbox" data-option="'+key+'" '+(opts[key]?'checked':'')+'></label>').join('');
  const exportNote=privateBooks&&opts.private?'当前长图包含私密书封。':'';
  const editControls=hidden?'<div class="wall-edit-status"><small>已移除 '+hidden+' 本</small><button type="button" class="rec-tag" data-restore-covers>恢复本期书封</button></div>':'';
  return '<div class="head"><h1>阅读墙</h1>'+scopeControls()+'</div><div class="wall-layout"><article class="poster" aria-label="阅读墙长图预览">'+contents+'</article><aside class="wall-tools"><button class="primary" data-export type="button">预览导出</button>'+editControls+'<div class="panel"><div class="panel-head"><h2>导出设置</h2></div><div class="switches">'+switches+'</div><p class="muted">'+exportNote+'不含私人划线和笔记。</p></div></aside></div>';
}

function render(focus) {
  const s=current();
  root.innerHTML='<header class="top"><div class="brand">Reading Universe</div><nav class="nav" aria-label="页面导航">'+[['overview','阅读总览'],['wall','阅读墙']].map(([key,title])=>'<button type="button" data-page="'+key+'" '+(state.page===key?'aria-current="page"':'')+'>'+title+'</button>').join('')+'</nav><span class="demo">'+(isDemo?'模拟数据':'微信读书 · 本地报告')+'</span></header><main>'+(state.page==='wall'?wall(s):overview(s))+'</main><dialog class="drawer" aria-labelledby="book-drawer-title"></dialog><dialog class="export-dialog" aria-labelledby="poster-preview-title"></dialog>';
  if(focus)root.querySelector(focus)?.focus({preventScroll:true});
}

function bookRows(items,detail) {
  if(!items.length)return '<p class="muted">暂无可展示书目</p>';
  return '<div class="drawer-list">'+items.map(b=>'<button type="button" class="book-row" data-book="'+esc(b.id)+'">'+covers(b)+'<span><b>'+esc(b.title)+'</b><small>'+esc(b.author)+' · '+esc(detail(b))+'</small></span></button>').join('')+'</div>';
}

function progressLabel(book) {
  const status=shelfState(book);
  if(status==='finished')return '已读完';
  if(status==='queued')return '未开始';
  if(status==='unknown')return '状态未确认';
  if(book.progress===100)return '100% · 完读状态未确认';
  return book.progress>0?book.progress+'%':'有阅读记录，暂无百分比';
}

function shelfDetail(status,items) {
  if(!readingStates.has(status))return (status==='unknown'?'<p class="muted">微信读书暂未返回足够的进度信息。</p>':'')
    +bookRows(items,book=>progressLabel(book)+(book.lastDate?' · '+book.lastDate:''));
  if(!items.length)return bookRows(items,progressLabel);
  const groups=new Map();
  for(const row of shelfTimeline(data,items,status)){
    const rows=groups.get(row.year)??[];
    rows.push(row);
    groups.set(row.year,rows);
  }
  const dateLabel=row=>{
    if(!row.date)return '时间未同步';
    const [year,month]=row.date.split('-');
    return row.date.length===4?year+' 年':row.date.length===7?year+' 年 '+Number(month)+' 月':row.date;
  };
  return '<div class="shelf-timeline">'+[...groups].map(([year,rows])=>{
    const details=new Map(rows.map(row=>{
      const label=dateLabel(row);
      if(status==='finished')return [row.book.id,row.finished?'读完于 '+label:row.date?'最近阅读 '+label:'读完时间未同步'];
      const recent=row.date?'最近阅读 '+label:label;
      return [row.book.id,status==='official-account'?recent:progressLabel(row.book)+' · '+recent];
    }));
    return '<section class="shelf-year" data-year-group="'+(year??'unknown')+'"><h3>'+(year?year+' 年':'时间未同步')+'</h3>'+bookRows(rows.map(row=>row.book),book=>details.get(book.id))+'</section>';
  }).join('')+'</div>';
}

function showDrawer(trigger,title,body,back) {
  const dialog=root.querySelector('dialog');
  if(!dialog.open)drawerFocus=trigger;
  drawerBack=back;
  dialog.innerHTML='<div class="panel-head"><h2 id="book-drawer-title">'+esc(title)+'</h2><div class="controls">'+(back?'<button class="plain" data-back type="button">返回</button>':'')+'<button class="plain" data-close type="button">关闭</button></div></div>'+body;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  dialog.querySelector('[data-close]').focus();
}

function showBook(button,b) {
  const items=data.notes.filter(n=>n.id===b.id).sort((a,b)=>b.date.localeCompare(a.date));
  const summary=profile.bookSummaries?.find(item=>item.id===b.id);
  const url=safeLink(b.url);
  const previous=root.querySelector('dialog').innerHTML;
  const isAccount=contentKind(b)==='official-account';
  const meta=[isAccount?null:progressLabel(b),b.readingTime!=null?'累计 '+displayTime(b.readingTime):null,b.lastDate?'最近阅读 '+b.lastDate:null].filter(Boolean).join(' · ');
  showDrawer(button,b.title,'<p>'+[b.author==='未知作者'?null:b.author,bookCategory(b)].filter(Boolean).map(esc).join(' · ')+'</p>'+(meta?'<p class="muted">'+esc(meta)+'</p>':'')
    +(url?'<a target="_blank" rel="noreferrer" href="'+esc(url)+'">打开微信读书</a>':'')
    +(summary?panel('AI 笔记总结','<p>'+esc(summary.text)+'</p>'):'')
    +'<div class="drawer-list">'+items.map(n=>'<section class="panel"><small>'+(n.kind==='highlight'?'划线':'个人笔记')+' · '+esc(n.date)+'</small><p>'+esc(n.text)+'</p>'+(safeLink(n.url)?'<a target="_blank" rel="noreferrer" href="'+esc(n.url)+'">打开原文</a>':'')+'</section>').join('')+(items.length?'':'<p class="muted">报告中暂无这本书的笔记。</p>')+'</div>',previous);
}

function closeDrawer() {
  root.querySelector('dialog').close();
  drawerFocus?.focus({preventScroll:true});
}

async function preparePoster() {
  const width=744;
  let stage;
  try {
    const poster=root.querySelector('.poster').cloneNode(true);
    poster.querySelectorAll('[data-wall-edit]').forEach(node=>node.remove());
    poster.querySelectorAll('[data-wall-book]').forEach(node=>node.removeAttribute('data-wall-book'));
    stage=document.createElement('div');
    stage.style.cssText='position:absolute;left:-20000px;top:0;width:'+width+'px;pointer-events:none;';
    poster.style.cssText='width:'+width+'px;padding:34px;border-radius:0;';
    stage.className='export-stage';
    const exportStyle=document.createElement('style');
    const printRules=(scope)=>[
      [scope+' .poster',{display:'grid','grid-template-columns':'minmax(0,1fr)',padding:'34px'}],
      [scope+' .poster h1',{'font-size':'38px'}],
      [scope+' .poster .cover b',{'font-size':'14px'}],
      [scope+' .poster .recs,'+scope+' .poster .profile-sections',{'grid-template-columns':'repeat(2,minmax(0,1fr))'}],
      [scope+' .poster .covers',{'grid-template-columns':'repeat(6,minmax(0,1fr))'}],
      [scope+' .poster .half',{'grid-template-columns':'repeat(6,minmax(0,1fr))',gap:'10px'}],
      [scope+' .poster .half .days',{gap:'2px'}],
    ].map(([selector,styles])=>selector+'{'+Object.entries(styles).map(([k,v])=>k+':'+v).join(';')+'}').join('');
    exportStyle.textContent=printRules('#reading-universe .export-stage');
    stage.append(exportStyle,poster);
    root.append(stage);
    await Promise.all([...poster.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
    const height=Math.ceil(poster.getBoundingClientRect().height);
    const scale=Math.min(3,Math.floor(16000/Math.max(height,width)*100)/100,Math.sqrt(40_000_000/(width*height)));
    if(scale<.7)throw Error('长图太长，请选择单个年度或关闭一些模块。');
    const sheet=document.getElementById('ru-css').textContent;
    const inner=document.createElementNS('http://www.w3.org/1999/xhtml','div');
    inner.setAttribute('id','reading-universe');
    inner.setAttribute('style','margin:0;width:'+width+'px;background:#f1ebdc');
    inner.append(poster);
    const style=document.createElementNS('http://www.w3.org/1999/xhtml','style');
    style.textContent=sheet+printRules('#reading-universe');
    inner.prepend(style);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><foreignObject width="100%" height="100%">'+new XMLSerializer().serializeToString(inner)+'</foreignObject></svg>';
    const bitmap=new Image();
    bitmap.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    await bitmap.decode();
    return {bitmap,width,height,scale};
  } finally {
    stage?.remove();
  }
}

async function posterImage(poster,scale) {
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(poster.width*scale);
  canvas.height=Math.ceil(poster.height*scale);
  const context=canvas.getContext('2d');
  context.fillStyle='#f1ebdc';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(poster.bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('浏览器未能生成图片，请使用 Chrome 或 Edge。');
  return {blob,width:canvas.width,height:canvas.height};
}

let exportSession=null;
function closeExportPreview() {
  if(!exportSession)return;
  const session=exportSession;
  exportSession=null;
  if(session.url)URL.revokeObjectURL(session.url);
  session.dialog.close();
  session.trigger.focus({preventScroll:true});
}

async function showExportPreview(trigger) {
  const dialog=root.querySelector('.export-dialog');
  const session={dialog,trigger,filename:'reading-wall-'+(scopeKey()||'all')+(isDemo?'-demo':'')+'.png'};
  exportSession=session;
  dialog.innerHTML='<header class="export-dialog-head"><h2 id="poster-preview-title">导出预览</h2><button class="plain" data-close-export type="button">关闭</button></header>'
    +'<div class="export-preview-paper" data-preview-paper><p class="muted">正在生成预览…</p></div>'
    +'<footer class="export-dialog-actions"><p class="muted" role="status" data-preview-status></p><div class="controls"><button class="plain" data-copy-poster type="button" disabled>复制图片</button><button class="primary" data-download-poster type="button" disabled>下载高清 PNG</button></div></footer>';
  dialog.showModal();
  const paper=dialog.querySelector('[data-preview-paper]');
  try {
    session.poster=await preparePoster();
    const preview=await posterImage(session.poster,Math.min(1.35,session.poster.scale));
    if(exportSession!==session)return;
    session.preview=preview;
    session.url=URL.createObjectURL(preview.blob);
    const img=new Image();
    img.src=session.url;
    img.alt='阅读墙导出预览';
    paper.replaceChildren(img);
    dialog.querySelector('[data-copy-poster]').disabled=false;
    dialog.querySelector('[data-download-poster]').disabled=false;
  } catch(error) {
    if(exportSession===session)paper.textContent=error instanceof Error?error.message:'生成失败，请重试。';
  }
}

async function copyPoster() {
  const session=exportSession;
  if(!session?.preview)return;
  const status=session.dialog.querySelector('[data-preview-status]');
  try {
    await navigator.clipboard.write([new ClipboardItem({'image/png':session.preview.blob})]);
    status.textContent='图片已复制，可直接粘贴。';
  } catch {
    status.textContent='此浏览器未能写入剪贴板，可以右键预览图复制，或下载 PNG。';
  }
}

async function downloadPoster(button) {
  const session=exportSession;
  if(!session?.poster)return;
  const status=session.dialog.querySelector('[data-preview-status]');
  button.disabled=true;
  status.textContent='正在生成高清图…';
  try {
    const image=session.highRes??await posterImage(session.poster,session.poster.scale);
    if(exportSession!==session)return;
    session.highRes=image;
    const url=URL.createObjectURL(image.blob);
    const link=document.createElement('a');
    link.href=url;
    link.download=session.filename;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
    status.textContent='PNG 已生成 · '+image.width+' × '+image.height;
  } catch(error) {
    status.textContent=error instanceof Error?error.message:'下载失败，请重试。';
  } finally { button.disabled=false; }
}

function hideWallCover(id) {
  if(!books.has(id)||hiddenWallBooks.has(id))return;
  hiddenWallBooks.add(id);
  storeValues(wallStorageKey,hiddenWallBooks);
  render('[data-restore-covers]');
}

root.addEventListener('dblclick',event=>{
  const cover=event.target.closest('[data-wall-book]');
  if(cover&&!event.target.closest('[data-wall-edit]'))hideWallCover(cover.dataset.wallBook);
});

root.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  const d=button.dataset;
  if(d.clockSlot||d.clockNext!==undefined){
    const {view,active,index,slots}=currentTimeReading();
    if(d.clockSlot&&slots.some(slot=>slot.id===d.clockSlot))view.selected=d.clockSlot;
    else if(d.clockNext!==undefined&&active.batches.length>1)view.batches.set(active.id,(index+1)%active.batches.length);
    render(d.clockSlot?'[data-clock-slot="'+view.selected+'"]':'[data-clock-next]');
    return;
  }
  if(d.markRead!==undefined){
    const selected=activeRecommendations().find(rec=>rec.slot===Number(d.markRead));
    if(!selected)return;
    lastMarked={key:titleKey(selected.title), title:selected.title, slot:selected.slot};
    readTitles.add(lastMarked.key);
    storeValues(readStorageKey,readTitles);
    const updated=activeRecommendations().some(rec=>rec.slot===lastMarked.slot);
    render(updated?'[data-mark-read="'+lastMarked.slot+'"]':'[data-undo-read]');
    return;
  }
  if(d.undoRead!==undefined&&lastMarked){
    const slot=lastMarked.slot;
    readTitles.delete(lastMarked.key);
    lastMarked=null;
    storeValues(readStorageKey,readTitles);
    render('[data-mark-read="'+slot+'"]');
    return;
  }
  if(d.export!==undefined){void showExportPreview(button);return;}
  if(d.closeExport!==undefined){closeExportPreview();return;}
  if(d.copyPoster!==undefined){void copyPoster();return;}
  if(d.downloadPoster!==undefined){void downloadPoster(button);return;}
  if(d.hideCover!==undefined){hideWallCover(d.hideCover);return;}
  if(d.restoreCovers!==undefined){
    for(const book of completedForWall(data,scopeKey()).books)hiddenWallBooks.delete(book.id);
    storeValues(wallStorageKey,hiddenWallBooks);
    render('[data-export]');
    return;
  }
  if(d.close!==undefined){closeDrawer();return;}
  if(d.back!==undefined&&drawerBack){
    const dialog=root.querySelector('dialog');
    dialog.innerHTML=drawerBack;
    drawerBack=null;
    dialog.querySelector('[data-close]').focus();
    return;
  }
  if(d.page||d.mode||d.categoryMetric||d.trend) {
    if(d.page)state.page=d.page;
    if(d.mode)state.mode=d.mode;
    if(d.categoryMetric)state.categoryMetric=d.categoryMetric;
    if(d.trend)state.trendMetric=d.trend;
    if(state.mode==='month'&&state.trendMetric==='days')state.trendMetric='time';
    render('[data-'+(d.page?'page':d.mode?'mode':d.categoryMetric?'category-metric':'trend')+'="'+(d.page||d.mode||d.categoryMetric||d.trend)+'"]');
    return;
  }
  if(d.period){
    const [year,month]=d.period.split('-').map(Number);
    if(year===lastYear&&month>Number(data.generatedAt.slice(5,7)))return;
    Object.assign(state,{mode:'month',year,month});
    if(state.trendMetric==='days')state.trendMetric='time';
    render('[data-month]');
    return;
  }
  if(d.date) {
    const reading=current().events.filter(e=>e.date===d.date);
    const time=data.daily[d.date];
    const partial=data.coverage.partialBooks&&(reading.length||time>0)?'<small>已核对书目可能少于实际阅读书目</small>':'';
    showDrawer(button,d.date+' 阅读明细','<p class="muted">'+(time==null?'暂无当天时长':displayTime(time))+'</p>'+partial+bookRows([...new Set(reading.map(e=>books.get(e.id)))],b=>displayTime(sum(reading.filter(e=>e.id===b.id).map(e=>e.seconds)))));
  }
  if(d.category) {
    const s=current();
    const row=s.categories.find(item=>item.name===d.category);
    if(!row)return;
    const items=row.books.filter(b=>state.categoryMetric!=='notes'||s.notes.some(n=>n.id===b.id));
    showDrawer(button,row.name+' · '+scopeText(),bookRows(items,b=>state.categoryMetric==='notes'?s.notes.filter(n=>n.id===b.id).length+' 条':displayTime(sum(s.events.filter(e=>e.id===b.id).map(e=>e.seconds)))));
  }
  if(d.shelf) {
    const label=shelfLabels.get(d.shelf)??'待同步进度';
    showDrawer(button,label+' · 当前书架',shelfDetail(d.shelf,shelfBooks.filter(book=>shelfState(book)===d.shelf)));
  }
  if(d.book&&books.has(d.book))showBook(button,books.get(d.book));
});

root.addEventListener('change',event=>{
  const input=event.target;
  if(input.hasAttribute('data-year')){
    state.year=Number(input.value);
    if(state.year===lastYear)state.month=Math.min(state.month,Number(data.generatedAt.slice(5,7)));
    render('[data-year]');
  } else if(input.hasAttribute('data-month')){
    state.month=Number(input.value);
    render('[data-month]');
  } else if(input.dataset.option&&Object.hasOwn(state.options,input.dataset.option)){
    state.options[input.dataset.option]=input.checked;
    render('[data-option="'+input.dataset.option+'"]');
  }
});

root.addEventListener('cancel',event=>{
  event.preventDefault();
  if(event.target.matches('.export-dialog'))closeExportPreview();
  else closeDrawer();
},true);
render();
