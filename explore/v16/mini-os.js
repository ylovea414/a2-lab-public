import {fetchReleases} from '../release-feed.js';
import {recordsAudio} from './records-audio.js';
import {playRecordFromVenue} from './records.js';

export const miniApps = ['Gallery','Music','Projects','Archive','About','Secret','Settings','Finder'];
const symbols = ['▧','♫','▣','▤','i','✦','⚙','▰'];
const inside = (p,x,y,w,h) => p && p.x>=x && p.x<x+w && p.y>=y && p.y<y+h;
const clock = new Intl.DateTimeFormat([], {hour:'2-digit',minute:'2-digit',hour12:false});

export function createMiniOS(canvas, invalidate, announce) {
  const ctx=canvas.getContext('2d');
  const {width:w,height:h}=canvas;
  const windows=[];
  const targets=[];
  const covers=new Map();
  let entries=[], projects=[], cursor, drag, focused=false, powered=true, boot=false, visible=false;
  let request, unsubscribe, timer, selection, press, lastClick, secretFrame=0;
  const fill=(color,x,y,width,height)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height);};
  const text=(value,x,y,size=14,color='#291d39',bold=false)=>{
    ctx.fillStyle=color;ctx.font=`${bold?'bold ':''}${size}px monospace`;ctx.fillText(String(value),x,y);
  };
  function hit(x,y,width,height,run,extra={}){targets.push({x,y,width,height,run,...extra});}
  function open(app) {
    if(!powered || boot) return;
    let window=windows.find(item=>item.app===app);
    if(!window) window={app,x:193+windows.length%3*11,y:70+windows.length%3*9,scroll:0};
    else windows.splice(windows.indexOf(window),1);
    window.hidden=false;
    windows.push(window);
    announce(app+' 已打开');
    draw();
  }
  function rows(app, win) {
    if(app==='Finder')return ['Gallery','Music','Projects','Archive'].map(name=>({title:'▰ '+name,run:()=>open(name)}));
    if(app==='Gallery') return entries.filter(e=>e.type==='lens'&&e.image).map(e=>({title:e.title,run:()=>{win.photo=e;announce(e.title);draw();}}));
    if(app==='Music') return entries.filter(e=>e.type==='records'&&e.audio).map(e=>({title:e.title,run:()=>playRecordFromVenue(e)}));
    if(app==='Projects') return [
      ...projects.map(e=>({title:e.name,run:()=>location.assign('/#/projects/'+e.slug)})),
      ...entries.filter(e=>e.type==='experiments').map(e=>({title:e.title,run:()=>{
        const url=e.play?.url;
        if(typeof url==='string'&&url.startsWith('/a2-lab-public/showcase-data/explore-play/'+e.id+'/')) location.assign(url);
      }})),
    ];
    if(app==='Archive') return entries.filter(e=>e.type==='history').map(e=>({title:(e.date||'')+' · '+e.title,run:()=>{win.entry=e;announce(e.title);draw();}}));
    return [];
  }
  function drawWindow(win) {
    const size = {w:392,h:280};
    const {x,y,app}=win;
    fill('#170c236b',x+6,y+6,size.w,size.h);
    fill('#eee1f3',x,y,size.w,size.h);
    fill('#b992d0',x,y,size.w,31);
    text(app,x+12,y+21,16,'#2b1b3d',true);
    text('−   ×',x+size.w-58,y+21,17);
    hit(x,y,size.w,size.h,()=>{}, {window:win});
    hit(x,y,size.w-68,31,()=>{}, {window:win,drag:true});
    hit(x+size.w-66,y,32,31,()=>{win.hidden=true;announce(win.app+' 已最小化');draw();});
    hit(x+size.w-33,y,33,31,()=>{windows.splice(windows.indexOf(win),1);announce(win.app+' 已关闭');draw();});
    if(app==='About'){
      text('A² Lab',x+17,y+69,25,'#462c61',true);
      text('作品、收藏与实验装置。',x+17,y+106);
      text('在 Explore 里寻找下一件作品。',x+17,y+136);
      return;
    }
    if(app==='Secret'){
      text('给发现这里的人',x+18,y+76,21,'#573473',true);
      text('兔兔和豹豹给你留了一颗星。',x+18,y+113);
      const shift=Math.sin(secretFrame/4)*4;
      fill('#a872c4',x+119,y+143+shift,12,39);fill('#a872c4',x+141,y+143+shift,12,39);
      fill('#cf9add',x+106,y+174+shift,67,44);fill('#512b6f',x+122,y+189+shift,6,6);fill('#512b6f',x+148,y+189+shift,6,6);
      fill('#d79c68',x+236,y+174-shift,63,44);fill('#88596d',x+232,y+164-shift,14,15);fill('#88596d',x+288,y+164-shift,14,15);
      text('✦',x+191,y+158,25,'#9d67b5');return;
    }
    if(app==='Settings'){
      const button=document.getElementById('mini-computer').querySelector('.venue-audio-toggle');
      const enabled=button.getAttribute('aria-pressed')==='true';
      text('装置音效',x+18,y+76,18);
      text(enabled?'已开启 · 点击关闭':'已关闭 · 点击开启',x+18,y+110);
      hit(x+12,y+84,290,38,()=>{button.click();setTimeout(draw,180);});
      text('Esc 退出屏幕操作',x+18,y+167);return;
    }
    if(win.photo || win.entry){
      const item=win.photo||win.entry;
      text('‹ 返回',x+13,y+56);
      hit(x,y+32,96,33,()=>{delete win.photo;delete win.entry;draw();});
      text(item.title.slice(0,25),x+96,y+56);
      if(win.photo){
        if(!covers.has(item.image)){
          const image=new Image();
          image.onload=draw;
          image.src=item.image;
          covers.set(item.image,image);
        }
        const image=covers.get(item.image);
        if(image.naturalWidth){
          const scale=Math.min(355/image.naturalWidth,190/image.naturalHeight);
          ctx.drawImage(image,x+18,y+75,image.naturalWidth*scale,image.naturalHeight*scale);
        }
      }else{
        const words=String(item.description||'').match(/.{1,23}/gu)||[];
        for(const [i,word] of words.slice(win.scroll,win.scroll+8).entries()) text(word,x+18,y+88+i*21);
      }
      return;
    }
    let start=y+62;
    if(app==='Music'){
      const {track,playing,currentTime}=recordsAudio.snapshot();
      text(track?`${playing?'‖':'▶'} ${track.title.slice(0,19)} · ${Math.floor(currentTime)}s`:'未播放唱片',x+16,start,14);
      if(track) hit(x+7,start-21,360,28,()=>playing?recordsAudio.pause():playRecordFromVenue(track));
      start+=32;
    }
    const listing=rows(app,win);
    if(!listing.length) text('暂无已发布内容',x+17,start+19);
    for(const [i,row] of listing.slice(win.scroll,win.scroll+(app==='Music'?5:6)).entries()){
      const top=start+i*28;
      fill(i%2?'#e6d5ec':'#f5ebf7',x+12,top-13,size.w-24,26);
      text(row.title.slice(0,25),x+19,top+6);
      hit(x+12,top-13,size.w-24,26,row.run);
    }
  }
  function draw(){
    if(!visible) return;
    targets.length=0;
    fill('#151021',0,0,w,h);
    if(powered && boot){
      text('A² MINI OS',213,200,33,'#f2d8f4',true);
      text('正在启动…',265,239,15,'#dcb5e5');
    } else if(powered){
      const sky=ctx.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#2b2141');sky.addColorStop(1,'#6b527e');
      fill(sky,0,0,w,h);
      for(let i=0;i<34;i++) fill('#e7d4ef',4+i*139%632,37+i*71%355,i%7===0?3:1,i%7===0?3:1);
      fill('#ead9f1',0,0,w,32);fill('#ead9f1',0,h-32,w,32);
      text('A² MINI OS',57,22,16,'#271633',true);
      text('Finder',178,22);text(clock.format(new Date()),w-108,22);
      for(const [i,app] of miniApps.entries()){
        const x=24+i%2*83,y=54+Math.floor(i/2)*82;
        fill(app===selection||inside(cursor,x-4,y-2,72,67)?'#efd9f3':'#bfa5d4',x,y,43,41);
        text(symbols[i],x+11,y+29,23);text(app,x-2,y+58,12,'#f6e3fa');
        hit(x-4,y-2,72,67,()=>{}, {icon:app});
      }
      if(!windows.some(win=>!win.hidden)) text('A²',394,217,35,'#ebd6ef',true);
      let pos=55;
      for(const win of windows){text(win.app,pos,h-13,12);hit(pos-4,h-31,73,30,()=>open(win.app));pos+=76;}
      for(const win of windows.filter(win=>!win.hidden)) drawWindow(win);
      for(let y=0;y<h;y+=3) fill('#140d221b',0,y,w,1);
      if(focused&&cursor){
        const {x,y}=cursor;
        ctx.fillStyle='#fff2fb';ctx.strokeStyle='#382147';ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+4,y+17);ctx.lineTo(x+8,y+12);ctx.lineTo(x+15,y+11);ctx.closePath();ctx.fill();ctx.stroke();
      }
    }
    invalidate();
  }
  async function refresh(){
    request?.abort();
    const pending=new AbortController();request=pending;
    const published=await fetchReleases(undefined,{signal:pending.signal}).catch(()=>[]);
    const catalogue=await import('../catalog.js').catch(()=>({projects:[]}));
    if(pending.signal.aborted||!visible)return;
    entries=published;projects=catalogue.projects;
    const urls=new Set(entries.filter(e=>e.type==='lens').map(e=>e.image));
    for(const url of covers.keys())if(!urls.has(url))covers.delete(url);
    for(const win of windows)if(win.photo&&!urls.has(win.photo.image)) delete win.photo;
    draw();
  }
  const target=p=>targets.findLast(r=>inside(p,r.x,r.y,r.width,r.height));
  function point(kind,p){
    cursor=p;
    if(kind==='down'){
      const item=target(p);press={item,p};
      const window=windows.findLast(win=>!win.hidden&&inside(p,win.x,win.y,392,280));
      if(window&&window!==windows.at(-1)){
        windows.splice(windows.indexOf(window),1);
        windows.push(window);
      }
      if(item?.drag) drag={window:item.window,dx:p.x-item.window.x,dy:p.y-item.window.y};
    } else if(kind==='move'&&drag&&p){
      drag.window.x=Math.max(12,Math.min(w-395,p.x-drag.dx));
      drag.window.y=Math.max(36,Math.min(h-310,p.y-drag.dy));
    } else if(kind==='up'){
      const item=press?.item;
      if(item&&p&&Math.hypot(p.x-press.p.x,p.y-press.p.y)<8){
        if(item.icon){
          if(lastClick?.app===item.icon&&performance.now()-lastClick.at<420) open(item.icon);
          selection=item.icon;lastClick={app:item.icon,at:performance.now()};
        }else if(!item.drag)item.run();
      }
      drag=press=undefined;
    } else if(kind==='cancel') drag=press=undefined;
    draw();
  }
  document.addEventListener('visibilitychange',()=>{if(visible&&!document.hidden)void refresh();});
  return {open,point,
    wheel(p,movement){
      const win=target(p)?.window||windows.findLast(item=>!item.hidden&&inside(p,item.x,item.y,392,280));
      if(!win)return;
      const max=win.entry?98:Math.max(0,rows(win.app).length-1);
      win.scroll=Math.max(0,Math.min(max,win.scroll+Math.sign(movement)));draw();
    },
    focus(value){focused=value; cursor=undefined;drag=press=undefined;draw();},
    power(on){powered=on;boot=on;draw();if(on)setTimeout(()=>{boot=false;draw();},500);},
    setActive(value){
      if(value===visible)return;
      visible=value;
      if(value){
        unsubscribe=recordsAudio.subscribe(draw);
        timer=setInterval(()=>{
          if(windows.some(win=>win.app==='Secret'&&!win.hidden))secretFrame++;
          draw();
        },650);
        void refresh();draw();
      }else{unsubscribe?.();clearInterval(timer);request?.abort();}
    },
  };
}
