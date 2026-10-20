@if($items->hasPages())
<nav class="pagination" aria-label="{{ $label ?? 'Results' }} pages">
    <span>{{ $items->firstItem() }}–{{ $items->lastItem() }} of {{ $items->total() }}</span>
    <div class="actions">
        @if($items->onFirstPage())<span class="button secondary disabled" aria-disabled="true">Previous</span>@else<a class="button secondary" href="{{ $items->previousPageUrl() }}">Previous</a>@endif
        <span class="page-count">Page {{ $items->currentPage() }} / {{ $items->lastPage() }}</span>
        @if($items->hasMorePages())<a class="button secondary" href="{{ $items->nextPageUrl() }}">Next</a>@else<span class="button secondary disabled" aria-disabled="true">Next</span>@endif
    </div>
</nav>
@endif
