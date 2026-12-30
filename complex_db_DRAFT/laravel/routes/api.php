<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\CommunityController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\GuestController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\MessageController;
use App\Http\Controllers\SecurityController;
use Illuminate\Support\Facades\Route;

// ---- Publik (pra-login) ----
Route::redirect('/', '/index.html', 302);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
Route::post('/auth/otp/resend', [AuthController::class, 'otpResend'])->middleware('throttle:otp');
Route::post('/auth/forgot', [AuthController::class, 'forgot'])->middleware('throttle:otp');
Route::post('/auth/otp/verify', [AuthController::class, 'otpVerify'])->middleware('throttle:login');
Route::post('/auth/set-password', [AuthController::class, 'setPassword'])->middleware('throttle:login');

// ---- Tamu (bukan akun) ----
Route::post('/guest/start', [GuestController::class, 'start'])->middleware('throttle:guest-start');
Route::get('/guest/home', [GuestController::class, 'home']);
Route::post('/guest/report', [GuestController::class, 'report'])->middleware('throttle:guest-report');
Route::post('/guest/report/{id}/end', [GuestController::class, 'end']);

// ---- Semua role berakun ----
Route::middleware('session.auth')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword'])->middleware('throttle:otp');
    Route::get('/home', [HomeController::class, 'index']);
});

// ---- Security (satpam) ----
Route::middleware('session.auth:security')->group(function () {
    Route::get('/security/attendance/status', [SecurityController::class, 'status']);
    Route::post('/security/attendance/check-in', [SecurityController::class, 'checkIn']);
    Route::post('/security/attendance/check-out', [SecurityController::class, 'checkOut']);
    Route::get('/security/attendance', [SecurityController::class, 'attendance']);
    Route::patch('/security/reports/{id}/status', [SecurityController::class, 'setReportStatus']);
});
Route::middleware('session.auth:security,admin')->group(function () {
    Route::get('/security/guests', [SecurityController::class, 'guests']);
    Route::get('/security/reports', [SecurityController::class, 'reports']);
    Route::get('/security/reports/{id}', [SecurityController::class, 'report']);
    Route::get('/files/attendance/{key}', [SecurityController::class, 'attendancePhoto']);
});

// ---- Admin ----
Route::middleware('session.auth:admin')->prefix('admin')->group(function () {
    Route::get('/users/house-availability', [AdminController::class, 'houseAvailability']);
    Route::post('/users', [AdminController::class, 'createUser']);
    Route::post('/users/{id}/archive', [AdminController::class, 'archiveUser']);
    Route::get('/users', [AdminController::class, 'users']);
    Route::post('/users/{id}/reset-password', [AdminController::class, 'resetPassword']);
    Route::post('/users/{id}/security-suspend', [AdminController::class, 'securitySuspend']);
    Route::post('/users/{id}/security-recover', [AdminController::class, 'securityRecover']);
    Route::patch('/users/{id}/status', [AdminController::class, 'setStatus']);
    Route::get('/attendance', [AdminController::class, 'attendance']);
    Route::get('/report-log', [AdminController::class, 'reportLog']);
    Route::get('/announcements', [AdminController::class, 'announcements']);
    Route::post('/announcements', [AdminController::class, 'publishAnnouncement']);
    Route::put('/announcements/{id}', [AdminController::class, 'updateAnnouncement'])->whereUuid('id');
    Route::delete('/announcements/{id}', [AdminController::class, 'withdrawAnnouncement'])->whereUuid('id');
    Route::get('/events', [AdminController::class, 'events']);
    Route::post('/events', [AdminController::class, 'createEvent']);
    Route::put('/events/{id}', [AdminController::class, 'updateEvent'])->whereUuid('id');
    Route::delete('/events/{id}', [AdminController::class, 'cancelEvent'])->whereUuid('id');
    Route::post('/dues/bills', [AdminController::class, 'createBill']);
    Route::post('/dues/bills/bulk', [AdminController::class, 'createBulkBills']);
    Route::put('/guards', [AdminController::class, 'updateGuards']);
});

Route::middleware('session.auth')->group(function () {
    Route::get('/sigap', [DashboardController::class, 'sigap']);
    Route::patch('/sigap/{id}', [DashboardController::class, 'updateSigap'])->whereUuid('id');
    Route::get('/profile', [ProfileController::class, 'show']);
    Route::patch('/profile', [ProfileController::class, 'update']);
    Route::get('/profile/activity', [ProfileController::class, 'activity']);
    Route::get('/profile/photo', [ProfileController::class, 'photo']);
    Route::post('/profile/photo', [ProfileController::class, 'uploadPhoto']);
    Route::delete('/profile/photo', [ProfileController::class, 'deletePhoto']);
    Route::get('/notifications', [DashboardController::class, 'notifications']);
    Route::post('/notifications/read-all', [DashboardController::class, 'readNotifications']);
    Route::post('/notifications/{id}/read', [DashboardController::class, 'readNotifications'])->whereUuid('id');
    Route::get('/security/guards', [SecurityController::class, 'guards']);
});

Route::middleware('session.auth:admin,warga')->group(function () {
    Route::get('/blocks', [DashboardController::class, 'blocks']);
    Route::get('/reports', [DashboardController::class, 'reports']);
    Route::post('/reports', [DashboardController::class, 'createReport']);
    Route::get('/reports/{id}', [DashboardController::class, 'report'])->whereUuid('id');
    Route::get('/cleaning/schedule', [DashboardController::class, 'schedule']);
    Route::get('/facility/requests', [DashboardController::class, 'facilities']);
    Route::post('/facility/requests', [DashboardController::class, 'createFacility']);
    Route::patch('/facility/requests/{id}', [DashboardController::class, 'updateFacility'])->whereUuid('id');
    Route::post('/sigap', [DashboardController::class, 'createSigap'])->middleware('session.auth:warga');
    Route::get('/dues', [ProfileController::class, 'bills']);
    Route::get('/dues/proofs/{id}/photo', [ProfileController::class, 'proofPhoto'])->whereUuid('id');
    Route::prefix('community')->group(function () {
        Route::get('/members', [CommunityController::class, 'members']);
        Route::get('/posts', [CommunityController::class, 'posts']);
        Route::post('/posts', [CommunityController::class, 'createPost']);
        Route::delete('/posts/{id}', [CommunityController::class, 'deletePost'])->whereUuid('id');
        Route::post('/posts/{id}/like', [CommunityController::class, 'like'])->whereUuid('id');
        Route::post('/posts/{id}/comments', [CommunityController::class, 'comment'])->whereUuid('id');
        Route::delete('/comments/{id}', [CommunityController::class, 'deleteComment'])->whereUuid('id');
        Route::get('/photos/{key}', [CommunityController::class, 'photo']);
    });
});

Route::post('/dues/{id}/proof', [ProfileController::class, 'uploadProof'])->whereUuid('id')->middleware('session.auth:warga');

Route::middleware('session.auth:admin')->group(function () {
    Route::patch('/reports/{id}', [DashboardController::class, 'updateReport'])->whereUuid('id');
    Route::put('/cleaning/schedule/{id}', [DashboardController::class, 'updateSchedule'])->whereNumber('id');
    Route::patch('/admin/dues/proofs/{id}', [ProfileController::class, 'reviewProof'])->whereUuid('id');
});

Route::middleware('session.auth')->prefix('messages')->group(function () {
    Route::get('/', [MessageController::class, 'inbox']);
    Route::get('/contacts', [MessageController::class, 'contacts']);
    Route::get('/{contact}', [MessageController::class, 'thread'])->whereUuid('contact');
    Route::post('/{contact}', [MessageController::class, 'send'])->whereUuid('contact');
    Route::post('/{contact}/read', [MessageController::class, 'read'])->whereUuid('contact');
});

Route::get('/gate/visits', [GuestController::class, 'ledger'])->middleware('session.auth:security,admin');
Route::post('/gate/visits', [GuestController::class, 'manual'])->middleware('session.auth:security');
Route::patch('/gate/visits/{id}', [GuestController::class, 'review'])->whereUuid('id')->middleware('session.auth:security');
Route::get('/gate/arrival/{id}', [GuestController::class, 'arrival'])->whereUuid('id')->middleware('session.auth:warga');
