<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Accounts\AccountEvent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'max:128', 'confirmed', 'regex:/[a-z]/', 'regex:/[A-Z]/', 'regex:/[0-9]/'],
            'remember' => ['sometimes', 'boolean'],
        ]);
        $user = User::create(['name' => trim($data['name']), 'email' => $data['email'], 'password' => Hash::make($data['password'])]);
        $user->forceFill(['last_login_at' => now(), 'last_seen_at' => now()])->saveQuietly();
        AccountEvent::record($user, 'account.registered', null, [], $request);
        return response()->json($this->session($user, $request->boolean('remember')), 201);
    }

    public function login(Request $request)
    {
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'email' => ['required', 'email'], 'password' => ['required', 'string', 'max:128'],
            'remember' => ['sometimes', 'boolean'],
        ]);
        $user = User::where('email', $data['email'])->first();
        if (!$user || !$user->isUser()) {
            if ($user && Hash::check($data['password'], $user->password)) {
                AccountEvent::record($user, 'login.blocked_wrong_portal', null, ['portal' => 'mobile'], $request);
            }
            throw ValidationException::withMessages(['email' => ['No user account was found with this email.']]);
        }
        if (!Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => ['The password does not match this account.']]);
        }
        if ($user->isSuspended()) {
            AccountEvent::record($user, 'login.blocked_suspended', null, [], $request);
            throw ValidationException::withMessages(['email' => ['Your account has been suspended. Please contact support if you think this is a mistake.']]);
        }
        $user->forceFill(['last_login_at' => now(), 'last_seen_at' => now()])->saveQuietly();
        AccountEvent::record($user, 'login.succeeded', null, [], $request);
        return response()->json($this->session($user, $request->boolean('remember')));
    }

    public function me(Request $request)
    {
        return response()->json(['user' => $request->user()]);
    }

    public function profile(Request $request)
    {
        $user = $request->user();
        $request->merge(['email' => strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
        ]);
        if ($user->email !== $data['email']) $user->email_verified_at = null;
        $user->fill($data)->save();
        AccountEvent::record($user, 'profile.updated', null, ['fields' => ['name', 'email']], $request);
        return response()->json(['user' => $user]);
    }

    public function logout(Request $request)
    {
        $token = $request->user()->currentAccessToken();
        AccountEvent::record($request->user(), 'session.signed_out', null, [], $request);
        if ($token && method_exists($token, 'delete')) $token->delete();
        return response()->json(['message' => 'Signed out.']);
    }

    private function session(User $user, bool $remember): array
    {
        return ['user' => $user, 'token' => $user->createToken($remember ? 'mobile-remembered' : 'mobile-session')->plainTextToken];
    }
}

