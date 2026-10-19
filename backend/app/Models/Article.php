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
    public function source() { return $this->belongsTo(NewsSource::class, 'source_id'); }
    public function categories() { return $this->belongsToMany(Category::class)->withPivot('is_primary'); }
    public function scopePublished($query) { return $query->where('status', 'published')->whereNotNull('approved_at'); }
}
