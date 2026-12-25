import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';

const CATALOG = Object.freeze({
  "pend-nimb": {
    "name": "Подвес «Нимб»",
    "unique": false
  },
  "pend-sota": {
    "name": "Подвес «Сота»",
    "unique": false
  },
  "pend-galka": {
    "name": "Подвесы «Галька»",
    "unique": false
  },
  "luster-kolonna": {
    "name": "Люстра «Колонна»",
    "unique": false
  },
  "torsher-totem": {
    "name": "Торшеры «Тотем»",
    "unique": false
  },
  "torsher-amfora": {
    "name": "Торшер «Амфора»",
    "unique": false
  },
  "stol-sfera": {
    "name": "Столик «Сфера»",
    "unique": true
  },
  "stellazh-volier": {
    "name": "Стеллажи «Вольер»",
    "unique": false
  },
  "figury-semya": {
    "name": "Фигуры «Семья»",
    "unique": false
  },
  "svecha-rakushka": {
    "name": "Свеча «Ракушка»",
    "unique": false
  },
  "svecha-marmor": {
    "name": "Свечи «Мрамор»",
    "unique": false
  },
  "pano-spiral": {
    "name": "Панно «Спираль»",
    "unique": false
  },
  "pano-podves": {
    "name": "Плетёные подвесы",
    "unique": false
  },
  "pano-izviv": {
    "name": "Панно «Извив»",
    "unique": true
  },
  "zerkalo-oblako": {
    "name": "Зеркало «Облако»",
    "unique": true
  },
  "vaza-vihr": {
    "name": "Ваза «Вихрь»",
    "unique": false
  },
  "vaza-terra": {
    "name": "Вазы «Терра»",
    "unique": false
  },
  "vaza-amfora-xl": {
    "name": "Вазы «Амфора XL»",
    "unique": false
  },
  "etazherka-volier": {
    "name": "Этажерка «Вольер мини»",
    "unique": false
  },
  "nabor-vanna": {
    "name": "Набор «Рельеф»",
    "unique": false
  },
  "kashpo-valun": {
    "name": "Кашпо «Валун»",
    "unique": false
  },
  "sad-shary": {
    "name": "Шары «Сферы»",
    "unique": false
  },
  "mebel-kushetka": {
    "name": "Кушетка «Круг»",
    "unique": false
  },
  "mebel-divan": {
    "name": "Диван модульный",
    "unique": false
  }
});
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { ask:'Запрос стоимости', checkout:'Заказ из корзины', contact:'Обратная связь' };
const SHIPPING = { by:'Курьер по Беларуси', tk:'Транспортная компания (Россия / СНГ)', pickup:'Самовывоз' };
const MIME = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4' };
const own = (obj,key) => Object.hasOwn(obj,key);
const invalid = (message) => Object.assign(new Error(message), { status:400 });
function field(value,label,max,required=false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw invalid(label + ': неверный формат.');
  const result = value.trim().replace(/\r\n?/g,'\n');
  if ((required && !result) || result.length > max) throw invalid(label + ': проверьте длину.');
  return result;
}
export function normalizeRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !own(TYPES,body.kind)) throw invalid('Неизвестный вид заявки.');
  const data = { kind:body.kind, name:field(body.name,'Имя',100,true), contact:field(body.contact,'Контакт',120,true), msg:field(body.msg,'Сообщение',1000,body.kind==='contact') };
  if (body.kind === 'ask') {
    if (typeof body.product !== 'string' || !own(CATALOG,body.product)) throw invalid('Изделие не найдено.');
    data.items = [{ id:body.product, name:CATALOG[body.product].name, qty:1 }];
  }
  if (body.kind === 'contact') {
    data.topic = field(body.topic,'Тема',100,true);
  }
  if (body.kind === 'checkout') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 24) throw invalid('Корзина пуста или некорректна.');
    const seen = new Set();
    data.items = body.items.map(item => {
      if (!item || typeof item.id !== 'string' || !own(CATALOG,item.id) || seen.has(item.id) || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 20) throw invalid('Проверьте товары и количество.');
      if (CATALOG[item.id].unique && item.qty !== 1) throw invalid('Уникальное изделие можно заказать только в одном экземпляре.');
      seen.add(item.id);
      return { id:item.id, name:CATALOG[item.id].name, qty:item.qty };
    });
    if (!own(SHIPPING,body.ship)) throw invalid('Выберите доставку.');
    data.ship = SHIPPING[body.ship];
    data.city = field(body.city,'Город',100,true);
    data.addr = field(body.addr,'Адрес',250);
    data.email = field(body.email,'Электронная почта',254);
    if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) throw invalid('Проверьте электронную почту.');
  }
  return data;
}
export function formatMessage(data,id) {
  const lines = ['BULBARRIES · ' + TYPES[data.kind], 'Заявка: ' + id, '', 'Имя: ' + data.name, 'Контакт: ' + data.contact];
  if (data.email) lines.push('Почта: ' + data.email);
  if (data.topic) lines.push('Тема: ' + data.topic);
  if (data.items) lines.push('', 'Изделия:', ...data.items.map((item,i) => (i+1) + '. ' + item.name + ' × ' + item.qty + ' [' + item.id + ']'));
  if (data.ship) lines.push('', 'Доставка: ' + data.ship, 'Город: ' + data.city, 'Адрес: ' + (data.addr || 'Уточнить'));
  if (data.msg) lines.push('', 'Комментарий: ' + data.msg);
  if (data.items) lines.push('', 'Стоимость и срок требуют подтверждения.');
  return lines.join('\n');
}
function json(res,status,body) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
}
async function readJson(req) {
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16000) throw Object.assign(new Error('Заявка слишком большая.'),{status:413});
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw invalid('Некорректный формат заявки.'); }
}
export function createRequestServer({ mode='test', token='', chatId='', origin='', siteRoot=ROOT, telegramFetch=fetch }={}) {
  if (!['test','telegram'].includes(mode)) throw new Error('Invalid REQUESTS_MODE');
  if (mode==='telegram' && (!/^\d+:[\w-]+$/.test(token) || !/^-?\d+$/.test(chatId) || !origin)) throw new Error('Telegram mode requires token, numeric chat ID and PUBLIC_ORIGIN.');
  const attempts = new Map();
  return createServer(async (req,res) => {
    try {
      const url = new URL(req.url,'http://localhost');
      if (url.pathname === '/api/requests') {
        if (req.method !== 'POST') return json(res,405,{ok:false,message:'Метод не поддерживается.'});
        if ((origin && req.headers.origin !== origin) || req.headers['sec-fetch-site']==='cross-site') return json(res,403,{ok:false,message:'Источник запроса не разрешён.'});
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return json(res,415,{ok:false,message:'Ожидается JSON.'});
        const now=Date.now(), ip=req.socket.remoteAddress||'unknown';
        for(const [key,value] of attempts) if(now-value.since>=60000) attempts.delete(key);
        const count=attempts.get(ip)||{since:now,n:0};
        if(count.n>=10 || (!attempts.has(ip)&&attempts.size>=10000)) return json(res,429,{ok:false,message:'Слишком много попыток. Попробуйте позже.'});
        count.n++; attempts.set(ip,count);
        const data=normalizeRequest(await readJson(req));
        const id='BB-'+randomUUID().toUpperCase();
        if (mode==='test') return json(res,200,{ok:true,mode:'test',delivered:false,id});
        const message=formatMessage(data,id);
        if (message.length>4096) return json(res,400,{ok:false,message:'Сократите комментарий.'});
        try {
          const result=await telegramFetch('https://api.telegram.org/bot'+token+'/sendMessage',{
            method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({chat_id:chatId,text:message,link_preview_options:{is_disabled:true}}),
            signal:AbortSignal.timeout(12000)
          });
          const reply=await result.json();
          if (!result.ok || reply.ok!==true) throw new Error('Telegram delivery not confirmed');
          return json(res,200,{ok:true,mode:'telegram',delivered:true,id});
        } catch { return json(res,502,{ok:false,message:'Не удалось подтвердить отправку. Данные не очищены. Свяжитесь с мастерской напрямую.'}); }
      }
      if (!['GET','HEAD'].includes(req.method)) return json(res,405,{ok:false});
      const p=decodeURIComponent(url.pathname);
      if (p==='/' || p==='/index.html') {
        const html=await readFile(resolve(siteRoot,'index.html'),'utf8');
        const page=html.replace('data-requests-mode="demo"','data-requests-mode="'+mode+'"');
        res.writeHead(200,{'Content-Type':MIME['.html'],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        return res.end(req.method==='HEAD'?'':page);
      }
      if (!/^\/(?:museum(?:-[a-z]+)?\.(?:js|css)|gravity[-a-z0-9]+\.(?:jpg|mp4)|img\/[a-z0-9-]+\.jpg|fonts\/face-[0-9]+\.woff2)$/.test(p)) return json(res,404,{ok:false});
      const file=resolve(siteRoot,p.slice(1)); const info=await stat(file);
      if(!info.isFile()) return json(res,404,{ok:false});
      const etag='W/"'+info.size.toString(16)+'-'+Math.trunc(info.mtimeMs).toString(16)+'"';
      const lastModified=info.mtime.toUTCString();
      const headers={'Content-Type':MIME[extname(file)],'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff',
        'Cache-Control':'public, max-age=0, must-revalidate','ETag':etag,'Last-Modified':lastModified};
      const range=req.headers.range;
      const tags=req.headers['if-none-match'];
      const since=Date.parse(req.headers['if-modified-since']||'');
      const unchanged=tags ? tags.split(',').some(tag=>tag.trim()==='*'||tag.trim().replace(/^W\//,'')===etag.replace(/^W\//,''))
        : Number.isFinite(since)&&Math.floor(info.mtimeMs/1000)*1000<=since;
      if (!range && unchanged) { res.writeHead(304,headers); return res.end(); }
      let start=0,end=info.size-1,status=200;
      if(range) {
        const match=/^bytes=(\d+)-(\d*)$/.exec(range);
        if(!match) {res.writeHead(416,{'Content-Range':'bytes */'+info.size});return res.end();}
        start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),end):end;
        if(!Number.isSafeInteger(start)||start<0||start>end){res.writeHead(416,{'Content-Range':'bytes */'+info.size});return res.end();}
        status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size;
      }
      headers['Content-Length']=Math.max(0,end-start+1);
      res.writeHead(status,headers);
      if(req.method==='HEAD'||!info.size)return res.end();
      const stream=createReadStream(file,{start,end});
      res.once('close',()=>stream.destroy());
      stream.on('error',()=>res.destroy()).pipe(res);
    } catch(err) {
      if(res.headersSent) return res.destroy();
      if(err.code==='ENOENT') return json(res,404,{ok:false});
      return json(res,err.status||500,{ok:false,message:err.status?err.message:'Ошибка сервера. Попробуйте позже.'});
    }
  });
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const mode=process.env.REQUESTS_MODE||'test';
  const server=createRequestServer({mode,token:process.env.TELEGRAM_BOT_TOKEN||'',chatId:process.env.TELEGRAM_CHAT_ID||'',origin:process.env.PUBLIC_ORIGIN||''});
  const port=Number(process.env.PORT||8787), host=process.env.HOST||'127.0.0.1';
  server.listen(port,host,()=>console.log('Bulbarries: '+mode+' mode at '+host+':'+port));
}
