<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
class Article extends Model
{
    use SoftDeletes;
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $casts = ['published_at' => 'datetime', 'source_updated_at' => 'datetime', 'approved_at' => 'datetime', 'rag_indexed_at' => 'datetime', 'fetched_at' => 'datetime'];
    public function source() { return $this->belongsTo(NewsSource::class, 'source_id')->withTrashed(); }
    public function categories() { return $this->belongsToMany(Category::class)->withPivot('is_primary'); }
    public static function recentCutoff() { return now('UTC')->startOfDay()->subDays(90); }
    public function scopePublished($query)
    {
        return $query->where('articles.status', 'published')->whereNotNull('articles.approved_at')
            ->where(fn ($q) => $q->whereNull('articles.published_at')->orWhere('articles.published_at', '<=', now()));
    }
    public function scopeRecent($query)
    {
        return $query->where('articles.content_status', 'current')
            ->whereBetween('articles.published_at', [self::recentCutoff(), now()]);
    }
    public function scopeHistorical($query)
    {
        return $query->where(function ($q) {
            $q->where('articles.published_at', '<', self::recentCutoff())
                ->orWhereIn('articles.content_status', ['historical', 'superseded']);
        });
    }
    public function getEffectiveContentStatusAttribute(): string
    {
        if (in_array($this->content_status, ['historical','superseded'], true)) return $this->content_status;
        if (!$this->published_at) return 'unknown';
        if ($this->published_at->isFuture()) return 'scheduled';
        return $this->published_at->lt(self::recentCutoff()) ? 'historical' : 'current';
    }
}
