<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Support\Facades\Auth;

class EnsureDashboardAdmin
{
    public function handle($request, Closure $next)
    {
        if (!Auth::guard('web')->check()) return redirect()->route('admin.login');
        abort_unless(Auth::guard('web')->user()->is_admin, 403, 'Administrator access is required.');
        return $next($request);
    }
}
