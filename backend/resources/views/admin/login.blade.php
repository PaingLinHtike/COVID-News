<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Sign in · COVID News Admin</title><link rel="stylesheet" href="{{ asset('admin-assets/dashboard.css') }}"><script src="{{ asset('admin-assets/dashboard.js') }}" defer></script></head>
<body class="login-page">
<main class="login-shell">
    <section class="login-story"><div class="brand"><span class="brand-mark">+</span><span>COVID<span class="brand-light">NEWS</span><small>EDITORIAL WORKSPACE</small></span></div><div><span class="eyebrow">INFORMATION WITH PURPOSE</span><h1>Trusted news.<br>Thoughtfully reviewed.</h1><p>A calmer place to manage your sources, review new stories, and keep your community informed.</p><div class="login-pills"><span>Review</span><span>Publish</span><span>Inform</span></div></div><small>Your newsroom. Your standards.</small></section>
    <section class="login-form"><div class="login-form-inner"><span class="login-icon">@include('admin.partials.icon',['name'=>'shield'])</span><p class="eyebrow">ADMINISTRATOR ACCESS</p><h2>Welcome back</h2><p class="subtitle">Sign in to your editorial workspace.</p>
    @include('admin.partials.alerts')
    <form method="POST" action="{{ route('admin.login.store') }}">@csrf
        <label for="email">Email address</label><input id="email" name="email" type="email" required maxlength="255" autocomplete="username" value="{{ old('email') }}" placeholder="you@example.com" autofocus>
        <label for="password">Password</label>
        <div class="password-field">
            <input id="password" name="password" type="password" required maxlength="128" autocomplete="current-password" placeholder="Enter your password">
            <button class="password-reveal" type="button" aria-controls="password" aria-label="Hold to show password" aria-pressed="false" data-password-reveal title="Press and hold to show password">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.75" stroke="currentColor" stroke-width="1.8"/></svg>
            </button>
        </div>
        <button class="button primary full-width">Sign in to dashboard @include('admin.partials.icon',['name'=>'arrow'])</button>
    </form><p class="login-help">Use the administrator account prepared with <code>php artisan admin:grant</code>. Hold the eye button to check the password temporarily.</p></div></section>
</main>
</body></html>
