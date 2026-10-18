<?php

use App\Http\Controllers\Api\ChatController;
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
Route::post('/chat', [ChatController::class, 'send']);
Route::delete('/chat/sessions/{sessionId}', [ChatController::class, 'clearSession']);

Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});
