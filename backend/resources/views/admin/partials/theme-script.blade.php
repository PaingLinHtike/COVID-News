<script>
    (function () {
        var storageKey = 'covid.admin.theme.v1';
        var savedTheme = null;

        try {
            savedTheme = window.localStorage.getItem(storageKey);
        } catch (error) {
            // Local storage can be unavailable in strict privacy modes.
        }

        var theme = savedTheme === 'dark' || savedTheme === 'light'
            ? savedTheme
            : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
    }());
</script>
