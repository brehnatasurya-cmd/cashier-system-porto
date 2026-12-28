<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CategoryController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(['data' => Category::where('outlet_id', $request->user()->outlet_id)->orderBy('sort_order')->orderBy('name')->get(['id', 'name'])]);
    }

    public function store(Request $request)
    {
        $outletId = $request->user()->outlet_id;
        $request->merge(['name' => trim((string) $request->input('name'))]);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', Rule::unique('categories', 'name')->where('outlet_id', $outletId)],
        ]);
        $category = Category::create(['outlet_id' => $outletId, 'name' => $data['name']]);

        return response()->json(['data' => $category->only(['id', 'name'])], 201);
    }
}
