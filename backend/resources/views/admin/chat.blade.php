@extends('admin.layout')
@section('title', 'Ask COVID AI')
@section('heading', 'Ask COVID AI')
@section('description', 'Explore your indexed news and knowledge with the same assistant used in Expo.')
@push('scripts')
<link rel="stylesheet" href="{{ asset('admin-assets/chat.css') }}?v={{ filemtime(public_path('admin-assets/chat.css')) }}">
<script src="{{ asset('admin-assets/chat.js') }}?v={{ filemtime(public_path('admin-assets/chat.js')) }}" defer></script>
@endpush
@section('content')
<div class="admin-chat" data-admin-chat data-send-url="{{ route('admin.chat.send') }}" data-history-url="{{ route('admin.chat.conversations') }}">
    <aside class="panel chat-history" aria-label="Chat conversations">
        <div class="chat-history-heading"><h2>Conversations</h2><button type="button" class="button primary small" data-chat-new disabled>@include('admin.partials.icon',['name'=>'plus']) New chat</button></div>
        <button type="button" class="button secondary small" data-chat-reload>Refresh history</button>
        <div class="chat-conversations" data-chat-list><p class="muted">Loading conversations…</p></div>
    </aside>
    <section class="panel chat-main" aria-label="Ask COVID AI conversation">
        <div class="chat-toolbar"><div><span class="eyebrow">YOUR KNOWLEDGE ASSISTANT</span><h2 data-chat-title>New conversation</h2></div><div class="actions"><button type="button" class="button secondary small" data-chat-rename disabled>Rename</button><button type="button" class="button danger-outline small" data-chat-delete disabled>Delete</button></div></div>
        <div class="chat-messages" data-chat-messages role="log" aria-label="Messages" aria-live="polite" aria-relevant="additions" tabindex="0"></div>
        <div class="chat-feedback" role="status" aria-live="polite"><span data-chat-status>Loading saved conversations…</span><button type="button" class="button secondary small" data-chat-retry hidden>Retry question</button></div>
        <form class="chat-composer" data-chat-form>
            <label class="sr-only" for="chat-question">Your question</label>
            <textarea id="chat-question" data-chat-input rows="2" maxlength="2000" placeholder="Ask a question about COVID-19…" required disabled></textarea>
            <button class="button primary" type="submit" data-chat-send disabled>Send</button>
        </form>
        <p class="chat-footnote">Answers use indexed sources and can contain mistakes. Check the linked sources. Enter to send · Shift + Enter for a new line.</p>
    </section>
    <dialog data-chat-dialog aria-labelledby="chat-dialog-title"><form data-chat-dialog-form class="dialog-content">
        <h2 id="chat-dialog-title">Rename conversation</h2><p data-chat-dialog-description></p>
        <label for="chat-name" data-chat-name-label>Conversation name</label><input id="chat-name" data-chat-name maxlength="60" required>
        <p data-chat-dialog-error role="alert" class="text-danger"></p>
        <div class="actions"><button type="button" class="button secondary" data-chat-dialog-cancel>Cancel</button><button type="submit" class="button primary" data-chat-dialog-confirm>Save name</button></div>
    </form></dialog>
</div>
<noscript><p class="alert notice">Enable JavaScript to use the chat. Your other dashboard pages still work.</p></noscript>
@endsection
