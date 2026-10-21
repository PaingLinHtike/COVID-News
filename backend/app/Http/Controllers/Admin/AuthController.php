<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function create(Request $request)
    {
        if ($request->boolean('fresh')) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            return view('admin.login');
        }

        if (Auth::guard('web')->check() && Auth::guard('web')->user()->is_admin) {
            return redirect()->route('admin.overview');
        }

        return view('admin.login');
    }

    public function store(Request $request)
    {
        $data = $request->validate(['email'=>'required|email|max:255', 'password'=>'required|string|max:128']);
        $credentials = ['email'=>strtolower(trim($data['email'])), 'password'=>$data['password'], 'is_admin'=>true, 'account_status'=>'active'];
        if (!Auth::guard('web')->attempt($credentials, false)) {
            throw ValidationException::withMessages(['email'=>'Unable to sign in. Check your credentials and administrator access.']);
        }
        $request->session()->regenerate();
        Auth::guard('web')->user()->forceFill(['last_login_at'=>now(), 'last_seen_at'=>now()])->saveQuietly();
        return redirect()->route('admin.overview');
    }

    public function destroy(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect()->route('admin.login')->with('success', 'You have been signed out securely.');
    }
}
