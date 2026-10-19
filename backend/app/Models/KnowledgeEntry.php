<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeEntry extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $casts = [
        'historical' => 'boolean',
        'valid_from' => 'datetime',
        'valid_until' => 'datetime',
        'rag_indexed_at' => 'datetime',
    ];

    public function sourceDocument()
    {
        return $this->belongsTo(SourceDocument::class);
    }

    public function reviews()
    {
        return $this->hasMany(KnowledgeReview::class);
    }

    public function scopeRetrievable($query)
    {
        return $query->where('review_status', 'approved')
            ->where(function ($builder) {
                $builder->whereNull('valid_until')->orWhere('valid_until', '>', now());
            });
    }
}
