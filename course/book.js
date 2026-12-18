(() => {
'use strict'
const $ = id => document.getElementById(id)
const app = $('app'), modal = $('dialog')
const total = 21, store = 'bfx.course.v1'
const pad = n => String(n).padStart(2, '0')
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[x]))
const paragraphs = a => a.map(x => '<p>'+esc(x)+'</p>').join('')
let book = { entries:{}, current:0 }, doc, entry
let volatile = false, opening = false
let activePage = false
function position(){
  if(!activePage || !entry) return
  entry.y = Math.round(window.scrollY)
  entry.expanded = [...app.querySelectorAll('details')].map(e=>e.open)
  save()
}
window.addEventListener('pagehide',position)
document.addEventListener('visibilitychange',()=>{ if (document.hidden)position() })
function warn() {
  volatile = true
  $('notice').textContent = 'Хранилище браузера недоступно. Скопируй ответы до закрытия страницы.'
}
try {
  const saved = localStorage.getItem(store)
  if (saved) {
    const data = JSON.parse(saved)
    if (!data.entries || !Number.isInteger(data.current)) throw Error()
    book = data
  }
} catch { warn() }
function save() {
  if (!volatile) {
    try { localStorage.setItem(store,JSON.stringify(book)) } catch { warn() }
  }
  if ($('saved')) $('saved').textContent = volatile ? 'Только до закрытия страницы' : 'Сохранено в этом браузере'
}
function mount(html) {
  app.innerHTML = html
  $('shelf').hidden = !book.current
  window.scrollTo(0,0)
  const title = app.querySelector('h1')
  if (title) { title.tabIndex = -1; title.focus({preventScroll:true}) }
}
function popup(heading, content) {
  $('modal').innerHTML = '<h2 id="modal-heading">'+esc(heading)+'</h2>'+content
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
$('close').onclick = () => modal.close()
$('home').onclick = () => home()
$('help').onclick = () => popup('Как учиться', `
  <p>Открой личный ключ из чата BB и вставь его в поле урока. Ключи выдаются по одному. Сохрани их у себя.</p>
  <p>В чтении шесть коротких частей. На каждую отведи около пяти минут, включая вопрос и разбор. Между частями можно прерываться. На практику оставь ещё полчаса.</p>
  <p>В конце скопируй домашнюю работу в тот же чат BB. После разбора получишь следующий ключ. Идеальный ответ не нужен.</p>
  <p>Место чтения, ключи и черновики сохраняются в этом браузере на устройстве. Сервер не получает ответы. Пользуйся личным устройством. При очистке данных сайта локальная история пропадёт.</p>
  <p>Если сменил устройство, воспользуйся ключом нужного урока через «Мои уроки» или на стартовой странице.</p>`)
function steps(count,index) {
  return '<div class="steps" aria-hidden="true">'+Array.from({length:count},(_,i)=>'<span class="'+(i<index?'past':i===index?'active':'')+'"></span>').join('')+'</div>'
}
function gate(label) {
  return `<form id="unlock" class="entry" autocomplete="off">
    <label for="key">${esc(label)}</label>
    <div class="row"><input id="key" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="unlock-error" placeholder="Ключ из BB" required maxlength="64">
    <button class="primary" type="submit">Открыть <span aria-hidden="true">→</span></button></div>
    <p class="error" role="alert" id="unlock-error"></p></form>`
}
function shelf() {
  const list=Object.keys(book.entries).sort((a,b)=>a-b).map(k=>
    '<button class="lesson" data-open="'+Number(k)+'">'+pad(k)+' · '+esc(book.entries[k].title)+'</button>').join('')
  popup('Мои уроки',list+gate('Открыть по ключу'))
  $('modal').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>open(Number(b.dataset.open)))
  connectGate()
}
$('shelf').onclick = shelf
modal.addEventListener('close',()=>{ if (!modal.open) $('modal').replaceChildren() })
function home() {
  position()
  activePage=false
  const n=book.current, last=book.entries[n]
  mount(`<section class="landing"><div>
    <p class="kicker">${last?'Урок '+pad(n)+' из 21':'Индивидуальный курс'}</p>
    <h1>${last?esc(last.title):'Как построить <br>бизнес на<br> <em>BrickFox.ru</em>'}</h1>
    <p class="intro">${last?'Твоё место сохранено. Возвращайся к занятию, когда удобно.':'21 урок с нуля. В каждом полчаса чтения и полчаса практики на своём проекте.'}</p>
    </div><img class="art" src="assembly.svg" alt="" width="540" height="500">
    ${last?'<div class="entry"><button class="primary" id="resume">Продолжить →</button><button id="other">Другой ключ</button></div>':gate('Ключ урока')}</section>
    <div class="foot"><span>Твой путь</span>${steps(total,n? n-1:0)}<span>Открыто ${Object.keys(book.entries).length} из 21</span></div>`)
  if(last){ $('resume').onclick=()=>open(n); $('other').onclick=shelf } else connectGate()
}
function connectGate() {
  const form=$('unlock')
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const value=form.querySelector('input').value.trim()
    const match=/^(0[1-9]|1\d|2[01])-([A-Za-z0-9_-]{22})$/.exec(value)
    if(!match){form.querySelector('p').textContent='Нужен ключ целиком, вместе с номером урока.';return}
    const button=form.querySelector('button')
    button.disabled=true
    try { await open(+match[1],match[2],form.querySelector('p')) }
    finally {button.disabled=false}
  }
}
async function open(n,raw=book.entries[n]?.key,error) {
  if(opening)return
  opening=true
  let reason='Проверь соединение и попробуй снова. Урок пока не загружен.'
  try {
    if(!crypto.subtle){reason='Для открытия нужен современный браузер и адрес HTTPS.';throw Error()}
    const resp=await fetch('./data/'+pad(n)+'.bin',{cache:'no-store',credentials:'omit'})
    if(!resp.ok)throw Error()
    const buf=new Uint8Array(await resp.arrayBuffer())
    reason='Ключ не подошёл. Сверь номер и все символы с сообщением в BB.'
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(raw.replace(/-/g,'+').replace(/_/g,'/')+'=='),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt'])
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:new TextEncoder().encode('bf:1:'+pad(n))},key,buf.slice(12))
    const loaded=JSON.parse(new TextDecoder().decode(plain))
    if(loaded.id!==n)throw Error()
    position()
    doc=loaded
    entry=book.entries[n]??={pos:0,answers:{},notes:{}}
    entry.title=doc.title
    entry.key=raw
    book.current=n
    save()
    if(modal.open) {modal.close();$('modal').replaceChildren()}
    read(true)
  } catch {
    if(error)error.textContent=reason
    else popup('Не удалось открыть', '<p>'+esc(reason)+'</p>')
  } finally {opening=false}
}
const advance=text=>'<button class="primary" id="forward">'+text+' →</button>'
function nav(prev,next) {
  return '<div class="controls"><button id="prev">← '+prev+'</button>'+ (next?advance(next):'')+'</div>'
}
function field(key,title,value,rows=3) {
  return '<label for="'+key+'">'+esc(title)+'</label><textarea rows="'+rows+'" id="'+key+'" maxlength="6000">'+esc(value)+'</textarea>'
}
function journal() {
  const prior=Object.keys(book.entries).map(Number).filter(n=>n<doc.id).sort((a,b)=>b-a)
  const priorHtml=prior.map(n=>{
    const old=book.entries[n]
    if(!Object.values(old.answers).some(Boolean)) return ''
    return '<details><summary>'+pad(n)+' · '+esc(old.title)+'</summary>'+Object.entries(old.answers).map(([k,a])=>'<p><b>'+esc(old.labels?.[k]||('Шаг '+(+k+1)))+'</b></p><p class="journal">'+esc(a)+'</p>').join('')+'</details>'
  }).join('')
  popup('Тетрадь', '<p>Здесь можно считать, спорить с автором и делать пометки. Эти записи остаются у тебя.</p><div class="mission">'+field('scratch','Личные записи к уроку '+pad(doc.id),entry.scratch,5)+'</div><p class="small" id="saved">Не входят в ответ для BB</p>'+(priorHtml?'<h3 class="mission">Прошлые решения</h3>'+priorHtml:''))
  $('scratch').oninput=e=>{entry.scratch=e.target.value;save()}
}
function read(restore=false) {
  const pos=entry.pos, i=Math.floor(pos/2), page=doc.pages[i], end=pos===17
  const head=`<article class="article"><div class="meta"><span>Урок ${pad(doc.id)} / 21</span><div class="actions"><button class="plain" id="journal">Тетрадь</button><button class="plain" id="bookmark">Отложить</button></div></div>
    ${steps(18,pos)}
    <p class="small">${pos<12?'Чтение · Блок '+(i+1)+' из 6 · '+(pos%2?'Вопрос и разбор':'≈ 5 минут'):pos===12?'Самопроверка':end?'Твоя работа':'Практика · Шаг '+(pos-12)+' из 4 · '+[5,10,10,5][pos-13]+' мин'}</p>`
  entry.labels=doc.work.map(w=>w[0])
  let html
  if(page) {
    html=`<h1>${esc(pos%2?page.h:i===0?doc.title:page.title)}</h1>
      ${pos===0?'<p class="intro">'+esc(doc.sub)+'</p><h3 class="mission">'+esc(page.title)+'</h3>':''}
      <div class="prose">${paragraphs(pos%2?page.extra:page.body)}</div>
      ${pos%2?'<section class="panel">'+field('note',page.q,entry.notes[i],2)+'<details id="reveal"><summary>Показать разбор</summary><p>'+esc(page.a)+'</p></details></section>':''}
      ${pos===11?'<details><summary>Источники и дата проверки</summary><p>Декабрь 2026 года. Примеры BrickFox учебные, суммы и поведение участников смоделированы. Внешние материалы открываются в новой вкладке.</p>'+doc.sources.map(([label,url])=>'<p><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a></p>').join('')+'</details>':''}
      ${nav(pos?'Назад':'На главную',pos===11?'Проверить себя':pos%2?'Дальше':'Читать дальше')}`
  } else if(pos===12) {
    const [question,options]=doc.quiz
    html='<h1>Проверь свою догадку</h1><p>'+esc(question)+'</p><div class="mission">'+options.map((o,j)=>'<label class="choice"><input type="radio" name="check" value="'+j+'" '+(entry.choice===j?'checked':'')+'>'+esc(o)+'</label>').join('')+'</div><p class="feedback" aria-live="polite" id="result"></p>'+nav('Назад','К заданию')
  } else if(!end) {
    const [title,prompt]=doc.work[pos-13]
    html='<h1>'+esc(title)+'</h1><div class="prose"><p>'+esc(prompt)+'</p></div><div class="mission">'+field('answer','Твоё решение',entry.answers[pos-13],6)+'</div><p class="small" id="saved">Черновик останется в этом браузере</p><p class="error" id="empty" role="alert"></p><details><summary>Критерий проверки</summary><p>'+esc(doc.feedback)+'</p></details>'+predictions()+notebook()+nav('Назад',pos===16?'Собрать ответ':'Дальше')
  } else {
    html=`<h1>Время разбора</h1><p>Скопируй ответ в чат BB с наставником. ${doc.id<total?'После разбора получишь ключ следующего урока.':'Обсудите результат курса и свой план на месяц.'}</p>
      <section class="panel"><h3>Перед отправкой</h3><p>${esc(doc.feedback)}</p>
      <textarea id="transfer" aria-label="Ответ для наставника" readonly>${esc(report())}</textarea>
      <div class="row"><button id="copy" class="primary">Скопировать ответ</button><button id="export" class="secondary">Сохранить себе</button><span class="small" id="copied" role="status"></span></div></section>
      ${doc.id<total?gate('Ключ урока '+pad(doc.id+1)):''}
      ${nav('К ответам','')}`
  }
  mount(head+html+'</article>')
  activePage=true
  if(restore) {
    app.querySelectorAll('details').forEach((el,k)=>el.open=!!entry.expanded?.[k])
    window.scrollTo(0,entry.y||0)
  }
  $('journal').onclick=journal
  $('bookmark').onclick=home
  $('prev').onclick=()=>pos?goto(pos-1):home()
  if($('note'))$('note').oninput=e=>{entry.notes[i]=e.target.value;save()}
  if(pos===12){
    const show=()=>{
      const right=entry.choice===doc.quiz[2]
      $('result').textContent=entry.choice===undefined?'Выбери вариант ответа.':right?'Верно. '+doc.quiz[3]:'Посмотри ещё раз. '+doc.quiz[3]
      $('forward').disabled=entry.choice===undefined
    }
    app.querySelectorAll('input[name=check]').forEach(r=>r.onchange=()=>{entry.choice=Number(r.value);save();show()})
    show()
  }
  if($('answer'))$('answer').oninput=e=>{entry.answers[pos-13]=e.target.value;$('empty').textContent='';save()}
  if($('forward'))$('forward').onclick=()=>{
    if($('answer')&&!$('answer').value.trim()){$('empty').textContent='Запиши хотя бы первую мысль. Её можно будет изменить.';$('answer').focus();return}
    if(pos>=13&&pos<=16){
      entry.first ??= {}
      entry.first[pos-13] ??= entry.answers[pos-13]
    }
    goto(pos+1)
  }
  if(end){
    if(doc.id<total)connectGate()
    $('export').onclick=()=>{
      const note=doc.title+'\n\n'+doc.work.map(([q],i)=>q+'\n'+entry.answers[i]).join('\n\n')+'\n'
      const url=URL.createObjectURL(new Blob(['\uFEFF'+note],{type:'text/plain;charset=utf-8'}))
      const link=document.createElement('a')
      link.href=url
      link.download='BrickFox-'+pad(doc.id)+'.txt'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(url),1500)
    }
    $('copy').onclick=async()=>{
      try{await navigator.clipboard.writeText($('transfer').value);$('copied').textContent='Скопировано. Вставь в BB.'}
      catch{$('transfer').focus();$('transfer').select();$('copied').textContent='Скопируй выделенный текст.'}
    }
  }
}
function predictions(){
  const initial=Object.entries(entry.first||{}).map(([k,v])=>'<p><b>'+esc(doc.work[k][0])+'</b></p><p class="journal">'+esc(v)+'</p>').join('')
  return initial?'<details><summary>Первая версия решений</summary>'+initial+'<p class="small">Для сравнения. В ответ для BB входят только текущие решения.</p></details>':''
}
function notebook(){
  const notes=doc.pages.map((p,j)=>entry.notes[j]?'<p><b>'+esc(p.q)+'</b><br>'+esc(entry.notes[j])+'</p>':'').join('')
  return '<details><summary>Материалы и заметки</summary>'+notes+doc.pages.map(p=>'<details><summary>'+esc(p.title)+'</summary>'+paragraphs([...p.body,...p.extra,p.q,p.a])+'</details>').join('')+doc.work.map(([q],i)=>entry.answers[i]?'<p><b>'+esc(q)+'</b></p><p class="journal">'+esc(entry.answers[i])+'</p>':'').join('')+'</details>'
}
function report(){
  return ['BrickFox · Домашняя работа '+pad(doc.id)+' из 21',doc.title,...doc.work.map(([q],i)=>q+'\n'+entry.answers[i]),'Разбери мою попытку по материалам урока '+pad(doc.id)+' в этом треде.'].join('\n\n')
}
function goto(pos){entry.pos=pos;entry.y=0;entry.expanded=[];save();read()}
home()
})()
