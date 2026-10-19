<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class KnowledgeReview extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    public $timestamps = false;
    protected $guarded = [];
    protected $casts = ['reviewed_at' => 'datetime', 'created_at' => 'datetime'];

    public function entry()
    {
        return $this->belongsTo(KnowledgeEntry::class, 'knowledge_entry_id');
    }
}
