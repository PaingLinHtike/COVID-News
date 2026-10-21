@extends('admin.layout')
@section('title', 'User details')
@section('heading', $user->name)
@section('description', 'Safe account details and access controls. Private chatbot messages stay private.')
@section('actions')<a class="button secondary" href="{{ route('admin.users') }}">Back to users</a>@endsection
@section('content')
<div class="detail-grid user-detail-grid">
<div>
    <section class="panel form-panel"><div class="user-profile-heading"><span class="avatar user-avatar">{{ mb_strtoupper(mb_substr($user->name,0,1)) }}</span><div><h2>{{ $user->name }}</h2><p class="subtitle">{{ $user->email }}</p></div><span class="badge {{ $user->account_status === 'active' ? 'approved' : 'rejected' }}">{{ ucfirst($user->account_status) }}</span></div>
    <dl class="account-details"><div><dt>Email verification</dt><dd>{{ $user->email_verified_at ? 'Verified '.$user->email_verified_at->format('d M Y') : 'Not verified' }}</dd></div><div><dt>Joined</dt><dd>{{ $user->created_at->format('d M Y, H:i').' UTC' }}</dd></div><div><dt>Last login</dt><dd>{{ $user->last_login_at ? $user->last_login_at->format('d M Y, H:i').' UTC' : 'Never' }}</dd></div><div><dt>Last activity</dt><dd>{{ $user->last_seen_at ? $user->last_seen_at->format('d M Y, H:i').' UTC' : 'No activity yet' }}</dd></div><div><dt>AI conversations</dt><dd>{{ $user->chat_conversations_count }}</dd></div><div><dt>Active mobile sessions</dt><dd>{{ $activeSessions }}</dd></div></dl>
    @if($user->isSuspended())<div class="suspension-note"><strong>Why this account is suspended</strong><p>{{ $user->suspension_reason }}</p><small>Since {{ optional($user->suspended_at)->format('d M Y, H:i') }} UTC</small></div>@endif
    </section>
    <section class="panel"><div class="panel-heading"><div><h2>Safe account activity</h2><p>Security and account events only. Chat content is not included.</p></div></div><div class="activity-list">
    @forelse($events as $event)<div class="activity-event"><span class="activity-dot"></span><div><strong>{{ ucwords(str_replace(['.','_'],' ',$event->event)) }}</strong><p>{{ $event->actor ? 'By '.$event->actor->name : 'By the account or system' }}@if(!empty($event->details['reason'])) · Reason: {{ $event->details['reason'] }}@endif</p></div><time>{{ $event->created_at->format('d M Y, H:i').' UTC' }}</time></div>@empty<div class="empty-state"><h3>No account events yet</h3><p>Important login and account changes will appear here.</p></div>@endforelse
    </div>@include('admin.partials.pagination',['items'=>$events,'label'=>'Account activity'])</section>
</div>
<aside>
    <section class="panel form-panel account-actions"><span class="eyebrow">ACCOUNT ACCESS</span><h2>Help or protect this user</h2>
    @if($user->isSuspended())<form method="POST" action="{{ route('admin.user.reactivate',$user) }}" data-confirm="Reactivate {{ $user->name }}? They will be allowed to sign in again.">@csrf<button class="button primary full-width">Reactivate user</button></form>
    @else<form method="POST" action="{{ route('admin.user.suspend',$user) }}" data-confirm="Suspend {{ $user->name }} and sign them out from every device?">@csrf<label for="reason">Suspension reason</label><textarea id="reason" name="reason" rows="4" minlength="5" maxlength="500" required placeholder="Explain why access must be stopped.">{{ old('reason') }}</textarea><small class="field-help">The reason is kept in the account history. It is not shown publicly.</small><button class="button danger-outline full-width">Suspend user</button></form>@endif
    <form method="POST" action="{{ route('admin.user.logout-all',$user) }}" data-confirm="Sign {{ $user->name }} out from every mobile device? The account will stay active.">@csrf<button class="button secondary full-width">Sign out all devices</button></form>
    <form method="POST" action="{{ route('admin.user.password-reset',$user) }}" data-confirm="Send a one-time password-reset email to {{ $user->email }}?">@csrf<button class="button secondary full-width">Send password-reset email</button></form>
    <p class="helper-note">You cannot see the user's password, reset link, login token, or private messages.</p></section>
</aside>
</div>
@endsection
