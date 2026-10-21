@extends('admin.layout')
@section('title', 'News sources')
@section('heading', 'A trustworthy starting point')
@section('description', 'Choose where your news comes from. You stay in control of what gets published.')
@section('actions')<div class="actions"><form method="POST" action="{{ route('admin.fetch') }}">@csrf<button class="button secondary">@include('admin.partials.icon',['name'=>'refresh']) Fetch all enabled sources</button></form><a class="button primary" href="{{ route('admin.source.create') }}">@include('admin.partials.icon',['name'=>'plus']) Add news source</a></div>@endsection
@section('content')
<form class="filter-bar" method="GET"><div class="search-field"><label class="sr-only" for="search">Search sources</label><input id="search" name="q" value="{{ request('q') }}" placeholder="Search your sources…" maxlength="150"></div><button class="button secondary">Search</button><a class="text-link" href="{{ route('admin.sources') }}">Reset</a></form>
<div class="source-grid">
@forelse($sources as $source)
<section class="panel source-card">
    <div class="source-top"><span class="source-logo">{{ mb_strtoupper(mb_substr($source->name,0,2)) }}</span><span class="badge {{ $source->is_active ? 'approved' : 'archived' }}">{{ $source->is_active ? 'Enabled' : 'Disabled' }}</span></div>
    <h2>{{ $source->name }}</h2><p class="source-domain">{{ $source->domain }}</p>
    <div class="tags"><span>{{ strtoupper($source->feed_format) }}</span><span>{{ ucwords(str_replace('_',' ',$source->source_type)) }}</span><span>{{ $source->fetch_full_content ? 'Full-content capture' : 'Feed content' }}</span></div>
    <p class="last-fetch">Last fetch<br><strong>{{ $source->last_fetched_at ? $source->last_fetched_at->format('d M Y, H:i').' UTC' : 'Not fetched yet' }}</strong></p>
    <div class="source-actions">
        <a class="button secondary small" href="{{ route('admin.source.edit',$source) }}">Edit source</a>
        <form method="POST" action="{{ route('admin.source.toggle',$source) }}">@csrf<input type="hidden" name="is_active" value="{{ $source->is_active ? '0' : '1' }}"><button class="button secondary small">{{ $source->is_active ? 'Disable' : 'Enable' }}</button></form>
        <form method="POST" action="{{ route('admin.fetch') }}">@csrf<input type="hidden" name="source_id" value="{{ $source->id }}"><button class="button primary small" @if(!$source->is_active) disabled @endif>Fetch now</button></form>
        <form method="POST" action="{{ route('admin.source.delete',$source) }}" data-confirm="Delete &quot;{{ $source->name }}&quot; from News sources? Future collection stops. Existing articles, review items and history are kept. Add the same website again to restore this source.">
            @csrf @method('DELETE')<button class="button danger-outline small" type="submit" aria-label="Delete source: {{ $source->name }}">Delete source</button>
        </form>
    </div>
</section>
@empty<section class="panel empty-state"><h3>No matching sources</h3><p>Add a trusted RSS, Atom, or compatible JSON feed to get started.</p><a class="button primary" href="{{ route('admin.source.create') }}">Add your first source</a></section>@endforelse
</div>@include('admin.partials.pagination',['items'=>$sources])
<p class="helper-note">Enabled sources are checked every 30 minutes while the Laravel scheduler is running. New articles always wait for approval.</p>
<p class="helper-note">Deleting a source stops future collection, not its existing articles. Adding the same website again restores the source.</p>
@endsection
