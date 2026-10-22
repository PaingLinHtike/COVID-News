<?php

use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Middleware\EnsureSessionFresh;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Routes in this file automatically receive the /api prefix.
|
*/

Route::get('/health', [ChatController::class, 'health']);
Route::post('/telegram/webhook', \App\Http\Controllers\Api\TelegramWebhookController::class);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:5,1');

Route::middleware(['auth:sanctum', EnsureSessionFresh::class])->group(function () {
    Route::get('/articles', [\App\Http\Controllers\Api\NewsController::class, 'index']);
    Route::get('/articles/{id}', [\App\Http\Controllers\Api\NewsController::class, 'show']);
    Route::get('/categories', [\App\Http\Controllers\Api\NewsController::class, 'categories']);
    Route::get('/categories/{category}/articles', [\App\Http\Controllers\Api\NewsController::class, 'index']);
    Route::prefix('admin/news')->middleware(\App\Http\Middleware\EnsureNewsAdmin::class)->group(function () {
        Route::get('/sources', [\App\Http\Controllers\Api\NewsAdminController::class, 'sources']);
        Route::post('/sources', [\App\Http\Controllers\Api\NewsAdminController::class, 'saveSource']);
        Route::patch('/sources/{id}', [\App\Http\Controllers\Api\NewsAdminController::class, 'saveSource']);
        Route::get('/pending', [\App\Http\Controllers\Api\NewsAdminController::class, 'pending']);
        Route::post('/candidates/{id}/review', [\App\Http\Controllers\Api\NewsAdminController::class, 'review']);
        Route::get('/stats', [\App\Http\Controllers\Api\NewsAdminController::class, 'stats']);
        Route::patch('/articles/{id}', [\App\Http\Controllers\Api\NewsAdminController::class, 'editArticle']);
    });
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::patch('/auth/profile', [AuthController::class, 'profile']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'read'])->where('id', '[0-9]+');
    Route::post('/chat', [ChatController::class, 'send']);
    Route::get('/chat/conversations', [ChatController::class, 'conversations']);
    Route::patch('/chat/conversations/{sessionId}', [ChatController::class, 'renameConversation']);
    Route::delete('/chat/sessions/{sessionId}', [ChatController::class, 'clearSession']);
    Route::get('/user', function (Request $request) { return $request->user(); });
});

