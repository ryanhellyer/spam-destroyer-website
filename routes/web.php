<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\RedirectController;
use App\Http\Controllers\RedirectManagementController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('home');
});

Route::post('/', [RedirectManagementController::class, 'store'])
    ->middleware('throttle:10,1')
    ->name('redirect.store');

Route::get('/legal-notice/', function () {
    return view('legal-notice');
})->name('legal-notice');

Route::post('/login', [AuthenticatedSessionController::class, 'store']);

Route::get('/privacy-policy/', function () {
    return view('privacy-policy');
})->name('privacy-policy');

Route::get('/admin', [AdminController::class, 'index'])
    ->middleware('auth')
    ->name('admin.index');

Route::get('/admin/{hash}', [RedirectManagementController::class, 'show'])->name('admin.show');
Route::put('/admin/{hash}', [RedirectManagementController::class, 'update'])->name('admin.update');
Route::delete('/admin/{hash}', [RedirectManagementController::class, 'destroy'])->name('admin.destroy');

Route::get('/check/{slug}', [RedirectController::class, 'check'])->name('check');
Route::get('/checking/{slug}', [RedirectController::class, 'checking'])->name('checking');
