<?php

namespace App\Services\Accounts;

use App\Models\User;
use App\Models\UserAccountEvent;
use Illuminate\Http\Request;

class AccountEvent
{
    public static function record(
        User $user,
        string $event,
        ?User $actor = null,
        array $details = [],
        ?Request $request = null
    ): UserAccountEvent {
        return UserAccountEvent::create([
            'user_id' => $user->id,
            'actor_admin_id' => $actor ? $actor->id : null,
            'event' => $event,
            'details' => $details ?: null,
            'ip_address' => $request ? $request->ip() : null,
            'user_agent' => $request ? mb_substr((string) $request->userAgent(), 0, 500) : null,
            'created_at' => now(),
        ]);
    }
}
