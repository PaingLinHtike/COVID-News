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
        $subject = $this->status === 'suspended'
            ? 'Your COVID-19 News account was suspended'
            : 'Your COVID-19 News account was reactivated';

        return (new MailMessage)
            ->subject($subject)
            ->view([
                'html' => 'emails.account-status-changed',
                'text' => 'emails.account-status-changed-text',
            ], [
                'subject' => $subject,
                'name' => $notifiable->name,
                'status' => $this->status,
                'reason' => $this->reason,
            ]);
    }
}
