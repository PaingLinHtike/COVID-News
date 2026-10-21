// Dependency-free interaction checks. These emulate DOM events, not a visual browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
    constructor() {
        this.listeners = {};
        this.dataset = {};
        this.attributes = {};
        this.classes = new Set();
        this.classList = {
            contains: name => this.classes.has(name),
            remove: name => this.classes.delete(name),
            toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name),
        };
        this.innerHTML = 'Submit';
    }
    addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
    emit(name, data = {}) {
        const event = { target:this, defaultPrevented:false, preventDefault() { this.defaultPrevented = true; }, ...data };
        for (const callback of this.listeners[name] || []) callback(event);
        return event;
    }
    setAttribute(key, value) { this.attributes[key] = value; }
    getAttribute(key) { return this.attributes[key]; }
    removeAttribute(key) { delete this.attributes[key]; }
    contains(target) { return target === this; }
    focus() { this.focused = true; }
}

function harness({ confirmation = true, withNavigation = true, storage = new Map(), cookie = '', initialTheme = 'light' } = {}) {
    const menu = new Element(), sidebar = new Element(), dialog = new Element();
    const cancel = new Element(), confirm = new Element(), message = new Element(), button = new Element(), themeToggle = new Element();
    const form = new Element(), document = new Element(), window = new Element();
    const filterForm = new Element(), statusFilter = new Element(), indexFilter = new Element(), editSelect = new Element();
    let filterSubmissions = 0;
    filterForm.requestSubmit = () => { filterSubmissions++; };
    statusFilter.form = indexFilter.form = filterForm;
    if (confirmation) form.dataset.confirm = 'Publish this article?';
    let submissions = 0;
    form.querySelectorAll = () => [button];
    form.requestSubmit = () => { if (!form.emit('submit').defaultPrevented) submissions++; };
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; dialog.emit('close'); };
    dialog.querySelector = selector => selector === '[data-cancel]' ? cancel : confirm;
    document.querySelector = () => withNavigation ? menu : null;
    document.getElementById = id => ({sidebar:withNavigation ? sidebar : null,'confirm-dialog':dialog,'confirm-message':message}[id]);
    document.querySelectorAll = selector => {
        if (selector === '[data-theme-toggle]') return [themeToggle];
        if (selector === 'form[data-auto-filter] select') return [statusFilter, indexFilter];
        if (selector === 'form[method="POST"]') return [form];
        if (selector === 'form[data-submitting]' && form.dataset.submitting) return [form];
        return [];
    };
    document.documentElement = { dataset:{ theme:initialTheme }, style:{} };
    document.cookie = cookie;
    window.confirm = () => true;
    window.localStorage = { getItem:key => storage.get(key) ?? null, setItem:(key,value) => storage.set(key,value) };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../public/admin-assets/dashboard.js'),'utf8'), { document, window });
    return {menu,sidebar,dialog,cancel,confirm,message,form,document,window,button,themeToggle,storage,
        filterForm,statusFilter,indexFilter,editSelect,filterSubmissions:()=>filterSubmissions,submissions:()=>submissions};
}

test('each list dropdown immediately submits the same GET form; editor selects do not', () => {
    const h = harness();
    h.statusFilter.emit('change');
    assert.equal(h.filterSubmissions(), 1);
    h.indexFilter.emit('change');
    assert.equal(h.filterSubmissions(), 2);
    h.editSelect.emit('change');
    assert.equal(h.filterSubmissions(), 2);
    assert.equal(h.submissions(), 0);
});

test('list filters retain search, reset pagination, and no longer offer Apply filters', () => {
    for (const view of ['articles','candidates']) {
        const template = fs.readFileSync(path.join(__dirname, `../../resources/views/admin/${view}.blade.php`), 'utf8');
        assert.match(template, /method="GET" action="\{\{ route\('admin\.(articles|candidates)'\) \}\}" data-auto-filter/);
        assert.match(template, /name="q"/);
        assert.doesNotMatch(template, /name="page"|Apply filters/);
    }
    const candidates = fs.readFileSync(path.join(__dirname, '../../resources/views/admin/candidates.blade.php'), 'utf8');
    assert.doesNotMatch(candidates, /superseded/i);
});

test('user management keeps private data hidden and protects sensitive actions', () => {
    const list = fs.readFileSync(path.join(__dirname, '../../resources/views/admin/users.blade.php'), 'utf8');
    const details = fs.readFileSync(path.join(__dirname, '../../resources/views/admin/user.blade.php'), 'utf8');
    const layout = fs.readFileSync(path.join(__dirname, '../../resources/views/admin/layout.blade.php'), 'utf8');
    assert.match(layout, /'admin\.users','users','Users'/);
    assert.match(list, /data-auto-filter/);
    assert.match(list, /Search name or email/);
    assert.match(details, /data-confirm=/);
    assert.match(details, /Suspend user/);
    assert.match(details, /Send password-reset email/);
    assert.match(details, /Private chatbot messages stay private/);
    assert.doesNotMatch(list + details, /\{\{\s*\$user->password|plainTextToken|reset_token/);
});

test('delete actions require confirmation and cancellation does not submit', () => {
    const h = harness();
    h.form.dataset.confirm = 'Delete this article? A recoverable copy is kept.';
    h.form.requestSubmit();
    assert.equal(h.message.textContent, h.form.dataset.confirm);
    assert.equal(h.submissions(), 0);
    h.cancel.emit('click');
    assert.equal(h.submissions(), 0);
    h.form.requestSubmit();
    h.confirm.emit('click');
    assert.equal(h.submissions(), 1);
    h.form.requestSubmit();
    assert.equal(h.submissions(), 1);
});

test('delete forms use CSRF-protected DELETE method overrides', () => {
    for (const view of ['sources','partials/delete-article']) {
        const template = fs.readFileSync(path.join(__dirname, `../../resources/views/admin/${view}.blade.php`), 'utf8');
        assert.match(template, /data-confirm=/);
        assert.match(template, /@csrf\s+@method\('DELETE'\)/);
    }
});

test('dark theme survives page refreshes and route navigation', () => {
    const storage = new Map();
    const firstPage = harness({storage});
    firstPage.themeToggle.emit('click');
    assert.equal(firstPage.document.documentElement.dataset.theme,'dark');
    assert.equal(storage.get('covid.admin.theme.v1'),'dark');
    assert.match(firstPage.document.cookie,/covid_admin_theme=dark/);

    const nextPage = harness({storage,initialTheme:'light'});
    assert.equal(nextPage.document.documentElement.dataset.theme,'dark');
    assert.equal(nextPage.themeToggle.getAttribute('aria-pressed'),'true');

    const cookiePage = harness({cookie:'covid_admin_theme=dark',initialTheme:'light'});
    assert.equal(cookiePage.document.documentElement.dataset.theme,'dark');
});

test('mobile navigation opens and closes with accessible state', () => {
    const h = harness();
    h.menu.emit('click');
    assert.equal(h.menu.getAttribute('aria-expanded'),'true');
    assert.ok(h.sidebar.classList.contains('open'));
    h.document.emit('keydown',{key:'Escape'});
    assert.equal(h.menu.getAttribute('aria-expanded'),'false');
    assert.ok(h.menu.focused);
});

test('clicking outside closes mobile navigation', () => {
    const h = harness();
    h.menu.emit('click');
    h.document.emit('click', {target:new Element()});
    assert.ok(!h.sidebar.classList.contains('open'));
});

test('review waits for confirmation and cancel makes no submission', () => {
    const h = harness();
    h.form.requestSubmit();
    assert.equal(h.submissions(),0);
    assert.ok(h.dialog.open);
    assert.equal(h.message.textContent,'Publish this article?');
    assert.ok(h.cancel.focused);
    h.cancel.emit('click');
    assert.equal(h.submissions(),0);
    assert.ok(!h.dialog.open);
});

test('confirmed review submits once and disables the button', () => {
    const h = harness();
    h.form.requestSubmit();
    h.confirm.emit('click');
    assert.equal(h.submissions(),1);
    assert.equal(h.form.getAttribute('aria-busy'),'true');
    assert.ok(h.button.disabled);
    h.form.requestSubmit();
    assert.equal(h.submissions(),1);
});

test('regular forms work without navigation and back navigation restores controls', () => {
    const h = harness({confirmation:false,withNavigation:false});
    h.form.requestSubmit();
    assert.equal(h.submissions(),1);
    h.window.emit('pageshow');
    assert.equal(h.button.innerHTML,'Submit');
    assert.equal(h.button.disabled,false);
    assert.equal(h.form.getAttribute('aria-busy'),undefined);
});

test('fallback confirmation cancellation prevents submission', () => {
    const h = harness();
    h.dialog.showModal = undefined;
    h.window.confirm = () => false;
    h.form.requestSubmit();
    assert.equal(h.submissions(),0);
});
