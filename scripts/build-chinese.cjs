/* Generate the Chinese document from the English markup without duplicating logic. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),dist=root;
const source=path.join(dist,'index.html');
let english=fs.readFileSync(source,'utf8');
const links='<link rel="alternate" hreflang="en" href="index.html"><link rel="alternate" hreflang="zh-CN" href="zh.html">';
if(!english.includes('src="locale.js"'))english=english.replace('<script src="poly-art.js"','<script src="locale.js" defer></script><script src="poly-art.js"');
if(!english.includes('href="locales.css"'))english=english.replace('</head>','<link rel="stylesheet" href="locales.css">'+links+'</head>');
if(!english.includes('class="language-switch"'))english=english.replace('<p class="cover-kicker">','<nav class="language-switch" aria-label="Language"><a href="zh.html" lang="zh-CN" hreflang="zh-CN">中文</a><a href="index.html" lang="en" hreflang="en">English</a></nav><p class="cover-kicker">');
const context={window:{TradeI18n:{}}};
vm.runInNewContext(fs.readFileSync(path.join(dist,'i18n-zh.js'),'utf8'),context);
const translations=context.window.TradeI18n.zh;
if(!translations||typeof translations!=='object')throw new Error('Missing Chinese translation map');
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0'};
const decode=s=>s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,key)=>key[0]==='#'?String.fromCodePoint(key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1))):entities[key.toLowerCase()]);
const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const missing=new Set();
function translate(raw){
  const match=raw.match(/^(\s*)([\s\S]*?)(\s*)$/),value=decode(match[2]);
  if(Object.hasOwn(translations,value))return match[1]+escape(translations[value])+match[3];
  if(/[A-Za-z]/.test(value)&&!['English'].includes(value)&&!/^https?:/.test(value))missing.add(value);
  return raw;
}
let verbatim=false;
let chinese=english.replace(/<!--[\s\S]*?-->|<(?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+/g,token=>{
  if(token.startsWith('<!--'))return token;
  if(token[0]==='<'){
    if(/^<(script|style)\b/i.test(token))verbatim=true;
    if(/^<\/(script|style)\b/i.test(token))verbatim=false;
    return token.replace(/\b(aria-label|title|alt|content)="([^"]*)"/g,(all,key,value)=>{
      // Only language-bearing metadata, never URLs, colors, or viewport config.
      if(key==='content'&&!/name="description"|property="og:(?:title|description)"/.test(token))return all;
      return key+'="'+translate(value)+'"';
    });
  }
  return verbatim?token:translate(token);
}).replace('<html lang="en">','<html lang="zh-CN">').replace('property="og:url" content="https://the-last-trade-wildlife.jjjity.chatgpt.site"','property="og:url" content="zh.html"')
  .replace(/(\p{Script=Han}[，。！？：；、]?)\s+(?=<(?:span|em)\b[^>]*>\p{Script=Han})/gu,'$1')
  .replace(/(\p{Script=Han}[，。！？：；、]?<\/(?:span|em)>)\s+(?=\p{Script=Han})/gu,'$1');
if(missing.size){console.error('Missing static translations:\n'+[...missing].map(s=>JSON.stringify(s)).join('\n'));process.exitCode=1;}
else {fs.writeFileSync(source,english);fs.writeFileSync(path.join(dist,'zh.html'),chinese);console.log('Generated zh.html; all static text and labels covered.');}
