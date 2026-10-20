<?php

namespace App\Services\News;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class AdminAudit
{
    public static function record(User $user, string $action, string $type, string $id, array $details = []): void
    {
        DB::table('admin_activity_logs')->insert([
            'user_id' => $user->id, 'action' => $action, 'subject_type' => $type,
            'subject_id' => $id, 'details' => json_encode($details), 'created_at' => now(),
        ]);
    }
}
