<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Sign in · COVID News Admin</title><link rel="stylesheet" href="{{ asset('admin/dashboard.css') }}"><script src="{{ asset('admin/dashboard.js') }}" defer></script></head>
<body class="login-page">
<main class="login-shell">
    <section class="login-story"><div class="brand"><span class="brand-mark">+</span><span>COVID<span class="brand-light">NEWS</span><small>EDITORIAL WORKSPACE</small></span></div><div><span class="eyebrow">INFORMATION WITH PURPOSE</span><h1>Trusted news.<br>Thoughtfully reviewed.</h1><p>A calmer place to manage your sources, review new stories, and keep your community informed.</p><div class="login-pills"><span>Review</span><span>Publish</span><span>Inform</span></div></div><small>Your newsroom. Your standards.</small></section>
    <section class="login-form"><div class="login-form-inner"><span class="login-icon">@include('admin.partials.icon',['name'=>'shield'])</span><p class="eyebrow">ADMINISTRATOR ACCESS</p><h2>Welcome back</h2><p class="subtitle">Sign in to your editorial workspace.</p>
    @include('admin.partials.alerts')
    <form method="POST" action="{{ route('admin.login.store') }}">@csrf
        <label for="email">Email address</label><input id="email" name="email" type="email" required maxlength="255" autocomplete="username" value="{{ old('email') }}" placeholder="you@example.com" autofocus>
        <label for="password">Password</label><input id="password" name="password" type="password" required maxlength="128" autocomplete="current-password" placeholder="Enter your password">
        <button class="button primary full-width">Sign in to dashboard @include('admin.partials.icon',['name'=>'arrow'])</button>
    </form><p class="login-help">Use your existing app account with administrator access. Access is granted by the project owner—not through public registration.</p></div></section>
</main>
</body></html>
