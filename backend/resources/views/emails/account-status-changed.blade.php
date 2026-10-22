<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $subject }}</title>
</head>
<body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#14213d;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:32px 12px;">
    <tr>
        <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 12px 34px rgba(15,23,42,.10);">
                <tr>
                    <td align="center" style="padding:28px 28px 20px;background:linear-gradient(135deg,#0f3d91,#0ea5a5);">
                        <img src="{{ $message->embed(public_path('images/covid-news-logo-email.png')) }}" width="96" height="96" alt="COVID-19 News" style="display:block;border:0;border-radius:22px;">
                        <div style="margin-top:12px;color:#ffffff;font-size:22px;font-weight:700;">COVID-19 News</div>
                    </td>
                </tr>
                <tr>
                    <td style="padding:34px 34px 28px;">
                        <h1 style="margin:0 0 22px;font-size:25px;line-height:1.3;color:#14213d;">Hello {{ $name }},</h1>
                        @if ($status === 'suspended')
                            <p style="font-size:17px;line-height:1.7;color:#526179;">An administrator has suspended your COVID-19 News account.</p>
                            <p style="font-size:17px;line-height:1.7;color:#526179;">You have been signed out and cannot sign in while the account is suspended.</p>
                            @if ($reason)
                                <div style="margin:22px 0;padding:16px 18px;border-radius:14px;background:#fff1f2;color:#9f1239;font-size:16px;line-height:1.6;"><strong>Reason:</strong> {{ $reason }}</div>
                            @endif
                            <p style="font-size:17px;line-height:1.7;color:#526179;">If you believe this is a mistake, please contact your COVID-19 News administrator.</p>
                        @else
                            <p style="font-size:17px;line-height:1.7;color:#526179;">An administrator has reactivated your COVID-19 News account.</p>
                            <p style="font-size:17px;line-height:1.7;color:#526179;">You can sign in to the app again using your existing email and password.</p>
                        @endif
                        <p style="margin:30px 0 0;font-size:16px;line-height:1.6;color:#526179;">Regards,<br><strong style="color:#14213d;">COVID-19 News Team</strong></p>
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
