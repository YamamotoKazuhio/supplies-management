<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use App\Models\Order;
use App\Models\Item;

class DashboardController extends Controller
{
    /**
     * ダッシュボード用サマリーデータを返却する
     */
    public function index(Request $request)
    {
        // ログイン中のユーザーIDを直接取得して絞り込む
        $userId = Auth::id();

        // 自身の申請状況（ログインユーザーの申請リスト） - 完了および下書きを除外
        $pendingOrders = Order::with('item')
            ->where('user_id', $userId)
            ->where('status', '!=', 'completed')
            ->where('status', '!=', 'draft')
            ->latest()
            ->get();

        // 安全在庫を下回っているアイテム
        $lowStockItems = Item::whereColumn('stock_quantity', '<', 'safety_stock')->get();

        return response()->json([
            'pendingOrders' => $pendingOrders,
            'lowStockItems' => $lowStockItems,
        ]);
    }
}