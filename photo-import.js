/* Maya screenshot import. Local OCR with mandatory manual review. */
(()=>{'use strict';
const el=id=>document.getElementById(id);
const safeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BUILDINGS=[
 {id:'옥',name:'옥 채석장',aliases:['옥채석장','옥광산','옥채굴장'],production:'옥',group:'resources'},
 {id:'흑요석',name:'흑요석 채석장',aliases:['흑요석채석장','흑요석광산','흑요석채굴장'],production:'흑요석',group:'resources'},
 {id:'깃털',name:'새장',aliases:['새장','새사육장','깃털사육장'],production:'깃털',group:'resources'},
 {id:'마스크',name:'마스크 작업장',aliases:['마스크작업장','마스크공방','마스크조각가'],production:'마스크',group:'products'},
 {id:'달력돌',name:'달력돌 작업장',aliases:['달력돌작업장','달력석작업장','달력돌공방','연대기편자'],production:'달력돌',group:'products'},
 {id:'단검',name:'단검 작업장',aliases:['단검작업장','단검공방','의식조각사'],production:'단검',group:'products'},
 {id:'머리장식',name:'머리장식 작업장',aliases:['머리장식작업장','머리장식공방','행사복장'],production:'머리장식',group:'products'}
];
const STOCKS=['옥','흑요석','깃털','마스크','달력돌','단검','머리장식']
 .map(name=>({name,target:name,group:resourceOrder.includes(name)?'resources':'products'}));
let worker=null,busy=false,findings=[];
const STOCK_ALIASES={'조상마스크':'마스크','의식단검':'단검','옥원석':'옥'};
const clean=s=>String(s).replace(/\s|[·:：]/g,'');
function status(s,bad=false){el('photoStatus').textContent=s;el('photoStatus').classList.toggle('bad',bad);}
async function engine(){
 if(worker)return worker;
 if(!window.Tesseract)await new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const fail=()=>{clearTimeout(timer);script.remove();reject(new Error('인식 엔진을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'));};
  const timer=setTimeout(fail,20000);
  script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  script.onload=()=>{clearTimeout(timer);resolve();};
  script.onerror=fail;
  document.head.append(script);
 });
 let timer,expired=false;
 try{
  worker=await new Promise((resolve,reject)=>{
   const fail=()=>{expired=true;reject(new Error('인식 엔진을 시작하지 못했습니다. 잠시 후 다시 분석해 주세요.'));};
   timer=setTimeout(fail,45000);
   window.Tesseract.createWorker('kor+eng',1,{errorHandler:fail}).then(w=>{
    if(expired)void w.terminate();else resolve(w);
   },fail);
  });
  return worker;
 }finally{clearTimeout(timer);}
}
function contrastImage(canvas){
 const copy=document.createElement('canvas');
 copy.width=canvas.width;copy.height=canvas.height;
 const ctx=copy.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(canvas,0,0);
 const pixels=ctx.getImageData(0,0,copy.width,copy.height);
 for(let i=0;i<pixels.data.length;i+=4){
  const gray=.299*pixels.data[i]+.587*pixels.data[i+1]+.114*pixels.data[i+2];
  const value=Math.max(0,Math.min(255,(gray-128)*1.75+128));
  pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
 }
 ctx.putImageData(pixels,0,0);
 return copy;
}
function quantity(s){if(String(s).trim()==='')return null;const n=parseStock(String(s).replace(/[Oo]/g,'0'));return n!==null&&Number.isSafeInteger(n)&&Math.abs(n)<=1e12?n:null;}
function editDistance(a,b){
 const prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){
  let left=i,diag=i-1;
  for(let j=1;j<=b.length;j++){
   const above=prev[j];
   prev[j]=Math.min(above+1,left+1,diag+(a[i-1]===b[j-1]?0:1));
   diag=above;left=prev[j];
  }
  prev[0]=i;
 }
 return prev[b.length];
}
function matchBuilding(s){
 const text=clean(s).replace(/[^가-힣a-zA-Z0-9]/g,'');
 if(!text)return null;
 const exact=BUILDINGS.filter(b=>b.aliases.some(a=>text.includes(clean(a))));
 exact.sort((a,b)=>Math.max(...b.aliases.map(x=>x.length))-Math.max(...a.aliases.map(x=>x.length)));
 if(exact.length)return exact[0];
 // Recover a Korean building name even when OCR misses one or two syllables.
 const scores=[];
 for(const building of BUILDINGS)for(const raw of building.aliases){
  const alias=clean(raw);
  if(alias.length<4)continue;
  const tolerance=alias.length>=7?2:1;
  for(let size=Math.max(2,alias.length-tolerance);size<=Math.min(text.length,alias.length+tolerance);size++){
   for(let p=0;p+size<=text.length;p++){
    const distance=editDistance(alias,text.slice(p,p+size));
    if(distance<=tolerance)scores.push({building,distance,aliasLength:alias.length});
   }
  }
 }
 scores.sort((a,b)=>a.distance-b.distance||b.aliasLength-a.aliasLength);
 if(!scores.length)return null;
 return scores.some(x=>x.building.id!==scores[0].building.id&&x.distance===scores[0].distance)?null:scores[0].building;
}
function entry(id,label,value,extra={}){return {id,label,value,...extra};}
function stockNumber(text){
 const match=String(text).trim().match(/^[·:：]?\s*([0-9Oo][0-9Oo,]*(?:\.[0-9Oo]+)?\s*[KM]?)$/i);
 return match?quantity(match[1]):null;
}
// Inventory quantities are exact integers. OCR sometimes turns a comma into a
// period or a space; accept only complete three-digit groups, never decimals.
function productStockNumber(text){
 const raw=String(text).trim().replace(/[Oo]/g,'0').replace(/[\u00a0\u202f]/g,' ').replace(/ +/g,' ');
 if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:[, .]\d{3})+)$/.test(raw))return null;
 const value=Number(raw.replace(/[, .]/g,''));
 return Number.isSafeInteger(value)&&value<=1e12?value:null;
}
// The top HUD alone can abbreviate larger values (e.g. 198.2K).
function hudStockNumber(text){
 const raw=String(text).trim().replace(/[Oo]/g,'0');
 return /^\d+(?:\.\d+)?\s*[KM]$/i.test(raw)?quantity(raw):productStockNumber(raw);
}
// Tesseract builds can expose lines directly or nested inside block structure.
// Text-only fallback still allows whole-line matching and manual completion.
function recognizedLines(data){
 if(Array.isArray(data?.lines)&&data.lines.length)return data.lines;
 const lines=[];
 for(const block of Array.isArray(data?.blocks)?data.blocks:[]){
  for(const para of Array.isArray(block.paragraphs)?block.paragraphs:[]){
   for(const line of Array.isArray(para.lines)?para.lines:[]){
    const text=String(line.text||((line.words||[]).map(w=>w.text).join(' '))).trim();
    if(text)lines.push({text,bbox:line.bbox||null});
   }
  }
 }
 if(lines.length)return lines;
 return String(data?.text||'').split(/\r?\n/).map(text=>({text:text.trim(),bbox:null})).filter(line=>line.text);
}
function parseStockLines(lines){
 const out=[];
 for(const line of lines){
  const text=Object.entries(STOCK_ALIASES).reduce((value,[alias,name])=>value.startsWith(alias)?name+value.slice(alias.length):value,clean(line.text)),stock=STOCKS.filter(s=>text.startsWith(clean(s.name))).sort((a,b)=>b.name.length-a.name.length)[0];
  if(!stock)continue;
  const parse=stock.group==='products'?productStockNumber:hudStockNumber;
  let value=parse(text.slice(clean(stock.name).length)),box=line.bbox;
  if(value===null&&box&&text===clean(stock.name)){
   const height=box.y1-box.y0;
   const nearby=lines.filter(({bbox:p,text})=>p&&parse(text)!==null&&(
    (p.x0>=box.x1&&p.x0-box.x1<height*4&&Math.abs(p.y0-box.y0)<height*.6)||
    (p.y0>=box.y1&&p.y0-box.y1<height*1.5&&Math.abs(p.x0-box.x0)<height)
   )).sort((a,b)=>Math.hypot(a.bbox.x0-box.x0,a.bbox.y0-box.y0)-Math.hypot(b.bbox.x0-box.x0,b.bbox.y0-box.y0));
   if(nearby.length===1){value=parse(nearby[0].text);box=nearby[0].bbox;}
  }
  if(value!==null)out.push(entry('stock_'+stock.target,stock.name+' 보유량',value,{kind:'stock',target:stock.target,box,uncertain:stock.group==='products'}));
 }
 return out;
}
function parseBuildingLines(lines,width,height){
 const out=[];
 for(const line of lines){const b=matchBuilding(line.text);if(!b)continue;const p=line.bbox||{},rh=Math.max(15,(p.y1||0)-(p.y0||0));
 const below=lines.filter(l=>l!==line&&l.bbox&&l.bbox.y0>=(p.y1||0)-rh*.3&&l.bbox.y0<(p.y1||0)+rh*3&&Math.abs(l.bbox.x0-(p.x0||0))<rh*3);
 const above=lines.filter(l=>l!==line&&l.bbox&&l.bbox.y1<=(p.y0||0)+rh*.5&&l.bbox.y1>(p.y0||0)-rh*5&&l.bbox.x0>=(p.x0||0)-rh&&l.bbox.x0<(p.x0||0)+rh*10);
 const read=(nearby,pattern)=>[line,...nearby].map(l=>({match:l.text.match(pattern),box:l.bbox})).find(r=>r.match);
 const lv=read(below,/(?:L[vV]\.?|레벨)\s*([1-6])(?!\d)/i);
 const count=read(above,/[x×✕]\s*(\d{1,4})(?!\d)/i);
 const group=b.id+'_'+Math.round(p.x0||0)+'_'+Math.round(p.y0||0);
 for(const [field,m]of [['lv',lv],['count',count]])out.push(entry(group+'_'+field,b.name+(field==='lv'?' 레벨':' 수량'),m?Number(m.match[1]):null,{kind:'building',building:b.id,field,group,anchor:p,box:m?.box,needsReview:true}));
 }return out;
}
function mergeFindings(additions){for(const f of additions){const prior=findings.find(p=>(f.kind==='stock'||f.kind==='rate'?p.kind===f.kind&&p.target===f.target:p.source===f.source&&p.building===f.building&&p.field===f.field&&Math.abs((p.anchor?.y0||0)-(f.anchor?.y0||0))<25&&Math.abs((p.anchor?.x0||0)-(f.anchor?.x0||0))<25));if(!prior){findings.push(f);continue;}if(f.value===null||f.value===undefined)continue;if(prior.value===null||prior.value===undefined){prior.value=f.value;prior.needsReview=!!f.needsReview;prior.uncertain=!!f.uncertain;prior.preview=f.preview||prior.preview;}else if(prior.value!==f.value){prior.needsReview=true;prior.uncertain=true;prior.candidates=[...new Set([prior.value,f.value,...(prior.candidates||[]),...(f.candidates||[])])];}}}
// Overlapping scrolling screenshots show the same card at different positions.
// Preserve its count once by matching a building and its displayed level.
function dedupePhotoPages(){
 const grouped=new Map(),seen=new Map(),removed=new Set();
 for(const f of findings){if(f.kind!=='building'||!f.group)continue;if(!grouped.has(f.group))grouped.set(f.group,{building:f.building,source:f.source});grouped.get(f.group)[f.field]=f;}
 for(const [group,card] of grouped){const lv=card.lv?.value;
  if(!Number.isInteger(lv)||lv<1||lv>6)continue;
  const key=card.building+'_'+lv,previous=seen.get(key);
  if(!previous){seen.set(key,{group,card});continue;}
  if(previous.card.source===card.source)continue;
  if(previous.card.count&&card.count){
   const old=previous.card.count,other=card.count;
   const options=[...new Set([...(old.candidates||[]),...(other.candidates||[]),old.value,other.value].filter(n=>n!==null&&n!==undefined))];
   if(options.length>1){old.value=null;old.needsReview=true;old.candidates=options;}
   else if(options.length===1){
    if(old.value===null)old.preview=other.preview||old.preview;
    old.value=options[0];old.needsReview=true;
   }
  }
  if(previous.card.lv&&card.lv&&(previous.card.lv.needsReview||card.lv.needsReview)){
   previous.card.lv.needsReview=true;previous.card.lv.candidates=[...new Set([...(previous.card.lv.candidates||[]),...(card.lv.candidates||[]),lv])];
  }
  removed.add(group);
 }
 if(removed.size)findings=findings.filter(f=>!removed.has(f.group));
}
// Resolve the displayed level from the current group, including OCR recovery,
// candidate selection and manual edits; never keep the first visual guess.
function reviewLabel(f){if(f.kind!=='building')return f.label;const b=BUILDINGS.find(b=>b.id===f.building);if(!b)return f.label;const lv=findings.find(g=>g.group===f.group&&g.field==='lv')?.value;return b.name+(Number.isInteger(lv)&&lv>=1&&lv<=6?' (Lv.'+lv+')':'')+(f.field==='lv'?' 레벨':' 수량');}
function syncReviewLabels(group){for(const [i,f]of findings.entries()){if(!group||f.group!==group)continue;const label=reviewLabel(f),node=document.querySelector('[data-photo-label="'+i+'"]');if(node)node.textContent=label;for(const [selector,suffix]of [['[data-photo-value="'+i+'"]',' 인식값'],['[data-photo-check="'+i+'"]',' 적용']])document.querySelector(selector)?.setAttribute('aria-label',label+suffix);}}
function render(){el('photoReview').innerHTML=findings.length?'<button type="button" id="photoSelectAll">모두 선택</button> <button type="button" id="photoDeselectAll">모두 해제</button><table class="photo-table"><thead><tr><th>적용</th><th>항목</th><th>인식값 · 수정 가능</th></tr></thead><tbody>'+findings.map((f,i)=>'<tr><td><input type="checkbox" data-photo-check="'+i+'" '+(f.value!==null&&!f.needsReview&&!findings.some(g=>g.group&&g.group===f.group&&(g.value===null||g.needsReview))?'checked ':'')+'aria-label="'+safeText(reviewLabel(f))+' 적용"></td><td><span data-photo-label="'+i+'">'+safeText(reviewLabel(f))+'</span>'+(f.needsReview?'<small class="photo-caution">'+(f.value===null&&!f.candidates?.length?'인식값 없음 · 직접 입력':f.uncertain?'판독 확인 필요 · 직접 선택':'추가 확인 필요')+'</small>':'')+'</td><td><input type="text" inputmode="decimal" placeholder="직접 입력" data-photo-value="'+i+'" value="'+(f.value??'')+'" aria-label="'+safeText(reviewLabel(f))+' 인식값">'+(f.candidates?.length&&(f.needsReview||f.candidates.length>1)?'<div class="photo-candidates">'+f.candidates.map(n=>'<button type="button" data-photo-pick="'+i+'" data-photo-number="'+n+'" aria-pressed="'+(f.value===n)+'">'+n+'</button>').join('')+'</div>':'')+(f.preview?'<img class="photo-preview" src="'+f.preview+'" alt="'+safeText(reviewLabel(f))+' 원본 숫자 확대">':'')+'</td></tr>').join('')+'</tbody></table><p class="photo-description">인식값을 수정한 뒤 적용할 항목을 체크하세요. 건물은 레벨과 수량을 모두 체크한 행만 적용합니다. 자원 건물은 상세 설정을 적용하고, 시간당 생산량이 인식된 자원은 직접 입력 방식으로 반영합니다. 기존 상세 설정의 다른 레벨은 유지됩니다.</p>':'';el('photoApply').disabled=!findings.length;}
// Coordinates describe the wide Korean game layout at a reference height of 709px.
function photoCrop(canvas,[x,y,w,h],threshold,light){
 const scale=canvas.height/709,cv=document.createElement('canvas');
 cv.width=w*4+32;cv.height=h*4+32;
 const ctx=cv.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);
 ctx.drawImage(canvas,x*scale,y*scale,w*scale,h*scale,16,16,w*4,h*4);
 if(threshold===null)return cv;
 const pixels=ctx.getImageData(16,16,w*4,h*4);
 for(let i=0;i<pixels.data.length;i+=4){
  const d=pixels.data,gray=.299*d[i]+.587*d[i+1]+.114*d[i+2];
  const ink=light?gray>threshold:gray<threshold;
  d[i]=d[i+1]=d[i+2]=ink?0:255;
 }
 ctx.putImageData(pixels,16,16);
 return cv;
}
function photoPixels(canvas,x,y,w,h){
 const scale=canvas.height/709;
 return canvas.getContext('2d').getImageData(Math.round(x*scale),Math.round(y*scale),Math.ceil(w*scale),Math.ceil(h*scale)).data;
}
function colorRatio(data,match){
 let hits=0;
 for(let i=0;i<data.length;i+=4)if(match(data[i],data[i+1],data[i+2]))hits++;
 return hits*4/data.length;
}
async function buildingRowPositions(worker,canvas){
 const pitch=131.5,first=97,offsets=[],levels=[];
 const unscrolledRows=[97,228,360,491];
 const pixelOffset=badgeRowOffset(canvas);
 await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
 for(const x of [91,223]){
  const crop=photoCrop(canvas,[x,18,67,560],155,true);
  const {data}=await worker.recognize(crop,{}, {text:true,blocks:true});
  for(const {text,bbox} of recognizedLines(data)){
   const match=text.trim().match(/^(?:레\s*벨|Lv\.?)\s*([1-6])$/i);
   if(!bbox||bbox.x0>140||!match)continue;
   const nameY=18+(bbox.y0-16)/4-32;
   levels.push({x,y:nameY,value:Number(match[1])});
   offsets.push(((nameY-first)%pitch+pitch*1.5)%pitch-pitch/2);
  }
 }
 const distance=(a,b)=>Math.min(Math.abs(a-b),pitch-Math.abs(a-b));
 const clusters=offsets.map(offset=>offsets.filter(value=>distance(value,offset)<6));
 const best=clusters.sort((a,b)=>b.length-a.length)[0];
 let offset=null;
 if(best&&best.length>=2){
  const base=best[0];
  offset=best.reduce((sum,value)=>sum+((value-base+pitch*1.5)%pitch-pitch/2),0)/best.length+base;
 }
 // The orange xN badges expose the scrolled row position even if OCR misses Lv.
 if(pixelOffset!==null&&(offset===null||Math.abs(offset-pixelOffset)>12))offset=pixelOffset;
 if(offset===null||Math.abs(offset)<4)return {positions:unscrolledRows,levels};
 const positions=Array.from({length:7},(_,i)=>Math.round(first+offset+(i-1)*pitch)).filter(y=>y>=55&&y+54<=588);
 return {positions,levels};
}
function badgeRowOffset(canvas){
 const scores=[],pitch=131.5;
 for(let offset=-65;offset<=65;offset++){
  let score=0;
  for(let i=0;i<7;i++){
   const y=Math.round(97+offset+(i-1)*pitch);
   if(y<55||y+54>588)continue;
   for(const x of [91,223]){
    const ratio=colorRatio(photoPixels(canvas,x+103,y-28,20,20),isBadgeOrange);
    if(ratio>.40)score+=ratio;
   }
  }
  scores.push({offset,score});
 }
 scores.sort((a,b)=>b.score-a.score);
 const top=scores[0];
 if(!top||top.score<.8)return null;
 const nearby=scores.filter(item=>item.score>=top.score*.97&&Math.abs(item.offset-top.offset)<=17);
 return Math.round(nearby.reduce((sum,item)=>sum+item.offset,0)/nearby.length);
}
const isBadgeOrange=(r,g,b)=>r>175&&g>98&&g<227&&b<140&&r>g+30&&g>b+20;
function badgeDigitBox(canvas,box){
 const [x,y,w,h]=box,cv=photoCrop(canvas,box,128,false);
 const pixels=cv.getContext('2d').getImageData(16,16,w*4,h*4).data;
 // Ignore the circle edge: count dark ink only in the central band.
 const projection=Array.from({length:w*4},(_,ix)=>{
  let n=0;
  for(let iy=0;iy<h*4;iy++){
   // Restrict dark pixels to the inner disk; adjacent background and the
   // border of this small badge are often much darker than the letters.
   if(Math.hypot(ix/4-13.5,iy/4-10.5)<12&&pixels[(iy*w*4+ix)*4]<128)n++;
  }
  return n;
 });
 const spans=[];
 for(let i=0;i<projection.length;){
  if(projection[i]<5){i++;continue;}
  const start=i;while(i<projection.length&&projection[i]>=5)i++;
  if(i-start>=8)spans.push([start,i]);
 }
 // The prefix must be a distinct glyph and have room for at least one digit.
 if(spans.length<2||spans[0][0]<5||spans[0][1]-spans[0][0]>48)return null;
 const gap=spans[1][0]-spans[0][1];
 if(gap<3)return null;
 const left=Math.max(0,Math.floor((spans[0][1]+gap/2)/4));
 const right=Math.min(w,Math.ceil(spans.at(-1)[1]/4)+1);
 // Only assert a single digit for a narrow isolated band. Two
 // neighboring digits can touch, so wider/multiple bands must remain open.
 const singleDigit=spans.length===2&&spans[1][1]-spans[1][0]<=35;
 return right-left>=4?{box:[x+left,y+2,right-left,h-4],singleDigit}:null;
}

async function readGameLayout(worker,canvas,kind){
 const referenceWidth=canvas.width*709/canvas.height;
 if(referenceWidth<1380||referenceWidth>1700)return [];
 const read=async (box,threshold,light)=>{
  const crop=photoCrop(canvas,box,threshold,light);
  const {data}=await worker.recognize(crop);
  return {data,preview:()=>photoCrop(canvas,box,null,false).toDataURL('image/png')};
 };
 async function readNumber(box,light){
  const attempts=light?[[95,true,'7'],[115,true,'7'],[null,false,'8'],[145,true,'7']]:
   [[145,false,'7'],[185,false,'7'],[null,false,'8']];
  const found=[],preview=photoCrop(canvas,box,null,false).toDataURL('image/png');
  for(const [threshold,bright,psm] of attempts){
   await worker.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:'0123456789Oo.,KkMm'});
   const result=await read(box,threshold,bright);
   const value=light?hudStockNumber(result.data.text):stockNumber(result.data.text);
   if(value!==null)found.push(value);
   if(found.filter(n=>n===value).length>=2)break;
  }
  const distinct=[...new Set(found)];
  const value=found.length?[...distinct].sort((a,b)=>found.filter(x=>x===b).length-found.filter(x=>x===a).length||String(b).length-String(a).length)[0]:null;
  await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
  return {value,candidates:distinct.length>1?distinct:undefined,uncertain:distinct.length!==1||found.length<2,needsReview:distinct.length!==1||found.length<2,preview};
 }
 // Separate stock numerals from the label immediately above them. Read the
 // same number using different image preparations, not the broad label crop.
 async function readProductNumber(box){
  const attempts=[[115,false,'7'],[145,false,'7'],[null,false,'8']];
  const found=[],preview=photoCrop(canvas,box,null,false).toDataURL('image/png');
  for(const [threshold,light,psm] of attempts){
   await worker.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:'0123456789Oo.,'});
   const result=await read(box,threshold,light);
   const value=productStockNumber(result.data.text);
   if(value!==null)found.push(value);
  }
  // A single isolated digit (especially 0) can be ignored in word mode.
  // Use single-character mode only if a narrow connected ink region is visible.
  if(found.length<2){
   const [x,y,w,h]=box,cv=photoCrop(canvas,box,145,false);
   const pixels=cv.getContext('2d').getImageData(16,16,w*4,h*4).data;
   let left=w*4,right=-1,top=h*4,bottom=-1;
   for(let iy=0;iy<h*4;iy++)for(let ix=0;ix<w*4;ix++)if(pixels[(iy*w*4+ix)*4]<128){
    left=Math.min(left,ix);right=Math.max(right,ix);top=Math.min(top,iy);bottom=Math.max(bottom,iy);
   }
   if(right>=left&&bottom-top>=24&&right-left<=56&&right-left<(bottom-top)*.95){
    await worker.setParameters({tessedit_pageseg_mode:'10',tessedit_char_whitelist:'0123456789'});
    const result=await read([x,y,Math.min(w,Math.ceil((right+1)/4)+4),h],145,false);
    const value=productStockNumber(result.data.text);
    if(value!==null&&value<10)found.push(value);
   }
  }
  const distinct=[...new Set(found)],votes=n=>found.filter(v=>v===n).length;
  distinct.sort((a,b)=>votes(b)-votes(a));
  const value=distinct[0]??null;
  const uncertain=distinct.length!==1||votes(value)<2;
  await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
  return {value,candidates:distinct.length>1?distinct:undefined,uncertain,needsReview:uncertain,preview};
 }
 const rows=[];
 try{
  if(kind==='stocks'){
   const shift=(referenceWidth-1536)/2;
   const centered=([x,...box])=>[x+shift,...box];
   // Distinguish the inventory window from scenery using several beige patches.
   const paperBoxes=[[750,340,40,24],[500,435,36,24],[1120,490,36,24]];
   const inventory=paperBoxes.every(box=>colorRatio(photoPixels(canvas,...centered(box)),(r,g,b)=>r>205&&g>182&&r>g&&g>b+17)>.75);
   if(!inventory){
    // City HUD: feathers are shown below the obsidian resource.
    const blue=(r,g,b)=>b>g+18&&g>r+14&&b>70&&b<180;
    const featherIcon=photoPixels(canvas,...centered([630,53,18,34]));
    const featherBar=photoPixels(canvas,...centered([645,65,79,27]));
    const upperBar=photoPixels(canvas,...centered([655,15,63,29]));
    if(colorRatio(featherIcon,isBadgeOrange)<.18||colorRatio(featherBar,blue)<.38||colorRatio(upperBar,blue)<.33)return [];
    const n=await readNumber(centered([655,60,78,30]),true);
    return n.value===null?[]:[entry('stock_깃털','깃털 보유량',n.value,{kind:'stock',target:'깃털',preview:n.preview,candidates:n.candidates,uncertain:!!n.uncertain,needsReview:n.needsReview})];
   }
   // HUD has light text on blue. Inventory has dark integers in separate
   // rows: exclude the label above and the divider below each number.
   const positions=[
    ['옥',[548,10,87,36],true],
    ['흑요석',[655,10,88,36],true],
    ['마스크',[372,184,132,27],false],
    ['달력돌',[686,184,132,27],false],
    ['단검',[998,184,132,27],false],
    ['머리장식',[372,267,132,27],false]
   ];
   for(const [target,box,light] of positions){
    const n=light?await readNumber(centered(box),true):await readProductNumber(centered(box));
    // Keep unreadable product slots visible for manual entry. Do not replace
    // a missing exact crop with unrelated text read elsewhere in the window.
    if(n.value!==null||!light)rows.push(entry('stock_'+target,target+' 보유량',n.value,{kind:'stock',target,preview:n.preview,candidates:n.candidates,uncertain:!!n.uncertain,needsReview:n.needsReview}));
   }
  }else{
   // Footer text may blend with foliage; detect individual cards instead.
   const {positions,levels}=await buildingRowPositions(worker,canvas);
   await worker.setParameters({tessedit_pageseg_mode:'7'});
   for(const y of positions)for(const x of [91,223]){
    await worker.setParameters({tessedit_char_whitelist:''});
    const nameBox=[x,y,127,26];
    let building;
    for(const threshold of [155,180,135,null]){
     const name=await read(nameBox,threshold,threshold!==null);
     building=matchBuilding(name.data.text);
     if(building)break;
    }
    if(!building)continue;
    const labelBox=[x,y+29,70,24];
    let level=await read(labelBox,150,true);
    let lvMatch=level.data.text.trim().match(/^(?:레\s*벨|Lv\.?)\s*([1-6])$/i);
    const rowLevel=levels.find(row=>row.x===x&&Math.abs(row.y-y)<6)?.value;
    if(!lvMatch&&rowLevel===undefined){
     const levelBox=[x+32,y+29,22,25];
     await worker.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:'10'});
     level=await read(levelBox,135,true);
     lvMatch=level.data.text.trim().match(/^([1-6])$/);
     await worker.setParameters({tessedit_pageseg_mode:'7'});
    }
    const lv=lvMatch?Number(lvMatch[1]):rowLevel??null;
    const badge=[x+94,y-37,37,37];
    const orange=colorRatio(photoPixels(canvas,...badge),isBadgeOrange);
    const core=colorRatio(photoPixels(canvas,x+103,y-28,20,20),isBadgeOrange);
    let count=null,preview,countCandidates,countUncertain=false;
    if(orange>.25||core>.32){
     // Separate the printed x prefix from the digits. OCR of the entire
     // badge can turn x3 into 13 (or x6 into 16). Use the first connected
     // horizontal ink band for the prefix, then OCR only the remaining ink.
     const readings=[],wholeReadings=[];
     const inner=[x+99,y-29,29,23];
     const digitBox=badgeDigitBox(canvas,inner);
     const add=(arr,n)=>{if(Number.isInteger(n)&&n>=2&&n<=999)arr.push(n);};
     if(digitBox){
      for(const [threshold,psm] of [[110,'7'],[145,'7'],[null,'8'],[128,digitBox.singleDigit?'10':'7']]){
       await worker.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:psm});
       const result=await read(digitBox.box,threshold,false);
       const t=String(result.data.text).replace(/\s/g,'');
       if(/^\d{1,3}$/.test(t)&&(!digitBox.singleDigit||t.length===1))add(readings,Number(t));
      }
     }
     // A whole-badge result is trusted only when OCR actually sees x/×.
     // An unprefixed sequence could contain an OCR mistake for the prefix.
     const attempts=[
      [[x+97,y-30,35,29],105,false,'7'],
      [[x+99,y-28,30,24],140,false,'8'],
      [[x+103,y-26,26,19],125,false,'8'],
      [[x+98,y-29,33,27],null,false,'7']
     ];
     await worker.setParameters({tessedit_char_whitelist:'0123456789xX×'});
     for(const [box,threshold,light,psm] of attempts){
      await worker.setParameters({tessedit_pageseg_mode:psm});
      const result=await read(box,threshold,light);
      const t=String(result.data.text).replace(/[\s·,:：]/g,'');
      const match=t.match(/^[xX×](\d{1,3})$/);
      if(match&&(!digitBox?.singleDigit||match[1].length===1))add(wholeReadings,Number(match[1]));
     }
     const all=[...readings,...wholeReadings],sorted=[...new Set(all)].sort((a,b)=>all.filter(n=>n===b).length-all.filter(n=>n===a).length);
     count=sorted[0]??null;
     countCandidates=sorted.length>1?sorted:undefined;
     countUncertain=sorted.length!==1||all.filter(n=>n===count).length<2;
     preview=photoCrop(canvas,badge,null,false).toDataURL('image/png');
     await worker.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:''});
    }else if(core<.20){
     // No orange badge means a single building, even when its count is unprinted.
     count=1;
     preview=photoCrop(canvas,badge,null,false).toDataURL('image/png');
    }
    const scale=canvas.height/709,anchor={x0:x*scale,y0:y*scale};
    const group=building.id+'_'+x+'_'+y;
    for(const [field,value,image] of [['lv',lv,level.preview()],['count',count,preview]]){
     rows.push(entry(group+'_'+field,building.name+(field==='lv'?' 레벨':' 수량'),value,{kind:'building',building:building.id,field,group,anchor,preview:image,...(field==='count'?{candidates:countCandidates,uncertain:countUncertain,needsReview:countUncertain}:{})}));
    }
   }
  }
  return rows;
 }catch(e){
  // A fixed-coordinate crop must never prevent full-image OCR on a changed layout.
  return [];
 }finally{
  await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
 }
}
// Find the resource information card by its wide blue header and cream body.
// Detect its actual position; the left edge moves depending on the tapped HUD resource.
function resourcePopupBounds(canvas){
 const width=Math.round(canvas.width*709/canvas.height);
 if(width<1380||width>1700)return null;
 const cv=document.createElement('canvas');cv.width=width;cv.height=709;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0,width,709);
 const pixels=ctx.getImageData(0,0,width,709).data;
 const pixel=(x,y)=>{const i=(y*width+x)*4;return [pixels[i],pixels[i+1],pixels[i+2]];};
 const blue=(x,y)=>{const [r,g,b]=pixel(x,y);return r>=28&&r<=80&&g>=91&&g<=145&&b>=150&&b<=215&&g>=r+40&&b>=g+40;};
 const paper=(x,y)=>{const [r,g,b]=pixel(x,y);return r>225&&g>215&&b>165&&r>=g&&g>b+15;};
 for(let y=30;y<=210;y+=2){
  for(let x=4;x<width-4;){
   if(!blue(x,y)){x+=2;continue;}
   const start=x;
   while(x<width-4&&blue(x,y))x+=2;
   const span=x-start;
   if(span<416||span>460)continue;
   const probe=start+Math.round(span*.8);
   let top=y;while(top>0&&blue(probe,top-1))top--;
   // The card height depends on the length of the description (feather
   // has two lines, jade/obsidian often have three). Validate the cream
   // body below the header at its margins, not at a fixed bottom edge.
   if(top+215>=709||!blue(probe,top+65)||!blue(probe,top+90))continue;
   const paperLeft=start+12,paperRight=start+span-14;
   if(![110,155,200].every(dy=>paper(paperLeft,top+dy)&&paper(paperRight,top+dy)))continue;
   // Recheck the side boundaries at a clean scanline about 8px below the top.
   let l=probe,r=probe;
   while(l>0&&blue(l-1,top+8))l--;
   while(r+1<width&&blue(r+1,top+8))r++;
   if(r-l>=416&&r-l<=460)return {x:l,y:top};
  }
 }
 return null;
}
async function readResourcePopup(worker,canvas,bounds=resourcePopupBounds(canvas)){
 if(!bounds)return null;
 const {x,y}=bounds;
 const crop=(box,t=null,light=false)=>photoCrop(canvas,[x+box[0],y+box[1],box[2],box[3]],t,light);
 const recognize=async(box,t,light,psm,whitelist)=>{
  await worker.setParameters({tessedit_pageseg_mode:psm,tessedit_char_whitelist:whitelist});
  return (await worker.recognize(crop(box,t,light))).data.text;
 };
 try{
  const nameText=clean(await recognize([104,18,180,31],135,true,'7',''));
  let target=resourceOrder.find(n=>nameText===n||nameText.startsWith(n));
  // The two distinctive resource icons also identify a popup if Korean OCR fails.
  // Do not guess feather or cocoa from an orange/brown icon.
  if(!target){
   const icon=photoPixels(canvas,x+34,y+20,31,57);
   const green=colorRatio(icon,(r,g,b)=>g>r+20&&g>b+8);
   const gray=colorRatio(icon,(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<24&&Math.max(r,g,b)<220);
   if(green>.33&&gray<.12)target='옥';
   else if(gray>.33&&green<.12)target='흑요석';
  }
  if(!target)return null;
  const number=async(box,attempts,parser,whitelist)=>{
   const found=[];
   for(const [threshold,light,psm] of attempts){
    const value=parser(await recognize(box,threshold,light,psm,whitelist));
    if(value!==null)found.push(value);
   }
   const distinct=[...new Set(found)],votes=n=>found.filter(v=>v===n).length;
   distinct.sort((a,b)=>votes(b)-votes(a));
   const value=distinct[0]??null,uncertain=distinct.length!==1||votes(value)<2;
   return {value,candidates:distinct.length>1?distinct:undefined,uncertain,needsReview:uncertain,preview:crop(box).toDataURL('image/png')};
  };
  // Require the unit separator (or Hangul unit) to avoid treating stray OCR
  // digits from "시간" as part of the hourly production number.
  const parseRate=text=>{
   const m=String(text).trim().match(/^([0-9Oo][0-9Oo,. ]*)\s*(?:\/|시간)/);
   return m?productStockNumber(m[1]):null;
  };
  const rate=await number([47,128,182,27],[[105,false,'7'],[145,false,'7'],[null,false,'7']],parseRate,'0123456789Oo.,/시간');
  const stock=await number([155,50,170,30],[[130,true,'7'],[155,true,'7'],[null,false,'7']],hudStockNumber,'0123456789Oo.,KkMm');
  return [
   entry('rate_'+target,target+' 시간당 생산량',rate.value,{kind:'rate',target,...rate}),
   entry('stock_'+target,target+' 보유량',stock.value,{kind:'stock',target,...stock})
  ];
 }finally{await worker.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});}
}
async function recognizePhoto(w,canvas){
 const bounds=resourcePopupBounds(canvas);
 // A resource information card must never be interpreted as a building
 // list. A failed/unsupported name is left unread instead of creating
 // phantom cards from the explanatory text (e.g. '새장에서 생산').
 if(bounds)return await readResourcePopup(w,canvas,bounds)||[];
 const stockRows=await readGameLayout(w,canvas,'stocks');
 const localRows=stockRows.length?stockRows:await readGameLayout(w,canvas,'buildings');
 const kind=stockRows.length?'stock':localRows.length?'building':null;
 if((kind==='stock'&&(localRows.length===6||localRows.some(f=>f.target==='깃털')))||(kind==='building'&&localRows.every(f=>f.value!==null)))return localRows;

 const rows=[...localRows];
 await w.setParameters({tessedit_pageseg_mode:'11',tessedit_char_whitelist:''});
 for(const input of [canvas,contrastImage(canvas)]){
  const {data}=await w.recognize(input,{}, {text:true,blocks:true});
  const lines=recognizedLines(data);
  if(kind!=='building')rows.push(...parseStockLines(lines).filter(f=>!stockRows.some(local=>local.target===f.target)));
  if(kind!=='stock')rows.push(...parseBuildingLines(lines,canvas.width,canvas.height).filter(f=>{
   if(!f.anchor?.x0||!f.anchor?.y0)return false;
   const card=localRows.find(local=>local.building===f.building&&local.field===f.field&&
    Math.abs(local.anchor.x0-f.anchor.x0)<canvas.height*.04&&
    Math.abs(local.anchor.y0-f.anchor.y0)<canvas.height*.035);
   if(!card)return true;
   f.anchor=card.anchor;
   f.group=card.group;
   return card.value===null;
  }));
 }
 for(const f of rows){
  if(f.preview||!f.box)continue;
  const {x0,y0,x1,y1}=f.box;
  const width=x1-x0,height=y1-y0;
  if(width<=0||height<=0)continue;
  const preview=document.createElement('canvas');
  preview.width=width;preview.height=height;
  preview.getContext('2d').drawImage(canvas,x0,y0,width,height,0,0,width,height);
  f.preview=preview.toDataURL('image/png');
 }
 return rows;
}
async function scan(){
 if(busy)return;
 const files=Array.from(el('photoFiles').files||[]);
 if(!files.length){status('사진을 선택해 주세요.',true);return;}
 const failed=[];
 busy=true;el('photoScan').disabled=true;findings=[];render();syncClear();
 try{
  status('문자 인식 엔진을 준비하고 있습니다…');
  const w=await engine();
  for(const [i,file] of files.entries()){
   try{
    if(!file.type.startsWith('image/')||file.size>20*1024*1024)throw new Error('20MB 이하 이미지 파일을 선택하세요.');
    status('사진 '+(i+1)+' / '+files.length+' · 화면 종류와 숫자를 확인하고 있습니다…');
    const url=URL.createObjectURL(file);
    try{
     const image=new Image();
     await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('사진을 열 수 없습니다.'));image.src=url;});
     const scale=Math.min(2,1600/image.naturalHeight,3000/image.naturalWidth);
     const canvas=document.createElement('canvas');
     canvas.width=Math.round(image.naturalWidth*scale);
     canvas.height=Math.round(image.naturalHeight*scale);
     canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
     const rows=await recognizePhoto(w,canvas);
     if(!rows.length)throw new Error('건물이나 보유량을 읽지 못했습니다.');
     mergeFindings(rows.map(f=>({...f,source:String(i),needsReview:true,group:f.group?i+'_'+f.group:undefined})));
    }finally{URL.revokeObjectURL(url);}
   }catch(e){failed.push('사진 '+(i+1)+' · '+e.message);}
  }
  dedupePhotoPages();
  // A directly displayed game rate takes precedence over the same resource's
  // estimated building production. Other resource and product buildings stay.
  const rated=new Set(findings.filter(f=>f.kind==='rate'&&f.value!==null).map(f=>f.target));
  findings=findings.filter(f=>!(f.kind==='building'&&rated.has(f.building)));
  const recognized=findings.filter(f=>f.value!==null||f.candidates?.length).length;
  render();
  status([recognized?'인식값 '+recognized+'개 · 사진과 비교한 뒤 적용하세요.':'읽을 수 있는 건물과 보유량이 없습니다.',...failed].join(' / '),!recognized||failed.length>0);
 }catch(e){render();status(e.message,true);}
 finally{busy=false;el('photoScan').disabled=false;syncClear();}
}
function validPhotoValue(f,value){
 return value!==null&&(f.kind!=='rate'||value>=0)&&(f.kind!=='building'||(value>=0&&(f.field==='lv'?value>=1&&value<=6:value<=100000)));
}
function selectAllPhotoValues(){
 const boxes=[...el('photoReview').querySelectorAll('[data-photo-check]')];
 const readValue=i=>quantity(el('photoReview').querySelector('[data-photo-value="'+i+'"]').value);
 const eligible=findings.map((f,i)=>validPhotoValue(f,readValue(i))&&(f.confirmed||(!f.uncertain&&(f.candidates?.length||0)<=1)));
 const incomplete=new Set(findings.filter((f,i)=>f.kind==='building'&&!eligible[i]).map(f=>f.group));
 for(const [i,box] of boxes.entries())box.checked=eligible[i]&&!incomplete.has(findings[i].group);
 const skipped=boxes.filter(box=>!box.checked).length;
 status(skipped?'입력값이 없거나 추가 확인이 필요한 항목 '+skipped+'개를 제외하고 선택했습니다.':'읽은 값을 모두 선택했습니다.');
}
function apply(){
 if(busy)return;
 const selected=[];
 const checked=[...el('photoReview').querySelectorAll('[data-photo-check]:checked')];
 const selectedFields=new Set(checked.map(box=>findings[Number(box.dataset.photoCheck)]));
 const selectedBuildings=new Map();
 for(const f of selectedFields){
  if(f.kind!=='building')continue;
  if(!selectedBuildings.has(f.group))selectedBuildings.set(f.group,new Set());
  selectedBuildings.get(f.group).add(f.field);
 }
 const applicable=checked.filter(box=>{
  const f=findings[Number(box.dataset.photoCheck)],fields=selectedBuildings.get(f.group);
  return f.kind!=='building'||(fields.has('lv')&&fields.has('count'));
 });
 for(const box of applicable){
  const f=findings[Number(box.dataset.photoCheck)];
  const input=el('photoReview').querySelector('[data-photo-value="'+box.dataset.photoCheck+'"]');
  const n=quantity(input.value);
  if(!validPhotoValue(f,n)){
   status(reviewLabel(f)+' 값을 확인하세요.',true);return;
  }
  selected.push({...f,value:n});
 }
 if(!selected.length){status('보유량이나 시간당 생산량을 체크하거나 같은 건물의 레벨과 수량을 모두 체크하세요.',true);return;}
 const groups=new Map(),stocks=new Set(),rates=new Set();
 for(const f of selected){
  if(f.kind==='stock'){
   if(stocks.has(f.target)){status('같은 보유량은 하나만 선택하세요.',true);return;}
   stocks.add(f.target);continue;
  }
  if(f.kind==='rate'){
   if(rates.has(f.target)){status('같은 자원의 시간당 생산량은 하나만 선택하세요.',true);return;}
   rates.add(f.target);continue;
  }
  if(selected.some(row=>row.kind==='rate'&&row.target===f.building))continue;
  if(!groups.has(f.group))groups.set(f.group,{building:f.building});
  const g=groups.get(f.group);
  if(g[f.field]!==undefined){status('같은 건물 값은 중복 적용할 수 없습니다.',true);return;}
  g[f.field]=f.value;
 }
 const partialBuildings=new Set(findings.filter(f=>f.kind==='building'&&!groups.has(f.group)).map(f=>f.building));
 const byBuilding=new Map();
 for(const g of groups.values()){
  if(!byBuilding.has(g.building))byBuilding.set(g.building,[]);
  byBuilding.get(g.building).push(g);
 }
 for(const [id,rows] of byBuilding){
  const levels=new Set(rows.map(r=>r.lv));
  if(levels.size!==rows.length){status(id+'의 같은 레벨을 중복 인식했습니다. 수량을 확인해주세요.',true);return;}
 }
 // Apply only after every selected group has been validated.
 for(const f of selected.filter(f=>f.kind==='stock')){
  const stock=STOCKS.find(x=>x.target===f.target);
  if(stock)state[stock.group][stock.target].stock=f.value;
 }
 for(const [id,rows] of byBuilding){
  const b=BUILDINGS.find(b=>b.id===id),old=state[b.group][b.production];
  const details=b.group==='resources'?resourceDetails:productDetails;
  const previous=details[b.production];
  const active=previous?.enabled?previous.rows.map(r=>({...r})):
   partialBuildings.has(id)&&old.bldgs>0?[{lv:old.lv,count:old.bldgs,mode:old.mode,hours:'',happiness:old.happiness}]:[];
  const imported=new Map(rows.map(r=>[r.lv,r.count]));
  const updated=active.map(r=>imported.has(Number(r.lv))?{...r,count:0}:r);
  for(const {lv,count} of rows){
   const existing=updated.find(r=>Number(r.lv)===lv);
   if(existing){existing.count=count;continue;}
   if(b.group==='products')
    updated.push({lv,count,mode:supportedMode(b.production,lv,old.mode)||referenceRecipe(b.production,lv,'최장')?.mode||'30분',hours:'',happiness:old.happiness});
   else updated.push({lv,count,hours:'',happiness:old.happiness});
  }
  const keepDetails=b.group==='resources'||!!previous?.enabled||updated.length>1;
  details[b.production]={enabled:keepDetails,rows:keepDetails?updated:[]};
  old.lv=rows[0].lv;
  old.bldgs=keepDetails?updated.reduce((sum,r)=>sum+Number(r.count||0),0):rows.reduce((sum,r)=>sum+r.count,0);
  if(b.group==='products')old.mode=supportedMode(b.production,old.lv,old.mode)||referenceRecipe(b.production,old.lv,'최장')?.mode||'30분';
 }
 // Exact hourly production includes the game's happiness/wonder bonuses.
 // Disable building-based output for this resource, but retain old detail rows
 // so switching back to detailed configuration remains possible.
 for(const f of selected.filter(f=>f.kind==='rate')){
  if(!resourceOrder.includes(f.target))continue;
  state.resources[f.target].hourlyRate=f.value;
  resourceDetails[f.target].enabled=false;
 }
 normalizeState();
 syncUIFromState();
 renderAll();
 saveState();
 status('선택한 값 '+selected.length+'개를 적용했습니다.');
 el('resetStatus').textContent='사진 입력 완료 · 선택한 항목만 반영했습니다.';
 el('photoImportDialog').close();
}
function reset(){
 if(busy)return;
 el('photoFiles').value='';findings=[];render();syncClear();
 status('');
}
function syncClear(){
 el('photoFiles').disabled=busy;
 el('photoReset').disabled=busy||(!el('photoFiles').files.length&&!findings.length);
}
el('photoReview').onclick=e=>{
 if(e.target.id==='photoSelectAll'){selectAllPhotoValues();return;}
 if(e.target.id==='photoDeselectAll'){
  for(const box of el('photoReview').querySelectorAll('[data-photo-check]'))box.checked=false;
  return;
 }
 const button=e.target.closest('[data-photo-pick]');if(!button)return;const i=Number(button.dataset.photoPick),n=Number(button.dataset.photoNumber);findings[i].value=n;findings[i].confirmed=true;const input=document.querySelector('[data-photo-value="'+i+'"]');input.value=n;document.querySelector('[data-photo-check="'+i+'"]').checked=true;syncReviewLabels(findings[i].group);for(const b of el('photoReview').querySelectorAll('[data-photo-pick="'+i+'"]'))b.setAttribute('aria-pressed',String(Number(b.dataset.photoNumber)===n));};
el('photoReview').oninput=e=>{const i=e.target.dataset.photoValue;if(i!==undefined){findings[Number(i)].value=quantity(e.target.value);findings[Number(i)].confirmed=true;document.querySelector('[data-photo-check="'+i+'"]').checked=e.target.value.trim()!=='';syncReviewLabels(findings[Number(i)].group);}};
el('photoImportBtn').onclick=()=>el('photoImportDialog').showModal();el('photoImportClose').onclick=()=>el('photoImportDialog').close();el('photoScan').onclick=scan;el('photoApply').onclick=apply;el('photoReset').onclick=reset;
el('photoFiles').onchange=()=>{findings=[];render();syncClear();status('사진 '+el('photoFiles').files.length+'장 선택');};
})();


