<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class EnsureSessionFresh
{
    public function handle(Request $request, Closure $next)
    {
        $token = $request->user()->currentAccessToken();
        if ($token && isset($token->created_at)) {
            $minutes = $token->name === 'mobile-remembered' ? 43200 : 720;
            if ($token->created_at->lte(now()->subMinutes($minutes))) {
                $token->delete();
                return response()->json(['message' => 'Your session has expired. Please sign in again.'], 401);
            }
        }
        return $next($request);
    }
}
