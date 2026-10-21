<script>
    (function () {
        var storageKey = 'covid.admin.theme.v1';
        var savedTheme = null;

        try {
            savedTheme = window.localStorage.getItem(storageKey);
        } catch (error) {
            // Local storage can be unavailable in strict privacy modes.
        }

        var cookieMatch = document.cookie.match(/(?:^|;\s*)covid_admin_theme=(light|dark)(?:;|$)/);
        var cookieTheme = cookieMatch ? cookieMatch[1] : null;
        var theme = savedTheme === 'dark' || savedTheme === 'light'
            ? savedTheme
            : cookieTheme === 'dark' || cookieTheme === 'light'
                ? cookieTheme
            : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
    }());
</script>
