<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserAccountEvent extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id', 'actor_admin_id', 'event', 'details',
        'ip_address', 'user_agent', 'created_at',
    ];

    protected $casts = [
        'details' => 'array',
        'created_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function actor()
    {
        return $this->belongsTo(User::class, 'actor_admin_id');
    }
}
