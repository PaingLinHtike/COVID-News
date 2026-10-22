<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_requires_confirmation_and_unique_email(): void
    {
        $data = ['name' => 'Test', 'email' => 'test@example.com', 'password' => 'Password123'];
        $this->postJson('/api/auth/register', $data)->assertStatus(422)->assertJsonValidationErrors('password');
        $data['password_confirmation'] = 'Password123';
        $this->postJson('/api/auth/register', $data)->assertCreated()->assertJsonStructure(['token', 'user' => ['id', 'email']]);
        $this->assertTrue(Hash::check('Password123', User::first()->password));
        $this->postJson('/api/auth/register', $data)->assertStatus(422)->assertJsonValidationErrors('email');
    }

    public function test_wrong_email_and_wrong_password_return_different_messages_without_a_token(): void
    {
        User::factory()->create(['email' => 'test@example.com', 'password' => Hash::make('Password123')]);
        $this->postJson('/api/auth/login', ['email' => 'missing@example.com', 'password' => 'Password123'])
            ->assertStatus(422)->assertJsonValidationErrors('email')
            ->assertJsonPath('errors.email.0', 'No user account was found with this email.');
        $this->postJson('/api/auth/login', ['email' => 'test@example.com', 'password' => 'wrong'])
            ->assertStatus(422)->assertJsonValidationErrors('password')
            ->assertJsonPath('errors.password.0', 'The password does not match this account.');
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_admin_must_use_admin_dashboard_and_receives_no_mobile_token(): void
    {
        $admin = User::factory()->create([
            'role' => User::ROLE_ADMIN,
            'is_admin' => true,
            'password' => Hash::make('AdminPass123'),
        ]);

        $this->postJson('/api/auth/login', ['email' => $admin->email, 'password' => 'AdminPass123'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('email')
            ->assertJsonPath('errors.email.0', 'No user account was found with this email.');
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertDatabaseHas('user_account_events', [
            'user_id' => $admin->id,
            'event' => 'login.blocked_wrong_portal',
        ]);
    }

    public function test_old_mobile_token_is_revoked_after_account_becomes_admin(): void
    {
        $account = User::factory()->create();
        $token = $account->createToken('old-mobile-session')->plainTextToken;
        $account->forceFill(['role' => User::ROLE_ADMIN, 'is_admin' => true])->save();

        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized()
            ->assertJsonPath('code', 'ADMIN_PORTAL_REQUIRED');
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_login_me_and_logout_revoke_the_token(): void
    {
        $user = User::factory()->create(['password' => Hash::make('Password123')]);
        $response = $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'Password123', 'remember' => true])->assertOk();
        $token = $response->json('token');
        $this->withToken($token)->getJson('/api/auth/me')->assertOk()->assertJsonPath('user.id', $user->id)->assertJsonMissingPath('user.password');
        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_registration_and_login_update_safe_account_activity(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'Activity User', 'email' => 'activity@example.com',
            'password' => 'Password123', 'password_confirmation' => 'Password123',
        ])->assertCreated();
        $user = User::where('email', 'activity@example.com')->firstOrFail();
        $this->assertNotNull($user->last_login_at);
        $this->assertNotNull($user->last_seen_at);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $user->id, 'event' => 'account.registered']);
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'Password123'])->assertOk();
        $this->assertDatabaseHas('user_account_events', ['user_id' => $user->id, 'event' => 'login.succeeded']);
    }

    public function test_private_endpoints_reject_guests(): void
    {
        $this->getJson('/api/auth/me')->assertUnauthorized();
        $this->postJson('/api/chat', ['message' => 'Hello', 'session_id' => 'same'])->assertUnauthorized();
        $this->deleteJson('/api/chat/sessions/same')->assertUnauthorized();
        $this->patchJson('/api/auth/profile', ['name' => 'No', 'email' => 'no@example.com'])->assertUnauthorized();
    }

    public function test_short_sessions_expire_after_twelve_hours(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('mobile-session');
        $token->accessToken->forceFill(['created_at' => now()->subHours(13)])->save();
        $this->withToken($token->plainTextToken)->getJson('/api/auth/me')->assertUnauthorized();
    }
}

