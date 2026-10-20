<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\News\AdminAudit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class GrantDashboardAdmin extends Command
{
    protected $signature = 'admin:grant {email : Email of an existing app account} {--revoke : Remove dashboard access}';
    protected $description = 'Grant or revoke web dashboard access; no Telegram account required';

    public function handle()
    {
        $user = User::where('email', strtolower(trim($this->argument('email'))))->first();
        if (!$user) {
            $this->error('Account not found. Register an account in Expo first, then run this command again.');
            return 1;
        }
        DB::transaction(function () use ($user) {
            // is_admin intentionally cannot be mass assigned by registration/profile endpoints.
            $user->is_admin = !$this->option('revoke');
            $user->save();
            AdminAudit::record($user, $user->is_admin ? 'admin.granted_via_cli' : 'admin.revoked_via_cli', 'user', (string)$user->id);
        });
        $this->info($user->is_admin ? 'Dashboard access granted. Sign in at /admin/login with your existing password.' : 'Dashboard access revoked. Existing dashboard sessions are denied on their next request.');
        return 0;
    }
}
