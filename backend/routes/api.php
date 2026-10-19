<?php

use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\AuthController;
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
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:5,1');

Route::middleware(['auth:sanctum', EnsureSessionFresh::class])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::patch('/auth/profile', [AuthController::class, 'profile']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/chat', [ChatController::class, 'send']);
    Route::delete('/chat/sessions/{sessionId}', [ChatController::class, 'clearSession']);
    Route::get('/user', function (Request $request) { return $request->user(); });
});

