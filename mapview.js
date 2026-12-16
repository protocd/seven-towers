/* ============ КАРТА МАРШРУТА ============
   Рисуется сама (SVG), без интернета и без тайлов.
   Интрига: здания на карте не показаны. Видна только тропа и вопросы на её точках.
   Здание появляется на карте, когда ключ от него открыт. */
(function(){
  const X0 = 37.52, Y0 = 55.785, KX = 62700, KY = 111200;
  const mx = lon => (lon - X0) * KX, my = lat => (Y0 - lat) * KY;
  const IDS = ['mgu','ukr','mid','kud','krv','len','kot'];
  const D = MAPDATA;
  const pts = a => a.map(p => mx(p[1]).toFixed(0) + ',' + my(p[0]).toFixed(0)).join(' ');
  const rivers = D.river.map(([y, a]) => ({ y, p: pts(a) }));
  const track = D.track;
  const hav = (a, b) => { const r = Math.PI/180, p = (b[0]-a[0])*r, l = (b[1]-a[1])*r;
    return 12742000 * Math.asin(Math.sqrt(Math.sin(p/2)**2 + Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(l/2)**2)); };
  // индексы точек обзора вдоль тропы
  const split = []; { let from = 0;
    IDS.forEach((id, i) => { let bi = from, bd = 1e9;
      for (let j = from; j < track.length; j++){ const d = hav(track[j], D.vp[id]); if (d < bd){ bd = d; bi = j; } }
      split.push(bi); from = bi; }); }
  // Точки съёмки служат точными границами участков.
  const path = track.slice();
  split.forEach((j,i)=>path[j]=D.vp[IDS[i]]);
  const segments=IDS.slice(1).map((_,i)=>path.slice(split[i],split[i+1]+1));
  const full={vb:null}, $m=id=>document.getElementById(id);
  const target=()=>selectedStop || nextStop()?.id;
  function activeLeg(){return target()?Math.max(0,IDS.indexOf(target())-1):-1}
  function fit(w,h,line,large){
    const x=line.map(p=>mx(p[1])),y=line.map(p=>my(p[0]));
    const left=large?30:24,right=large?74:24,top=large?78:24,bottom=large?118:24;
    const dx=Math.max(...x)-Math.min(...x),dy=Math.max(...y)-Math.min(...y);
    const u=Math.max(dx/Math.max(50,w-left-right),dy/Math.max(50,h-top-bottom));
    return {x:Math.min(...x)+dx/2-(w+left-right)*u/2,y:Math.min(...y)+dy/2-(h+top-bottom)*u/2,w:w*u,h:h*u};
  }
  function draw(svg,vb,w,large){
    const u=vb.w/w,leg=activeLeg(),all=large||leg<0;
    svg.setAttribute('viewBox',[vb.x,vb.y,vb.w,vb.h].join(' '));
    const o=rivers.map(r=>`<polyline class="m-river" style="stroke-width:${r.y?70:150}px" points="${r.p}"/>`);
    function line(i,active){
      const shape=pts(segments[i]);
      const color=active?'var(--gold)':S.opened[IDS[i+1]]?'var(--ok)':'var(--trail)';
      const width=active?3.5:2;
      o.push(`<polyline class="m-cur" style="stroke:var(--map-bg);stroke-width:${(width+4)*u}px" points="${shape}"/>
      <polyline class="m-cur" style="stroke:${color};stroke-width:${width*u}px" points="${shape}"/>`);
    }
    if(all)segments.forEach((_,i)=>{if(i!==leg)line(i,false)});
    if(leg>=0)line(leg,true);
    const markers=[];
    IDS.forEach((id,i)=>{
      if(!all&&i!==leg&&i!==leg+1)return;
      const p=D.vp[id],x=mx(p[1]),y=my(p[0]);
      const active=target()===id,done=!!S.opened[id];
      markers.push({x,y,i,active,done});
    });
    let r=large?14:13;
    for(const a of markers)for(const b of markers)if(a!==b)r=Math.min(r,Math.hypot(a.x-b.x,a.y-b.y)/u/2-3);
    r=Math.max(6,r);
    for(const {x,y,i,active,done} of markers){
      const bg=active?'#F3CC77':done?'var(--ok)':'var(--panel)';
      const fg=active?'#151D30':done?'var(--panel)':'var(--ink)';
      o.push(`<g transform="translate(${x} ${y}) scale(${u})">
      <circle r="${r+3}" fill="var(--map-bg)"/>
      <circle r="${r-1}" fill="${bg}" stroke="${active?'#96671d':done?'var(--ok)':'var(--trail)'}" stroke-width="1.5"/>
      <text text-anchor="middle" y="${r*.35}" fill="${fg}" style="font-size:${r}px;font-weight:700">${done?KEYS[i].letter:i+1}</text></g>`);
    }
    svg.innerHTML=o.join('');
  }
  window.renderMiniMap=function(){
    const svg=$m('miniSvg'),w=svg.clientWidth||330,h=svg.clientHeight||180;
    const i=activeLeg(),line=i<0?path:segments[i];
    draw(svg,fit(w,h,line,false),w,false);
    $m('miniCap').textContent=i<0?'Все точки пройдены':`Участок ${i+1} → ${i+2}   ·   ${KEYS[i].next}`;
  };
  function fitAll(){
    const svg=$m('mapSvg');
    full.vb=fit(svg.clientWidth||380,svg.clientHeight||620,path,true);drawFull();
  }
  function scaleBar(){ const el = $m('mapFull'), svg = $m('mapSvg'); if (!el || !full.vb) return;
    const wpx = svg.clientWidth || 380, u = full.vb.w / wpx;
    const steps = [100, 200, 500, 1000, 2000], m = steps.reduce((a, s) => (s/u <= 110 ? s : a), 100);
    $m('mapScale').style.width = (m / u) + 'px'; $m('mapScaleT').textContent = m >= 1000 ? (m/1000) + ' км' : m + ' м'; }
  function drawFull(){ const svg = $m('mapSvg'); draw(svg, full.vb, svg.clientWidth || 380, true); scaleBar(); }
  function setView(vb){ // ограничения: не уезжать далеко и не приближать слишком сильно
    const svg = $m('mapSvg'), wpx = svg.clientWidth || 380, hpx = svg.clientHeight || 600;
    const minW = 300, maxW = Math.max(12000,fit(wpx,hpx,path,true).w);
    let w = Math.min(maxW, Math.max(minW, vb.w)), h = w * hpx / wpx;
    const cx = Math.min(MAXX, Math.max(-500, vb.x + vb.w/2)), cy = Math.min(MAXY, Math.max(-500, vb.y + vb.h/2));
    full.vb = { x: cx - w/2, y: cy - h/2, w, h }; drawFull(); }
  const MAXX = 9600, MAXY = 10000;
  function zoomAt(f, px, py){ const svg = $m('mapSvg'), r = svg.getBoundingClientRect(), v = full.vb;
    const fx = (px - r.left) / r.width, fy = (py - r.top) / r.height, nx = v.x + fx*v.w, ny = v.y + fy*v.h, w = v.w * f;
    setView({ x: nx - fx*w, y: ny - fy*(w * v.h / v.w), w, h: w * v.h / v.w }); }
  function openMap(){
    const el = $m('mapFull'); el.hidden = false; document.body.classList.add('mapopen');
    fitAll();
  }
  function closeMap(){ $m('mapFull').hidden = true; document.body.classList.remove('mapopen'); }
  window.initMap = function(){
    $m('miniMap').addEventListener('click', openMap);
    $m('mapClose').addEventListener('click', closeMap);
    $m('mapIn').addEventListener('click', () => { const r = $m('mapSvg').getBoundingClientRect(); zoomAt(0.6, r.left + r.width/2, r.top + r.height/2); });
    $m('mapOut').addEventListener('click', () => { const r = $m('mapSvg').getBoundingClientRect(); zoomAt(1/0.6, r.left + r.width/2, r.top + r.height/2); });
    $m('mapFit').addEventListener('click',fitAll);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$m('mapFull').hidden) closeMap(); });
    // жесты
    const svg = $m('mapSvg'), ptr = new Map(); let last = null;
    svg.style.touchAction = 'none';
    svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); last = null; });
    svg.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) return; const prev = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
      const r = svg.getBoundingClientRect(), v = full.vb;
      if (ptr.size === 1){ const k = v.w / r.width; setView({ x: v.x - (e.clientX - prev[0]) * k, y: v.y - (e.clientY - prev[1]) * k, w: v.w, h: v.h }); }
      else if (ptr.size === 2){ const [a, b] = [...ptr.values()], d = Math.hypot(a[0]-b[0], a[1]-b[1]);
        if (last) zoomAt(last / d, (a[0]+b[0])/2, (a[1]+b[1])/2); last = d; }
    });
    const up = e => { ptr.delete(e.pointerId); last = null; };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.18 : 0.85, e.clientX, e.clientY); }, { passive: false });
    window.addEventListener('resize', () => { if (!$m('mapFull').hidden) fitAll(); renderMiniMap(); });
  };
})();
