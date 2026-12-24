<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Product extends Model
{
    protected $fillable = ['outlet_id', 'category_id', 'name', 'price', 'stock', 'low_stock_threshold', 'image_url', 'is_available'];
    protected function casts(): array { return ['price' => 'integer', 'stock' => 'integer', 'low_stock_threshold' => 'integer', 'is_available' => 'boolean']; }
    public function outlet(): BelongsTo { return $this->belongsTo(Outlet::class); }
    public function category(): BelongsTo { return $this->belongsTo(Category::class); }
}
