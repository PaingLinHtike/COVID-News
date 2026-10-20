'use strict';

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
