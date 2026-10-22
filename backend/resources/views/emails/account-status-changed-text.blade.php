COVID-19 News

Hello {{ $name }},

@if ($status === 'suspended')
An administrator has suspended your COVID-19 News account.

You have been signed out and cannot sign in while the account is suspended.
@if ($reason)

Reason: {{ $reason }}
@endif

If you believe this is a mistake, please contact your COVID-19 News administrator.
@else
An administrator has reactivated your COVID-19 News account.

You can sign in to the app again using your existing email and password.
@endif

Regards,
COVID-19 News Team
