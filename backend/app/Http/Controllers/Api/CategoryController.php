<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Category;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(['data' => Category::where('outlet_id', $request->user()->outlet_id)->orderBy('sort_order')->orderBy('name')->get(['id', 'name'])]);
    }
}
