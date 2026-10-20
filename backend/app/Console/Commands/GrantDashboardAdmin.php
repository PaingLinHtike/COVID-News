<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\News\AdminAudit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class GrantDashboardAdmin extends Command
{
    protected $signature = 'admin:grant
        {email : Administrator email address}
        {--password= : Create the account or reset its password}
        {--name=COVID News Admin : Name used when a new account is created}
        {--revoke : Remove dashboard access}';

    protected $description = 'Create, grant, reset, or revoke web dashboard administrator access';

    public function handle()
    {
        $email = strtolower(trim($this->argument('email')));
        $password = $this->option('password');
        $name = trim((string) $this->option('name'));

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Enter a valid email address.');
            return 1;
        }

        if ($password !== null && strlen($password) < 10) {
            $this->error('The administrator password must contain at least 10 characters.');
            return 1;
        }

        $user = User::where('email', $email)->first();

        if (!$user && $this->option('revoke')) {
            $this->error('Account not found.');
            return 1;
        }

        if (!$user && $password === null) {
            $this->error('Account not found. Add --password="your-password" to create the administrator account.');
            return 1;
        }

        DB::transaction(function () use (&$user, $email, $password, $name) {
            if (!$user) {
                $user = User::create([
                    'name' => $name !== '' ? $name : 'COVID News Admin',
                    'email' => $email,
                    'password' => Hash::make($password),
                ]);
            } elseif ($password !== null) {
                $user->password = Hash::make($password);
            }

            // is_admin intentionally cannot be mass assigned by registration/profile endpoints.
            $user->is_admin = !$this->option('revoke');
            $user->save();

            AdminAudit::record(
                $user,
                $user->is_admin ? 'admin.granted_via_cli' : 'admin.revoked_via_cli',
                'user',
                (string) $user->id
            );
        });

        if ($this->option('revoke')) {
            $this->info('Dashboard access revoked. Existing dashboard sessions are denied on their next request.');
            return 0;
        }

        $this->info($password === null
            ? 'Dashboard access granted. Sign in at /admin/login with the account password.'
            : 'Administrator account is ready. Sign in at /admin/login with the email and password you supplied.');

        return 0;
    }
}
