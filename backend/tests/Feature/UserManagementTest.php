<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    private $admin;
    private $reader;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key' => 'base64:'.base64_encode(str_repeat('u', 32))]);
        $this->admin = User::factory()->create(['name' => 'Administrator', 'role' => User::ROLE_ADMIN, 'is_admin' => true]);
        $this->reader = User::factory()->create([
            'name' => 'Aung Reader', 'email' => 'reader@example.org',
            'password' => Hash::make('ReaderPass123'),
        ]);
    }

    public function test_only_admins_can_open_user_management(): void
    {
        $this->get('/admin/users')->assertRedirect('/admin/login');
        $this->actingAs($this->reader, 'web')->get('/admin/users')->assertForbidden();
        $this->actingAs($this->admin, 'web')->get('/admin/users')->assertOk()
            ->assertSee('Look after your readers')->assertSee('reader@example.org')
            ->assertDontSee($this->admin->email);
        $this->get('/admin/users/'.$this->reader->id)->assertOk()->assertSee('Safe account activity');
    }

    public function test_user_search_status_and_joined_filters_work(): void
    {
        $old = User::factory()->create(['name' => 'Old Suspended', 'account_status' => 'suspended']);
        $old->forceFill(['created_at' => now()->subYears(2)])->saveQuietly();
        $this->actingAs($this->admin, 'web');
        $this->get('/admin/users?q=reader')->assertOk()->assertSee($this->reader->email)->assertDontSee($old->email);
        $this->get('/admin/users?status=suspended')->assertOk()->assertSee($old->email)->assertDontSee($this->reader->email);
        $this->get('/admin/users?joined=30')->assertOk()->assertSee($this->reader->email)->assertDontSee($old->email);
    }

    public function test_suspending_a_user_revokes_sessions_and_blocks_login(): void
    {
        $this->reader->createToken('phone-one');
        $this->reader->createToken('phone-two');
        $this->actingAs($this->admin, 'web')->post('/admin/users/'.$this->reader->id.'/suspend', [
            'reason' => 'Repeated harmful misuse',
        ])->assertRedirect();

        $reader = $this->reader->fresh();
        $this->assertTrue($reader->isSuspended());
        $this->assertEquals('Repeated harmful misuse', $reader->suspension_reason);
        $this->assertEquals($this->admin->id, $reader->suspended_by);
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $reader->id]);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $reader->id, 'event' => 'account.suspended']);
        $this->assertDatabaseHas('admin_activity_logs', ['action' => 'user.suspended', 'subject_id' => (string) $reader->id]);
        $this->postJson('/api/auth/login', ['email' => $reader->email, 'password' => 'ReaderPass123'])
            ->assertStatus(422)->assertJsonValidationErrors('email');
    }

    public function test_suspended_token_is_rejected_with_a_clear_message(): void
    {
        $this->reader->forceFill(['account_status' => 'suspended', 'suspension_reason' => 'Safety review'])->save();
        $token = $this->reader->createToken('stale-phone')->plainTextToken;
        $this->withToken($token)->getJson('/api/auth/me')->assertUnauthorized()
            ->assertJsonPath('code', 'ACCOUNT_SUSPENDED');
        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_reactivation_allows_a_new_login(): void
    {
        $this->reader->forceFill([
            'account_status' => 'suspended', 'suspended_at' => now(),
            'suspended_by' => $this->admin->id, 'suspension_reason' => 'Temporary review',
        ])->save();
        $this->actingAs($this->admin, 'web')->post('/admin/users/'.$this->reader->id.'/reactivate')->assertRedirect();
        $this->assertEquals('active', $this->reader->fresh()->account_status);
        $this->postJson('/api/auth/login', ['email' => $this->reader->email, 'password' => 'ReaderPass123'])
            ->assertOk()->assertJsonStructure(['token']);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $this->reader->id, 'event' => 'account.reactivated']);
    }

    public function test_admin_account_cannot_be_managed_from_reader_routes(): void
    {
        $this->actingAs($this->admin, 'web');
        $this->get('/admin/users/'.$this->admin->id)->assertNotFound();
        $this->post('/admin/users/'.$this->admin->id.'/suspend', ['reason' => 'Should never happen'])->assertStatus(422);
        $this->assertTrue($this->admin->fresh()->isAdmin());
        $this->assertEquals('active', $this->admin->fresh()->account_status);
    }

    public function test_admin_can_sign_out_all_devices_without_suspending_user(): void
    {
        $this->reader->createToken('phone-one');
        $this->reader->createToken('phone-two');
        $this->actingAs($this->admin, 'web')->post('/admin/users/'.$this->reader->id.'/logout-all')->assertRedirect();
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $this->reader->id]);
        $this->assertEquals('active', $this->reader->fresh()->account_status);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $this->reader->id, 'event' => 'sessions.revoked_by_admin']);
    }

    public function test_admin_can_send_reset_link_and_user_can_reset_password(): void
    {
        Notification::fake();
        $this->actingAs($this->admin, 'web')->post('/admin/users/'.$this->reader->id.'/password-reset')->assertRedirect();
        Notification::assertSentTo($this->reader, ResetPassword::class);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $this->reader->id, 'event' => 'password.reset_requested_by_admin']);

        $token = Password::createToken($this->reader);
        $this->reader->createToken('old-phone');
        $this->post('/reset-password', [
            'token' => $token, 'email' => $this->reader->email,
            'password' => 'NewReaderPass123', 'password_confirmation' => 'NewReaderPass123',
        ])->assertOk()->assertSee('Password changed');
        $this->assertTrue(Hash::check('NewReaderPass123', $this->reader->fresh()->password));
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $this->reader->id]);
        $this->assertDatabaseHas('user_account_events', ['user_id' => $this->reader->id, 'event' => 'password.reset_completed']);
    }
}
