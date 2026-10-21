<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class NewsCandidate extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $casts = ['source_published_at' => 'datetime', 'fetched_at' => 'datetime', 'content_fetched_at' => 'datetime'];
    public function source() { return $this->belongsTo(NewsSource::class, 'source_id')->withTrashed(); }
}
