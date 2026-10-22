'use strict';

const adminThemeStorageKey = 'covid.admin.theme.v1';

function readAdminTheme() {
    let storedTheme = null;
    try {
        storedTheme = window.localStorage.getItem(adminThemeStorageKey);
    } catch (error) {
        // Cookies and the server-rendered theme remain available as fallbacks.
    }
    const cookieMatch = document.cookie.match(/(?:^|;\s*)covid_admin_theme=(light|dark)(?:;|$)/);
    const cookieTheme = cookieMatch ? cookieMatch[1] : null;
    if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme;
    if (cookieTheme === 'dark' || cookieTheme === 'light') return cookieTheme;
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyAdminTheme(theme, persist = false) {
    const nextTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.style.colorScheme = nextTheme;

    if (persist) {
        try {
            window.localStorage.setItem(adminThemeStorageKey, nextTheme);
        } catch (error) {
            // Keep the selected theme for this page when storage is unavailable.
        }
        document.cookie = `covid_admin_theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }

    document.querySelectorAll('[data-theme-toggle]').forEach(button => {
        const nextLabel = nextTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
        button.setAttribute('aria-label', nextLabel);
        button.setAttribute('title', nextLabel);
        button.setAttribute('aria-pressed', String(nextTheme === 'dark'));
    });
}

// Synchronize both storage mechanisms so the server can render the correct
// theme before CSS paints the next dashboard route.
applyAdminTheme(readAdminTheme(), true);
document.querySelectorAll('[data-theme-toggle]').forEach(button => {
    button.addEventListener('click', () => {
        applyAdminTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);
    });
});

// Only list filters auto-submit. Editing a source/article still requires Save.
document.querySelectorAll('form[data-auto-filter] select').forEach(select => {
    select.addEventListener('change', () => select.form.requestSubmit());
});

const liveUsers = document.querySelector('[data-live-users]');
const liveUsersStatus = document.querySelector('[data-user-live-status]');
let usersRefreshRunning = false;

async function refreshUsers() {
    if (!liveUsers || usersRefreshRunning || document.hidden) return;
    usersRefreshRunning = true;
    try {
        const response = await fetch(liveUsers.dataset.refreshUrl || window.location.href, {
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            credentials: 'same-origin',
        });
        if (!response.ok) throw new Error(`User refresh failed with ${response.status}`);
        const payload = await response.json();
        if (typeof payload.html !== 'string' || !payload.stats) throw new Error('User refresh returned invalid data');
        liveUsers.innerHTML = payload.html;
        Object.entries(payload.stats).forEach(([name, value]) => {
            const metric = document.querySelector(`[data-user-metric="${name}"]`);
            if (metric) metric.textContent = String(value);
        });
        if (liveUsersStatus) liveUsersStatus.textContent = `Updated automatically at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.`;
    } catch (error) {
        if (liveUsersStatus) liveUsersStatus.textContent = 'Automatic update paused. The page will try again.';
    } finally {
        usersRefreshRunning = false;
    }
}

if (liveUsers) {
    window.setInterval(refreshUsers, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshUsers(); });
}

// Small progressive enhancements: all ordinary forms work without JavaScript.
document.querySelectorAll('[data-password-reveal]').forEach(button => {
    const input = document.getElementById(button.getAttribute('aria-controls'));
    if (!input) return;

    const show = () => {
        input.type = 'text';
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('aria-label', 'Release to hide password');
    };
    const hide = () => {
        input.type = 'password';
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-label', 'Hold to show password');
    };

    button.addEventListener('pointerdown', event => {
        event.preventDefault();
        show();
        button.setPointerCapture?.(event.pointerId);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(type => {
        button.addEventListener(type, hide);
    });
    button.addEventListener('keydown', event => {
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            show();
        }
    });
    button.addEventListener('keyup', event => {
        if (event.key === ' ' || event.key === 'Enter') hide();
    });
});

const menu = document.querySelector('[data-menu]');
const sidebar = document.getElementById('sidebar');
menu?.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    sidebar?.classList.toggle('open', open);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
        sidebar?.classList.remove('open');
        menu.setAttribute('aria-expanded', 'false');
        menu.focus();
    }
});
document.addEventListener('click', event => {
    if (sidebar?.classList.contains('open') && !sidebar.contains(event.target) && !menu.contains(event.target)) {
        sidebar.classList.remove('open');
        menu.setAttribute('aria-expanded', 'false');
    }
});

const dialog = document.getElementById('confirm-dialog');
let pendingForm = null;
dialog?.querySelector('[data-cancel]')?.addEventListener('click', () => dialog.close());
dialog?.querySelector('[data-confirm]')?.addEventListener('click', () => {
    const form = pendingForm;
    dialog.close();
    if (form) {
        form.dataset.confirmed = 'true';
        form.requestSubmit();
    }
});
dialog?.addEventListener('close', () => { pendingForm = null; });
document.querySelectorAll('form[method="POST"]').forEach(form => {
    form.addEventListener('submit', event => {
        if (form.dataset.submitting === 'true') { event.preventDefault(); return; }
        if (form.dataset.confirm && form.dataset.confirmed !== 'true') {
            if (dialog?.showModal) {
                event.preventDefault();
                pendingForm = form;
                document.getElementById('confirm-message').textContent = form.dataset.confirm;
                dialog.showModal();
                dialog.querySelector('[data-cancel]').focus();
                return;
            }
            if (!window.confirm(form.dataset.confirm)) { event.preventDefault(); return; }
        }
        form.dataset.submitting = 'true';
        form.setAttribute('aria-busy', 'true');
        form.querySelectorAll('button:not([type="button"])').forEach(button => {
            button.dataset.originalHtml = button.innerHTML;
            button.disabled = true;
            button.textContent = 'Please wait…';
        });
    });
});
// Back/forward cache must not leave a restored page with disabled controls.
window.addEventListener('pageshow', () => {
    document.querySelectorAll('form[data-submitting]').forEach(form => {
        delete form.dataset.submitting;
        delete form.dataset.confirmed;
        form.removeAttribute('aria-busy');
        form.querySelectorAll('button[data-original-html]').forEach(button => {
            button.innerHTML = button.dataset.originalHtml;
            button.disabled = false;
            delete button.dataset.originalHtml;
        });
    });
});

