<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Support\Facades\Auth;

class EnsureDashboardAdmin
{
    public function handle($request, Closure $next)
    {
        if (!Auth::guard('web')->check()) {
            return $request->expectsJson()
                ? response()->json(['message'=>'Please sign in again to continue.'], 401)
                : redirect()->route('admin.login');
        }
        abort_unless(Auth::guard('web')->user()->isAdmin(), 403, 'Administrator access is required.');
        Auth::shouldUse('web');
        return $next($request);
    }
}
