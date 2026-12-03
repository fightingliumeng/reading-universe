import { buildEvidence, excludeKnownBooks, shelfState, sortCategories, summarize } from './analytics.mjs';
import { timeReading } from './time-reading.mjs';

const catalog = [
  ['literature-1','我与地坛','史铁生','文学小说','从日常经验出发，读身体、时间与家庭记忆。'],
  ['literature-2','额尔古纳河右岸','迟子建','文学小说','把自然书写延伸到地理、族群迁徙和生活方式。'],
  ['literature-3','山茶文具店','小川糸','文学小说','从书信和小店的日常切入，观察人与人的连接。'],
  ['history-1','乡土中国','费孝通','人文历史','从关系、流动和规则理解中国基层社会。'],
  ['history-2','万历十五年','黄仁宇','人文历史','用一年的小事件理解制度对个人选择的限制。'],
  ['history-3','叫魂','孔飞力','人文历史','从一次谣言事件观察制度、社会心理与信息传播。'],
  ['psychology-1','思考，快与慢','丹尼尔·卡尼曼','心理学','了解判断偏差如何影响决策，用小实验回看自己的直觉。'],
  ['psychology-2','也许你该找个人聊聊','洛莉·戈特利布','心理学','把抽象的心理概念放回咨询过程与人物生活。'],
  ['psychology-3','影响力','罗伯特·西奥迪尼','心理学','从互惠、社会认同等机制理解选择和说服。'],
  ['science-1','系统之美','德内拉·梅多斯','科学技术','用存量、反馈和杠杆点拆解复杂系统。'],
  ['science-2','第五项修炼','彼得·圣吉','科学技术','把系统思考用于组织学习和团队问题。'],
  ['science-3','时间简史','史蒂芬·霍金','科学技术','从概念史入门，理解空间、时间和宇宙尺度。'],
  ['business-1','置身事内','兰小欢','商业经济','从土地、财政和投资读懂地方政府的经济行为。'],
  ['business-2','毫无意义的工作','大卫·格雷伯','商业经济','从个体工作经验进入组织和劳动制度的问题。'],
  ['business-3','穷查理宝典','查理·芒格','商业经济','比较不同学科的思考模型如何参与实际判断。'],
  ['growth-1','掌控习惯','詹姆斯·克利尔','个人成长','把长期目标拆到习惯线索、环境和小动作。',['原子习惯','原子習慣']],
  ['growth-2','有限与无限的游戏','詹姆斯·卡斯','个人成长','从游戏目标的差别出发，重新看长期选择。'],
  ['growth-3','深度工作','卡尔·纽波特','个人成长','围绕注意力和训练安排，试验适合自己的专注节奏。'],
  ['history-4','看不见的女性','卡罗琳·克里亚多·佩雷斯','人文历史','从数据设计切入，观察普通经验在统计中如何被忽略。'],
  ['literature-4','献给阿尔吉侬的花束','丹尼尔·凯斯','文学小说','借虚构人物的经历重看认知、教育与社会对人的评价。'],
  ['psychology-4','亲密关系','罗兰·米勒','心理学','用实证研究理解关系中的期待、互动和冲突。'],
  ['business-4','金钱心理学','摩根·豪泽尔','商业经济','从真实案例理解金钱决策中的风险、运气与习惯。'],
  ['science-4','枪炮、病菌与钢铁','贾雷德·戴蒙德','科学技术','把地理、生态和技术放在同一尺度比较。'],
  ['growth-4','终身成长','卡罗尔·德韦克','个人成长','从对失败的解释入手。挑一次最近做砸的事，试着把评价改写成下次可练的动作。'],
  ['growth-5','认知觉醒','周岭','个人成长','以学习和行动为切口，挑一个总是拖延的任务，记录开始前最具体的阻碍。'],
  ['growth-6','搞定','戴维·艾伦','个人成长','适合把阅读时冒出的想法整理成行动。试着把一项悬而未决的想法写成下一步。'],
  ['growth-7','刻意练习','安德斯·艾利克森、罗伯特·普尔','个人成长','选一个你正在练的技能，认识反馈、练习难度和重复之间的关系。'],
  ['literature-5','克拉拉与太阳','石黑一雄','文学小说','跟着有限的叙事视角读一遍，观察人物的处境和读者掌握的信息怎样影响判断。'],
  ['literature-6','海边的卡夫卡','村上春树','文学小说','用两条并行叙事线练习比较人物的选择，留意它们在哪些地方开始相互解释。'],
  ['literature-7','局外人','阿尔贝·加缪','文学小说','适合短篇幅对读。特别留意旁人如何解读叙事者的举动，以及这种解读怎样改变他的处境。'],
  ['history-5','娱乐至死','尼尔·波兹曼','人文历史','从媒介形式切入。挑一条当天新闻，对比它在长文和短视频中的表达方式。'],
  ['history-6','想象的共同体','本尼迪克特·安德森','人文历史','关注印刷、语言和身份之间的关系，适合作为新闻与历史的跨主题阅读。'],
  ['history-7','江城','彼得·海斯勒','人文历史','从驻地观察理解一座城。在读具体人物时，试着把个人选择放回当时的工作和社会环境。'],
  ['business-5','贫穷的本质','阿比吉特·班纳吉、埃丝特·迪弗洛','商业经济','从看得见的个人选择出发，用实验研究检查自己对处境的直觉。'],
  ['business-6','经济学的思维方式','保罗·海恩等','商业经济','用机会成本、激励和交换读一条生活新闻。看选择发生变化前，哪个条件先变了。'],
  ['psychology-5','噪声','丹尼尔·卡尼曼等','心理学','排开判断偏差之后，再看同一个人为什么在不同时间对同一问题给出不同判断。'],
  ['psychology-6','自控力','凯利·麦格尼格尔','心理学','挑一个希望改变的行为，配合章节里的练习观察触发情境、疲劳和短期奖励。'],
  ['science-5','事实','汉斯·罗斯林等','科学技术','把关于世界趋势的直觉拿去对照数据。从书里挑一道题，比较预估值和实际值。'],
];

export function recommendationsCatalog(evidence) {
  return excludeKnownBooks(fullCatalog,evidence.books);
}

const fullCatalog=catalog.map(([id,title,author,category,description,aliases])=>({id,title,author,category,description,aliases}));

export function evidenceForAgent(data, noteEvidence=false) {
  const evidence=buildEvidence(data);
  const all=summarize(data);
  const candidates=recommendationsCatalog(data);
  const ordered=[...evidence.books].sort((a,b)=>b.seconds-a.seconds);
  const themes=sortCategories(all.categories.map(row=>({...row,value:row.time}))).map(row=>{
    const ids=new Set(row.books.map(book=>book.id));
    const days=new Set(all.events.filter(event=>ids.has(event.id)).map(event=>event.date));
    return {
      id:'theme:'+row.name,name:row.name,seconds:row.value,bookCount:row.books.length,noteCount:row.notes,
      finishedBooks:row.books.filter(book=>shelfState(book)==='finished').length,
      activeDays:days.size,activeMonths:new Set([...days].map(date=>date.slice(0,7))).size,
    };
  });
  const projection={...evidence, themes, books:ordered.slice(0,30), candidates};
  if(noteEvidence){
    const publicBooks=new Set(ordered.slice(0,15).map(b=>b.id));
    projection.noteSamples=data.notes.filter(n=>publicBooks.has(n.id)).slice(0,24).map(n=>({bookId:n.id,kind:n.kind,text:n.text.slice(0,240)}));
    projection.timeStorySamples=timeStorySamples(data);
  }
  return projection;
}

function timeStorySamples(data) {
  return timeReading(data,'',false).flatMap(slot=>slot.batches.slice(0,2).flatMap(batch=>batch.map(({key,title,category,date,time,kind,excerpt})=>
    ({key,title,category,date,time,kind,excerpt}))));
}

const directions = ['兴趣延伸','知识深化','知识拓展'];
const fields = ['兴趣领域','知识结构','阅读习惯','思考偏好','知识拓展方向'];
const semanticCategories = new Set(['商业经济','文学小说','心理学','科学技术','人文历史','个人成长','期刊杂志','其他']);
const subject = theme=>!['未分类','导入书籍','公众号'].includes(theme.name);
const dominant = (evidence) => evidence.themes.find(subject);
const normalized = s => String(s??'').trim();

export function recommendationReserve(data) {
  const { candidates,themes }=evidenceForAgent(data);
  const affinity=new Map(themes.map((theme,index)=>[theme.name,themes.length-index]));
  return candidates.sort((a,b)=>(affinity.get(b.category)??0)-(affinity.get(a.category)??0));
}

export function derivedProfile(data) {
  const evidence=buildEvidence(data);
  const all=evidenceForAgent(data);
  const top=dominant(all);
  if (!top) return {source:'insufficient',title:'阅读记录还在积累',sections:[],recommendations:[]};
  const titles=id=>evidence.books.find(b=>b.id===id)?.title;
  const evidenceTitles=(evidence.themes.find(t=>t.name===top.name)?.bookIds??[]).slice(0,3).map(id=>'《'+titles(id)+'》').join('、');
  const second=all.themes.find(t=>t.name!==top.name && subject(t));
  const candidates=all.candidates;
  const near=candidates.filter(b=>b.category===top.name);
  const far=candidates.filter(b=>b.category!==top.name);
  const extension=near[0]??far.find(b=>b.category===second?.name)??far[0];
  const deepening=near[1]??far.find(b=>b.category===second?.name&&b.id!==extension?.id)??far.find(b=>b.id!==extension?.id);
  const expansion=far.filter(b=>b.id!==extension?.id&&b.id!==deepening?.id);
  const selection=[
    [extension,0],[deepening,1],[expansion.find(b=>b.category===(second?.name==='人文历史'?'科学技术':'人文历史'))??expansion[0],2],
    [near[2],0],[near[3],1],
  ].filter(([candidate])=>candidate);
  return {
    source:data.source==='demo'?'demo':'derived',
    title:data.source==='demo'?'故事观察家':'围绕'+top.name+'展开的阅读轨迹',
    sections:[
      {label:'兴趣领域',text:top.name+'是你反复回到的方向，在 '+top.activeMonths+' 个月里读了 '+top.bookCount+' 本。'+(evidenceTitles?'可以从'+evidenceTitles+'看出你在同一领域会切换着读。':'')},
      {label:'知识结构',text:second?'除'+top.name+'外，也在阅读'+second.name+'。这两个领域可以安排一次主题对读。':'已核对的书目较集中，可以从相邻领域扩展。'},
      {label:'阅读习惯',text:'记录中有 '+evidence.observedDays.weekday+' 个工作日、'+evidence.observedDays.weekend+' 个周末日达到有效阅读时长。'},
      {label:'思考偏好',text:data.source==='demo'?'示例读者在不同学科读物里反复记下「先弄清背景与因果」的观察。':'看已读书目能发现主题重叠。更细的思考偏好留待结合笔记样本判断。'},
      {label:'知识拓展方向',text:'下一轮可以围绕一个喜欢的主题，配一本不同学科的书，读完后比较两者的问题意识。'},
    ],
    mbti:data.source==='demo'?'INFP':null,
    recommendations:selection.map(([candidate,i])=>({...candidate,direction:directions[i],reason:(candidate.category===top.name?'沿着'+top.name+'的阅读兴趣。':'用'+candidate.category+'的视角做一次对读。')+candidate.description})),
    bookSummaries:[],
  };
}

export function validatedProfile(input, data) {
  if (!input || typeof input !== 'object') throw new Error('画像必须是一个 JSON 对象');
  const evidence=evidenceForAgent(data);
  const byBook=new Map(evidence.books.map(b=>[b.id,b.title]));
  const byEvidence=new Map([...byBook,...evidence.themes.map(t=>[t.id,t.name+'阅读记录'])]);
  // An older profile can refer to a book that entered the reader's shelf after it was written.
  const candidates=new Map(fullCatalog.map(b=>[b.id,b]));
  function refs(values) {
    const ids=Array.isArray(values)?[...new Set(values)]:[];
    if (!ids.length || ids.some(id=>!byEvidence.has(id))) throw new Error('画像使用了缺失或私密的数据依据');
  }
  function text(value,max) {
    const result=normalized(value);
    if (!result || result.length>max) throw new Error('画像文本缺失或超出长度限制');
    return result;
  }
  const sections=(input.sections??[]).map(section=>{
    if (!fields.includes(section.label)) throw new Error('画像维度无效');
    refs(section.evidenceIds);
    return {label:section.label,text:text(section.text,300)};
  });
  if (new Set(sections.map(s=>s.label)).size!==fields.length || sections.length!==fields.length) throw new Error('画像需要五个维度');
  const seen=new Set();
  const recommendations=(input.recommendations??[]).map(row=>{
    const candidate=candidates.get(row.candidateId);
    if (!candidate || seen.has(candidate.id) || !directions.includes(row.direction)) throw new Error('推荐候选或方向无效');
    seen.add(candidate.id);
    refs(row.evidenceIds);
    return {...candidate,direction:row.direction,reason:text(row.reason,240)};
  });
  if (recommendations.length<3 || recommendations.length>6 || new Set(recommendations.map(r=>r.direction)).size!==3) throw new Error('需要三个方向且共 3–6 本推荐');
  const bookSummaries=(input.bookSummaries??[]).slice(0,15).map(row=>{
    if(!byBook.has(row.bookId) || !data.notes.some(n=>n.id===row.bookId)) throw new Error('单本摘要缺少可核实笔记');
    return {id:row.bookId,text:text(row.text,260)};
  });
  const allowed = new Set(evidence.books.filter(b=>b.category==='未分类').map(b=>b.id));
  const classifications = (input.classifications??[]).slice(0,30).map(row=>{
    if (!allowed.has(row.bookId) || !semanticCategories.has(row.category)) throw new Error('分类只能使用获准书目与标准类别');
    return {id:row.bookId,category:row.category};
  });
  const mbti=input.mbti&&/^[EI][NS][TF][JP]$/.test(input.mbti)?input.mbti:null;
  const timeStoryComments=[];
  if(input.timeStoryComments!==undefined){
    if(!Array.isArray(input.timeStoryComments)||input.timeStoryComments.length>20)throw new Error('时段片段解读须为最多 20 条的数组');
    const available=new Set(timeStorySamples(data).map(story=>story.key));
    for(const entry of input.timeStoryComments){
      if(!entry||!available.delete(entry.key))throw new Error('时段片段解读缺少有效的非私密笔记依据');
      timeStoryComments.push({key:entry.key,text:text(entry.text,150)});
    }
  }
  return {source:'agent',title:text(input.title,60),sections,mbti,recommendations,bookSummaries,classifications,timeStoryComments};
}
