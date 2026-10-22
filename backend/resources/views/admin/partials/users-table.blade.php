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
