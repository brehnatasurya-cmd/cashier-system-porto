<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    protected $fillable = ['outlet_id', 'user_id', 'number', 'status', 'order_type', 'table_number', 'note', 'subtotal', 'tax', 'total', 'paid_at'];
    protected function casts(): array { return ['subtotal' => 'integer', 'tax' => 'integer', 'total' => 'integer', 'paid_at' => 'datetime']; }
    public function outlet(): BelongsTo { return $this->belongsTo(Outlet::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }
    public function items(): HasMany { return $this->hasMany(OrderItem::class); }
    public function payments(): HasMany { return $this->hasMany(Payment::class); }
}
