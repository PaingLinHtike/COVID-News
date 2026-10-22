<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class EnsureSessionFresh
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();
        $token = $user->currentAccessToken();
        if (!$user->isUser()) {
            if ($token && method_exists($token, 'delete')) $token->delete();
            return response()->json([
                'message' => 'Administrator accounts can only use the admin dashboard. Please sign in there.',
                'code' => 'ADMIN_PORTAL_REQUIRED',
            ], 401);
        }
        if ($user->isSuspended()) {
            if ($token && method_exists($token, 'delete')) $token->delete();
            return response()->json([
                'message' => 'Your account has been suspended. Please contact support if you think this is a mistake.',
                'code' => 'ACCOUNT_SUSPENDED',
            ], 401);
        }
        if ($token && isset($token->created_at)) {
            $minutes = $token->name === 'mobile-remembered' ? 43200 : 720;
            if ($token->created_at->lte(now()->subMinutes($minutes))) {
                $token->delete();
                return response()->json(['message' => 'Your session has expired. Please sign in again.'], 401);
            }
        }

        if (!$user->last_seen_at || $user->last_seen_at->lte(now()->subMinutes(5))) {
            $user->forceFill(['last_seen_at' => now()])->saveQuietly();
        }
        return $next($request);
    }
}
