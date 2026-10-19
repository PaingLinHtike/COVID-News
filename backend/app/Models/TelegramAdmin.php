<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class TelegramAdmin extends Model
{
    protected $guarded = [];
    protected $casts = ['is_active' => 'boolean', 'source_setup_data' => 'array'];
}
