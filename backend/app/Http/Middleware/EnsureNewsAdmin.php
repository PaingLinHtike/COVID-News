<?php
namespace App\Http\Middleware;
use App\Models\TelegramAdmin;
use Closure;
class EnsureNewsAdmin
{
    public function handle($request, Closure $next)
    {
        $admin=TelegramAdmin::where('laravel_user_id',$request->user()->id)->where('is_active',true)->first();
        abort_unless($admin,403);
        $request->attributes->set('news_admin',$admin);
        return $next($request);
    }
}
