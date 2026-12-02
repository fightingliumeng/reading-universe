export const ZONE = 'Asia/Shanghai';
export const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONE });
export const day = (seconds) => Number.isFinite(seconds) && seconds > 0 ? dateFormatter.format(seconds * 1000) : null;
export const timestamp = (date) => Date.parse(date + 'T00:00:00+08:00') / 1000;
export const sum = (values) => values.reduce((a, b) => a + b, 0);

export function contentKind(book) {
  const id=String(book?.id??'');
  if(id.startsWith('MP_')||book?.category==='公众号')return 'official-account';
  if(id.startsWith('CB_')||book?.category==='导入书籍')return 'imported';
  return 'book';
}

export function bookCategory(book) {
  const kind=contentKind(book);
  if(kind==='official-account')return '公众号';
  if(kind==='imported')return '导入书籍';
  if(book?.category&&book.category!=='未分类')return book.category;
  const title=String(book?.title??'').normalize('NFKC');
  if(/\b\d{4}\s*年\s*第\s*\d{1,3}\s*期/.test(title))return '期刊杂志';
  if(/\(轻心理\)\s*$/.test(title))return '心理学';
  if(/\(轻纪实\)\s*$/.test(title))return '人文历史';
  if(/\(轻科技\)\s*$/.test(title))return '科学技术';
  if(/科学养育|育儿解决方案|从怀孕到育儿/.test(title))return '教育学习';
  if(/中国地理/.test(title))return '地理';
  if(/财务自由|价值投资|投资新手|供应链管理|商业增长/.test(title))return '商业经济';
  return '未分类';
}

export function applyLocalCategories(books, overrides) {
  const pick=key=>Object.hasOwn(overrides,key)?overrides[key]:null;
  return books.map(book=>{
    if(contentKind(book)!=='book'||bookCategory(book)!=='未分类')return book;
    const category=pick(book.id)??pick(book.title);
    if(typeof category!=='string'||!category.trim()||category.trim().length>20)return book;
    return {...book,category:category.trim()};
  });
}

export function shelfState(book) {
  if (contentKind(book)==='official-account') return 'official-account';
  if (book.finished === true || book.finishDate) return 'finished';
  if (book.progress >= 80 && book.progress < 100) return 'soon';
  if (book.progress > 0 || book.started === true || book.lastDate || book.readingTime > 0) return 'reading';
  if (book.progress === 0 || book.started === false) return 'queued';
  return 'unknown';
}

export function completedForWall(data, period = '') {
  const index=data.completedByPeriod??{};
  const books=new Map(data.books.map(book=>[book.id,book]));
  const periods=period?[period]:data.years.map(String);
  const ids=new Set();
  for(const scope of periods){
    if(Array.isArray(index[scope])){
      for(const id of index[scope]){
        if(contentKind(books.get(id)??{id})!=='official-account')ids.add(id);
      }
      continue;
    }
    for(const book of data.books){
      if(shelfState(book)==='finished'&&book.finishDate?.startsWith(scope))ids.add(book.id);
    }
  }
  const completed=[...ids].map(id=>books.get(id)).filter(Boolean);
  return {books:completed,missing:ids.size-completed.length};
}

export function shelfTimeline(data,items,status) {
  const completion=new Map();
  if(status==='finished'){
    for(const [period,ids] of Object.entries(data.completedByPeriod??{})){
      if(!/^\d{4}(?:-\d{2})?$/.test(period)||!Array.isArray(ids))continue;
      for(const id of ids){
        if(period>(completion.get(id)??''))completion.set(id,period);
      }
    }
  }
  return items.map(book=>{
    const finished=status==='finished'?[book.finishDate,completion.get(book.id)].filter(Boolean).sort().at(-1):null;
    const date=finished||book.lastDate||null;
    return {book,date,year:date?.slice(0,4)??null,finished:Boolean(finished)};
  }).sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.book.title.localeCompare(b.book.title,'zh-CN'));
}

export function sortCategories(rows) {
  return rows.filter(row => row.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'zh-CN'));
}

export function titleKey(title) {
  return String(title??'').normalize('NFKC').trim().replace(/^[《〈「『]+|[》〉」』]+$/gu,'')
    .replace(/\([^)]*\)\s*$/u,'')
    .split(/[:：]|——/u)[0].toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');
}

export function excludeKnownBooks(candidates, books) {
  const known=new Set(books.map(book=>titleKey(book.title)).filter(Boolean));
  return candidates.filter(candidate=>![candidate.title,...(candidate.aliases??[])].some(title=>known.has(titleKey(title))));
}

export function selectRecommendations(preferred, reserve, readTitles) {
  const available=item=>!readTitles.has(titleKey(item.title));
  const preferredKeys=new Set(preferred.filter(available).map(item=>titleKey(item.title)));
  const enqueued=new Set();
  return preferred.flatMap((original,slot)=>{
    const key=titleKey(original.title);
    if(available(original)&&!enqueued.has(key)){
      enqueued.add(key);
      return [{...original,slot}];
    }
    const alternatives=reserve.filter(candidate=>{
      const candidateKey=titleKey(candidate.title);
      return available(candidate)&&!preferredKeys.has(candidateKey)&&!enqueued.has(candidateKey);
    });
    const next=alternatives.find(candidate=>candidate.category===original.category)??alternatives[0];
    if(!next)return [];
    enqueued.add(titleKey(next.title));
    return [{...next,slot,direction:original.direction,reason:next.description}];
  });
}

export function normalizeCategory(value) {
  const raw=String(value??'').trim();
  if (!raw) return '未分类';
  const primary=raw.split(/[-／/]/)[0];
  if (/心理/.test(primary)) return '心理学';
  if (/文学|小说/.test(primary)) return '文学小说';
  if (/科技|科学|计算机|技术/.test(primary)) return '科学技术';
  if (/经济|理财|管理|商业/.test(primary)) return '商业经济';
  if (/历史|哲学|传记|社会/.test(primary)) return '人文历史';
  return primary;
}

export function summarize(data, period = '') {
  const books = new Map(data.books.map(book => [book.id, book]));
  const matches = (date) => typeof date === 'string' && date.startsWith(period);
  const events = data.sessions.filter(session => matches(session.date) && books.has(session.id));
  const notes = data.notes.filter(note => matches(note.date) && books.has(note.id));
  const active = [...new Set(events.map(event => event.id))].map(id => books.get(id));
  const daily = Object.fromEntries(Object.entries(data.daily).filter(([date]) => matches(date)));
  const official = data.aggregates[period];
  const index=data.completedByPeriod??{};
  const indexed=period?Array.isArray(index[period]):data.years.every(year=>Array.isArray(index[year]));
  const completed=indexed||data.source==='demo'?completedForWall(data,period):null;
  const categories = new Map();
  for (const book of active) {
    const category = bookCategory(book);
    const row = categories.get(category) ?? { name: category, books: [], time: 0, notes: 0 };
    row.books.push(book);
    categories.set(category, row);
  }
  for (const event of events) categories.get(bookCategory(books.get(event.id))).time += event.seconds;
  for (const note of notes) {
    const row = categories.get(bookCategory(books.get(note.id)));
    if (row) row.notes++;
  }
  return {
    active, notes, daily, events, categories: [...categories.values()],
    counts: {
      books: official?.books ?? (data.source === 'demo' ? active.length : null),
      time: official?.time ?? (Object.keys(daily).length ? sum(Object.values(daily)) : null),
      days: official?.days ?? (Object.keys(daily).length ? Object.values(daily).filter(value => value >= 60).length : null),
      finished: completed ? completed.books.length+completed.missing : null,
      highlights: data.coverage.notesComplete || data.coverage.noteBooksLoaded > 0 ? notes.filter(n => n.kind === 'highlight').length : null,
      notes: data.coverage.notesComplete || data.coverage.noteBooksLoaded > 0 ? notes.filter(n => n.kind === 'reflection').length : null,
    }
  };
}

export function buildEvidence(data) {
  const publicData = {...data, books:data.books.filter(b => !b.private)};
  const stats = summarize(publicData);
  const known = new Set(stats.active.map(b => b.id));
  const themes = sortCategories(stats.categories.map(row => ({name:row.name, value:row.time, bookIds:row.books.map(b => b.id)})));
  const times = Object.entries(stats.daily);
  const weekday = times.filter(([d,s]) => s >= 60 && ![0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())).length;
  const weekend = times.filter(([d,s]) => s >= 60 && [0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())).length;
  return {
    source:data.source, years:data.years, coverage:{...data.coverage, excludedPrivate:true},
    observedDays:{weekday,weekend}, themes,
    books:stats.active.map(b => ({id:b.id,title:b.title,author:b.author,category:bookCategory(b),seconds:sum(stats.events.filter(e=>e.id===b.id).map(e=>e.seconds)), notes:stats.notes.filter(n=>n.id===b.id).length})),
    sourceBookIds:[...known],
  };
}
