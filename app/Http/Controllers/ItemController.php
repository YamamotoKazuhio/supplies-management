<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Item;
use App\Models\Order;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ItemController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        $pendingByItem = Order::query()
            ->selectRaw('item_id, SUM(quantity) as total_qty')
            ->where('status', 'pending')
            ->groupBy('item_id')
            ->pluck('total_qty', 'item_id');

        $items = Item::with('category')->get()->map(function ($item) use ($pendingByItem) {
            $pendingQty = (int) ($pendingByItem[$item->id] ?? 0);
            $item->pending_quantity = $pendingQty;
            $item->requested_quantity = $pendingQty;
            return $item;
        });

        return response()->json($items);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'category_id' => 'required|exists:categories,id',
            'name' => 'required|string|max:255',
            'model_number' => 'nullable|string|max:255',
            'price' => 'required|numeric|min:0',
            'stock_quantity' => 'required|integer|min:0',
            'safety_stock' => 'required|integer|min:0',
            'supplier' => 'nullable|string|max:255',
        ]);

        $item = Item::create($validated);

        return response()->json([
            'message' => '備品を登録しました。',
            'item' => $item->load('category')
        ], 201);
    }

    /**
     * Display the specified resource.
     */
    public function show(string $id)
    {
        $item = Item::with('category')->findOrFail($id);
        return response()->json($item);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, string $id)
    {
        $item = Item::findOrFail($id);

        $validated = $request->validate([
            'category_id' => 'required|exists:categories,id',
            'name' => 'required|string|max:255',
            'model_number' => 'nullable|string|max:255',
            'price' => 'required|numeric|min:0',
            'stock_quantity' => 'required|integer|min:0',
            'safety_stock' => 'required|integer|min:0',
            'supplier' => 'nullable|string|max:255',
        ]);

        $item->update($validated);

        return response()->json([
            'message' => '備品情報を更新しました。',
            'item' => $item->load('category')
        ]);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(string $id)
    {
        $item = Item::findOrFail($id);
        $item->delete();

        return response()->json([
            'message' => '備品を削除しました。'
        ]);
    }

    // --- CSVエクスポート処理 ---
    public function exportCsv()
    {
        $filename = 'items_' . date('Y-m-d_H-i-s') . '.csv';

        $headers = [
            "Content-type"        => "text/csv; charset=UTF-8",
            "Content-Disposition" => "attachment; filename={$filename}",
            "Pragma"              => "no-cache",
            "Cache-Control"       => "must-revalidate, post-check=0, pre-check=0",
            "Expires"             => "0"
        ];

        $callback = function () {
            $file = fopen('php://output', 'w');
            fprintf($file, chr(0xEF) . chr(0xBB) . chr(0xBF));

            fputcsv($file, ['ID', 'カテゴリID', '備品名', '型番', '価格', '現在在庫', '安全在庫']);

            Item::with('category')->chunk(100, function ($items) use ($file) {
                foreach ($items as $item) {
                    fputcsv($file, [
                        $item->id,
                        $item->category_id,
                        $item->name,
                        $item->model_number,
                        $item->price,
                        $item->stock_quantity,
                        $item->safety_stock ?? 0,
                    ]);
                }
            });
            fclose($file);
        };

        return response()->stream($callback, 200, $headers);
    }

    // --- CSVインポート処理 ---
    public function importCsv(Request $request)
    {
        $request->validate([
            'file' => 'required|mimes:csv,txt|max:2048',
        ]);

        $file = $request->file('file');
        $path = $file->getRealPath();

        $data = array_map('str_getcsv', file($path));
        $header = array_shift($data);

        if (isset($header[0])) {
            $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', $header[0]);
        }

        foreach ($data as $row) {
            if (count($row) < 6) continue;

            $itemId = $row[0] ?? null;

            Item::updateOrCreate(
                ['id' => $itemId],
                [
                    'category_id' => $row[1],
                    'name' => $row[2],
                    'model_number' => $row[3],
                    'price' => $row[4],
                    'stock_quantity' => $row[5],
                    'safety_stock' => $row[6] ?? 0,
                ]
            );
        }

        return response()->json(['message' => 'CSVのインポートが完了しました。']);
    }
}