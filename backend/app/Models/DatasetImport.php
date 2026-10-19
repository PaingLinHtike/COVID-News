<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DatasetImport extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $casts = ['started_at' => 'datetime', 'completed_at' => 'datetime'];

    public function documents()
    {
        return $this->hasMany(SourceDocument::class);
    }
}
