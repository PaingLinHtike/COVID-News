@extends('admin.layout')
@section('title', 'Review queue')
@section('heading', 'Good stories start here')
@section('description', 'Read, verify, and decide what your community sees next.')
@section('actions')<form method="POST" action="{{ route('admin.fetch') }}">@csrf<button class="button primary">@include('admin.partials.icon',['name'=>'refresh']) Fetch latest news</button></form>@endsection
@section('content')
<form class="filter-bar" method="GET" action="{{ route('admin.candidates') }}" data-auto-filter aria-describedby="filter-help">
    <div class="search-field"><label class="sr-only" for="search">Search candidates</label><input id="search" name="q" value="{{ request('q') }}" placeholder="Search title or summary…" maxlength="150"></div>
    <button class="button secondary" type="submit">Search</button>
    <label class="sr-only" for="status">Review status</label><select id="status" name="status">@foreach(['pending'=>'Awaiting review','approved'=>'Approved','rejected'=>'Rejected','all'=>'All statuses'] as $value=>$label)<option value="{{ $value }}" @if($status === $value) selected @endif>{{ $label }}</option>@endforeach</select>
    <a class="text-link" href="{{ route('admin.candidates') }}">Reset</a>
</form>
<p id="filter-help" class="helper-note">Choosing a status updates the list immediately. Older replaced copies are hidden. Use Search or press Enter for typed words.</p>
<section class="panel"><div class="panel-heading"><h2>{{ number_format($candidates->total()) }} {{ \Illuminate\Support\Str::plural('candidate', $candidates->total()) }}</h2><span class="muted">Newest received first</span></div><div class="table-wrap"><table><thead><tr><th>Article</th><th>Source</th><th>Publication date</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>
@forelse($candidates as $candidate)<tr><td class="title-cell"><a class="article-link" href="{{ route('admin.candidate',$candidate) }}">{{ $candidate->title }}</a><small class="row-note">{{ \Illuminate\Support\Str::limit($candidate->summary ?: $candidate->content,120) }}</small></td><td>{{ $candidate->source->name }}</td><td class="nowrap">{{ $candidate->source_published_at ? $candidate->source_published_at->format('d M Y') : 'Unknown' }}</td><td><span class="badge {{ $candidate->status }}">{{ ucfirst($candidate->status) }}</span></td><td><a class="button secondary small" href="{{ route('admin.candidate',$candidate) }}">{{ $candidate->status === 'pending' ? 'Review' : 'View' }} @include('admin.partials.icon',['name'=>'arrow'])</a></td></tr>
@empty<tr><td colspan="5"><div class="empty-state">@include('admin.partials.icon',['name'=>'review'])<h3>No matching candidates</h3><p>Try another search or fetch new articles from your sources.</p></div></td></tr>@endforelse
</tbody></table></div>@include('admin.partials.pagination',['items'=>$candidates])</section>
@endsection
