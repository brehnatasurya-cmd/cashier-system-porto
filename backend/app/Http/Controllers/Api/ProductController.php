<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    public function index(Request $request)
    {
        $outletId = $request->user()->outlet_id;
        $query = Product::with('category')->where('outlet_id', $outletId)->orderBy('name');
        if (!$request->boolean('manage')) $query->where('is_available', true);
        if ($request->filled('q')) $query->where('name', 'ilike', '%'.addcslashes((string) $request->string('q'), '%_\\').'%');
        return response()->json(['data' => $query->get()->map(fn (Product $p) => $this->payload($p)), 'categories' => Category::where('outlet_id', $outletId)->orderBy('sort_order')->orderBy('name')->get(['id', 'name'])]);
    }

    public function store(Request $request)
    {
        $data = $this->validatedData($request);
        $this->ensureCategoryBelongsToOutlet($data['category_id'] ?? null, $request->user()->outlet_id);

        $product = Product::create([...$data, 'outlet_id' => $request->user()->outlet_id]);

        return response()->json(['data' => $this->payload($product->load('category'))], 201);
    }

    public function update(Request $request, Product $product)
    {
        abort_unless($product->outlet_id === $request->user()->outlet_id, 404);
        $data = $this->validatedData($request, true);
        $categoryId = array_key_exists('category_id', $data) ? $data['category_id'] : $product->category_id;
        $this->ensureCategoryBelongsToOutlet($categoryId, $request->user()->outlet_id);
        $product->update($data);

        return response()->json(['data' => $this->payload($product->fresh('category'))]);
    }

    public function destroy(Request $request, Product $product)
    {
        abort_unless($product->outlet_id === $request->user()->outlet_id, 404);
        $product->update(['is_available' => false]);

        return response()->json(['data' => $this->payload($product->fresh('category'))]);
    }

    private function validatedData(Request $request, bool $partial = false): array
    {
        if ($request->exists('name')) $request->merge(['name' => trim((string) $request->input('name'))]);
        return $request->validate([
            'name' => $partial ? ['sometimes', 'required', 'string', 'max:120'] : ['required', 'string', 'max:120'],
            'category_id' => ['sometimes', 'nullable', 'integer'],
            'price' => [$partial ? 'sometimes' : 'required', 'integer', 'min:0', 'max:9007199254740991'],
            'stock' => [$partial ? 'sometimes' : 'required', 'integer', 'min:0', 'max:4294967295'],
            'low_stock_threshold' => [$partial ? 'sometimes' : 'required', 'integer', 'min:0', 'max:4294967295'],
            'image_url' => ['sometimes', 'nullable', 'url:http,https', 'max:2048'],
            'is_available' => ['sometimes', 'boolean'],
        ]);
    }

    private function ensureCategoryBelongsToOutlet(?int $categoryId, int $outletId): void
    {
        if ($categoryId !== null && !Category::where('outlet_id', $outletId)->whereKey($categoryId)->exists()) {
            throw ValidationException::withMessages(['category_id' => ['Kategori tidak tersedia di outlet ini.']]);
        }
    }

    private function payload(Product $p): array
    {
        return ['id' => $p->id, 'category_id' => $p->category_id, 'category' => $p->category ? ['id' => $p->category->id, 'name' => $p->category->name] : null, 'name' => $p->name, 'price' => $p->price, 'stock' => $p->stock, 'low_stock_threshold' => $p->low_stock_threshold, 'image_url' => $p->image_url, 'is_available' => $p->is_available];
    }
}
