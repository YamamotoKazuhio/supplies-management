<?php

use App\Http\Controllers\ProfileController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Auth;
use Illuminate\Http\Request;
use Inertia\Inertia;
use App\Http\Controllers\ItemController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\UsersController;
use App\Models\User;

// --- 未認証時のフォールバック用 login ルート（親ポータルへ誘導） ---
Route::get('/login', function () {
    return redirect('http://18.182.179.224/')
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        ->header('Pragma', 'no-cache');
})->name('login');

// --- ポータルサイトからのSSO自動ログイン用エンドポイント ---
Route::get('/sso-login', function (Request $request) {
    $email = $request->query('email');
    $expires = $request->query('expires');
    $signature = $request->query('signature');

    // 1. 有効期限のチェック
    if (!$expires || now()->timestamp > $expires) {
        abort(403, 'Link expired.');
    }

    // 2. 署名の検証
    $expectedSignature = hash_hmac('sha256', $email . $expires, config('app.key'));
    if (!hash_equals($expectedSignature, $signature)) {
        abort(403, 'Invalid signature.');
    }

    // 3. ユーザーの取得とログイン処理
    $user = User::where('email', $email)->first();

    if ($user) {
        Auth::login($user);
        $request->session()->regenerate();

        return redirect('/dashboard')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
            ->header('Pragma', 'no-cache');
    }

    abort(403, 'User not found.');
})->name('sso.login');

// --- ログオフ処理 ---
Route::match(['get', 'post'], '/logout', function (Request $request) {
    Auth::guard('web')->logout();

    $request->session()->invalidate();
    $request->session()->regenerateToken();

    $targetUrl = 'http://18.182.179.224/';

    if ($request->header('X-Inertia')) {
        return Inertia::location($targetUrl);
    }

    return redirect($targetUrl)
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        ->header('Pragma', 'no-cache')
        ->header('Expires', 'Sat, 26 Jul 1997 05:00:00 GMT');
})->name('logout');

// --- ルート（/）へのアクセス：未認証なら即座に親ポータルへ ---
Route::get('/', function () {
    if (!Auth::check()) {
        return redirect('http://18.182.179.224/')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
            ->header('Pragma', 'no-cache');
    }

    return Inertia::render('Welcome', [
        'canLogin' => Route::has('login'),
        'canRegister' => Route::has('register'),
        'laravelVersion' => Application::VERSION,
        'phpVersion' => PHP_VERSION,
    ]);
});

// --- ダッシュボード ---
Route::get('/dashboard', function () {
    if (!Auth::check()) {
        return redirect('http://18.182.179.224/')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
            ->header('Pragma', 'no-cache');
    }

    return Inertia::render('Dashboard')
        ->toResponse(request())
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        ->header('Pragma', 'no-cache');
})->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/catalog', function () {
        return Inertia::render('Catalog');
    })->name('catalog');

    Route::get('/order-form', function () {
        return Inertia::render('OrderForm');
    })->name('order-form');

    Route::get('/approvals', function () {
        return Inertia::render('Approvals');
    })->name('approvals');

    Route::get('/inventory', function () {
        return Inertia::render('Inventory');
    })->name('inventory');
});

Route::middleware('auth')->group(function () {
    // --- 備品カタログ ユーザーマニュアル（認証ユーザー限定） ---
    Route::get('/manuals/catalog_manual_admin_general_affairs.html', function () {
        $path = public_path('manuals/catalog_manual_admin_general_affairs.html');
        abort_unless(file_exists($path), 404, 'Manual not found.');
        return response()->file($path, ['Content-Type' => 'text/html; charset=UTF-8']);
    })->name('manuals.catalog.admin');

    Route::get('/manuals/catalog_manual_general_user.html', function () {
        $path = public_path('manuals/catalog_manual_general_user.html');
        abort_unless(file_exists($path), 404, 'Manual not found.');
        return response()->file($path, ['Content-Type' => 'text/html; charset=UTF-8']);
    })->name('manuals.catalog.general');

    Route::get('/users', [UsersController::class, 'index'])->name('users.index');
    Route::post('/users', [UsersController::class, 'store'])->name('users.store');
    Route::put('/users/{id}', [UsersController::class, 'update'])->name('users.update');
    Route::delete('/users/{id}', [UsersController::class, 'destroy'])->name('users.destroy');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('/dashboard/data', [DashboardController::class, 'index']);

    Route::get('/items', [ItemController::class, 'index']);
    Route::post('/items', [ItemController::class, 'store']);
    Route::put('/items/{id}', [ItemController::class, 'update']);
    Route::delete('/items/{id}', [ItemController::class, 'destroy']);

    Route::get('/categories', [CategoryController::class, 'index']);

    Route::get('/orders', [OrderController::class, 'index']);
    Route::post('/orders', [OrderController::class, 'store']);
    Route::get('/orders/drafts', [OrderController::class, 'drafts'])->name('orders.drafts');
    Route::put('/orders/{id}', [OrderController::class, 'update'])->name('orders.update');
    Route::patch('/orders/{id}/status', [OrderController::class, 'updateStatus']);
    Route::delete('/orders/{id}', [OrderController::class, 'destroy'])->name('orders.destroy');

    Route::get('/items/export', [ItemController::class, 'exportCsv'])->name('items.export');
    Route::post('/items/import', [ItemController::class, 'importCsv'])->name('items.import');
});