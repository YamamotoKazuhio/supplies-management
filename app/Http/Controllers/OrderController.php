<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Order;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class OrderController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        // 完了（completed）ステータスおよび下書き（draft）以外の注文データを取得
        return response()->json(
            Order::with(['user', 'item'])
                ->where('status', '!=', 'completed')
                ->where('status', '!=', 'draft')
                ->get()
        );
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $status = $request->input('status', 'pending');

        // 下書き（draft）保存時はバリデーションを緩和し、申請時（pending）のみ必須項目を厳格にする
        $rules = [
            'item_id' => 'required|exists:items,id',
            'quantity' => 'required|integer|min:1',
            'type' => 'required|string|in:catalog,form,order',
            'status' => 'sometimes|string|in:pending,draft',
        ];

        if ($status === 'pending') {
            $rules['purpose'] = 'required|string';
            $rules['desired_date'] = 'required|date';
        } else {
            $rules['purpose'] = 'nullable|string';
            $rules['desired_date'] = 'nullable|date';
        }

        $request->validate($rules);

        $order = Order::create([
            'user_id' => Auth::id(),
            'item_id' => $request->item_id,
            'quantity' => $request->quantity,
            'purpose' => $request->purpose,
            'desired_date' => $request->desired_date,
            'status' => $status,
            'type' => $request->type,
        ]);

        $message = $status === 'draft' ? '下書きを保存しました。' : '発注申請を登録しました。';

        return response()->json(['message' => $message, 'order' => $order], 201);
    }

    /**
     * Update the status of the specified resource.
     */
    public function updateStatus(Request $request, string $id)
    {
        $request->validate([
            'status' => 'required|string|in:pending,approved,processing,ordered,delivered,completed,rejected',
        ]);

        $order = Order::with('item')->findOrFail($id);
        $newStatus = $request->input('status');

        DB::transaction(function () use ($order, $newStatus) {
            $item = $order->item;

            // ステータスが「承認（approved）」に変わったときの在庫増減処理
            if ($newStatus === 'approved' && $order->status !== 'approved') {
                if ($item) {
                    if ($order->type === 'catalog') {
                        // 備品カタログからの申請：現在在庫から「減算」
                        $item->stock_quantity -= $order->quantity;
                    } elseif ($order->type === 'form' || $order->type === 'order') {
                        // 発注申請フォーム等からの申請：現在在庫に「加算」
                        $item->stock_quantity += $order->quantity;
                    }
                    $item->save();
                }
            }

            // 「受取待ち」(delivered) などから「完了」(completed) に移行する際の処理（必要に応じた予備処理）
            if ($newStatus === 'completed' && $order->status !== 'completed') {
                // 既に承認時に加算・減算を行っているため、完了時の重複増減は防ぎます
            }

            $order->status = $newStatus;
            $order->save();
        });

        return response()->json(['message' => 'ステータスを更新しました。', 'order' => $order]);
    }

    /**
     * Display a listing of the drafts for the authenticated user.
     */
    public function drafts()
    {
        $userId = Auth::id();
        $drafts = Order::with(['item.category'])
            ->where('user_id', $userId)
            ->where('status', 'draft')
            ->get();

        return response()->json($drafts);
    }

    /**
     * Display the specified resource.
     */
    public function show(string $id)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, string $id)
    {
        $order = Order::findOrFail($id);
        $userId = Auth::id();

        // 自身のデータかつ、ステータスが 'draft' の場合のみ更新を許可
        if ($order->user_id !== $userId || $order->status !== 'draft') {
            return response()->json(['message' => '不正な操作です。'], 403);
        }

        $newStatus = $request->input('status', 'pending');

        // 下書き更新または下書きから申請にする際のバリデーション緩和対応
        $rules = [
            'item_id' => 'required|exists:items,id',
            'quantity' => 'required|integer|min:1',
            'type' => 'required|string|in:catalog,form,order',
            'status' => 'required|string|in:pending,draft',
        ];

        if ($newStatus === 'pending') {
            $rules['purpose'] = 'required|string';
            $rules['desired_date'] = 'required|date';
        } else {
            $rules['purpose'] = 'nullable|string';
            $rules['desired_date'] = 'nullable|date';
        }

        $request->validate($rules);

        $order->update([
            'item_id' => $request->item_id,
            'quantity' => $request->quantity,
            'purpose' => $request->purpose,
            'desired_date' => $request->desired_date,
            'status' => $request->status,
            'type' => $request->type,
        ]);

        $message = $request->status === 'draft' ? '下書きを更新しました。' : '申請を送信しました。';

        return response()->json(['message' => $message, 'order' => $order]);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy($id)
    {
        $order = Order::findOrFail($id);
        $userId = Auth::id();

        // 自身の申請かつステータスが 'pending'（承認待ち）、'rejected'（差戻し）、または 'draft'（下書き）の場合に削除を許可
        if ($order->user_id === $userId && in_array($order->status, ['pending', 'rejected', 'draft'])) {
            $order->delete();
            return response()->json(['message' => '下書き・申請を取り消しました。']);
        }

        return response()->json(['message' => '不正な操作です。'], 403);
    }
}