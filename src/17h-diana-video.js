// ---------- GERADOR DE REELS v2 (substitui o vídeo "sem sal") ----------
// Tudo no navegador: canvas 1080×1920 + música com batida (WebAudio) gravados juntos em MP4.
// Usa as FOTOS REAIS dos iPhones (Artes prontas, arte:fotos), texto palavra por palavra com destaque, selo de preço, emoji,
// cortes na batida (flash + zoom), abertura com tremida e final com chamada pulsando.
const RV={W:1080,H:1920,FPS:30,BPM:118};
let rvFotos=null;
async function rvCarregaFotos(){if(rvFotos)return rvFotos;try{const j=await vnPost({op:"arteFotos"});rvFotos=(j.fotos||[]).filter(f=>f.url)}catch(_){rvFotos=[]}return rvFotos}
const rvImg=u=>new Promise(r=>{const i=new Image();i.crossOrigin="anonymous";i.onload=()=>r(i);i.onerror=()=>r(null);i.src=u});
// acha a foto do iPhone citado no texto ("iPhone 16 Pro Max" → chave 16 PRO MAX); sem modelo: um Pro Max bonito
function rvFotoDe(txt,fotos,i){const m=String(txt||"").toUpperCase().match(/IPHONE\s*(\d{2}E?)\s*(PRO MAX|PRO|PLUS|AIR|MINI)?/);let L=[];
 if(m){const k=(m[1]+(m[2]?" "+m[2]:"")).trim();L=fotos.filter(f=>f.modelo===k);if(!L.length)L=fotos.filter(f=>f.modelo.startsWith(m[1]))}
 if(!L.length)L=fotos.filter(f=>/PRO MAX/.test(f.modelo));if(!L.length)L=fotos;return L.length?L[(i*7+3)%L.length]:null}
const rvPreco=t=>(String(t||"").match(/R\$\s?[\d.]+(,\d{2})?/)||[])[0]||"";
const rvEmoji=t=>{t=String(t||"").toLowerCase();return/natal|presente/.test(t)?"🎄":/bateria/.test(t)?"🔋":/c[aâ]mera|foto/.test(t)?"📸":/pre[cç]o|r\$|barato|desconto|oferta/.test(t)?"🔥":/troca|usado/.test(t)?"🔄":/garantia|seguran/.test(t)?"✅":/\?/.test(t)?"🤔":/últim|poucas|corre/.test(t)?"⏰":"✨"};
// ---- música: batida eletrônica simples (bumbo, palma, chimbal, baixo) no ritmo RV.BPM
function rvMusica(ctx,dest,dur){const b=60/RV.BPM,t0=ctx.currentTime+0.05,master=ctx.createGain();master.gain.value=0.55;master.connect(dest);
 const tom=(f,ti,d,tipo,vol)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=tipo;o.frequency.setValueAtTime(f,ti);g.gain.setValueAtTime(vol,ti);g.gain.exponentialRampToValueAtTime(0.001,ti+d);o.connect(g);g.connect(master);o.start(ti);o.stop(ti+d+0.02);return o};
 const ruido=(ti,d,vol,hp)=>{const n=ctx.createBuffer(1,ctx.sampleRate*d,ctx.sampleRate),c=n.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=Math.random()*2-1;const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=n;f.type="highpass";f.frequency.value=hp;g.gain.setValueAtTime(vol,ti);g.gain.exponentialRampToValueAtTime(0.001,ti+d);s.connect(f);f.connect(g);g.connect(master);s.start(ti)};
 const baixo=[55,55,65.4,49];
 for(let k=0;k*b<dur;k++){const ti=t0+k*b;const o=tom(140,ti,0.28,"sine",0.9);o.frequency.exponentialRampToValueAtTime(45,ti+0.25);
  if(k%2)ruido(ti,0.16,0.5,1500);ruido(ti+b/2,0.05,0.18,7000);tom(baixo[Math.floor(k/4)%4],ti+b/2,b*0.45,"sawtooth",0.12);
  if(k%8===0)tom(880,ti,b*1.8,"triangle",0.05)}
 return t0}
function rvQuebra(c,txt,larg){const P=String(txt||"").replace(/R\$\s+(?=\d)/g,"R$\u00a0").split(/[ \t\n]+/).filter(Boolean),L=[];let l=[];for(const p of P){const t=[...l,p].join(" ");if(c.measureText(t).width>larg&&l.length){L.push(l);l=[p]}else l.push(p)}if(l.length)L.push(l);return L}
const rvEase=x=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(x-1,3)+c1*Math.pow(x-1,2)}; // sai do ponto e passa um pouco (efeito "pop")
semGeraVideo=async function(d,aviso){
 const{W,H,FPS}=RV,b=60/RV.BPM,POR=b*4; // cada tela = 4 batidas
 const cenas=((d.ia_cenas||[]).length?d.ia_cenas:[{texto:d.tema,sub:""}]).slice(0,6);
 const tela=[...cenas.map((c,i)=>({...c,i})),{fim:1,texto:"MIAMI PLACE",sub:"📍 Shopping Serramar\nCaraguatatuba"}],dur=tela.length*POR+0.3;
 const vTipos=["video/mp4;codecs=avc1.42E01F,mp4a.40.2","video/mp4;codecs=avc1,mp4a.40.2","video/mp4"],mime=vTipos.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t));
 if(!mime)throw new Error("este navegador não grava MP4 — use o Google Chrome atualizado no computador");
 if(aviso)aviso("Preparando fotos…");try{await document.fonts.ready}catch(_){}
 const fotos=await rvCarregaFotos(),imgs=await Promise.all(tela.map((x,i)=>{const f=x.fim?rvFotoDe("pro max",fotos,i):rvFotoDe(x.texto+" "+x.sub+" "+d.tema,fotos,i);return f?rvImg(f.url):null}));
 const cv=document.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");
 const actx=new (window.AudioContext||window.webkitAudioContext)(),dest=actx.createMediaStreamDestination();try{await Promise.race([actx.resume(),new Promise(r=>setTimeout(r,600))])}catch(_){}
 const comSom=actx.state==="running"; // sem permissão de som (raro): gera só o vídeo, sem travar
 const stream=new MediaStream([...cv.captureStream(FPS).getVideoTracks(),...(comSom?dest.stream.getAudioTracks():[])]);
 const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8e6,audioBitsPerSecond:128000}),ped=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)ped.push(e.data)};const parou=new Promise(r=>rec.onstop=r);
 const brilhos=Array.from({length:40},()=>({x:Math.random()*W,y:Math.random()*H,v:20+Math.random()*60,s:2+Math.random()*5}));
 const fundo=(img,t,lt,k)=>{c.fillStyle="#07070A";c.fillRect(0,0,W,H);
  if(img){const s=Math.max(W/img.width,H/img.height)*1.35*(1+lt*0.08);c.save();c.filter="blur(38px) brightness(0.45) saturate(1.4)";c.drawImage(img,W/2-img.width*s/2+Math.sin(t)*20,H/2-img.height*s/2,img.width*s,img.height*s);c.restore()}
  const g=c.createRadialGradient(W/2,H*0.42,80,W/2,H*0.42,900);g.addColorStop(0,k%2?"rgba(229,185,79,.28)":"rgba(124,92,255,.30)");g.addColorStop(1,"rgba(0,0,0,0)");c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle="rgba(255,255,255,.55)";for(const p of brilhos){const y=(p.y-t*p.v)%H;c.globalAlpha=0.25+0.25*Math.sin(t*3+p.x);c.beginPath();c.arc(p.x,y<0?y+H:y,p.s,0,7);c.fill()}c.globalAlpha=1;
  const v=c.createRadialGradient(W/2,H/2,H*0.35,W/2,H/2,H*0.75);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,0,.65)");c.fillStyle=v;c.fillRect(0,0,W,H)};
 const iphone=(img,lt,t,y,esc)=>{if(!img)return;const ent=rvEase(Math.min(1,lt/0.22)),alt=H*0.36*esc,s=alt/img.height,w=img.width*s;c.save();c.translate(W/2,y+Math.sin(t*2.2)*14);c.rotate((1-ent)*-0.35+Math.sin(t*1.3)*0.04);c.scale(0.6+0.4*ent,0.6+0.4*ent);
  c.shadowColor="rgba(229,185,79,.55)";c.shadowBlur=90;c.drawImage(img,-w/2,-alt/2,w,alt);c.restore()};
 const texto=(x,lt,yTop)=>{c.textAlign="center";c.textBaseline="alphabetic";const fs=x.fim?150:118;c.font=`800 ${fs}px Inter, Arial`;const L=rvQuebra(c,String(x.texto||"").toUpperCase(),W-140),lh=fs*1.08;
  const palavras=L.flat(),nota=w=>/R\$\u00a0\d/.test(w)?200:/\d/.test(w)?100:w.length,destaque=(palavras.slice().sort((a,b2)=>nota(b2)-nota(a))[0]||"");let n=0;
  L.forEach((linha,li)=>{const largura=c.measureText(linha.join(" ")).width;let xx=W/2-largura/2;linha.forEach(p=>{const pw=c.measureText(p).width,ap=Math.max(0,Math.min(1,(lt-0.06-n*0.07)/0.14));n++;
   if(ap>0){const e=rvEase(ap),cx=xx+pw/2,cy=yTop+li*lh;c.save();c.translate(cx,cy-fs*0.35);c.scale(e,e);c.translate(-cx,-(cy-fs*0.35));
    if(p===destaque&&!x.fim){c.fillStyle="#FFD23F";const pad=18;c.beginPath();c.roundRect(xx-pad,cy-fs*0.92,pw+pad*2,fs*1.12,18);c.fill();c.fillStyle="#0B0B0F"}else{c.fillStyle="#FFFFFF";c.lineWidth=14;c.strokeStyle="rgba(0,0,0,.55)";c.strokeText(p,cx,cy)}
    c.fillText(p,cx,cy);c.restore()}xx+=pw+c.measureText(" ").width})});return yTop+L.length*lh};
 const legenda=(s,lt,y)=>{if(!s)return;const ap=Math.max(0,Math.min(1,(lt-0.35)/0.15));if(!ap)return;c.globalAlpha=ap;c.font="700 54px Inter, Arial";c.textAlign="center";
  String(s).split("\n").forEach((linha,i)=>{const w=c.measureText(linha).width+60;c.fillStyle="rgba(0,0,0,.55)";c.beginPath();c.roundRect(W/2-w/2,y+i*86-58,w,80,40);c.fill();c.fillStyle="#FFE7A3";c.fillText(linha,W/2,y+i*86)});c.globalAlpha=1};
 const selo=(p,lt,t)=>{if(!p)return;const ap=rvEase(Math.max(0,Math.min(1,(lt-0.3)/0.18)));if(ap<=0)return;c.save();c.translate(W*0.76,H*0.255);c.rotate(-0.18+Math.sin(t*4)*0.05);c.scale(ap,ap);
  c.fillStyle="#E11D48";c.beginPath();for(let k=0;k<24;k++){const a=k/24*Math.PI*2,r=k%2?150:175;c.lineTo(Math.cos(a)*r,Math.sin(a)*r)}c.closePath();c.fill();c.fillStyle="#fff";c.textAlign="center";c.font="800 34px Inter, Arial";c.fillText("SÓ",0,-38);c.font="900 58px Inter, Arial";c.fillText(p.replace(/,00$/,""),0,26);c.restore()};
 const emoji=(e,lt,t)=>{const ap=rvEase(Math.max(0,Math.min(1,(lt-0.2)/0.15)));if(ap<=0)return;c.save();c.translate(W*0.2,H*0.22+Math.sin(t*3)*20);c.rotate(Math.sin(t*2)*0.15);c.scale(ap,ap);c.font="140px serif";c.textAlign="center";c.fillText(e,0,50);c.restore()};
 const desenha=t=>{const k=Math.min(tela.length-1,Math.floor(t/POR)),x=tela[k],lt=(t-k*POR)/POR,img=imgs[k];
  c.save();if(k===0&&lt<0.25){const tr=(0.25-lt)*60;c.translate((Math.random()-.5)*tr,(Math.random()-.5)*tr)} // tremida da abertura
  const zoom=1+Math.max(0,0.12-lt*0.6);c.translate(W/2,H/2);c.scale(zoom,zoom);c.translate(-W/2,-H/2); // "soco" de zoom no corte
  fundo(img,t,lt,k);
  if(!x.fim){iphone(img,lt,t,H*0.33,1);const y2=texto(x,lt,H*0.64);legenda(x.sub,lt,y2+70);selo(rvPreco(x.texto+" "+x.sub),lt,t);emoji(rvEmoji(x.texto+" "+x.sub),lt,t)}
  else{iphone(img,lt,t,H*0.27,0.85);const y2=texto(x,lt,H*0.55);legenda(x.sub,lt,y2+30);const pul=1+Math.sin(t*9)*0.05,ap=Math.max(0,Math.min(1,(lt-0.3)/0.15));
   if(ap>0){c.save();c.globalAlpha=ap;c.translate(W/2,H*0.865);c.scale(pul,pul);c.fillStyle="#22C55E";c.beginPath();c.roundRect(-390,-75,780,150,75);c.fill();c.fillStyle="#04150a";c.font="900 58px Inter, Arial";c.textAlign="center";c.fillText("CHAMA NO DIRECT",0,21);c.restore();
    c.globalAlpha=ap;c.fillStyle="#FFFFFF";c.font="700 46px Inter, Arial";c.fillText("@miamiplace__",W/2,H*0.945);c.globalAlpha=1}}
  c.restore();
  if(lt<0.07){c.fillStyle=`rgba(255,255,255,${(0.07-lt)/0.07*0.85})`;c.fillRect(0,0,W,H)} // flash no corte
  c.fillStyle="rgba(255,255,255,.9)";c.font="800 40px Inter, Arial";c.textAlign="left";c.fillText("MIAMI PLACE",60,110)};
 desenha(0);if(comSom)rvMusica(actx,dest,dur);rec.start(250);const ini=performance.now();
 await new Promise(r=>{const passo=()=>{const t=(performance.now()-ini)/1000;desenha(Math.min(t,dur-0.01));if(aviso)aviso("Gerando "+Math.min(100,Math.round(t/dur*100))+"%");if(t>=dur){r();return}requestAnimationFrame(passo)};requestAnimationFrame(passo)});
 rec.stop();await parou;stream.getTracks().forEach(x=>x.stop());try{actx.close()}catch(_){}
 return new File([new Blob(ped,{type:"video/mp4"})],`miami-semana-${d.data||"video"}.mp4`,{type:"video/mp4"})};
