<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
class NewsSource extends Model
{
    use SoftDeletes;
    protected $guarded = [];
    protected $casts = ['is_active' => 'boolean', 'fetch_full_content' => 'boolean', 'last_fetched_at' => 'datetime'];
}
