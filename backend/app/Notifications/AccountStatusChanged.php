<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AccountStatusChanged extends Notification
{
    use Queueable;

    private $status;
    private $reason;

    public function __construct(string $status, ?string $reason = null)
    {
        $this->status = $status;
        $this->reason = $reason;
    }

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->greeting('Hello '.$notifiable->name.',');

        if ($this->status === 'suspended') {
            $mail->subject('Your COVID-19 News account was suspended')
                ->line('An administrator has suspended your COVID-19 News account.')
                ->line('You have been signed out and cannot sign in while the account is suspended.');

            if ($this->reason) {
                $mail->line('Reason: '.$this->reason);
            }

            return $mail->line('If you believe this is a mistake, please contact your COVID-19 News administrator.');
        }

        return $mail
            ->subject('Your COVID-19 News account was reactivated')
            ->line('An administrator has reactivated your COVID-19 News account.')
            ->line('You can sign in to the app again using your existing email and password.');
    }
}
