const q = (id) => document.getElementById(id);
const form = q('live-form'), status = q('live-status'), out = q('public-reviews');
const config = window.COFFEE_CHECKIN || {};
const txt = (v) => (typeof v === 'string' ? v.trim() : '');
const safeRoot = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/;
if (safeRoot.test(txt(config.supabaseUrl)) && txt(config.publishableKey) && txt(config.turnstileSiteKey)) {
  init().catch(() => { status.textContent = '投稿服务暂时连不上。稍后再试，页面没有发送你的内容。'; });
}
async function init() {
  const {createClient} = await import('https://esm.sh/@supabase/supabase-js@2.89.0');
  const supa = createClient(config.supabaseUrl, config.publishableKey);
  const bucket = supa.storage.from('coffee-checkins');
  let widgetId, token = '', pending = false;
  const button = q('send-checkin');
  const loadTurnstile = () => new Promise((resolve,reject) => {
    if (window.turnstile) return resolve();
    const node = document.createElement('script');
    node.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    node.async = true; node.onload = resolve; node.onerror = reject;
    document.head.append(node);
  });
  async function readSession() {
    const {data,error}=await supa.auth.getSession();
    if(error) throw error;
    return data.session;
  }
  let session = await readSession();
  form.hidden = false;
  status.textContent = '上传一张照片，写几句喝到了什么。社团审核通过后才会公开。';
  button.disabled = !session;
  const captchaPromise = session ? Promise.resolve() : loadTurnstile().then(() => {
    widgetId = window.turnstile.render(q('coffee-verification'),{
      sitekey: config.turnstileSiteKey,
      callback: (v) => { token=v; button.disabled=false; },
      'expired-callback': () => { token=''; button.disabled=true; },
      'error-callback': () => { token=''; button.disabled=true; status.textContent='验证没加载起来，刷新页面再试。'; }
    });
  }).catch(() => {status.textContent='验证服务暂时打不开，无法投稿。';});
  async function getUser() {
    session = await readSession();
    if (session) return session.user;
    await captchaPromise;
    if (!token) return null;
    const {data,error}=await supa.auth.signInAnonymously({options:{captchaToken:token}});
    token='';
    if (error || !data.user) {
      if (widgetId !== undefined) window.turnstile.reset(widgetId);
      button.disabled = true;
      throw error || new Error('Sign-in unavailable');
    }
    q('coffee-verification').hidden=true;
    session = data.session;
    return data.user;
  }
  function render(tag, value, className) {
    const e=document.createElement(tag); if (className) e.className=className; e.textContent=value; return e;
  }
  async function refresh() {
    const {data,error} = await supa.rpc('coffee_feed');
    if (error) {out.textContent='暂时读不到已公开的品鉴。';return;}
    out.replaceChildren();
    if (!data?.length) {out.textContent='还没有通过审核的品鉴。';return;}
    const {data:urls} = await bucket.createSignedUrls(data.map(x=>x.image_path),3600);
    const signed = new Map((urls||[]).map(x=>[x.path,x.signedUrl]));
    for (const x of data) {
      const card=render('article','','card'); card.append(render('h3', x.cafe));
      card.append(render('p',[x.drink, x.stars?x.stars+' / 5 星':'',x.nickname].filter(Boolean).join(' · ')));
      if (signed.get(x.image_path)) {
        const im=document.createElement('img'); im.src=signed.get(x.image_path);im.loading='lazy';im.alt=x.cafe+'的到店照片';
        card.append(im);
      }
      card.append(render('p',x.note,'live-note'));
      const vote=render('button','有帮助 · '+x.helpful,'button');
      vote.type='button'; vote.disabled=!!x.voted;
      vote.addEventListener('click',async () => {
        vote.disabled=true;
        try {
          if (!await getUser()) {status.textContent='先完成投稿栏上的验证，就能点有帮助。';status.scrollIntoView({block:'nearest'});vote.disabled=false;return;}
          const {data:n,error}=await supa.rpc('coffee_vote',{p_id:x.id});
          if(error) throw error;
          vote.textContent='有帮助 · '+n;
        } catch {status.textContent='这次没有记下你的投票，稍后再试。';vote.disabled=false;}
      });
      card.append(vote);out.append(card);
    }
  }
  async function cleanPhoto(file) {
    if (!file || file.size>12*1024*1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('bad photo');
    const bitmap=await createImageBitmap(file);
    try {
      const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const jpeg=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.84));
      if(!jpeg || jpeg.size>3*1024*1024) throw Error('bad photo');
      return jpeg;
    } finally {bitmap.close();}
  }
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (pending) return;
    pending=true;button.disabled=true;let path='';
    const get=(id)=>txt(q(id).value);
    try {
      const cafe=get('live-cafe'),drink=get('live-drink'),note=get('live-note');
      if(!cafe||!drink||!note) {status.textContent='请写一下店名、喝的咖啡和你的感受。';return;}
      let jpeg;
      try {jpeg=await cleanPhoto(q('live-photo').files[0]);} catch {status.textContent='选一张 JPG、PNG 或 WebP 照片，原图不要超过 12 MB。';return;}
      const user=await getUser();
      if(!user){status.textContent='请先完成页面上的验证。';return;}
      status.textContent='正在上传照片…';
      path=user.id+'/'+crypto.randomUUID()+'.jpg';
      const {error:uploadError}=await bucket.upload(path,jpeg,{contentType:'image/jpeg',upsert:false});
      if(uploadError) throw uploadError;
      const {error}=await supa.rpc('coffee_submit',{
        p_cafe:cafe,p_drink:drink,p_note:note,p_nickname:get('live-nickname'),p_stars:get('live-stars')?Number(get('live-stars')):null,
        p_photo:path,p_consent:q('live-consent').checked
      });
      if(error) throw error;
      form.reset();status.textContent='已收到，等社团审核。现在还没有公开。';
    } catch(err) {
      if(path) await bucket.remove([path]).catch(()=>{});
      status.textContent=String(err?.message||'').includes('Daily limit')?'今天最多投稿五条，明天再来。':'没有确认收到这条投稿，稍后再试。';
    } finally {pending=false;button.disabled=!session&&!token;}
  });
  await refresh();
}
