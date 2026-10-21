@extends('admin.layout')
@section('title', 'Users')
@section('heading', 'Look after your readers')
@section('description', 'Find accounts, check access, and help users recover safely.')
@section('actions')<a class="button secondary" href="{{ route('admin.users') }}">@include('admin.partials.icon',['name'=>'refresh']) Refresh users</a>@endsection
@section('content')
<div class="metric-grid user-metrics">
    @foreach([['Total users',$stats['total'],'users'],['Active users',$stats['active'],'check'],['Suspended users',$stats['suspended'],'close'],['New this month',$stats['new'],'plus']] as $metric)
    <section class="metric"><div class="metric-top"><span>{{ $metric[0] }}</span><span class="metric-icon">@include('admin.partials.icon',['name'=>$metric[2]])</span></div><strong>{{ $metric[1] }}</strong></section>
    @endforeach
</div>
<form class="filter-bar" method="GET" data-auto-filter>
    <div class="search-field plain-search"><label class="sr-only" for="user-search">Search users</label><input id="user-search" name="q" value="{{ request('q') }}" placeholder="Search name or email…" maxlength="150"></div>
    <label class="sr-only" for="user-status">Account status</label><select id="user-status" name="status"><option value="all">All users</option><option value="active" @if($status==='active') selected @endif>Active</option><option value="suspended" @if($status==='suspended') selected @endif>Suspended</option></select>
    <label class="sr-only" for="joined">Join date</label><select id="joined" name="joined"><option value="all">Any join date</option><option value="7" @if($joined==='7') selected @endif>Last 7 days</option><option value="30" @if($joined==='30') selected @endif>Last 30 days</option><option value="365" @if($joined==='365') selected @endif>Last year</option></select>
    <button class="button secondary">Search</button><a class="text-link" href="{{ route('admin.users') }}">Reset</a>
</form>
<section class="panel"><div class="table-wrap"><table><thead><tr><th>User</th><th>Status</th><th>Joined</th><th>Last login</th><th>Last activity</th><th></th></tr></thead><tbody>
@forelse($users as $user)<tr>
    <td><div class="user-cell"><span class="avatar">{{ mb_strtoupper(mb_substr($user->name,0,1)) }}</span><span><strong>{{ $user->name }}</strong><small>{{ $user->email }}</small></span></div></td>
    <td><span class="badge {{ $user->account_status === 'active' ? 'approved' : 'rejected' }}">{{ ucfirst($user->account_status) }}</span></td>
    <td class="nowrap">{{ $user->created_at->format('d M Y') }}</td>
    <td class="nowrap">{{ $user->last_login_at ? $user->last_login_at->format('d M Y, H:i') : 'Never' }}</td>
    <td class="nowrap">{{ $user->last_seen_at ? $user->last_seen_at->diffForHumans() : 'No activity yet' }}</td>
    <td><a class="button secondary small" href="{{ route('admin.user',$user) }}">View</a></td>
</tr>@empty<tr><td colspan="6"><div class="empty-state"><h3>No users match this search</h3><p>Try another name, email, status, or join date.</p></div></td></tr>@endforelse
</tbody></table></div>@include('admin.partials.pagination',['items'=>$users,'label'=>'Users'])</section>
<p class="helper-note">Passwords, login tokens, reset links, and private AI conversations are never shown here.</p>
@endsection
