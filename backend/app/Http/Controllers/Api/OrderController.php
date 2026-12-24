<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate(['order_type' => ['required', 'in:dine_in,takeaway'], 'table_number' => ['nullable', 'string', 'max:30']]);
        if ($data['order_type'] === 'dine_in' && empty($data['table_number'])) throw ValidationException::withMessages(['table_number' => ['Nomor meja wajib diisi untuk pesanan makan di tempat.']]);
        $order = Order::create(['outlet_id' => $request->user()->outlet_id, 'user_id' => $request->user()->id, 'number' => 'pending', 'status' => 'open', 'order_type' => $data['order_type'], 'table_number' => $data['order_type'] === 'dine_in' ? $data['table_number'] : null, 'subtotal' => 0, 'tax' => 0, 'total' => 0]);
        $order->update(['number' => 'TRX-'.str_pad((string) $order->id, 6, '0', STR_PAD_LEFT)]);
        return response()->json(['data' => $this->payload($order->load('items'))], 201);
    }

    public function update(Request $request, Order $order)
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['order_type' => ['sometimes', 'in:dine_in,takeaway'], 'table_number' => ['nullable', 'string', 'max:30'], 'note' => ['nullable', 'string', 'max:500']]);
        if ($order->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
        $order->update($data);
        return response()->json(['data' => $this->payload($order->load('items'))]);
    }

    public function addItem(Request $request, Order $order)
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['product_id' => ['required', 'integer']]);
        if ($order->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
        return DB::transaction(function () use ($request, $order, $data) {
            $product = Product::where('outlet_id', $request->user()->outlet_id)->whereKey($data['product_id'])->lockForUpdate()->firstOrFail();
            if (!$product->is_available || $product->stock < 1) abort(422, 'Stok menu tidak tersedia.');
            $item = $order->items()->where('product_id', $product->id)->first();
            if ($item) $item->update(['quantity' => $item->quantity + 1, 'line_total' => ($item->quantity + 1) * $item->unit_price]);
            else $order->items()->create(['product_id' => $product->id, 'name_snapshot' => $product->name, 'unit_price' => $product->price, 'quantity' => 1, 'line_total' => $product->price]);
            $this->recalculate($order);
            return response()->json(['data' => $this->payload($order->fresh('items'))]);
        });
    }

    public function quantity(Request $request, Order $order, OrderItem $item)
    {
        $this->authorizeOrder($request, $order);
        abort_unless($item->order_id === $order->id, 404);
        $data = $request->validate(['quantity' => ['required', 'integer', 'min:0', 'max:99']]);
        if ($order->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
        return DB::transaction(function () use ($order, $item, $data) {
            if ($data['quantity'] === 0) $item->delete();
            else $item->update(['quantity' => $data['quantity'], 'line_total' => $data['quantity'] * $item->unit_price]);
            $this->recalculate($order);
            return response()->json(['data' => $this->payload($order->fresh('items'))]);
        });
    }

    public function removeItem(Request $request, Order $order, OrderItem $item)
    {
        $this->authorizeOrder($request, $order);
        abort_unless($item->order_id === $order->id, 404);
        if ($order->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
        $item->delete(); $this->recalculate($order);
        return response()->json(['data' => $this->payload($order->fresh('items'))]);
    }

    public function pay(Request $request, Order $order)
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['method' => ['required', 'in:cash,qris,debit'], 'received_amount' => ['required', 'integer', 'min:0']]);
        return DB::transaction(function () use ($order, $data, $request) {
            $locked = Order::whereKey($order->id)->lockForUpdate()->with('items')->firstOrFail();
            if ($locked->status !== 'open' || $locked->items->isEmpty()) abort(422, 'Pesanan kosong atau sudah dibayar.');
            foreach ($locked->items as $item) {
                $product = Product::where('outlet_id', $request->user()->outlet_id)->whereKey($item->product_id)->lockForUpdate()->firstOrFail();
                if ($product->stock < $item->quantity) abort(422, "Stok {$product->name} tidak mencukupi.");
                $product->decrement('stock', $item->quantity);
            }
            if ($data['method'] !== 'cash' && $data['received_amount'] !== $locked->total) throw ValidationException::withMessages(['received_amount' => ['Jumlah pembayaran elektronik harus sama dengan total tagihan.']]);
            if ($data['method'] === 'cash' && $data['received_amount'] < $locked->total) throw ValidationException::withMessages(['received_amount' => ['Uang diterima belum mencukupi.']]);
            $change = $data['method'] === 'cash' ? $data['received_amount'] - $locked->total : 0;
            $locked->payments()->create(['method' => $data['method'], 'amount' => $locked->total, 'received_amount' => $data['received_amount'], 'change_amount' => $change, 'paid_at' => now()]);
            $locked->update(['status' => 'paid', 'paid_at' => now()]);
            return response()->json(['data' => ['order' => $this->payload($locked->fresh('items')), 'change' => $change]]);
        });
    }

    private function authorizeOrder(Request $request, Order $order): void
    {
        abort_unless($order->outlet_id === $request->user()->outlet_id && $order->user_id === $request->user()->id, 404);
    }

    private function recalculate(Order $order): void
    {
        $subtotal = (int) $order->items()->sum('line_total');
        $rate = (int) ($order->outlet()->value('tax_rate') ?? 10);
        $tax = (int) round($subtotal * $rate / 100);
        $order->update(['subtotal' => $subtotal, 'tax' => $tax, 'total' => $subtotal + $tax]);
    }

    private function payload(Order $order): array
    {
        return ['id' => $order->id, 'number' => $order->number, 'status' => $order->status, 'order_type' => $order->order_type, 'table_number' => $order->table_number, 'note' => $order->note, 'items' => $order->items->map(fn (OrderItem $i) => ['id' => $i->id, 'product_id' => $i->product_id, 'name' => $i->name_snapshot, 'quantity' => $i->quantity, 'unit_price' => $i->unit_price, 'line_total' => $i->line_total]), 'subtotal' => $order->subtotal, 'tax' => $order->tax, 'total' => $order->total];
    }
}
