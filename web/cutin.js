(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  const styles = {
    gun:   ['破风三连', '#ff8751', '#b43320', '#55172a'],
    guard: ['铁壁誓约', '#82ecff', '#267fbb', '#142456'],
    medic: ['春潮回响', '#8fffb7', '#149d7d', '#09354a']
  };
  function eligible(u, power) {
    return !!u && u.side === 'p' && !u.cutinUsed && u.ammo === 1 &&
      Object.hasOwn(styles,u.job) && (power >= 70 || u.selected?.length > 0);
  }
  // 使用与画室相同的来源顺序，坏图、空回执和 1px 占位图都回退。
  function prepare(app, b) {
    const images = new Map();
    for (const u of b?.units || []) {
      if (u.side !== 'p' || u.cutinUsed || !app.portraitCandidates) continue;
      const src = app.portraitCandidates(u,'cutin');
      let index = 0;
      function advance() {
        if (index >= src.list.length) return;
        const pic = new Image(), i = index++;
        pic.onerror = advance;
        pic.onload = () => {
          if (pic.naturalWidth < 16 || pic.naturalHeight < 16) return advance();
          images.set(u.id, {pic, dedicated:src.kinds[i] === 'cutin'});
        };
        pic.src = src.list[i];
      }
      advance();
    }
    return images;
  }
  function draw(ctx, actor, image, t) {
    const [name, light, ink, shade] = styles[actor.job], job = W.D.jobs[actor.job];
    const enter = Math.pow(Math.max(0,1-t*4.8),3), exit = Math.pow(Math.max(0,t*5-4),2);
    const w = 1200, h = 540;
    function stripe(y, d, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y-94);
      ctx.lineTo(w,y+d-94); ctx.lineTo(0,y+d); ctx.closePath(); ctx.fill();
    }
    ctx.save();
    try {
      ctx.globalAlpha = Math.max(0,1-exit);
      ctx.fillStyle = 'rgba(6,15,34,.68)'; ctx.fillRect(0,0,w,h);
      ctx.translate((exit-enter)*w,0);
      stripe(126,355,'#081523'); stripe(119,5,light); stripe(486,4,light);
      const bg = ctx.createLinearGradient(0,0,1020,190);
      bg.addColorStop(0,shade); bg.addColorStop(.34,ink); bg.addColorStop(.6,shade); bg.addColorStop(1,'#0a1327');
      stripe(137,333,bg);
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0,137); ctx.lineTo(w,43); ctx.lineTo(w,376); ctx.lineTo(0,470); ctx.clip();
      ctx.translate(924-38*t,216);
      ctx.strokeStyle=light; ctx.globalAlpha*=.3;
      for (const r of [178,204,252,268]) {
        ctx.setLineDash(r===204?[2,12]:[]);
        ctx.lineWidth=r===204?28:2;
        ctx.rotate(t*.45);
        ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();
      W.FX.drawStreaks(ctx,w,h,t,light,795);
      if (image) {
        const {pic,dedicated} = image;
        ctx.save();
        ctx.beginPath();ctx.moveTo(5,510);ctx.lineTo(173,65);ctx.lineTo(685,26);ctx.lineTo(481,473);ctx.closePath();
        ctx.fillStyle=light;ctx.fill();ctx.clip();
        const dw = (dedicated? 685 : 760) + 40*t;
        const dh = dw*pic.naturalHeight/pic.naturalWidth;
        const ratio = Math.max(1,520/dh);
        ctx.drawImage(pic,327-dw*ratio*.5,16-(dh*ratio-480)*(dedicated?.3:.105),dw*ratio,dh*ratio);
        const fade=ctx.createLinearGradient(0,370,0,510);
        fade.addColorStop(0,'transparent');fade.addColorStop(1,shade);
        ctx.fillStyle=fade;ctx.fillRect(0,350,w,190);
        ctx.restore();
      }
      ctx.translate(590+340*enter-42*t,250);
      ctx.rotate(-.078);
      ctx.fillStyle=light;
      ctx.fillRect(64,-114,152,40);
      ctx.fillStyle='#061d32';
      ctx.font='900 24px "Microsoft YaHei",sans-serif';
      ctx.fillText(job.name+'奥义',80,-86);
      ctx.fillStyle='#fff4d8';
      ctx.fillText(actor.name,232,-86,276);
      ctx.transform(1,0,-.16,1,0,0);
      ctx.lineJoin='round'; ctx.lineWidth=15; ctx.strokeStyle='#081527';
      ctx.font='1000 115px "Microsoft YaHei",sans-serif';
      ctx.strokeText(name,26,51);
      ctx.fillStyle=ink; ctx.fillText(name,26,57);
      ctx.fillStyle='#fffbeb'; ctx.fillText(name,26,49);
      ctx.fillStyle=light;
      ctx.fillRect(26,82,455,3);
      for(let i=0;i<3;i++) ctx.fillRect(488+i*13,73,7,12);
    } finally { ctx.restore(); }
  }
  W.Cutin = { eligible, prepare, draw };
})();
