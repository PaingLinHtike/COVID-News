@extends('admin.layout')
@section('title', 'Articles')
@section('heading', 'Your published collection')
@section('description', 'Manage article content, visibility, categories, and AI search indexing.')
@section('actions')<a class="button secondary" href="{{ route('admin.articles', request()->only(['q','status','index','page'])) }}">@include('admin.partials.icon',['name'=>'refresh']) Refresh articles</a>@endsection
@section('content')
<form class="filter-bar" method="GET" action="{{ route('admin.articles') }}" data-auto-filter aria-describedby="filter-help">
    <div class="search-field"><label class="sr-only" for="search">Search articles</label><input id="search" name="q" value="{{ request('q') }}" placeholder="Search title or summary…" maxlength="150"></div>
    <button class="button secondary" type="submit">Search</button>
    <label class="sr-only" for="status">Visibility</label><select id="status" name="status">@foreach(['all'=>'All visibility','published'=>'Published','archived'=>'Archived'] as $v=>$l)<option value="{{ $v }}" @if(request('status','all') === $v) selected @endif>{{ $l }}</option>@endforeach</select>
    <label class="sr-only" for="index">Indexing status</label><select id="index" name="index">@foreach(['all'=>'All indexing states','pending'=>'Awaiting index','failed'=>'Index failed','indexed'=>'Indexed'] as $v=>$l)<option value="{{ $v }}" @if(request('index','all') === $v) selected @endif>{{ $l }}</option>@endforeach</select>
    <a class="text-link" href="{{ route('admin.articles') }}">Reset</a>
</form>
<p id="filter-help" class="helper-note">Choosing a filter updates the list immediately. Use Search or press Enter for typed words.</p>
<section class="panel"><div class="panel-heading"><h2>{{ number_format($articles->total()) }} {{ \Illuminate\Support\Str::plural('article',$articles->total()) }}</h2><span class="muted">Original publication dates</span></div><div class="table-wrap"><table><thead><tr><th>Article</th><th>Published</th><th>Visibility</th><th>RAG index</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
@forelse($articles as $article)
<tr>
    <td class="title-cell"><a class="article-link" href="{{ route('admin.article.edit',$article) }}">{{ $article->title }}</a><small class="row-note">{{ $article->source->name }} · {{ $article->categories->pluck('name')->implode(', ') ?: 'Uncategorized' }}</small></td>
    <td class="nowrap">{{ $article->published_at ? $article->published_at->format('d M Y') : 'Unknown' }}@if($article->published_at && $article->published_at->lt(now()->subDays(90)))<small class="row-note">Over 90 days old</small>@endif</td>
    <td><span class="badge {{ $article->status }}">{{ ucfirst($article->status) }}</span></td>
    <td><span class="badge {{ $article->index_error ? 'failed' : ($article->rag_indexed_at ? 'indexed' : 'pending') }}">{{ $article->index_error ? 'Failed' : ($article->rag_indexed_at ? 'Indexed' : ($article->status === 'archived' ? 'Removal queued / unindexed' : 'Awaiting index')) }}</span></td>
    <td><div class="actions">
        <a class="button secondary small" href="{{ route('admin.article.edit',$article) }}">Manage @include('admin.partials.icon',['name'=>'arrow'])</a>
        @include('admin.partials.delete-article', ['article'=>$article])
    </div></td>
</tr>
@empty<tr><td colspan="5"><div class="empty-state">@include('admin.partials.icon',['name'=>'article'])<h3>No matching articles</h3><p>Approve a candidate to publish your first story, or adjust these filters.</p><a class="text-link" href="{{ route('admin.candidates') }}">Open review queue</a></div></td></tr>@endforelse
</tbody></table></div>@include('admin.partials.pagination',['items'=>$articles])</section>
@endsection
