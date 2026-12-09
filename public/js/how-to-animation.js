
const cache=new Map(),$=s=>{if(!cache.has(s))cache.set(s,document.getElementById(s));return cache.get(s)},NS='http://www.w3.org/2000/svg';
let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),seg=(p,a,b)=>cl((p-a)/(b-a)),ez=t=>t*t*(3-2*t),lp=(a,b,t)=>a+(b-a)*t;
const H=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mx=(a,b,t)=>a.map((v,i)=>lp(v,b[i],t)),rgb=a=>'rgb('+a.map(Math.round)+')';
function mk(t,a,p){const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);p&&p.appendChild(e);return e}
function path(w,p){
 let i=0;while(i<w.length-2&&p>w[i+1][0])i++;
 const h=w[i+1][0]-w[i][0],t=seg(p,w[i][0],w[i+1][0]),t2=t*t,t3=t2*t;
 const tangent=(index,column)=>{
  if(index===0)return (w[1][column]-w[0][column])/(w[1][0]-w[0][0]);
  if(index===w.length-1)return (w[index][column]-w[index-1][column])/(w[index][0]-w[index-1][0]);
  const h0=w[index][0]-w[index-1][0],h1=w[index+1][0]-w[index][0];
  const d0=(w[index][column]-w[index-1][column])/h0,d1=(w[index+1][column]-w[index][column])/h1;
  if(d0*d1<=0)return 0;
  const a=2*h1+h0,b=h1+2*h0;
  return (a+b)/(a/d0+b/d1);
 };
 return w[i].slice(1).map((v,k)=>{
  const column=k+1,next=w[i+1][column];
  return (2*t3-3*t2+1)*v+(t3-2*t2+t)*h*tangent(i,column)+(-2*t3+3*t2)*next+(t3-t2)*h*tangent(i+1,column);
 });
}
// pot contents
function irr(r,n,j){let d='';for(let i=0;i<n;i++){const a=i/n*6.283,q=r*(1-j+rnd()*j*2);d+=(i?'L':'M')+(Math.cos(a)*q).toFixed(1)+' '+(Math.sin(a)*q).toFixed(1)}return d+'Z'}
const CIL='M0 7C-3 3-8 4-7-1C-9-4-4-8-1-5C-2-9 2-9 1-5C4-8 9-4 7-1C8 4 3 3 0 7Z';
const ps=$('potStuff');// Keep ingredient detail sharp; ambient motion is handled separately.
function put(n,side,f){for(let i=0,c=0;c<n&&i<400;i++){const x=side?262+rnd()*115:88+rnd()*125,y=118+rnd()*295;if(Math.hypot(x-230,y-265)>136)continue;c++;f(mk('g',{transform:`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rnd()*360|0})`},ps))}}
const sh=(g,rx,ry)=>mk('ellipse',{cx:1.6,cy:2.2,rx,ry,fill:'#000',opacity:.28},g),pick=a=>a[rnd()*a.length|0];
put(9,0,g=>{const rx=16+rnd()*14,ry=8+rnd()*7;mk('ellipse',{rx,ry,fill:'rgba(255,140,60,.2)',stroke:'rgba(255,205,140,.4)','stroke-width':.8},g);mk('path',{d:`M${-rx*.6},${-ry*.35}Q0,${-ry*.8} ${rx*.55},${-ry*.4}`,stroke:'#fff','stroke-width':1.1,fill:'none',opacity:.35,'stroke-linecap':'round'},g)});
put(60,0,g=>{const r=1+rnd()*3;mk('circle',{r,fill:'rgba(255,160,70,.42)',stroke:'rgba(255,225,170,.6)','stroke-width':.5},g);mk('circle',{cx:-r*.3,cy:-r*.3,r:r*.28,fill:'#fff',opacity:.75},g)});
put(70,0,g=>mk('ellipse',{rx:1.6,ry:.9,fill:pick(['#ecd48e','#f6efd8','#d9b45a']),stroke:'rgba(90,50,10,.35)','stroke-width':.25},g));
put(14,1,g=>{const r=1+rnd()*2.5;mk('circle',{r,fill:'rgba(255,245,200,.32)',stroke:'rgba(255,255,230,.55)','stroke-width':.5},g);mk('circle',{cx:-r*.3,cy:-r*.3,r:r*.25,fill:'#fff',opacity:.7},g)});
put(14,0,g=>{const l=11+rnd()*6,w=3.2+rnd()*1.6,t=rnd()*3-1;sh(g,l,w);mk('path',{d:`M${-l},0C${-l*.55},${-w*2} ${l*.2},${-w*1.9} ${l},${t}C${l*.3},${w*1.7} ${-l*.6},${w*1.6} ${-l},0Z`,fill:pick(['url(#pod)','#a3170c','#8f1208','#c42a14']),stroke:'#430604','stroke-width':.7},g);for(let k=0;k<6;k++){const x=-l*.65+k*l*.27;mk('path',{d:`M${x},${-w*1.1}q1.6,${w*1.1} 0,${w*2.2}`,stroke:'#3a0504','stroke-width':.5,fill:'none',opacity:.55},g)}mk('path',{d:`M${-l*.7},${-w*1.1}Q0,${-w*1.7} ${l*.6},${-w*1.2}`,stroke:'#ff9a73','stroke-width':1,fill:'none',opacity:.5,'stroke-linecap':'round'},g);mk('path',{d:`M${-l},0q-4,-1 -5,-4`,stroke:'#5a5a24','stroke-width':1.8,fill:'none','stroke-linecap':'round'},g);mk('circle',{cx:-l,r:1.9,fill:'#4a3a1c'},g)});
put(22,0,g=>{const l=4+rnd()*4,w=2.6+rnd();sh(g,l,w);mk('rect',{x:-l,y:-w,width:l*2,height:w*2,rx:w*.9,fill:pick(['#a3170c','#8f1208','#c42a14']),stroke:'#430604','stroke-width':.5},g);mk('ellipse',{cx:l-.6,rx:w*.45,ry:w*.8,fill:'#f2c58a'},g);mk('circle',{cx:l-.7,cy:-.4,r:.5,fill:'#fff4c4'},g);mk('path',{d:`M${-l*.6},${-w*.6}H${l*.4}`,stroke:'#ff9a73','stroke-width':.6,opacity:.45},g)});
put(60,0,g=>{const r=2+rnd()*1.1;mk('path',{d:irr(r,8,.16),fill:pick(['#8a3a1e','#a04a24','#6e2a14','#b25a2c']),stroke:'#3a1408','stroke-width':.4},g);if(rnd()<.3){mk('circle',{r:r*.5,fill:'#150a06'},g);mk('circle',{cx:-r*.15,cy:-r*.15,r:r*.15,fill:'#fff',opacity:.6},g)}else mk('path',{d:`M${-r*.6},${-r*.2}Q0,${r*.3} ${r*.6},${-r*.3}`,stroke:'#e0a070','stroke-width':.4,fill:'none',opacity:.6},g)});
put(3,0,g=>{sh(g,10,10);for(let i=0;i<8;i++){const h=mk('g',{transform:`rotate(${i*45}) translate(6.4 0)`},g);mk('ellipse',{rx:4.4,ry:2.5,fill:'#7a3a1c',stroke:'#3d1a0a','stroke-width':.6},h);mk('ellipse',{cx:.4,rx:1.7,ry:1,fill:'#c98a4a'},h)}mk('circle',{r:3.4,fill:'#5a2a12',stroke:'#2e1206','stroke-width':.6},g);mk('circle',{cx:-.8,cy:-.8,r:1,fill:'#c98a4a',opacity:.5},g)});
put(2,0,g=>{sh(g,15,4);mk('rect',{x:-14,y:-3.4,width:28,height:6.8,rx:3.2,fill:'#a45e32',stroke:'#5e3317','stroke-width':.7},g);mk('path',{d:'M-12-1.2H12M-12 1.4H11',stroke:'#7a4220','stroke-width':.6,opacity:.7},g);mk('ellipse',{cx:13.2,rx:1.8,ry:3.1,fill:'#7a4220',stroke:'#4a2410','stroke-width':.5},g);mk('path',{d:'M13-1.6Q14.4 0 12.6 1.4',stroke:'#d9a06a','stroke-width':.6,fill:'none'},g);mk('path',{d:'M-11-2.4H10',stroke:'#d49a66','stroke-width':.8,opacity:.5},g)});
put(3,0,g=>{sh(g,13,6);mk('path',{d:'M-13 0C-7-8 5-8 14 0C5 8-7 8-13 0Z',fill:'#8c9a4a',stroke:'#56642a','stroke-width':.7},g);mk('path',{d:'M-12 0H13M-6 0L-2-5M-6 0L-2 5M1 0L5-4.5M1 0L5 4.5',stroke:'#d2db95','stroke-width':.6,fill:'none',opacity:.75},g);mk('path',{d:'M7-4Q11-2 13 0',stroke:'#6b4a1e','stroke-width':1.2,fill:'none',opacity:.5},g)});
put(22,1,g=>{const k=.9+rnd()*.35;sh(g,5*k,3*k);mk('path',{d:`M${-5*k},0C${-4*k},${-3.3*k} ${3*k},${-3.6*k} ${5.2*k},${-.6*k}C${4*k},${3.2*k} ${-3.6*k},${3.4*k} ${-5*k},0Z`,fill:'url(#goji)',stroke:'#a02a0c','stroke-width':.5},g);mk('path',{d:`M${-3*k},${-.6*k}Q0,${-1.6*k} ${3*k},${-.8*k}M${-2.6*k},${1.1*k}Q0,${.3*k} ${3*k},${.9*k}`,stroke:'#a02a0c','stroke-width':.4,fill:'none',opacity:.55},g);mk('circle',{cx:-5*k,r:.8,fill:'#6a3a14'},g);mk('ellipse',{cx:-1.2*k,cy:-1.6*k,rx:1.8*k,ry:.7*k,fill:'#fff',opacity:.55},g)});
put(4,1,g=>{sh(g,10,7.5);mk('ellipse',{rx:9.5,ry:7,fill:'url(#jujube)',stroke:'#3e140c','stroke-width':.8},g);for(let k=0;k<5;k++){const y=-4.5+k*2.2;mk('path',{d:`M${-7+rnd()*2},${y}Q${-2+rnd()*2},${y-1.6} ${2+rnd()},${y}T7,${y+.4}`,stroke:'#2c0e08','stroke-width':.6,fill:'none',opacity:.55},g)}mk('circle',{cx:-9,r:1.3,fill:'#2a0d07'},g);mk('ellipse',{cx:-3,cy:-3.4,rx:3.6,ry:1.4,fill:'#fff',opacity:.3},g)});
put(5,1,g=>{const R=8+rnd()*3;sh(g,R,R*.9);mk('path',{d:irr(R,11,.22),fill:'url(#gin)',stroke:'#b89448','stroke-width':1.3},g);mk('path',{d:irr(R*.72,9,.2),fill:'none',stroke:'#cdb06a','stroke-width':.7,opacity:.85},g);mk('path',{d:irr(R*.4,7,.25),fill:'none',stroke:'#c9a95e','stroke-width':.6,opacity:.8},g);for(let k=0;k<8;k++){const a=rnd()*6.283,q=rnd()*R*.5;mk('circle',{cx:Math.cos(a)*q,cy:Math.sin(a)*q,r:.5,fill:'#a98a3e',opacity:.6},g)}mk('ellipse',{cx:-R*.3,cy:-R*.4,rx:R*.3,ry:R*.12,fill:'#fff',opacity:.35},g)});
put(3,1,g=>{sh(g,12.5,12);mk('circle',{r:12,fill:'#5e3f2b',stroke:'#34231a','stroke-width':1},g);mk('circle',{r:9,fill:'none',stroke:'#7a5640','stroke-width':.8,opacity:.7},g);mk('path',{d:'M-9-3L-3 0L-1-7M-1-7L4-2L9-5M-8 4L-2 3L0 9M3 3L7 8M4-2L3 3',stroke:'#e2cdb0','stroke-width':1.3,fill:'none',opacity:.85,'stroke-linecap':'round','stroke-linejoin':'round'},g);mk('ellipse',{cx:-4,cy:-6,rx:5,ry:2,fill:'#fff',opacity:.16},g)});
put(6,1,g=>{const l=5+rnd()*4,w=2.4+rnd()*.8,wh=rnd()<.3;sh(g,l,w);mk('rect',{x:-l,y:-w,width:l*2,height:w*2,rx:w,fill:wh?'#eef0c8':'url(#scal)',stroke:wh?'#b9c188':'#3d6b22','stroke-width':.6},g);mk('ellipse',{cx:l-.8,rx:w*.55,ry:w*.85,fill:wh?'#fbfcea':'#d2e79b',stroke:'#7fb349','stroke-width':.4},g);mk('path',{d:`M${-l*.7},${-w*.5}H${l*.5}`,stroke:'#fff','stroke-width':.6,opacity:.4},g)});
const bb=$('bubbles'),mobileMotion=matchMedia('(max-width:640px)').matches;
for(let i=0;i<(mobileMotion?20:42);i++){const angle=rnd()*Math.PI*2,rad=Math.sqrt(rnd())*137,x=230+Math.cos(angle)*rad,y=265+Math.sin(angle)*rad,r=3+rnd()*5,g=mk('g',{class:'xx-b'},bb);mk('circle',{cx:x,cy:y,r},g);mk('circle',{cx:x-r*.3,cy:y-r*.35,r:r*.28,fill:'#fff','fill-opacity':.85,stroke:'none'},g);g.style.animationDelay=(-rnd()*3.4)+'s'}
// beef: raw / cooked / sauced slices and rolls (generated detail)
(function(){
 let q=11;const R=()=>(q=q*16807%2147483647)/2147483647,U=(a,b)=>a+(b-a)*R(),f=n=>n.toFixed(1);
 function wave(x0,y0,x1,y1,n,amp){let d='M'+f(x0)+' '+f(y0);for(let i=1;i<=n;i++){const t=i/n,t0=(i-.5)/n;d+='Q'+f(x0+(x1-x0)*t0)+' '+f(y0+(y1-y0)*t0+U(-amp,amp))+' '+f(x0+(x1-x0)*t)+' '+f(y0+(y1-y0)*t+(i<n?U(-amp*.6,amp*.6):0))}return d}
 function marble(g,col,n,wmax,opMin){for(let i=0;i<n;i++){const x=U(-24,12),y=U(-12,12),len=U(11,26),ang=U(-.5,.5),x1=x+len*Math.cos(ang),y1=y+len*Math.sin(ang),w=U(.35,wmax);mk('path',{d:wave(x,y,x1,y1,3+(R()*3|0),1.6),stroke:col,'stroke-width':w.toFixed(2),'stroke-opacity':U(opMin,.95).toFixed(2),fill:'none','stroke-linecap':'round'},g);const nb=R()*3|0;for(let k=0;k<nb;k++){const t=U(.2,.85),bx=x+(x1-x)*t,by=y+(y1-y)*t,ba=ang+(R()<.5?-1:1)*U(.5,1),bl=U(4,10);mk('path',{d:wave(bx,by,bx+bl*Math.cos(ba),by+bl*Math.sin(ba),2,1),stroke:col,'stroke-width':(w*.55).toFixed(2),'stroke-opacity':.6,fill:'none','stroke-linecap':'round'},g)}}
  for(let i=0;i<3;i++)mk('ellipse',{cx:U(-16,16),cy:U(-9,9),rx:U(4,8),ry:U(.9,1.8),fill:col,opacity:.28,transform:`rotate(${U(-25,25)|0})`,filter:'url(#blur1)'},g)}
 function fibers(g,col,op,step){for(let y=-18;y<=18;y+=step){const yy=y+U(-.8,.8),sl=U(-2,2);mk('path',{d:`M-31 ${f(yy-sl)}Q0 ${f(yy+U(-1.4,1.4))} 31 ${f(yy+sl)}`,stroke:col,'stroke-width':U(.22,.4).toFixed(2),'stroke-opacity':(op*U(.5,1)).toFixed(2),fill:'none'},g)}}
 function folds(g,dark,light,n,dk,lt){for(let i=0;i<n;i++){const x0=U(-26,-8),y0=U(-12,12),d=wave(x0,y0,x0+U(18,34),y0+U(-5,5),3,2.5);mk('path',{d,stroke:dark,'stroke-width':U(1.6,3).toFixed(1),fill:'none',opacity:dk,filter:'url(#blur1)','stroke-linecap':'round'},g);mk('path',{d,transform:'translate(-1 -1.4)',stroke:light,'stroke-width':U(.5,1.1).toFixed(1),fill:'none',opacity:lt,filter:'url(#blur1)','stroke-linecap':'round'},g)}}
 const raw=$('slice'),cook=$('sliceK'),sau=$('sliceS');
 // ---- raw
 function buildRaw(raw){const rb=mk('g',{filter:'url(#meatR)'},raw);
 mk('use',{href:'#sliceC',fill:'#8f2630',transform:'translate(0 2.6)'},rb);
 mk('use',{href:'#sliceC',fill:'url(#rawG)',stroke:'#b23c48','stroke-width':.9},rb);
 mk('use',{href:'#sliceC',fill:'none',stroke:'#f7dcd4','stroke-width':1.3,'stroke-opacity':.55,'stroke-dasharray':'20 12 8 26 14 30'},rb);
 const rc=mk('g',{'clip-path':'url(#sClip)'},raw);
 fibers(rc,'#6e0f1a',.28,2.2);
 mk('use',{href:'#sliceC',fill:'none',stroke:'#ff9aa0','stroke-width':3.2,opacity:.35},rc);
 marble(rc,'#fbe6df',7,1.9,.55);folds(rc,'#4a0610','#ffc9c9',5,.34,.4);
 mk('rect',{x:-32,y:-20,width:64,height:40,fill:'url(#shade)'},rc);
 mk('path',{d:'M-18 -9Q-8 -14 3 -12',stroke:'#fff','stroke-width':1.2,opacity:.5,fill:'none','stroke-linecap':'round',filter:'url(#blur1)'},raw);
 mk('ellipse',{cx:12,cy:-6,rx:5,ry:1.4,fill:'#fff',opacity:.28,transform:'rotate(-14 12 -6)',filter:'url(#blur1)'},raw);
 }buildRaw(raw);buildRaw($('sliceV1'));buildRaw($('sliceV2'));
 // ---- cooked
 const cb=mk('g',{filter:'url(#meatK)'},cook);
 mk('use',{href:'#sliceC',fill:'#5f372a',transform:'translate(0 2.6)'},cb);
 mk('use',{href:'#sliceC',fill:'url(#cookG)',stroke:'#5c3425','stroke-width':1},cb);
 mk('use',{href:'#sliceC',fill:'none',stroke:'#3b1f14','stroke-width':1.6,'stroke-opacity':.4,'stroke-dasharray':'18 9 26 12'},cb);
 const cc=mk('g',{'clip-path':'url(#sClip)'},cook);
 for(let i=0;i<5;i++)mk('ellipse',{cx:U(-18,18),cy:U(-9,9),rx:U(4,9),ry:U(2.5,5),fill:'#4b2a1b',opacity:U(.12,.26).toFixed(2),transform:`rotate(${U(-30,30)|0})`,filter:'url(#blur1)'},cc);
 for(let i=0;i<4;i++)mk('ellipse',{cx:U(-18,18),cy:U(-9,9),rx:U(3,7),ry:U(2,4),fill:'#c8a98d',opacity:.2,transform:`rotate(${U(-30,30)|0})`,filter:'url(#blur1)'},cc);
 fibers(cc,'#3e2116',.34,1.9);marble(cc,'#f1deb8',6,2.2,.5);folds(cc,'#2c140b','#e6c6a6',8,.4,.35);
 mk('rect',{x:-32,y:-20,width:64,height:40,fill:'url(#shade)'},cc);
 for(let i=0;i<6;i++){const x=U(-18,18),y=U(-9,9),r=U(.5,1.1);mk('circle',{cx:x,cy:y,r,fill:'rgba(255,220,170,.35)',stroke:'rgba(255,235,200,.5)','stroke-width':.2},cook);mk('circle',{cx:x-r*.3,cy:y-r*.3,r:r*.28,fill:'#fff',opacity:.8},cook)}
 mk('path',{d:'M-18 -9Q-8 -14 3 -12',stroke:'#fff','stroke-width':1,opacity:.22,fill:'none','stroke-linecap':'round',filter:'url(#blur1)'},cook);
 // ---- sauced (sesame sauce coat with garnish)
 const sc=mk('g',{'clip-path':'url(#sClip2)'},sau);
 mk('use',{href:'#sliceC',fill:'url(#sauceG)',transform:'scale(.99)'},sc);
 for(let i=0;i<6;i++)mk('ellipse',{cx:U(-20,20),cy:U(-10,10),rx:U(4,9),ry:U(2,4.5),fill:'#c9955c',opacity:.35,transform:`rotate(${U(-30,30)|0})`,filter:'url(#blur1)'},sc);
 for(let i=0;i<4;i++)mk('ellipse',{cx:U(-20,20),cy:U(-10,10),rx:U(3,7),ry:U(2,4),fill:'#4e2a12',opacity:.3,transform:`rotate(${U(-30,30)|0})`,filter:'url(#blur1)'},sc);
 for(let i=0;i<16;i++)mk('ellipse',{cx:U(-24,24),cy:U(-12,12),rx:1.2,ry:.7,fill:'#f2e6c4',stroke:'#b39a62','stroke-width':.15,transform:`rotate(${U(0,180)|0} 0 0)`},sc);
 for(let i=0;i<6;i++){const x=U(-22,22),y=U(-11,11);mk('circle',{cx:x,cy:y,r:.9,fill:'#7fb348',stroke:'#3e7a22','stroke-width':.2},sc);mk('circle',{cx:x,cy:y,r:.4,fill:'#d6eaa0'},sc)}
 for(let i=0;i<6;i++)mk('circle',{cx:U(-22,22),cy:U(-11,11),r:U(.6,1),fill:'#b3200f'},sc);
 for(let i=0;i<4;i++)mk('ellipse',{cx:U(-22,22),cy:U(-11,11),rx:1.1,ry:.7,fill:'#efe0a8'},sc);
 for(let i=0;i<3;i++)mk('ellipse',{cx:U(-14,12),cy:U(-9,6),rx:U(3,6),ry:U(1,1.6),fill:'#fff',opacity:.3,transform:`rotate(${U(-20,10)|0})`,filter:'url(#blur1)'},sc);
 })();
const st=$('stack');
function leaf(){const N=13;let d='M0 6';for(let i=0;i<=N;i++){const a=(-160+i*140/N)*Math.PI/180,r=(i%2?6.2:8.6)*(.85+rnd()*.3);d+='L'+(Math.cos(a)*r).toFixed(1)+' '+(Math.sin(a)*r).toFixed(1)}return d+'Z'}
const VAR=['#slice','#sliceV1','#sliceV2'],NP=14;
for(let k=1;k<NP;k++){const a=22+k*360/NP+(((k*37)%5)-2)*1.2,rc=43+((k*53)%7)*.8,sc=1.32+((k*29)%5)*.024,fl=k%2?1:-1,g=mk('g',{filter:'url(#ds)'},st);mk('use',{href:VAR[k%3],transform:`translate(444 446) rotate(${a.toFixed(1)}) translate(${rc.toFixed(1)} 0) scale(${(fl*sc).toFixed(3)} ${(sc*.84).toFixed(3)})`},g)}
const ts=mk('use',{href:'#slice',filter:'url(#ds)',transform:'translate(487 463.5) rotate(22) skewY(9) scale(1.32 1.05)'},st);
{const g=mk('g',{transform:'translate(444 446)'},st);mk('ellipse',{cx:1.5,cy:3,rx:11,ry:9,fill:'#000',opacity:.3,filter:'url(#blur3)'},g);
 const P=[...Array(9)].map((_,i)=>{const a=i/9*6.283,r=8.4+((i*37)%5)*.55;return[Math.cos(a)*r,Math.sin(a)*r*.88]}),mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 let m0=mid(P[0],P[1]),d=`M${m0[0].toFixed(1)} ${m0[1].toFixed(1)}`;for(let i=1;i<=9;i++){const c=P[i%9],m=mid(c,P[(i+1)%9]);d+=`Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`}
 mk('path',{d:d+'Z',fill:'url(#wasG)',stroke:'#5d8a22','stroke-width':.4},g);
 for(let i=0;i<18;i++){const rr=Math.sqrt((i+1)/18);mk('circle',{cx:(Math.cos(i*2.4)*rr*7).toFixed(1),cy:(Math.sin(i*2.4)*rr*6).toFixed(1),r:(.5+(i%3)*.25).toFixed(2),fill:i%2?'#d5ec97':'#5f8f24',opacity:.55},g)}
 mk('ellipse',{cx:-3,cy:-4,rx:4,ry:1.8,fill:'#fff',opacity:.4,transform:'rotate(-20 -3 -4)'},g)}
// bowl toppings
const tops=$('tops'),items=[];
// Falling particles use lightweight per-piece shading; avoid a moving group filter.
function scatter(n,a,b,R,draw,d=.1){for(let i=0;i<n;i++){const r=Math.sqrt(rnd())*R,th=rnd()*6.283,el=mk('g',{},tops);draw(el,i);const start=a+i/n*(b-a)*.6;items.push({el,x:Math.cos(th)*r,y:Math.sin(th)*r,a:start,b:start+(b-a)*.4,rot:rnd()*360,dx:(rnd()-.5)*70,d})}}
// minced garlic: pale, irregular crumbs
scatter(26,.27,.35,62,e=>{for(let k=0;k<3;k++){const g=mk('g',{transform:`translate(${(rnd()-.5)*9} ${(rnd()-.5)*9}) rotate(${rnd()*360|0}) scale(${1+rnd()*.5} ${.65+rnd()*.35})`},e),R=1.5+rnd()*1.7;mk('path',{d:irr(R,6+(rnd()*3|0),.38),fill:pick(['#f9f0cf','#efe0a8','#f4e8bc']),stroke:'#c7ad68','stroke-width':.3,'stroke-opacity':.85},g);mk('path',{d:`M${-R*.5} ${-R*.1}Q0 ${-R*.7} ${R*.55} ${-R*.2}`,stroke:'#fffdf0','stroke-width':.5,fill:'none',opacity:.85,'stroke-linecap':'round'},g)}},.55);
// scallion rings: green skin, pale flesh, hollow core
scatter(40,.35,.42,63,e=>{const w=rnd()<.2,R=2.6+rnd()*1.7,g=mk('g',{transform:`scale(1 ${(.62+rnd()*.38).toFixed(2)})`},e);mk('circle',{r:R,fill:w?'#ecebc4':'#2f7a22',stroke:w?'#b6b88a':'#1f5416','stroke-width':.4},g);mk('circle',{r:R*.84,fill:w?'#f8f8e2':'#8ec458'},g);mk('circle',{r:R*.56,fill:w?'#fffff0':'#cfe79c',stroke:w?'#d7d9ae':'#a3c870','stroke-width':.35},g);mk('circle',{r:R*.26,fill:w?'#e8e8c4':'#b2d27c',opacity:.8},g);mk('path',{d:`M${-R*.75} ${-R*.45}Q0 ${-R} ${R*.75} ${-R*.45}`,stroke:'#fff','stroke-width':.5,fill:'none',opacity:.5,'stroke-linecap':'round'},g)},.12);
// cilantro: torn frilly leaf bits and a few stems
scatter(22,.42,.48,58,e=>{const g=mk('g',{transform:`scale(${(.8+rnd()*.7).toFixed(2)})`},e);if(rnd()<.28){const l=4+rnd()*4;mk('path',{d:`M${-l} 0L${l} ${(rnd()*1.4-.7).toFixed(1)}`,stroke:'#86b85a','stroke-width':1.2,'stroke-linecap':'round',fill:'none'},g);mk('path',{d:`M${-l} -.3H${l}`,stroke:'#cbe7a0','stroke-width':.4,opacity:.7},g);return}const R=3+rnd()*2.2;mk('path',{d:irr(R,10,.46),fill:pick(['#3e8a30','#4a9a38','#2f7426']),stroke:'#1f5018','stroke-width':.4,'stroke-linejoin':'round'},g);mk('path',{d:`M0 ${R*.6}L0 ${-R*.5}M0 ${R*.1}L${-R*.5} ${-R*.3}M0 ${R*.1}L${R*.5} ${-R*.3}`,stroke:'#b6dd88','stroke-width':.45,fill:'none',opacity:.75,'stroke-linecap':'round'},g);mk('ellipse',{cx:-R*.3,cy:-R*.4,rx:R*.35,ry:R*.14,fill:'#fff',opacity:.18},g)},.08);
// sliced chili rings: skin, flesh, seed cavity (a few green)
scatter(10,.48,.55,64,e=>{const gr=rnd()<.22,R=2.8+rnd()*1.6,g=mk('g',{transform:`scale(1 ${(.6+rnd()*.4).toFixed(2)})`},e);mk('circle',{r:R,fill:gr?'#4b9a2a':pick(['#c8200f','#d8341d','#b81a0c']),stroke:gr?'#2f6e1c':'#7a0e06','stroke-width':.45},g);mk('circle',{r:R*.84,fill:gr?'#79b94a':'#e14a2a'},g);mk('circle',{r:R*.62,fill:gr?'#e5efbf':'#f7dfa6'},g);for(let k=0;k<4;k++){const a=k*1.57+rnd();mk('ellipse',{rx:.8,ry:.45,fill:'#fff6cf',stroke:'#d9bc70','stroke-width':.2,transform:`translate(${(Math.cos(a)*R*.3).toFixed(2)} ${(Math.sin(a)*R*.3).toFixed(2)}) rotate(${rnd()*180|0})`},g)}mk('path',{d:`M${-R*.4} 0H${R*.4}`,stroke:'#d9a65a','stroke-width':.3,opacity:.6},g);mk('path',{d:`M${-R*.7} ${-R*.45}Q0 ${-R*.98} ${R*.7} ${-R*.45}`,stroke:'#fff','stroke-width':.55,fill:'none',opacity:.45,'stroke-linecap':'round'},g)},.35);
// dried chili flakes
scatter(6,.485,.555,64,e=>{mk('path',{d:irr(1.1+rnd()*1.1,6,.4),fill:pick(['#a3170c','#8f1208','#c42a14']),stroke:'rgba(60,5,2,.4)','stroke-width':.2,transform:`rotate(${rnd()*360|0})`},e)},.4);
// toasted sesame: teardrop seeds
scatter(44,.49,.56,64,e=>{const t=rnd()<.35,g=mk('g',{transform:`rotate(${rnd()*180|0}) scale(${(.9+rnd()*.5).toFixed(2)})`},e);mk('path',{d:'M-1.7 0C-1.6-.9 0-1.1 1.8 0C0 1.1-1.6 .9-1.7 0Z',fill:t?'#d8b46a':'#f3e9cb',stroke:t?'#a98238':'#c9b37a','stroke-width':.25},g);mk('path',{d:'M-1 -.25Q0 -.65 1 -.25',stroke:'#fff','stroke-width':.25,fill:'none',opacity:.6},g)},.2);
// chili-oil droplets floating on the sauce
const od=mk('g',{opacity:0});tops.parentNode.insertBefore(od,tops);
for(let i=0;i<30;i++){const r=Math.sqrt(rnd())*72,t=rnd()*6.283,s=1.2+rnd()*3.4,x=Math.cos(t)*r,y=Math.sin(t)*r;mk('circle',{cx:x,cy:y,r:s,fill:'rgba(214,92,30,.3)',stroke:'rgba(255,200,120,.5)','stroke-width':.4},od);mk('circle',{cx:x-s*.3,cy:y-s*.35,r:s*.3,fill:'#fff',opacity:.7},od)}
const rg=mk('g',{});tops.parentNode.insertBefore(rg,tops);items.forEach(it=>it.rg=mk('circle',{r:0,fill:'none',stroke:'rgba(255,240,210,.6)','stroke-width':.8,opacity:0},rg));
// steps
const steps=[[.035,'Sesame paste','Two spoonfuls of sesame paste are the base. Loosen it with a splash of warm water.'],[.18,'Soy sauce','A spoonful of light soy for salt, a few drops of black vinegar for lift.'],[.27,'Garlic','Minced fresh garlic. Do not be shy.'],[.35,'Scallion','Chopped scallion for sweetness and crunch.'],[.42,'Cilantro','Torn cilantro. Leave it out if it is not for you.'],[.48,'Chopped chilies','Add just a small amount of chopped fresh chilies for a gentle kick and a little brightness, then finish with toasted sesame.'],[.56,'Stir','Stir until the sauce turns glossy and loose. Taste, then adjust.'],[.66,'Wait for a rolling boil','The broth must bubble hard before anything goes in.'],[.70,'Pick one slice','Cook one slice at a time so the broth stays hot.'],[.78,'Swish','Swish thin beef in the boiling broth until safely cooked through. Cooking time varies with thickness.'],[.88,'Dip','Coat it lightly. Do not drown it, so you still taste the meat.'],[.94,'Eat','Eat it while it is hot, then repeat. Vegetables and tofu go in after the meat.']];
const cap=$('cap'),cn=$('cn'),ct=$('ct'),cp=$('cp'),playButton=$('play');let cur=-2;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const track=$('how-to'),stage=track.querySelector('.xx-stage');
const distance=()=>Math.max(1,track.offsetHeight-stage.offsetHeight);
const embedded=window.parent!==window;
const hostTrack=embedded?parent.document.getElementById('how-to'):null;
function go(p){
 if(playing)setPlaying(false);
 if(embedded){
  parent.postMessage({type:'xing-how-to-go',progress:cl(p)},location.origin);
 }else{
  scrollTo({top:track.getBoundingClientRect().top+scrollY+cl(p)*distance(),behavior:reduced.matches?'instant':'smooth'});
 }
}
const dots=steps.map((q,k)=>{const b=document.createElement('button');b.type='button';b.title=q[1];b.setAttribute('aria-label',`Step ${k+1}: ${q[1]}`);b.onclick=()=>go(q[0]+.012);$('dots').appendChild(b);return b});
$('prev').onclick=()=>go(cur<=0?0:steps[cur-1][0]+.012);
$('next').onclick=()=>go(cur>=steps.length-1?1:steps[cur+1][0]+.012);
$('replay').onclick=()=>go(0);
const camW=[[0,400,285,.82],[.025,400,285,.82],[.085,595,246,1.58],[.66,595,246,1.58],[.68,540,300,1.34],[.72,462,416,1.22],[.76,444,446,1.26],[.81,330,340,1.34],[.86,230,252,1.42],[.895,340,258,1.34],[.925,520,258,1.3],[.955,595,255,1.42],[1,400,285,.82]];
const chW=[[0,900,650,40,10],[.5,900,650,40,10],[.56,595,255,39,4],[.66,595,255,39,4],[.69,510,360,36,10],[.715,480,461.5,22,8],[.735,480,461.5,22,3],[.75,430,340,36,3],[.79,255,278,36,3],[.83,176,260,36,3],[.88,154,254,36,3],[.91,280,256,37,3],[.935,540,255,38,3],[.955,588,253,39,3],[.98,570,500,43,3],[1,560,700,47,3]];
const bar=$('bar'),svg=$('svg'),cam=$('cam');
const cPaste=H('#bd8e56'),cSoy=H('#6d3a1d'),cChili=H('#8a3519'),cEnd=H('#8f4a24');
const fx=mk('g',{},cam),pf=mk('circle',{r:10,fill:'#fff',filter:'url(#blur)',opacity:0},fx),dr=[];
for(let i=0;i<5;i++)dr.push(mk('ellipse',{rx:2,ry:3.2,opacity:0},fx));

const EV=[.165,.31,.375,.445,.515];
const sdr=[];for(let q=0;q<8;q++)sdr.push(mk('ellipse',{rx:1.1,ry:1.7,fill:'#3b1c0c',stroke:'rgba(255,220,170,.5)','stroke-width':.25,opacity:0},$('soyDrops')));
function draw(p){const T=reduced.matches?0:performance.now()/1000;
 const [cx,cy,s]=path(camW,p);cam.setAttribute('transform',`translate(400 260) scale(${s}) translate(${-cx} ${-cy})`);
 bar.style.transform=`scaleX(${p})`;$('glow').setAttribute('opacity',(.58+.05*Math.sin(T*1.8)+.2*seg(p,.6,.68)).toFixed(3));$('intro').style.opacity=1-seg(p,.02,.07);
 svg.style.setProperty('--boil',.35+.65*ez(seg(p,.6,.68)));$('steam').style.opacity=.3+.7*ez(seg(p,.6,.68));
 // sauce
 const pt=seg(p,.035,.125)**2,soyT=ez(seg(p,.22,.36)),chT=ez(seg(p,.48,.56)),stT=seg(p,.56,.66);
 const stir=ez(stT), angle=stir*Math.PI*2, envelope=Math.sin(Math.PI*stT)**2;
 $('sauce').setAttribute('r',24*ez(seg(p,.13,.17))+58*ez(seg(p,.17,.24)));
 let c=mx(mx(mx(cPaste,cSoy,soyT),cChili,chT*.2),cEnd,ez(stT)*.45);$('sauce').setAttribute('fill',rgb(c));
 $('dollop').setAttribute('transform',`translate(0 ${-(1-pt)*260})`);$('dollop').setAttribute('opacity',cl(pt*4)*(1-seg(p,.14,.18)));
 const sw=Math.sin(Math.PI*seg(p,.18,.27)),sk=cl(sw*3);
 {const th=(112+48*ez(cl(sw*2.4)))*Math.PI/180,tp=-112-(1-sk)*60,bt=$('bottle');
  bt.setAttribute('opacity',cl(sw*4));bt.setAttribute('transform',`translate(${(-56*Math.sin(th)).toFixed(1)} ${(tp+56*Math.cos(th)).toFixed(1)}) rotate(${(th*180/Math.PI).toFixed(1)})`);
  const so=$('soy'),sh2=$('soyHi');
  if(sk>.02){const N=14,y0=tp+2,y1=4;let Lp='',Rp='';for(let q=0;q<=N;q++){const t=q/N,y=lp(y0,y1,t),w=(lp(3.2,1.7,t)+Math.sin(T*16+q*.8)*.3)*sk;Lp+=(q?'L':'M')+(-w).toFixed(2)+' '+y.toFixed(1);Rp='L'+w.toFixed(2)+' '+y.toFixed(1)+Rp}
   so.setAttribute('d',Lp+Rp+'Z');so.setAttribute('opacity',.96);sh2.setAttribute('d',`M-.9 ${y0+6}V${y1}`);sh2.setAttribute('opacity',sk)}else{so.setAttribute('opacity',0);sh2.setAttribute('opacity',0)}
  const pl=$('soyPool'),pg=ez(seg(p,.19,.26)),pv=ez(seg(p,.19,.215))*(1-ez(seg(p,.27,.36)));
  pl.setAttribute('rx',6+36*pg);pl.setAttribute('ry',5.5+34*pg);pl.setAttribute('opacity',.92*pv);
  sdr.forEach((d,q)=>{const k=(T*2.4+q/sdr.length)%1,dir=q%2?1:-1,sp=6+(q*7%11);d.setAttribute('cx',dir*k*sp);d.setAttribute('cy',2-Math.sin(k*Math.PI)*(7+q%3*3));d.setAttribute('opacity',sk>.1?.85*(1-k):0)})}
 $('sgr').setAttribute('opacity',.7*ez(seg(p,.14,.26)));
 // Scroll-reversible falling arcs and continuous stirring flow.
 for(const it of items){
  const u=seg(p,it.a,it.b), land=ez(seg(p,it.b,it.b+.022)), fade=ez(seg(u,0,.16));
  const fall=1-ez(u), dx=it.dx*fall, h=222*fall;
  const squeeze=.09*Math.sin(Math.PI*land), size=1-.18*it.d*land;
  const radius=Math.hypot(it.x,it.y), theta=Math.atan2(it.y,it.x);
  const turn=angle*(.42+.18*(1-radius/72));
  const drift=1-.06*stir+.018*envelope*Math.sin(theta+angle);
  const xx=Math.cos(theta+turn)*radius*drift, yy=Math.sin(theta+turn)*radius*drift;
  const tf=`translate(${(xx+dx).toFixed(2)} ${(yy-h).toFixed(2)}) rotate(${(it.rot+fall*55+turn*180/Math.PI).toFixed(2)}) scale(${(size*(1+squeeze)).toFixed(3)} ${(size*(1-squeeze)).toFixed(3)})`;
  const opacity=fade*(1-.54*it.d*land);
  if(it.lastTF!==tf){it.el.setAttribute('transform',tf);it.lastTF=tf}
  if(it.lastOpacity!==opacity){it.el.setAttribute('opacity',opacity);it.lastOpacity=opacity}
  const k=seg(p,it.b,it.b+.028), ripple=.32*Math.sin(Math.PI*k)**2;
  if(it.lastRipple!==k){it.rg.setAttribute('r',2+8*k);it.rg.setAttribute('cx',it.x);it.rg.setAttribute('cy',it.y);it.rg.setAttribute('opacity',ripple);it.lastRipple=k;}
 }
 // Swirl and chopsticks share the same eased phase, with zero-speed endpoints.
 $('swirl').setAttribute('transform',`rotate(${angle*180/Math.PI})`);
 $('swirl').setAttribute('opacity',.36*envelope);
 {const e=EV.filter(v=>p>=v).pop(),sr=$('sr');if(e!==undefined){const k=seg(p,e,e+.035);sr.setAttribute('r',10+62*k);sr.setAttribute('opacity',Math.sin(Math.PI*k)*.55)}else sr.setAttribute('opacity',0)}
 $('sheen').setAttribute('opacity',.35*ez(stT));od.setAttribute('opacity',.9*ez(seg(p,.2,.28)));
 // chopsticks
 let [x,y,a,o]=path(chW,p);
 if(p>.56&&p<.66){const r=16*envelope;x+=Math.cos(angle)*r;y+=Math.sin(angle)*r*.82;a+=2*Math.sin(angle)*envelope;}
 const sg=ez(seg(p,.79,.885));let sy=0;if(sg>0&&sg<1){const k=sg*Math.PI*4.6,f=Math.sin(Math.PI*sg)**.82;x+=Math.sin(k)*10*f;y+=Math.cos(k)*2.6*f;sy=1}
 $('chop').setAttribute('transform',`translate(${x} ${y}) rotate(${a}) scale(1.38)`);
 $('sA').setAttribute('transform',`rotate(${-o/2})`);$('sB').setAttribute('transform',`rotate(${o/2})`);
 // meat
 const m=$('meat'),pickup=ez(seg(p,.715,.735));m.setAttribute('opacity',pickup*(1-ez(seg(p,.95,.975))));ts.setAttribute('opacity',1-pickup);
 const cook=ez(seg(p,.8,.86)),sauced=ez(seg(p,.915,.935));
 const pd=ez(seg(p,.76,.79))*(1-ez(seg(p,.88,.9))),bd=ez(seg(p,.91,.93))*(1-ez(seg(p,.94,.96))),sd=ez(seg(p,.55,.56))*(1-ez(seg(p,.65,.67)));
 const lift=1-Math.max(pd,bd,sd*.8);
 const meatSize=1.32-.28*ez(seg(p,.735,.79))-.06*pd;
 m.setAttribute('transform',`translate(${x+7} ${y+2}) rotate(${22+sy*Math.sin(sg*12)*3.4}) skewY(${lift*5.6}) scale(${meatSize} ${meatSize*(.80+.20*ez(seg(p,.735,.79)))})`);
 $('shadow').setAttribute('transform',`translate(${x+3+11*lift} ${y+5+16*lift})`);
 const pk=seg(p,.875,.93);pf.setAttribute('cx',x+8);pf.setAttribute('cy',y-8-pk*45);pf.setAttribute('r',10+16*pk);pf.setAttribute('opacity',pk>0&&pk<1?.45*(1-pk):0);
 const w=p<.937?.885:.94,o0=path(chW,w);
 dr.forEach((d,i)=>{const k=seg(p,w+i*.006,w+i*.006+.04);d.setAttribute('cx',o0[0]-14+i*7);d.setAttribute('cy',o0[1]+6+k*k*70);d.setAttribute('fill',w<.9?'#c9993f':'#7b4421');d.setAttribute('opacity',k>0&&k<1?.9*(1-k*k):0)});
 $('mRaw').setAttribute('opacity',1-cook);$('mCook').setAttribute('fill','#a8745a');$('mCook').setAttribute('opacity',cook);$('mSauce').setAttribute('opacity',sauced*.84);
 // ripples
 const r1=$('rip1'),r2=$('rip2');
 if(sy){const k=(sg*6.5)%1;r1.setAttribute('cx',x);r1.setAttribute('cy',y);r1.setAttribute('rx',8+24*k);r1.setAttribute('ry',6+18*k);r1.setAttribute('opacity',.88*(1-k))}else r1.setAttribute('opacity',0);
 const dp=seg(p,.91,.955);if(dp>0&&dp<1){const k=(dp*1.5)%1;r2.setAttribute('cx',595);r2.setAttribute('cy',255);r2.setAttribute('rx',6+20*k);r2.setAttribute('ry',6+20*k);r2.setAttribute('opacity',.85*(1-k))}else r2.setAttribute('opacity',0);
 // caption
 let i=-1;steps.forEach((q,k)=>{if(p>=q[0])i=k});
 $('cue').style.opacity=1-seg(p,.01,.05);
 {const a0=i<0?0:steps[i][0],a1=i<0||i>=steps.length-1?1:steps[i+1][0];$('cm').style.width=(i<0?0:100*seg(p,a0,a1))+'%'}
 if(i!==cur){cur=i;dots.forEach((d,k)=>{d.className=k===i?'on':k<i?'done':'';if(k===i)d.setAttribute('aria-current','step');else d.removeAttribute('aria-current')});$('prev').disabled=i<0;$('next').textContent=i===steps.length-1?'Finish →':'Next →';$('chapter').textContent=i<0?'The hotpot ritual':i<7?'01 / Make your sauce':i<10?'02 / Cook your beef':'03 / Dip & enjoy';if(i<0)cap.classList.remove('on');else{cn.textContent=`Step ${i+1} of ${steps.length}`;ct.textContent=steps[i][1];cp.textContent=steps[i][2];cap.classList.add('on');cap.classList.remove('swap');if(!reduced.matches)for(const el of [ct,cp]){el.getAnimations().forEach(a=>a.cancel());el.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],{duration:330,easing:'ease-out'})}}}
}
// Render the latest scroll position once per frame to keep motion scroll-synchronized.
const AUTOPLAY_DURATION=24000;
let target=0,shown=0,raf=0,visible=false,lastDrawn=-1,playing=false,lastPlaybackTime=0;
function read(){
 const progress=hostTrack
  ?-hostTrack.getBoundingClientRect().top/Math.max(1,hostTrack.offsetHeight-(parent.document.documentElement.clientHeight||parent.innerHeight))
  :-track.getBoundingClientRect().top/distance();
 target=cl(progress);
 if(reduced.matches){shown=target;draw(shown);lastDrawn=shown}else start()
}
function start(){if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(loop)}
function setPlaying(value){
 playing=value;
 lastPlaybackTime=0;
 playButton.textContent=playing?'Pause':'Play';
 playButton.setAttribute('aria-pressed',String(playing));
 if(playing)start();
}
function onScroll(){if(playing)setPlaying(false);read()}
function loop(now){
 raf=0;
 if(playing){
  if(lastPlaybackTime)target=cl(target+(now-lastPlaybackTime)/AUTOPLAY_DURATION);
  lastPlaybackTime=now;
  if(target>=1)setPlaying(false);
 }
 shown=target;
 if(Math.abs(target-lastDrawn)>0.00001){draw(shown);lastDrawn=shown}
 if(playing)start();
}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0}
read();shown=target;draw(shown);lastDrawn=shown;
if(hostTrack){
 parent.addEventListener('scroll',onScroll,{passive:true});
 parent.addEventListener('resize',()=>{if(!playing)read()},{passive:true});
 parent.document.addEventListener('scroll',onScroll,{passive:true,capture:true});
}else{
 addEventListener('scroll',onScroll,{passive:true});
 addEventListener('resize',read,{passive:true});
}
playButton.addEventListener('click',()=>{
 if(playing){setPlaying(false);return}
 if(target>=1)target=0;
 setPlaying(true);
});
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;track.classList.toggle('is-visible',visible);if(visible){read();start()}else stop()}).observe(track);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else if(playing){lastPlaybackTime=0;start()}else{read();start()}});
reduced.addEventListener('change',()=>{stop();playButton.disabled=reduced.matches;if(playing)setPlaying(false);read();start()});
playButton.disabled=reduced.matches;
