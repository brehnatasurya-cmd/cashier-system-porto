<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Request;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $outletId = $request->user()->outlet_id;
        $query = Product::with('category')->where('outlet_id', $outletId)->where('is_available', true)->orderBy('name');
        if ($request->filled('q')) $query->where('name', 'ilike', '%'.str_replace(['%', '_'], ['\\%', '\\_'], $request->string('q')).'%');
        return response()->json(['data' => $query->get()->map(fn (Product $p) => $this->payload($p)), 'categories' => Category::where('outlet_id', $outletId)->orderBy('sort_order')->orderBy('name')->get(['id', 'name'])]);
    }

    private function payload(Product $p): array
    {
        return ['id' => $p->id, 'category_id' => $p->category_id, 'category' => $p->category ? ['id' => $p->category->id, 'name' => $p->category->name] : null, 'name' => $p->name, 'price' => $p->price, 'stock' => $p->stock, 'image_url' => $p->image_url, 'is_available' => $p->is_available];
    }
}
