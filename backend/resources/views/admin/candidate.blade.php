@extends('admin.layout')
@section('title', 'Review queue')
@section('heading', 'A closer look')
@section('description', 'Check the original source and publication date before publishing.')
@section('actions')<a class="button secondary" href="{{ route('admin.candidates') }}">Back to queue</a>@endsection
@section('content')
<div class="detail-grid"><article class="panel article-preview"><div class="actions"><span class="badge {{ $candidate->status }}">{{ $candidate->status === 'superseded' ? 'Replaced by a newer copy' : ucfirst($candidate->status) }}</span><span class="muted">{{ $candidate->source->name }}</span></div><h2>{{ $candidate->title }}</h2><p class="article-meta">{{ $candidate->author ?: 'Author not provided' }} · {{ $candidate->source_published_at ? $candidate->source_published_at->format('d M Y, H:i').' UTC' : 'Publication date unavailable' }}</p>
@if($candidate->source_published_at && $candidate->source_published_at->lt(\App\Models\Article::recentCutoff()))<div class="alert notice">Historical article: this publication is over 90 days old. If approved, it appears under Historical articles and search, not Home’s latest or trending news. It is not current guidance.</div>@endif
@if($candidate->summary)<p class="article-summary">{{ $candidate->summary }}</p>@endif
<div class="article-body">{{ $candidate->content ?: 'No full text is available. Read the original article before making your decision.' }}</div>
</article><aside class="panel review-panel"><span class="eyebrow">EDITORIAL DECISION</span><h2>Ready to share?</h2><p>Approved articles appear in Expo on refresh and are queued for AI search.</p><dl class="detail-list"><dt>Source</dt><dd>{{ $candidate->source->name }}</dd><dt>Text capture</dt><dd>{{ $candidate->content_fetched_at ? 'Full content fetched' : 'Feed content only' }}</dd><dt>Received</dt><dd>{{ $candidate->fetched_at->format('d M Y, H:i') }} UTC</dd></dl>
<a class="button secondary full-width" href="{{ $candidate->canonical_url }}" target="_blank" rel="noopener noreferrer">Read original @include('admin.partials.icon',['name'=>'external'])</a>
@if($candidate->content_fetch_error)<div class="alert notice">Full-content fetching was unavailable. Review the source link before approving.</div>@endif
@if($candidate->status === 'pending')
<form method="POST" action="{{ route('admin.candidate.review',$candidate) }}" data-confirm="Publish this article in Expo and queue it for RAG indexing?">@csrf<input type="hidden" name="decision" value="approved"><button class="button primary full-width">@include('admin.partials.icon',['name'=>'check']) Approve & publish</button></form>
<form method="POST" action="{{ route('admin.candidate.review',$candidate) }}" data-confirm="Reject this article? It will not be published or indexed.">@csrf<input type="hidden" name="decision" value="rejected"><button class="button danger-outline full-width">@include('admin.partials.icon',['name'=>'close']) Reject article</button></form>
@else
<div class="mode-note">{{ $candidate->status === 'superseded' ? 'A newer copy replaced this review item. Open the queue to review the newest copy.' : 'This candidate is '.$candidate->status.'. Repeated reviews do not create another article.' }}</div>
@if($publishedArticle)<a class="text-link" href="{{ route('admin.article.edit',$publishedArticle) }}">Manage published article @include('admin.partials.icon',['name'=>'arrow'])</a>
@elseif($candidate->published_article_id)<p class="helper-note">The published article was removed. Its earlier approval is kept here as history.</p>@endif
@endif
</aside></div>
@endsection
