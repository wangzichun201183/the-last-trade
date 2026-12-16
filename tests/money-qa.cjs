// Minimal DOM fixture for repeatable animation tests. No browser or network required.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const project = path.join(__dirname, '..');
const rules = require(path.join(project, 'trade-model.js'));

function environment(reduced = false, rafMs = 16) {
  let now = 0, taskID = 0;
  const jobs = new Map(), allAnimations = new Set();
  const schedule = (fn, delay = 0) => { const id = ++taskID; jobs.set(id, {at: now + delay, fn}); return id; };
  class Classes {
    constructor(el) { this.el = el; this.values = new Set(); }
    add(...names) { names.forEach(n => this.values.add(n)); }
    remove(...names) { names.forEach(n => this.values.delete(n)); }
    contains(n) { return this.values.has(n); }
    toggle(n, force) { const yes = force === undefined ? !this.contains(n) : Boolean(force); yes ? this.add(n) : this.remove(n); return yes; }
  }
  const styles = () => ({setProperty(k, v) {this[k] = v;}, removeProperty(k) {delete this[k];}});
  function matches(el, selector) {
    if (selector.includes(',')) return selector.split(',').some(s => matches(el, s.trim()));
    if(selector.includes(' ')){const at=selector.lastIndexOf(' '),head=selector.slice(0,at),tail=selector.slice(at+1);if(!matches(el,tail))return false;let p=el.parentNode;while(p){if(matches(p,head))return true;p=p.parentNode;}return false;}
    const nth=selector.match(/^(.*):nth-child\((\d+)\)$/);if(nth)return matches(el,nth[1])&&el.parentNode?.children.indexOf(el)===Number(nth[2])-1;
    const tail = selector.trim().split(/\s+/).at(-1);
    const compound=tail.match(/^([^\[]+)((?:\[[^\]]+\])+)$/);if(compound)return matches(el,compound[1])&&compound[2].match(/\[[^\]]+\]/g).every(attribute=>matches(el,attribute));
    if (tail.startsWith('.')) return tail.slice(1).split('.').every(c => el.classList.contains(c));
    if (tail.startsWith('#')) return el.id === tail.slice(1);
    if (tail.startsWith('[')) { const [key, val] = tail.slice(1, -1).split('='); return key in el.attributes && (val === undefined || el.attributes[key] === val.replace(/["']/g, '')); }
    return el.tagName.toLowerCase() === tail.toLowerCase();
  }
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null;
      this.attributes = {}; this.dataset = {}; this.classList = new Classes(this);
      this.style = styles(); this.hidden = false; this.disabled = false; this.listeners = {};
      this._html = ''; this._text = ''; this.captures = new Set(); this.offsetWidth = 60; this.offsetHeight = 65;
    }
    set className(v) { this.classList.values = new Set(v.split(/\s+/).filter(Boolean)); if(this.classList.contains('trade-life-cell')){this.offsetWidth=42;this.offsetHeight=46;} }
    get className() { return [...this.classList.values].join(' '); }
    set textContent(v) { this._text = String(v); }
    get textContent() { return this._text; }
    set innerHTML(html) {
      this._html = html; this.children.forEach(c => c.parentNode = null); this.children = [];
      const stack = [this];
      for (const token of String(html).matchAll(/<\/?[^>]+>|[^<]+/g)) {
        const s = token[0];
        if (s.startsWith('</')) {if (stack.length > 1) stack.pop(); continue;}
        if (!s.startsWith('<')) {stack.at(-1)._text += s; continue;}
        const tag = s.match(/^<([\w-]+)/)?.[1]; if (!tag) continue;
        const child = new Element(tag);
        for (const a of s.matchAll(/([\w-]+)(?:="([^"]*)"|='([^']*)')?/g)) {
          if (a.index === 1) continue;
          child.setAttribute(a[1], a[2] ?? a[3] ?? '');
        }
        stack.at(-1).append(child);
        if (!/\/>$/.test(s) && !['input','br','img','hr','path','circle','rect','line'].includes(tag)) stack.push(child);
      }
    }
    get innerHTML() { return this._html; }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = v; if (k === 'id') this.id = v; if (k === 'hidden') this.hidden = true; if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    removeAttribute(k) { delete this.attributes[k]; if (k === 'hidden') this.hidden = false; }
    append(...els) { for (const el of els) {if (!el || typeof el !== 'object') continue; el.remove(); el.parentNode = this; this.children.push(el);} }
    appendChild(el) {this.append(el); return el;}
    replaceChildren(...els) {this.innerHTML = ''; this.append(...els);}
    remove() {if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(c => c !== this); this.parentNode = null;}
    contains(el) {return el === this || this.children.some(c => c.contains(el));}
    querySelectorAll(sel) {const out = []; for (const child of this.children) {if (matches(child, sel)) out.push(child); out.push(...child.querySelectorAll(sel));} return out;}
    querySelector(sel) {return this.querySelectorAll(sel)[0] || null;}
    matches(sel) {return matches(this, sel);}
    closest(sel) {return matches(this, sel) ? this : this.parentNode?.closest(sel) || null;}
    addEventListener(name, fn) {(this.listeners[name] ||= []).push(fn);}
    removeEventListener(name, fn) {this.listeners[name] = (this.listeners[name] || []).filter(f => f !== fn);}
    emit(name, extra = {}) {const event = {type: name, target: this, currentTarget: this, preventDefault(){}, detail: 0, ...extra}; for (const fn of this.listeners[name] || []) fn(event); return event;}
    focus() {document.activeElement = this;}
    scrollIntoView(options) {(this.scrollCalls ||= []).push(options);}
    setPointerCapture(id) {this.captures.add(id);}
    hasPointerCapture(id) {return this.captures.has(id);}
    releasePointerCapture(id) {this.captures.delete(id);}
    get clientWidth() {return this.classList.contains('drag-trade-stage') || !this.parentNode ? 900 : this.getBoundingClientRect().width;}
    get clientHeight() {return this.classList.contains('drag-trade-stage') || !this.parentNode ? 460 : this.getBoundingClientRect().height;}
    getBoundingClientRect() {
      if(this.classList.contains('trade-life-figure')||this.classList.contains('trade-life-growth'))return this.parentNode.getBoundingClientRect();
      let x = 0, y = 0, w = 60, h = 60;
      if (this.classList.contains('drag-trade-stage') || !this.parentNode) {w = 900; h = 460;}
      if(this.classList.contains('trade-life-grid')){x=18;y=60;w=432;h=335;}
      if (this.classList.contains('trade-life-cell')) {const i = this.parentNode.children.indexOf(this); x = 25 + i % 5 * 55; y = 25 + Math.floor(i / 5) * 49; w = this.offsetWidth; h = this.offsetHeight;}
      if (this.classList.contains('trade-refusal-zone')) {x = 420; y = 310; w = 250; h = 140;}
      if (this.classList.contains('trade-home-target')) {x = 690; y = 0; w = 200; h = 460;}
      if (this.classList.contains('trade-market')) {x = 622.5; y = 177; w = 96; h = 106;}
      if (this.style.left) x = parseFloat(this.style.left) * (this.style.left.includes('%') ? 9 : 1) - w / 2;
      if (this.style.top) y = parseFloat(this.style.top) * (this.style.top.includes('%') ? 4.6 : 1) - h / 2;
      const translated = this.style.transform?.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
      if (translated && !this.classList.contains('drag-trade-stage')) {x = +translated[1] - w / 2; y = +translated[2] - h / 2;}
      if(this.classList.contains('trade-life-cell')){const parent=this.parentNode.getBoundingClientRect();x+=parent.left;y+=parent.top;}
      return {x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h};
    }
    getAnimations() {return [...allAnimations].filter(a => a.target === this && a.playState !== 'idle');}
    animate(frames, options = {}) {
      const animation = {target: this, frames, options, playState: 'running'};
      animation.finished = new Promise((resolve, reject) => {animation.resolve = resolve; animation.reject = reject;});
      animation.job = schedule(() => {animation.playState = 'finished'; animation.resolve(animation);}, Number(options.duration || 0) + Number(options.delay || 0));
      animation.cancel = () => {jobs.delete(animation.job); animation.playState = 'idle'; animation.reject(new Error('Cancelled'));};
      animation.finish = () => {jobs.delete(animation.job); animation.playState = 'finished'; animation.resolve(animation);};
      allAnimations.add(animation); return animation;
    }
  }
  const document = new Element('document'); document.hidden = false; document.createElement = tag => new Element(tag); document.body = new Element('body');
  const window = new Element('window'); window.matchMedia = () => ({matches: reduced, addEventListener(){}, removeEventListener(){}});
  window.TradeRules=rules;
  window.PolyArt = {character: () => '<svg/>', token: () => '<svg/>', coin: () => '<svg/>', money: () => '<svg/>', hand: () => '<svg/>', net:()=>'<svg/>', morph: () => '<svg><g class="morph-limbs"></g><g class="morph-face"></g><g class="morph-ribbon"></g></svg>'};
  window.setTimeout = schedule; window.clearTimeout = id => jobs.delete(id);
  window.requestAnimationFrame=fn=>schedule(()=>fn(now),rafMs);window.cancelAnimationFrame=id=>jobs.delete(id);
  const context = {window, document, console, performance: {now: () => now}, setTimeout: schedule, clearTimeout: id => jobs.delete(id), requestAnimationFrame: fn => schedule(() => fn(now), 16), cancelAnimationFrame: id => jobs.delete(id)};
  vm.runInNewContext(fs.readFileSync(path.join(project,'free-life.js'),'utf8'),context);
  vm.runInNewContext(fs.readFileSync(path.join(project, 'poly-scene.js'), 'utf8'), context);
  async function flush() {for (let i = 0; i < 10; i++) await Promise.resolve();}
  async function tick(ms) {
    const target = now + ms; await flush();
    for (let guard = 0; guard < 10000; guard++) {
      const next = [...jobs].filter(([, v]) => v.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break; jobs.delete(next[0]); now = next[1].at; next[1].fn(); await flush();
      if (guard === 9999) throw new Error('Scheduler did not settle');
    }
    now = target; await flush();
  }
  return {window, document, Element, jobs, allAnimations, Scene: window.DragTradeScene, tick, flush, now:()=>now};
}

module.exports = {environment, rules, assert};
