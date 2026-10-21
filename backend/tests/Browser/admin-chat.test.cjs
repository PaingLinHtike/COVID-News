// Runs the real chat script against a small DOM and mocked HTTP responses.
// These are interaction checks, not visual or Laravel integration tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

class Element {
    constructor(tag = 'div') { this.tag = tag; this.childNodes = []; this.listeners = {}; this.attributes = {}; this.value = ''; this.dataset = {}; }
    set textContent(value) { this.text = value; this.childNodes = []; }
    get textContent() { return this.text || this.childNodes.map(n=>n.textContent).join(''); }
    append(...nodes) { this.childNodes.push(...nodes); }
    replaceChildren(...nodes) { this.text = ''; this.childNodes = nodes; }
    setAttribute(name,value) { this.attributes[name] = value; }
    querySelectorAll(tag) { return this.childNodes.flatMap(n=>[...(n.tag === tag ? [n] : []), ...n.querySelectorAll(tag)]); }
    addEventListener(name,handler) { (this.listeners[name] ||= []).push(handler); }
    async emit(name, props = {}) { await Promise.all((this.listeners[name] || []).map(h=>h({preventDefault(){}, ...props}))); await flush(); }
    focus() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
}
const flush = () => new Promise(resolve=>setImmediate(resolve));
const response = (data,status=200) => ({ok:status<400,status,redirected:false,json:async()=>data});

async function harness(fetcher) {
    const names = ['list','messages','input','status','retry','dialog','send','new','reload','rename','delete','form','title',
        'dialog-description','name','name-label','dialog-confirm','dialog-error','dialog-cancel','dialog-form'];
    const els = Object.fromEntries(names.map(n=>[n,new Element()]));
    els['dialog-title'] = new Element();
    const root = {dataset:{historyUrl:'/admin/chat/conversations',sendUrl:'/admin/chat/messages'},querySelector(selector){
        return selector === '#chat-dialog-title' ? els['dialog-title'] : els[selector.slice(11,-1)];
    }};
    const document = {querySelector:selector=>selector === '[data-admin-chat]' ? root : {content:'csrf-test'},createElement:tag=>new Element(tag)};
    const calls=[];
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../public/admin-assets/chat.js'),'utf8'), {
        document, crypto:webcrypto, URL, fetch:async(url,options)=>{calls.push({url,...options});return fetcher(url,options);},
    });
    await flush();
    return {els,calls};
}

test('chat sends once while busy, renders source links safely and preserves plain answer text',async()=>{
    let finish;
    const h=await harness((url)=>url.endsWith('/conversations') ? response({conversations:[]}) : new Promise(resolve=>{finish=resolve;}));
    h.els.input.value='COVID question';
    await h.els.form.emit('submit');
    await h.els.form.emit('submit');
    assert.equal(h.calls.length,2);
    assert.equal(h.els.send.disabled,true);
    assert.equal(h.calls[1].headers['X-CSRF-TOKEN'],'csrf-test');
    finish(response({answer:'<img onerror=alert(1)> Plain text',sources:[{url:'javascript:alert(1)',title:'Bad'},{url:'https://example.org',title:'Good'}]}));
    await flush();
    assert.equal(h.els.messages.childNodes.length,2);
    assert.equal(h.els.messages.querySelectorAll('img').length,0);
    assert.equal(h.els.messages.querySelectorAll('a').length,1);
    assert.match(h.els.messages.textContent,/<img onerror/);
    assert.equal(h.els.delete.disabled,false);
});

test('failed question retries with its original request ID and does not add a second user bubble',async()=>{
    let attempts=0;
    const h=await harness(url=>url.endsWith('/conversations') ? response({conversations:[]}) :
        (++attempts === 1 ? response({},503) : response({answer:'Recovered answer',sources:[]})));
    h.els.input.value='Question';await h.els.form.emit('submit');
    assert.equal(h.els.retry.hidden,false);
    assert.match(h.els.status.textContent,/FastAPI/);
    await h.els.retry.emit('click');
    assert.equal(JSON.parse(h.calls[1].body).request_id,JSON.parse(h.calls[2].body).request_id);
    assert.equal(h.els.messages.childNodes.length,2);
    assert.equal(h.els.retry.hidden,true);
});

test('restores saved history and supports rename and deletion',async()=>{
    const history=[{id:'saved',title:'Old title',preview:'Answer',messages:[{role:'assistant',text:'Saved answer',sources:[]}]}];
    const h=await harness((url,options)=>response(options.method==='GET'?{conversations:history}:{deleted:true,title:'New title'}));
    assert.equal(h.els.title.textContent,'Old title');
    assert.match(h.els.messages.textContent,/Saved answer/);
    await h.els.rename.emit('click');h.els.name.value='New title';await h.els['dialog-form'].emit('submit');
    assert.equal(h.els.title.textContent,'New title');
    assert.equal(h.calls[1].method,'PATCH');
    await h.els.delete.emit('click');await h.els['dialog-form'].emit('submit');
    assert.equal(h.calls[2].method,'DELETE');
    assert.equal(h.els.delete.disabled,true);
    assert.match(h.els.list.textContent,/No conversations/);
});

test('expired sessions show a sign-in message and do not enable sending',async()=>{
    const h=await harness(()=>response({},401));
    assert.match(h.els.status.textContent,/Sign in again/);
    assert.equal(h.els.send.disabled,true);
    assert.equal(h.els.reload.disabled,false);
});
