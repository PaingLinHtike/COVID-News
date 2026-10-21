<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SourceDocument extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $casts = ['published_at' => 'datetime', 'retrieved_at' => 'datetime'];

    public function datasetImport()
    {
        return $this->belongsTo(DatasetImport::class);
    }

    public function source()
    {
        return $this->belongsTo(NewsSource::class)->withTrashed();
    }

    public function entries()
    {
        return $this->hasMany(KnowledgeEntry::class);
    }
}
