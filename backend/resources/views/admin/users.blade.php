@extends('admin.layout')
@section('title', 'Users')
@section('heading', 'Look after your readers')
@section('description', 'Find accounts, check access, and help users recover safely.')
@section('actions')<a class="button secondary" href="{{ route('admin.users') }}">@include('admin.partials.icon',['name'=>'refresh']) Refresh users</a>@endsection
@section('content')
<div class="metric-grid user-metrics">
    @foreach([['total','Total users',$stats['total'],'users'],['active','Active users',$stats['active'],'check'],['suspended','Suspended users',$stats['suspended'],'close'],['new','New this month',$stats['new'],'plus']] as $metric)
    <section class="metric"><div class="metric-top"><span>{{ $metric[1] }}</span><span class="metric-icon">@include('admin.partials.icon',['name'=>$metric[3]])</span></div><strong data-user-metric="{{ $metric[0] }}">{{ $metric[2] }}</strong></section>
    @endforeach
</div>
<form class="filter-bar" method="GET" data-auto-filter>
    <div class="search-field plain-search"><label class="sr-only" for="user-search">Search users</label><input id="user-search" name="q" value="{{ request('q') }}" placeholder="Search name or email…" maxlength="150"></div>
    <label class="sr-only" for="user-status">Account status</label><select id="user-status" name="status"><option value="all">All users</option><option value="active" @if($status==='active') selected @endif>Active</option><option value="suspended" @if($status==='suspended') selected @endif>Suspended</option></select>
    <label class="sr-only" for="joined">Join date</label><select id="joined" name="joined"><option value="all">Any join date</option><option value="7" @if($joined==='7') selected @endif>Last 7 days</option><option value="30" @if($joined==='30') selected @endif>Last 30 days</option><option value="365" @if($joined==='365') selected @endif>Last year</option></select>
    <button class="button secondary">Search</button><a class="text-link" href="{{ route('admin.users') }}">Reset</a>
</form>
<div data-live-users data-refresh-url="{{ request()->fullUrl() }}">
    @include('admin.partials.users-table', ['users' => $users])
</div>
<p class="helper-note" data-user-live-status aria-live="polite">This list updates automatically every 5 seconds.</p>
@endsection

