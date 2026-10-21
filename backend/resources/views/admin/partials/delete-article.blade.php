<form method="POST" action="{{ route('admin.article.delete',$article) }}" data-confirm="Delete &quot;{{ $article->title }}&quot;? It will disappear from Expo after refresh. Removal from AI search will run in the background. A recoverable database copy is kept, but there is no restore button yet.">
    @csrf @method('DELETE')
    <button class="button danger-outline small" type="submit" aria-label="Delete article: {{ $article->title }}">Delete article</button>
</form>
