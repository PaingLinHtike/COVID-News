<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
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

        if (Auth::guard('web')->check()) {
            if (Auth::guard('web')->user()->isAdmin()) return redirect()->route('admin.overview');
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return view('admin.login');
    }

    public function store(Request $request)
    {
        $data = $request->validate(['email'=>'required|email|max:255', 'password'=>'required|string|max:128']);
        $email = strtolower(trim($data['email']));
        $admin = User::where('email', $email)->where('role', User::ROLE_ADMIN)->first();
        if (!$admin || $admin->account_status !== 'active') {
            throw ValidationException::withMessages(['email'=>'Email does not match an active administrator account.']);
        }
        if (!Hash::check($data['password'], $admin->password)) {
            throw ValidationException::withMessages(['password'=>'Password does not match this administrator account.']);
        }
        Auth::guard('web')->login($admin, false);
        $request->session()->regenerate();
        $admin->forceFill(['last_login_at'=>now(), 'last_seen_at'=>now()])->saveQuietly();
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

