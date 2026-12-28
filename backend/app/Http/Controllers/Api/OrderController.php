<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'q' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:open,paid'],
            'order_type' => ['sometimes', 'in:dine_in,takeaway'],
            'from' => ['sometimes', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $dateColumn = ($filters['status'] ?? 'paid') === 'open' ? 'created_at' : 'paid_at';
        $query = Order::query()
            ->where('outlet_id', $request->user()->outlet_id)
            ->with(['items', 'payments'])
            ->where('status', $filters['status'] ?? 'paid')
            ->when($filters['order_type'] ?? null, fn ($query, $type) => $query->where('order_type', $type))
            ->when($filters['from'] ?? null, fn ($query, $from) => $query->whereDate($dateColumn, '>=', $from))
            ->when($filters['to'] ?? null, fn ($query, $to) => $query->whereDate($dateColumn, '<=', $to))
            ->when($filters['q'] ?? null, fn ($query, $term) => $query->where('number', 'ilike', '%'.addcslashes($term, '%_\\').'%'))
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        $orders = $query->paginate($filters['per_page'] ?? 20);

        return response()->json([
            'data' => $orders->getCollection()->map(fn (Order $order) => $this->payload($order)),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'last_page' => $orders->lastPage(),
                'per_page' => $orders->perPage(),
                'total' => $orders->total(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate(['order_type' => ['required', 'in:dine_in,takeaway'], 'table_number' => ['nullable', 'string', 'max:30']]);
        if (isset($data['table_number'])) $data['table_number'] = trim($data['table_number']);
        if ($data['order_type'] === 'dine_in' && empty($data['table_number'])) throw ValidationException::withMessages(['table_number' => ['Nomor meja wajib diisi untuk pesanan makan di tempat.']]);
        $order = DB::transaction(function () use ($request, $data): Order {
            $order = Order::create(['outlet_id' => $request->user()->outlet_id, 'user_id' => $request->user()->id, 'number' => 'pending-'.Str::uuid(), 'status' => 'open', 'order_type' => $data['order_type'], 'table_number' => $data['order_type'] === 'dine_in' ? $data['table_number'] : null, 'subtotal' => 0, 'tax' => 0, 'total' => 0]);
            $order->update(['number' => 'TRX-'.str_pad((string) $order->id, 6, '0', STR_PAD_LEFT)]);
            return $order;
        });
        return response()->json(['data' => $this->payload($order->load('items'))], 201);
    }

    public function update(Request $request, Order $order)
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['order_type' => ['sometimes', 'in:dine_in,takeaway'], 'table_number' => ['nullable', 'string', 'max:30'], 'note' => ['nullable', 'string', 'max:500']]);
        return DB::transaction(function () use ($order, $data) {
            $locked = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
            $type = $data['order_type'] ?? $locked->order_type;
            if ($type === 'dine_in' && empty($data['table_number'] ?? $locked->table_number)) {
                throw ValidationException::withMessages(['table_number' => ['Nomor meja wajib diisi untuk pesanan makan di tempat.']]);
            }
            if ($type === 'takeaway') $data['table_number'] = null;
            $locked->update($data);
            return response()->json(['data' => $this->payload($locked->fresh('items'))]);
        });
    }

    public function addItem(Request $request, Order $order)
    {
        $this->authorizeOrder($request, $order);
        $data = $request->validate(['product_id' => ['required', 'integer']]);
        return DB::transaction(function () use ($request, $order, $data) {
            $lockedOrder = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($lockedOrder->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
            $product = Product::where('outlet_id', $request->user()->outlet_id)->whereKey($data['product_id'])->lockForUpdate()->firstOrFail();
            if (!$product->is_available || $product->stock < 1) abort(422, 'Stok menu tidak tersedia.');
            $item = $lockedOrder->items()->where('product_id', $product->id)->first();
            if ($item && $item->quantity >= 99) abort(422, 'Jumlah menu sudah mencapai batas maksimal.');
            if (($item?->quantity ?? 0) + 1 > $product->stock) abort(422, 'Jumlah menu melebihi stok yang tersedia.');
            if ($item) $item->update(['quantity' => $item->quantity + 1, 'line_total' => ($item->quantity + 1) * $item->unit_price]);
            else $lockedOrder->items()->create(['product_id' => $product->id, 'name_snapshot' => $product->name, 'unit_price' => $product->price, 'quantity' => 1, 'line_total' => $product->price]);
            $this->recalculate($lockedOrder);
            return response()->json(['data' => $this->payload($lockedOrder->fresh('items'))]);
        });
    }

    public function quantity(Request $request, Order $order, OrderItem $item)
    {
        $this->authorizeOrder($request, $order);
        abort_unless($item->order_id === $order->id, 404);
        $data = $request->validate(['quantity' => ['required', 'integer', 'min:0', 'max:99']]);
        return DB::transaction(function () use ($order, $item, $data) {
            $lockedOrder = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($lockedOrder->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
            $lockedItem = $lockedOrder->items()->whereKey($item->id)->lockForUpdate()->firstOrFail();
            if ($data['quantity'] === 0) $lockedItem->delete();
            else $lockedItem->update(['quantity' => $data['quantity'], 'line_total' => $data['quantity'] * $lockedItem->unit_price]);
            $this->recalculate($lockedOrder);
            return response()->json(['data' => $this->payload($lockedOrder->fresh('items'))]);
        });
    }

    public function removeItem(Request $request, Order $order, OrderItem $item)
    {
        $this->authorizeOrder($request, $order);
        abort_unless($item->order_id === $order->id, 404);
        return DB::transaction(function () use ($order, $item) {
            $lockedOrder = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            if ($lockedOrder->status !== 'open') abort(422, 'Pesanan ini sudah ditutup.');
            $lockedOrder->items()->whereKey($item->id)->firstOrFail()->delete();
            $this->recalculate($lockedOrder);
            return response()->json(['data' => $this->payload($lockedOrder->fresh('items'))]);
        });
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
        $payment = $order->payments->first();
        return ['id' => $order->id, 'number' => $order->number, 'status' => $order->status, 'order_type' => $order->order_type, 'table_number' => $order->table_number, 'note' => $order->note, 'items' => $order->items->map(fn (OrderItem $i) => ['id' => $i->id, 'product_id' => $i->product_id, 'name' => $i->name_snapshot, 'quantity' => $i->quantity, 'unit_price' => $i->unit_price, 'line_total' => $i->line_total]), 'subtotal' => $order->subtotal, 'tax' => $order->tax, 'total' => $order->total, 'paid_at' => $order->paid_at, 'payment' => $payment ? ['method' => $payment->method, 'amount' => $payment->amount, 'received_amount' => $payment->received_amount, 'change_amount' => $payment->change_amount] : null];
    }
}
