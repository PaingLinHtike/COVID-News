<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class NewsSource extends Model
{
    protected $guarded = [];
    protected $casts = ['is_active' => 'boolean', 'fetch_full_content' => 'boolean', 'last_fetched_at' => 'datetime'];
}
