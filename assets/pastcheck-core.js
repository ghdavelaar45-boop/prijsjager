'use strict';
// Shared pure rules: used by the page and the offline regression checks.
(function(root){
const norm=s=>String(s).toLowerCase().replace(/\s+/g,' ').trim();
function models(title){
  const out=[];
  const re=/\b(iPhone\s+\d{1,2}[a-z]?(?:\s+Pro\s+Max|\s+Pro|\s+Plus|\s+mini|\s+Air)?|Galaxy\s+[AS]\d{1,3}(?:\s*(?:Ultra|Plus|FE|Lite|\+))?(?:\s*\(?[45]G\)?)?|Pixel\s+\d{1,2}[a-z]?(?:\s+Pro\s+XL|\s+Pro|\s+XL)?)(?![a-z0-9])/gi;
  // Negative or exclusion wording is not an affirmative compatibility claim.
  if(/\b(?:niet geschikt|niet voor|niet compatibel|behalve|uitgezonderd|not compatible|not for|except)\b/i.test(title)) return [];
  // Shorthand lists don't unambiguously state the full name of each model.
  if (/\/\s*(?:\d|Pro\b|Plus\b|Ultra\b)/i.test(title)) return [];
  for(const m of title.matchAll(re)){
    const tail=title.slice(m.index+m[0].length);
    if(/^\s*(?:Pro|Max|Plus|Ultra|FE|Lite|Edge|Fold|Flip|XL|Air|mini|[45]G|\+)/i.test(tail))continue;
    out.push(norm(m[0].replace(/[()]/g,'').replace(/\+/g,' Plus').replace(/(\d)([45]G)\b/gi,'$1 $2')));
  }
  return [...new Set(out)];
}
// Device-model filter: recognize only a complete supported model label, not a substring.
function exactPhoneQuery(value){
 const t=norm(value).replace(/^(?:samsung|apple|google)\s+/,'').replace(/[()]/g,'').replace(/\+/g,' plus').replace(/(\d)([45]g)\b/g,'$1 $2').replace(/\s+/g,' ').trim();
 const list=models(t);
 return list.length===1&&list[0]===t?t:null;
}
function phoneDeviceModel(title){
 const list=models(title);if(list.length!==1)return null;
 let model=list[0];
 if(model.startsWith('galaxy ')){
  const networks=[...new Set((String(title).match(/\b[45]G\b(?!\s*Hz)/gi)||[]).map(x=>x.toLowerCase()))];
  if(networks.length>1)return null;
  if(networks.length&&!/\b[45]g$/.test(model))model+=' '+networks[0];
  if(networks.length&&!model.endsWith(networks[0]))return null;
 }
 return model;
}
// A tablet title must explicitly name the family and variant. Years/sizes
// distinguish iPads and Galaxy Tab S6 Lite; no guessed compatibility ranges.
function tabletModels(title){
 const t=String(title);
 if(/\b(?:niet geschikt|niet voor|niet compatibel|behalve|uitgezonderd|not compatible|not for|except)\b/i.test(t))return [];
 const out=new Set();
 const add=x=>out.add(norm(x).replace(/\s*\+\s*/g,' plus ').replace(/\s+/g,' ').trim());
 for(const m of t.matchAll(/\biPad\s+(?:(Air|Pro|Mini)\s+)?(\d{1,2}(?:\.\d)?)(?:\s*inch)?\s*\(\s*((?:20\d{2})(?:\s*\/\s*20\d{2})*)\s*\)/gi)){
  const family=m[1]||'',size=m[2];
  for(const year of m[3].split('/').map(x=>x.trim()))add('iPad '+(family?family+' ':'')+size+' ('+year+')');
  // Explicit subsequent years retain the same family and size only.
  const tail=t.slice(m.index+m[0].length);
  for(const y of tail.match(/^(?:\s+M\d+)?(?:\s*\/\s*\(20\d{2}\)(?:\s+M\d+)?)+/i)?.[0].matchAll(/\((20\d{2})\)/g)||[])add('iPad '+(family?family+' ':'')+size+' ('+y[1]+')');
 }
 for(const m of t.matchAll(/\bGalaxy\s+Tab\s+([AS]\d{1,2}[a-z]?)(?:\s+(FE\s+Plus|FE|Ultra|Plus|Lite)|\s*(\+))?(?![a-z0-9])/gi)){
  const tail=t.slice(m.index+m[0].length);
  if(/^\s*(?:FE|Ultra|Plus|Lite|Edge|Pro|Max|Active|\+)/i.test(tail))continue;
  if(/^s2$/i.test(m[1]))continue; // multiple distinct screen sizes
  const model='Galaxy Tab '+m[1]+(m[2]?' '+m[2]:m[3]?' Plus':'');
  if(/^s6 lite$/i.test(model.slice(11))){
   const years=tail.match(/^\s*\(\s*(20\d{2}(?:\s*\/\s*20\d{2})*)\s*\)/);
   if(years)for(const y of years[1].split('/'))add(model+' ('+y.trim()+')');
   continue;
  }
  // Old Tab A labels with display sizes or years are intentionally not inferred.
  if(/^a\d$/i.test(m[1])&&/^\s+\d+(?:\.\d+)?\s*\(/.test(tail))continue;
  const network=tail.match(/^\s+(4G|5G|LTE|Wi-?Fi)\b/i);
  const year=tail.match(/^\s*\(\s*(20\d{2})\s*\)/);
  add(model+(year?' ('+year[1]+')':network?' '+network[1].toLowerCase().replace('wi-fi','wifi'):''));
 }
 return [...out];
}
function exactTabletQuery(value){
 const t=norm(value).replace(/^(?:apple|samsung)\s+/,'').replace(/\s*inch(?=\s*\()/,'').replace(/\s*\+$/,' plus');
 const list=tabletModels(t);
 return list.length===1&&list[0]===t?t:null;
}
function fresh(date,now=Date.now()){const age=now-Date.parse(date);return Number.isFinite(age)&&age>=-300000&&age<=48*3600000;}
function imageURL(value,shop){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(shop==='coolblue'?['image.coolblue.nl','coolblue.bynder.com']:['www.smartphonehoesjes.nl']).includes(u.hostname)?u.href:'';}catch{return '';}}
function calculate({purchase,pages,years,blackPrice,blackYield,colorShare=0,colorPrice,colorYield,includedBlack=0,includedColor=0}){
  const nonnegative=[purchase,pages,blackPrice,colorShare,includedBlack,includedColor];
  if(nonnegative.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0)||!Number.isFinite(years)||years<=0||years>10||!Number.isFinite(blackYield)||blackYield<=0||colorShare>100)return null;
  if(colorShare>0&&(!Number.isFinite(colorPrice)||colorPrice<0||!Number.isFinite(colorYield)||colorYield<=0))return null;
  const totalPages=Math.ceil(pages*12*years),colorPages=Math.ceil(totalPages*colorShare/100);
  const blackPacks=Math.ceil(Math.max(0,totalPages-includedBlack)/blackYield);
  const colorPacks=colorShare?Math.ceil(Math.max(0,colorPages-includedColor)/colorYield):0;
  const inkCents=blackPacks*Math.round(blackPrice*100)+colorPacks*Math.round((colorPrice||0)*100);
  return {totalPages,colorPages,blackPacks,colorPacks,ink:inkCents/100,total:(Math.round(purchase*100)+inkCents)/100};
}
const api={models,norm,exactPhoneQuery,phoneDeviceModel,tabletModels,exactTabletQuery,fresh,imageURL,calculate};
if(typeof module==='object'&&module.exports)module.exports=api;else root.KHPast=api;
})(globalThis);
