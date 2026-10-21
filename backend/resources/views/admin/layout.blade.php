<!DOCTYPE html>
<html lang="en" data-theme="{{ request()->cookie('covid_admin_theme') === 'dark' ? 'dark' : 'light' }}">
<head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'Overview') · COVID News Admin</title>
    <link rel="stylesheet" href="{{ asset('admin-assets/dashboard.css') }}?v={{ filemtime(public_path('admin-assets/dashboard.css')) }}">
    <script src="{{ asset('admin-assets/dashboard.js') }}?v={{ filemtime(public_path('admin-assets/dashboard.js')) }}" defer></script>
    @stack('scripts')
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<aside class="sidebar" id="sidebar" aria-label="Admin navigation">
    <a class="brand" href="{{ route('admin.overview') }}"><span class="brand-mark">+</span><span>COVID<span class="brand-light">NEWS</span><small>EDITORIAL WORKSPACE</small></span></a>
    <p class="nav-label">WORKSPACE</p>
    <nav class="nav-links">
        @foreach([['admin.overview','grid','Overview','admin.overview'],['admin.candidates','review','Review queue','admin.candidate*'],['admin.articles','article','Articles','admin.article*'],['admin.sources','source','News sources','admin.source*'],['admin.users','users','Users','admin.user*'],['admin.chat','chat','Ask COVID AI','admin.chat*'],['admin.activity','activity','Activity & logs','admin.activity']] as $item)
        <a href="{{ route($item[0]) }}" class="nav-link {{ request()->routeIs($item[3]) ? 'active' : '' }}" @if(request()->routeIs($item[3])) aria-current="page" @endif>@include('admin.partials.icon',['name'=>$item[1]])<span>{{ $item[2] }}</span></a>
        @endforeach
    </nav>
    <div class="sidebar-note"><span class="eyebrow">YOUR REVIEW MATTERS</span><p>Good information starts with a thoughtful review.</p><small>Only approved articles reach your readers.</small></div>
    <div class="sidebar-footer"><span class="dot"></span> Admin workspace <span class="version">v1.0</span></div>
</aside>
<div class="workspace">
    <header class="topbar">
        <div class="topbar-left"><button type="button" class="icon-button menu-button" data-menu aria-controls="sidebar" aria-expanded="false" aria-label="Toggle navigation">@include('admin.partials.icon',['name'=>'menu'])</button><span class="breadcrumb">Workspace <span>/</span> <strong>@yield('title', 'Overview')</strong></span></div>
        <div class="topbar-right"><button type="button" class="icon-button theme-toggle" data-theme-toggle aria-label="Switch to dark mode" title="Switch to dark mode"><svg class="theme-icon theme-icon-sun" aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><svg class="theme-icon theme-icon-moon" aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M20.2 15.2A8.2 8.2 0 0 1 8.8 3.8 8.5 8.5 0 1 0 20.2 15.2Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button><span class="admin-label">Administrator</span><span class="avatar" aria-hidden="true">{{ mb_strtoupper(mb_substr(auth('web')->user()->name,0,1)) }}</span><span class="user-name">{{ auth('web')->user()->name }}</span><form method="POST" action="{{ route('admin.logout') }}">@csrf<button class="icon-button logout" aria-label="Sign out" title="Sign out">@include('admin.partials.icon',['name'=>'logout'])</button></form></div>
    </header>
    <main id="main" tabindex="-1">
        <div class="page-heading"><div><p class="eyebrow">COVID-19 NEWS ADMIN</p><h1>@yield('heading', 'Your newsroom at a glance')</h1><p class="subtitle">@yield('description', 'Review trusted information. Keep your community informed.')</p></div><div class="heading-actions">@yield('actions')</div></div>
        @include('admin.partials.alerts')
        @yield('content')
        <footer class="page-footer"><span>COVID News · Editorial workspace</span><span>All timestamps shown in UTC</span></footer>
    </main>
</div>
<dialog id="confirm-dialog" aria-labelledby="confirm-title"><div class="dialog-content"><span class="eyebrow">PLEASE CONFIRM</span><h2 id="confirm-title">Continue with this action?</h2><p id="confirm-message"></p><div class="actions"><button type="button" class="button secondary" data-cancel>Cancel</button><button type="button" class="button primary" data-confirm>Confirm</button></div></div></dialog>
</body>
</html>
