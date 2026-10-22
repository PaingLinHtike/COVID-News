<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\AccountStatusChanged;
use App\Services\Accounts\AccountEvent;
use App\Services\News\AdminAudit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => 'nullable|string|max:150',
            'status' => 'nullable|in:all,active,suspended',
            'joined' => 'nullable|in:all,7,30,365',
        ]);
        $query = User::withRole(User::ROLE_USER)->orderByDesc('created_at');
        $status = $filters['status'] ?? 'all';
        $joined = $filters['joined'] ?? 'all';
        if ($status !== 'all') $query->where('account_status', $status);
        if ($joined !== 'all') $query->where('created_at', '>=', now()->subDays((int) $joined));
        if (!empty($filters['q'])) {
            $needle = '%'.mb_strtolower(trim($filters['q'])).'%';
            $query->where(function ($q) use ($needle) {
                $q->whereRaw('LOWER(name) LIKE ?', [$needle])
                    ->orWhereRaw('LOWER(email) LIKE ?', [$needle]);
            });
        }

        $users = $query->paginate(20)->withQueryString();
        $base = User::withRole(User::ROLE_USER);
        $stats = [
            'total' => (clone $base)->count(),
            'active' => (clone $base)->where('account_status', 'active')->count(),
            'suspended' => (clone $base)->where('account_status', 'suspended')->count(),
            'new' => (clone $base)->where('created_at', '>=', now()->startOfMonth())->count(),
        ];

        if ($request->expectsJson()) {
            return response()->json([
                'html' => view('admin.partials.users-table', compact('users'))->render(),
                'stats' => $stats,
                'updated_at' => now()->toIso8601String(),
            ]);
        }

        return view('admin.users', compact('users', 'stats', 'status', 'joined'));
    }

    public function show(User $user)
    {
        abort_unless($user->isUser(), 404);
        $user->loadCount('chatConversations');
        $events = $user->accountEvents()->with('actor')->latest('created_at')->paginate(12);
        $activeSessions = $user->tokens()->count();
        return view('admin.user', compact('user', 'events', 'activeSessions'));
    }

    public function suspend(Request $request, User $user)
    {
        $data = $request->validate(['reason' => 'required|string|min:5|max:500']);
        $admin = $request->user('web');
        abort_if(!$user->isUser() || $user->is($admin), 422, 'Administrator accounts cannot be suspended here.');

        DB::transaction(function () use ($user, $admin, $data, $request) {
            $locked = User::lockForUpdate()->findOrFail($user->id);
            $locked->forceFill([
                'account_status' => 'suspended',
                'suspended_at' => now(),
                'suspended_by' => $admin->id,
                'suspension_reason' => trim($data['reason']),
            ])->save();
            $locked->tokens()->delete();
            AccountEvent::record($locked, 'account.suspended', $admin, ['reason' => trim($data['reason'])], $request);
            AdminAudit::record($admin, 'user.suspended', 'user', (string) $locked->id, ['reason' => trim($data['reason'])]);
        });

        $mailSent = $this->sendStatusEmail($user->fresh(), 'suspended', trim($data['reason']));
        if (!$mailSent) {
            return back()->with('notice', 'The user was suspended and signed out, but the email could not be sent. Check the mail settings.');
        }
        return back()->with('success', 'The user was suspended, signed out, and notified by email.');
    }

    public function reactivate(Request $request, User $user)
    {
        $admin = $request->user('web');
        abort_if(!$user->isUser() || $user->is($admin), 422, 'Administrator accounts cannot be changed here.');

        DB::transaction(function () use ($user, $admin, $request) {
            $locked = User::lockForUpdate()->findOrFail($user->id);
            $previousReason = $locked->suspension_reason;
            $locked->forceFill([
                'account_status' => 'active',
                'suspended_at' => null,
                'suspended_by' => null,
                'suspension_reason' => null,
            ])->save();
            AccountEvent::record($locked, 'account.reactivated', $admin, ['previous_reason' => $previousReason], $request);
            AdminAudit::record($admin, 'user.reactivated', 'user', (string) $locked->id);
        });

        $mailSent = $this->sendStatusEmail($user->fresh(), 'active');
        if (!$mailSent) {
            return back()->with('notice', 'The user can sign in again, but the email could not be sent. Check the mail settings.');
        }
        return back()->with('success', 'The user can sign in again and was notified by email.');
    }

    public function logoutAll(Request $request, User $user)
    {
        abort_unless($user->isUser(), 422, 'Administrator sessions cannot be removed here.');
        $admin = $request->user('web');
        $count = $user->tokens()->count();
        $user->tokens()->delete();
        AccountEvent::record($user, 'sessions.revoked_by_admin', $admin, ['sessions' => $count], $request);
        AdminAudit::record($admin, 'user.sessions_revoked', 'user', (string) $user->id, ['sessions' => $count]);
        return back()->with('success', 'All mobile sessions were removed. The user must sign in again.');
    }

    private function sendStatusEmail(User $user, string $status, ?string $reason = null): bool
    {
        try {
            $user->notify(new AccountStatusChanged($status, $reason));
            return true;
        } catch (\Throwable $error) {
            report($error);
            return false;
        }
    }
}

