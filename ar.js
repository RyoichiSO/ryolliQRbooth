/* Face filters: MediaPipe Face Mesh finds the face, and the stickers below are drawn with
   plain canvas paths, so there are no image files to load. Everything is anchored to the
   eyes (eye-to-eye distance = 1 unit) so it scales, tilts and follows the head. */
const AR=(()=>{
  const INK='#1E130E',BLUE='#8EBADC',YEL='#F7D88D',CREAM='#F8F5ED';
  const TAU=Math.PI*2;
  let fm=null,ready=false,loading=null,faces=[],poses=[],seen=0,sending=false,sticker='None',onStatus=()=>{};

  /* ---------- face finding ---------- */
  function load(){
    if(loading)return loading;
    onStatus('Loading face tracking… (a few seconds the first time)');
    loading=new Promise((res,rej)=>{
      const s=document.createElement('script');s.src='vendor/face_mesh/face_mesh.js';
      s.onload=async()=>{try{
        fm=new FaceMesh({locateFile:f=>'vendor/face_mesh/'+f});
        fm.setOptions({maxNumFaces:3,refineLandmarks:false,minDetectionConfidence:.5,minTrackingConfidence:.5});
        fm.onResults(r=>{faces=r.multiFaceLandmarks||[];if(faces.length)seen=performance.now()});
        await fm.initialize();ready=true;onStatus('');res()}catch(e){console.error(e);rej(e)}};
      s.onerror=()=>rej(new Error('script'));document.head.appendChild(s);
    }).catch(e=>{console.error('face tracking failed to load',e);loading=null;onStatus('Couldn’t load face tracking. Check the connection and pick a filter again.');throw e});
    return loading;
  }
  async function detect(src){
    if(!ready||sending)return;sending=true;
    try{await fm.send({image:src})}catch(e){}
    sending=false}

  /* ---------- pose: where the face is, how big, how tilted ---------- */
  function poseOf(L,W,H){
    const P=i=>({x:L[i].x*W,y:L[i].y*H});
    const a=P(33),b=P(263),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const u=Math.hypot(b.x-a.x,b.y-a.y),ang=Math.atan2(b.y-a.y,b.x-a.x),ca=Math.cos(-ang),sa=Math.sin(-ang);
    const loc=i=>{const p=P(i),dx=p.x-mid.x,dy=p.y-mid.y;return{x:(dx*ca-dy*sa)/u,y:(dx*sa+dy*ca)/u}};
    const f={mid,u,ang,
      fh:loc(10),ch:loc(152),cl:loc(234),cr:loc(454),nose:loc(1),nb:loc(2),ul:loc(0),
      lm:loc(61),rm:loc(291),br:loc(168),chL:loc(50),chR:loc(280),
      open:Math.hypot(L[13].x*W-L[14].x*W,L[13].y*H-L[14].y*H)/u};
    f.fw=f.cr.x-f.cl.x;f.fcx=(f.cl.x+f.cr.x)/2;return f}
  function lerpPose(p,n,k){
    if(!p)return n;
    const m=(a,b)=>a+(b-a)*k;
    p.mid={x:m(p.mid.x,n.mid.x),y:m(p.mid.y,n.mid.y)};p.u=m(p.u,n.u);
    let d=n.ang-p.ang;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;p.ang+=d*k;
    for(const key of['fh','ch','cl','cr','nose','nb','ul','lm','rm','br','chL','chR'])p[key]={x:m(p[key].x,n[key].x),y:m(p[key].y,n[key].y)};
    p.open=m(p.open,n.open);p.fw=p.cr.x-p.cl.x;p.fcx=(p.cl.x+p.cr.x)/2;return p}

  /* ---------- little drawing helpers (unit space: eye distance = 1) ---------- */
  const LW=.045;
  function inked(c,fill,fn,lw){c.beginPath();fn(c);if(fill){c.fillStyle=fill;c.fill()}c.lineWidth=lw||LW;c.strokeStyle=INK;c.lineJoin=c.lineCap='round';c.stroke()}
  function star(c,x,y,r,rot,fill){ // 4 point sparkle
    c.save();c.translate(x,y);c.rotate(rot||0);c.beginPath();
    for(let i=0;i<8;i++){const a=i*Math.PI/4,rr=i%2?r*.32:r;c.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}
    c.closePath();c.fillStyle=fill||'#fff';c.fill();c.restore()}
  function heart(c,x,y,s,fill,ink){
    c.save();c.translate(x,y);c.scale(s,s);c.beginPath();
    c.moveTo(0,.35);c.bezierCurveTo(-.7,-.1,-.45,-.7,0,-.3);c.bezierCurveTo(.45,-.7,.7,-.1,0,.35);c.closePath();
    c.fillStyle=fill;c.fill();if(ink){c.lineWidth=.16;c.strokeStyle=INK;c.lineJoin='round';c.stroke()}c.restore()}
  function whiskers(c,x,y,dir,t,n){
    c.strokeStyle=INK;c.lineWidth=.03;c.lineCap='round';
    for(let i=0;i<n;i++){const a=(i-(n-1)/2)*.22+Math.sin(t*3+i)*.015;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+dir*Math.cos(a)*.62,y+Math.sin(a)*.62+.02*(i-1));c.stroke()}}
  const mirrorX=(c,fn)=>{fn(c);c.save();c.scale(-1,1);fn(c);c.restore()};

  /* ---------- the stickers ---------- */
  const STICKERS={
    Pirate(c,f,t){
      // hat
      const w=f.fw*1.06,x=f.fcx,by=f.fh.y+.14,bob=Math.sin(t*2)*.012;
      c.save();c.translate(x,by+bob);
      inked(c,'#2A1D17',c=>{ // crown of the hat
        c.moveTo(-w*.46,0);c.bezierCurveTo(-w*.5,-w*.38,-w*.22,-w*.6,0,-w*.6);
        c.bezierCurveTo(w*.22,-w*.6,w*.5,-w*.38,w*.46,0);c.closePath()});
      inked(c,'#3A2A22',c=>{ // curved brim with upturned tips
        c.moveTo(-w*.62,-w*.2);c.quadraticCurveTo(-w*.55,w*.1,-w*.3,w*.06);
        c.quadraticCurveTo(0,w*.14,w*.3,w*.06);c.quadraticCurveTo(w*.55,w*.1,w*.62,-w*.2);
        c.quadraticCurveTo(w*.5,-w*.02,w*.4,-w*.06);c.quadraticCurveTo(0,w*.0,-w*.4,-w*.06);
        c.quadraticCurveTo(-w*.5,-w*.02,-w*.62,-w*.2);c.closePath()});
      inked(c,YEL,c=>{c.moveTo(-w*.4,-w*.075);c.quadraticCurveTo(0,w*.0,w*.4,-w*.075);c.lineTo(w*.4,-w*.03);c.quadraticCurveTo(0,w*.05,-w*.4,-w*.03);c.closePath()},.03);
      // skull + bones
      c.save();c.translate(0,-w*.27);
      c.strokeStyle=CREAM;c.lineWidth=.05;c.lineCap='round';
      c.beginPath();c.moveTo(-.17,.13);c.lineTo(.17,.24);c.moveTo(.17,.13);c.lineTo(-.17,.24);c.stroke();
      inked(c,CREAM,c=>{c.arc(0,0,.14,0,TAU)},.03);
      inked(c,CREAM,c=>{c.rect(-.07,.08,.14,.08)},.03);
      c.fillStyle=INK;c.beginPath();c.arc(-.055,-.01,.034,0,TAU);c.arc(.055,-.01,.034,0,TAU);c.fill();
      c.restore();c.restore();
      // eye patch over the left-side eye + strap
      c.strokeStyle=INK;c.lineWidth=.06;c.lineCap='round';
      c.beginPath();c.moveTo(-.5-.22,-.12);c.lineTo(f.cl.x-.05,-.42);c.moveTo(-.5+.2,-.14);c.lineTo(f.cr.x+.04,-.5);c.stroke();
      inked(c,'#15100d',c=>{c.ellipse(-.5,.02,.27,.23,-.2,0,TAU)});
      c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.ellipse(-.58,-.05,.07,.04,-.5,0,TAU);c.fill();
      // curly mustache
      STICKERS.Mustache(c,f,t,.8);
      // swinging gold earring on the right side
      const ex=f.cr.x-.02,ey=f.nose.y-.12,sw=Math.sin(t*3)*.25;
      c.save();c.translate(ex,ey);c.rotate(sw);
      inked(c,YEL,c=>{c.arc(0,.14,.09,0,TAU)},.035);c.restore();
    },
    Mustache(c,f,t,k){
      k=k||1;const y=f.nb.y+(f.ul.y-f.nb.y)*.22,x=(f.nose.x+f.ul.x)/2,tw=Math.sin(t*4)*.07;
      c.save();c.translate(x,y);c.scale(k,k);
      const half=c=>{ // right half; the left one is its mirror image
        c.moveTo(0,-.07);
        c.bezierCurveTo(.1,-.15,.3,-.15,.43,-.07);
        c.bezierCurveTo(.5,-.03,.56,-.08,.58,-.2-tw);          // tip curling up
        c.bezierCurveTo(.64,-.02,.52,.12,.34,.09);
        c.bezierCurveTo(.2,.07,.12,.15,0,.12)};
      c.beginPath();half(c);c.save();c.scale(-1,1);half(c);c.restore();c.closePath();
      c.fillStyle='#3a2418';c.fill();c.lineWidth=LW;c.strokeStyle=INK;c.lineJoin='round';c.stroke();
      c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=.025;c.beginPath();
      c.moveTo(.06,-.03);c.quadraticCurveTo(.25,-.07,.4,-.02);c.moveTo(-.06,-.03);c.quadraticCurveTo(-.25,-.07,-.4,-.02);c.stroke();
      c.restore()},
    Crown(c,f,t){
      const w=f.fw*.85,x=f.fcx,by=f.fh.y+.1;
      c.save();c.translate(x,by);
      inked(c,'#F2BE3A',c=>{
        c.moveTo(-w/2,0);c.lineTo(-w/2-.03,-w*.52);c.lineTo(-w*.26,-w*.28);c.lineTo(-w*.13,-w*.62);
        c.lineTo(0,-w*.3);c.lineTo(w*.13,-w*.62);c.lineTo(w*.26,-w*.28);c.lineTo(w/2+.03,-w*.52);c.lineTo(w/2,0);c.closePath()});
      inked(c,'#E8A21F',c=>{c.rect(-w/2,-.04,w,.14)},.035);
      [[-w*.3,'#D9544B'],[0,BLUE],[w*.3,'#D9544B']].forEach(([gx,col])=>inked(c,col,c=>{c.arc(gx,.03,.045,0,TAU)},.025));
      [[-w/2-.03,-w*.52],[-w*.13,-w*.62],[w*.13,-w*.62],[w/2+.03,-w*.52]].forEach(([px,py],i)=>inked(c,'#fff',c=>{c.arc(px,py,.04,0,TAU)},.025));
      c.restore();
      for(let i=0;i<6;i++){const ph=t*2+i*1.9,s=Math.max(0,Math.sin(ph));
        star(c,f.fcx+Math.cos(i*2.4)*w*.75,by-w*.25-Math.abs(Math.sin(i*1.7))*w*.5,.05+s*.11,t+i,'#fff')}},
    Bunny(c,f,t){
      const x=f.fcx,by=f.fh.y+.1,h=f.fw*.78;
      [-1,1].forEach((s,i)=>{
        c.save();c.translate(x+s*f.fw*.22,by);
        c.rotate(s*.16+Math.sin(t*2.2+i*1.2)*.07+(i?Math.max(0,Math.sin(t*.9))*.12:0));
        inked(c,'#fbf8f2',c=>{c.ellipse(0,-h*.5,h*.17,h*.5,0,0,TAU)});
        c.fillStyle='#f5a9b8';c.beginPath();c.ellipse(0,-h*.48,h*.085,h*.36,0,0,TAU);c.fill();
        c.restore()});
      // nose, teeth, whiskers
      const nx=f.nose.x,ny=f.nose.y+.02;
      inked(c,'#fbf8f2',c=>{c.rect(nx-.085,f.ul.y+.02,.08,.11);c.rect(nx+.005,f.ul.y+.02,.08,.11)},.025);
      inked(c,'#f08ba0',c=>{c.moveTo(nx-.09,ny-.06);c.quadraticCurveTo(nx,ny-.1,nx+.09,ny-.06);c.quadraticCurveTo(nx+.07,ny+.03,nx,ny+.06);c.quadraticCurveTo(nx-.07,ny+.03,nx-.09,ny-.06)},.03);
      whiskers(c,nx-.18,ny+.06,-1,t,3);whiskers(c,nx+.18,ny+.06,1,t,3)},
    Cat(c,f,t){
      const x=f.fcx,by=f.fh.y+.14,w=f.fw;
      [-1,1].forEach((s,i)=>{
        c.save();c.translate(x+s*w*.34,by);c.rotate(s*.22+(i?Math.pow(Math.max(0,Math.sin(t*1.3)),12)*.16:0));
        inked(c,'#c9b49a',c=>{c.moveTo(-w*.17,0);c.lineTo(-w*.02*s,-w*.5);c.lineTo(w*.17,0);c.closePath()});
        c.fillStyle='#f5a9b8';c.beginPath();c.moveTo(-w*.09,-.02);c.lineTo(-w*.015*s,-w*.33);c.lineTo(w*.09,-.02);c.closePath();c.fill();
        c.restore()});
      const nx=f.nose.x,ny=f.nose.y;
      inked(c,'#f08ba0',c=>{c.moveTo(nx-.08,ny-.04);c.lineTo(nx+.08,ny-.04);c.lineTo(nx,ny+.06);c.closePath()},.03);
      c.strokeStyle=INK;c.lineWidth=.03;c.lineCap='round';c.beginPath();
      c.moveTo(nx,ny+.06);c.lineTo(nx,ny+.11);c.moveTo(nx,ny+.11);c.quadraticCurveTo(nx-.07,ny+.17,nx-.13,ny+.1);c.moveTo(nx,ny+.11);c.quadraticCurveTo(nx+.07,ny+.17,nx+.13,ny+.1);c.stroke();
      whiskers(c,nx-.2,ny+.07,-1,t,3);whiskers(c,nx+.2,ny+.07,1,t,3)},
    Shades(c,f,t){
      const y=.03,r=.38,lens=(cx)=>{
        c.beginPath();c.moveTo(cx-r,y-.2);c.lineTo(cx+r,y-.2);c.quadraticCurveTo(cx+r+.02,y+.3,cx+r*.15,y+.3);
        c.quadraticCurveTo(cx-r*.6,y+.34,cx-r,y-.2);c.closePath()};
      c.strokeStyle=INK;c.lineWidth=.06;c.lineCap='round';
      c.beginPath();c.moveTo(-.5-r,y-.14);c.lineTo(f.cl.x-.04,y-.12);c.moveTo(.5+r,y-.14);c.lineTo(f.cr.x+.04,y-.12);c.moveTo(-.5+r,y-.1);c.quadraticCurveTo(0,y-.22,.5-r,y-.1);c.stroke();
      [-.5,.5].forEach(cx=>{
        lens(cx);c.fillStyle='#17110e';c.fill();c.lineWidth=.05;c.strokeStyle=INK;c.lineJoin='round';c.stroke();
        c.save();lens(cx);c.clip();
        const gx=cx-r+((t*.55)%2.4-.6)*r*1.6;   // shine sweeping across
        c.fillStyle='rgba(142,186,220,.65)';c.save();c.translate(gx,y);c.rotate(.5);c.fillRect(-.05,-.6,.1,1.2);c.fillRect(.1,-.6,.04,1.2);c.restore();
        c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.ellipse(cx-r*.45,y-.08,.1,.05,-.4,0,TAU);c.fill();
        c.restore()})},
    Party(c,f,t){
      const x=f.fcx+.08,by=f.fh.y+.14,w=f.fw*.72,h=f.fw*1.05,sw=Math.sin(t*3)*.015;
      c.save();c.translate(x,by);
      inked(c,BLUE,c=>{c.moveTo(-w/2,0);c.lineTo(0+sw*8,-h);c.lineTo(w/2,0);c.closePath()});
      c.save();c.beginPath();c.moveTo(-w/2,0);c.lineTo(sw*8,-h);c.lineTo(w/2,0);c.closePath();c.clip();
      c.strokeStyle=YEL;c.lineWidth=.085;
      for(let i=0;i<4;i++){const yy=-h*(.2+i*.2);c.beginPath();c.moveTo(-w,yy+.12);c.lineTo(w,yy-.12);c.stroke()}
      c.restore();
      inked(c,'#fff',c=>{c.arc(sw*8,-h,.075+Math.sin(t*6)*.008,0,TAU)},.03);
      inked(c,YEL,c=>{c.moveTo(-w/2-.03,0);c.quadraticCurveTo(0,.07,w/2+.03,0);c.lineTo(w/2+.03,-.04);c.quadraticCurveTo(0,.03,-w/2-.03,-.04);c.closePath()},.03);
      c.restore();
      // confetti falling past the head (not tilted with it)
      c.save();c.rotate(-f.ang);
      const cols=['#D9544B',BLUE,YEL,'#fff','#7bc67e','#f08ba0'];
      for(let i=0;i<26;i++){
        const sd=i*37.7,sp=.5+(i%5)*.12,yy=((t*sp+sd)%1)*5.2-2.4,xx=Math.sin(sd)*2.1+Math.sin(t*2+i)*.1;
        c.save();c.translate(xx,yy);c.rotate(t*(2+i%3)+i);c.fillStyle=cols[i%6];
        if(i%4===0){c.beginPath();c.arc(0,0,.065,0,TAU);c.fill()}else c.fillRect(-.075,-.04,.15,.08);
        c.restore()}
      c.restore()},
    Flowers(c,f,t){
      const cols=['#f08ba0','#fff','#F7D88D','#c9a8e8','#f5a9b8'],n=9,cx=f.fcx,cy=f.fh.y+.32,rx=f.fw*.56,ry=.42;
      // leafy vine first
      c.strokeStyle='#4f8a55';c.lineWidth=.07;c.lineCap='round';c.beginPath();
      for(let i=0;i<=24;i++){const a=Math.PI*(1.06+.88*i/24);const px=cx+Math.cos(a)*rx,py=cy+Math.sin(a)*ry;i?c.lineTo(px,py):c.moveTo(px,py)}c.stroke();
      for(let i=0;i<n;i++){
        const a=Math.PI*(1.08+.84*i/(n-1)),px=cx+Math.cos(a)*rx,py=cy+Math.sin(a)*ry,pulse=1+Math.sin(t*2+i*.9)*.06,r=(.1+(i%3===1?.05:0))*pulse;
        c.save();c.translate(px,py);c.rotate(t*.35*(i%2?1:-1)+i);
        for(let k=0;k<6;k++){c.rotate(TAU/6);inked(c,cols[i%5],c=>{c.ellipse(0,-r*.95,r*.55,r*.8,0,0,TAU)},.022)}
        inked(c,i%5===2?'#e58a4e':YEL,c=>{c.arc(0,0,r*.5,0,TAU)},.022);c.restore();
        if(i%2===0){c.save();c.translate(px,py);c.rotate(a+Math.PI/2);inked(c,'#6aa86f',c=>{c.ellipse(.17,.02,.11,.045,.3,0,TAU)},.02);c.restore()}}},
    Hearts(c,f,t){
      // blush
      [f.chL,f.chR].forEach((p,i)=>{const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,.22);
        g.addColorStop(0,'rgba(240,110,140,.55)');g.addColorStop(1,'rgba(240,110,140,0)');c.fillStyle=g;c.beginPath();c.arc(p.x,p.y,.22*(1+Math.sin(t*3+i)*.05),0,TAU);c.fill()});
      c.save();c.rotate(-f.ang);
      const cols=['#e85a7a','#f08ba0','#D9544B','#f5a9b8'];
      for(let i=0;i<9;i++){
        const life=((t*.32+i*.113)%1),side=Math.sin(i*5.1),
          xx=side*f.fw*.75+Math.sin(t*2.2+i*2)*.15,yy=-.1-life*2.3-Math.abs(side)*.2,s=.14+((i*7)%5)*.035;
        c.globalAlpha=Math.min(1,life*5)*(1-Math.pow(life,3));heart(c,xx,yy,s*2.5,cols[i%4],true)}
      c.globalAlpha=1;c.restore()}
  };
  const NAMES=['None',...Object.keys(STICKERS)];

  /* ---------- drawing onto any 2D context showing the video frame ---------- */
  function paint(c,W,H,list,t){
    list.forEach(f=>{
      c.save();c.translate(f.mid.x,f.mid.y);c.rotate(f.ang);c.scale(f.u,f.u);
      STICKERS[sticker](c,f,t);c.restore()})}
  function currentPoses(W,H,smooth){
    if(!faces.length||performance.now()-seen>350){poses=[];return[]}
    const out=faces.map((L,i)=>{const n=poseOf(L,W,H);return smooth?(poses[i]=lerpPose(poses[i],n,.55)):n});
    if(smooth)poses.length=faces.length;return out}
  const api={
    names:NAMES,
    get sticker(){return sticker},
    set status(fn){onStatus=fn},
    async select(name,video,overlay){
      sticker=name;poses=[];
      if(name==='None'){onStatus('');const c=overlay.getContext('2d');c.clearRect(0,0,overlay.width,overlay.height);return}
      try{await load();onStatus('')}catch(e){sticker='None';return false}
      return true},
    /* live overlay, called every animation frame */
    frame(video,overlay){
      if(sticker==='None'||!video.videoWidth)return;
      const W=video.videoWidth,H=video.videoHeight;
      if(overlay.width!==W||overlay.height!==H){overlay.width=W;overlay.height=H}
      detect(video);
      const c=overlay.getContext('2d');c.clearRect(0,0,W,H);
      paint(c,W,H,currentPoses(W,H,true),performance.now()/1000);
      const none=!faces.length||performance.now()-seen>1500;
      onStatus(none?'Can’t see a face. Move a little closer.':'')},
    /* freeze the stickers into a captured photo (context is already mirrored if needed) */
    async stamp(c,video,W,H){
      if(sticker==='None'||!ready)return;
      while(sending)await new Promise(r=>setTimeout(r,10));
      await detect(video);
      paint(c,W,H,currentPoses(W,H,false),performance.now()/1000)},
    /* for testing: run detection on any image/canvas and paint onto ctx */
    async _test(src,ctx,W,H){await load();await detect(src);paint(ctx,W,H,currentPoses(W,H,false),1.3)},
    _paintPoses(ctx,list,t){paint(ctx,0,0,list,t)},_poseOf:poseOf,_set(n){sticker=n}
  };
  return api;
})();
