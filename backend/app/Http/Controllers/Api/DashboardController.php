<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class DashboardController extends Controller
{
    public function __invoke(Request $request)
    {
        $outletId = $request->user()->outlet_id;
        $today = Carbon::today('Asia/Jakarta');
        $paid = Order::where('outlet_id', $outletId)->where('status', 'paid')->whereBetween('paid_at', [$today, $today->copy()->endOfDay()]);
        $low = Product::where('outlet_id', $outletId)->where('is_available', true)->whereColumn('stock', '<=', 'low_stock_threshold')->orderBy('stock')->get();
        $recent = Order::where('outlet_id', $outletId)->where('status', 'paid')->whereBetween('paid_at', [$today, $today->copy()->endOfDay()])->latest('paid_at')->limit(4)->get();
        return response()->json(['data' => ['sales_today' => (clone $paid)->sum('total'), 'paid_transactions' => (clone $paid)->count(), 'available_products' => Product::where('outlet_id', $outletId)->where('is_available', true)->where('stock', '>', 0)->count(), 'low_stock_products' => $low->count(), 'recent_transactions' => $recent->map(fn (Order $o) => ['number' => $o->number, 'order_type' => $o->order_type === 'dine_in' ? 'Makan di tempat' : 'Bawa pulang', 'created_at' => $o->paid_at?->timezone('Asia/Jakarta')->format('H.i').' WIB', 'total' => $o->total, 'status' => 'Lunas']), 'low_stock' => $low->map(fn (Product $p) => ['id' => $p->id, 'name' => $p->name, 'stock' => $p->stock])]]);
    }
}
