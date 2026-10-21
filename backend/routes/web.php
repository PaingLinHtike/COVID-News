<?php

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| Here is where you can register web routes for your application. These
| routes are loaded by the RouteServiceProvider within a group which
| contains the "web" middleware group. Now create something great!
|
*/

Route::get('/', function () {
    return view('welcome');
});

Route::middleware(\App\Http\Middleware\DashboardHeaders::class)->group(function () {
    $passwordReset = \App\Http\Controllers\Auth\PasswordResetController::class;
    Route::get('reset-password/{token}', [$passwordReset, 'show'])->name('password.reset');
    Route::post('reset-password', [$passwordReset, 'update'])->middleware('throttle:5,1')->name('password.update');
});

Route::prefix('admin')->name('admin.')->middleware(\App\Http\Middleware\DashboardHeaders::class)->group(function () {
    Route::get('login', [\App\Http\Controllers\Admin\AuthController::class, 'create'])->name('login');
    Route::post('login', [\App\Http\Controllers\Admin\AuthController::class, 'store'])->middleware('throttle:5,1')->name('login.store');
    Route::post('logout', [\App\Http\Controllers\Admin\AuthController::class, 'destroy'])->name('logout');

    Route::middleware(\App\Http\Middleware\EnsureDashboardAdmin::class)->group(function () {
        $controller = \App\Http\Controllers\Admin\DashboardController::class;
        Route::get('/', [$controller, 'overview'])->name('overview');
        Route::get('candidates', [$controller, 'candidates'])->name('candidates');
        Route::get('candidates/{candidate}', [$controller, 'candidate'])->name('candidate');
        Route::post('candidates/{candidate}/review', [$controller, 'review'])->middleware('throttle:30,1')->name('candidate.review');
        Route::get('sources', [$controller, 'sources'])->name('sources');
        Route::get('sources/create', [$controller, 'sourceForm'])->name('source.create');
        Route::post('sources', [$controller, 'saveSource'])->name('source.store');
        Route::get('sources/{source}/edit', [$controller, 'sourceForm'])->name('source.edit');
        Route::put('sources/{source}', [$controller, 'saveSource'])->name('source.update');
        Route::delete('sources/{source}', [$controller, 'deleteSource'])->name('source.delete');
        Route::post('sources/{source}/toggle', [$controller, 'toggleSource'])->name('source.toggle');
        Route::post('fetch', [$controller, 'fetch'])->middleware('throttle:2,1')->name('fetch');
        $users = \App\Http\Controllers\Admin\UserController::class;
        Route::get('users', [$users, 'index'])->name('users');
        Route::get('users/{user}', [$users, 'show'])->name('user');
        Route::post('users/{user}/suspend', [$users, 'suspend'])->middleware('throttle:10,1')->name('user.suspend');
        Route::post('users/{user}/reactivate', [$users, 'reactivate'])->middleware('throttle:10,1')->name('user.reactivate');
        Route::post('users/{user}/password-reset', [$users, 'sendPasswordReset'])->middleware('throttle:3,10')->name('user.password-reset');
        Route::post('users/{user}/logout-all', [$users, 'logoutAll'])->middleware('throttle:10,1')->name('user.logout-all');
        Route::get('articles', [$controller, 'articles'])->name('articles');
        Route::get('articles/{article}/edit', [$controller, 'articleForm'])->name('article.edit');
        Route::put('articles/{article}', [$controller, 'saveArticle'])->name('article.update');
        Route::delete('articles/{article}', [$controller, 'deleteArticle'])->name('article.delete');
        Route::post('articles/{article}/reindex', [$controller, 'retryIndex'])->middleware('throttle:10,1')->name('article.reindex');
        Route::get('activity', [$controller, 'activity'])->name('activity');
        // Browser chat uses the existing user-owned conversation service with
        // the dashboard session and web CSRF protection (no exposed API token).
        $chat = \App\Http\Controllers\Api\ChatController::class;
        Route::view('chat', 'admin.chat')->name('chat');
        Route::get('chat/conversations', [$chat, 'conversations'])->name('chat.conversations');
        Route::post('chat/messages', [$chat, 'send'])->middleware('throttle:20,1')->name('chat.send');
        Route::patch('chat/conversations/{sessionId}', [$chat, 'renameConversation'])->name('chat.rename');
        Route::delete('chat/conversations/{sessionId}', [$chat, 'clearSession'])->name('chat.delete');
    });
});
